import { Router } from 'express';
import type {
  ApprovalRecord,
  ConflictTicket,
} from '../../shared/conflictTypes.js';
import {
  attachAuthContext,
  clearIdempotencyCache,
  requireRoles,
  withIdempotency,
} from '../middleware/rbacAndIdempotency.js';
import {
  runBusinessImpactAgent,
  runEntityResolutionAgent,
  runEvidenceRetrievalAgent,
  runExecutionAgent,
  runIntakeAgent,
  runLearningAgent,
  runResolutionAgent,
  runRootCauseAgent,
} from './conflictAgents.js';
import {
  GUEST_DEMO_PROMPT,
  GUEST_LOCKOUT_DEMO_PROMPT,
  GUEST_LOCKSMITH_DEMO_PROMPT,
  REFERENCE_DEMO_PROMPT,
} from './conflictSeed.js';
import { conflictRealtimeHub } from './realtimeHub.js';
import { conflictStore } from './conflictStore.js';
import { TicketStateTransitionError } from './ticketStateMachine.js';
import { trustGateService } from '../trustgate/trustgateService.js';

export const conflictRouter = Router();
conflictRouter.use(attachAuthContext);

function sendConflictError(res: import('express').Response, err: unknown): void {
  if (err instanceof TicketStateTransitionError) {
    res.status(409).json({
      error: 'INVALID_TICKET_STATE_TRANSITION',
      from: err.from,
      to: err.to,
      message: err.message,
    });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Unexpected conflict resolution error.';
  res.status(400).json({ error: 'CONFLICT_WORKFLOW_ERROR', message: msg });
}

function assertTenantTicketAccess(
  req: import('express').Request,
  ticket: ConflictTicket
): { allowed: boolean; reason?: string } {
  const ctx = req.authContext;
  if (!ctx) return { allowed: false, reason: 'Missing auth context.' };
  if (ctx.role === 'ops_agent' || ctx.role === 'admin') {
    return { allowed: true };
  }
  const tenantHeader = req.header('x-arbio-tenant-id')?.trim();
  if (tenantHeader && tenantHeader !== ticket.tenantId) {
    return {
      allowed: false,
      reason: `Tenant "${tenantHeader}" is not authorized to access ticket "${ticket.id}".`,
    };
  }
  return { allowed: true };
}

// ============================================================================
// CONTEXT & RESET FOR LIVE DEMO
// ============================================================================

conflictRouter.get('/conflicts/context', (_req, res) => {
  res.json({
    customers: conflictStore.dataset.customers,
    apartments: conflictStore.dataset.apartments,
    bookings: conflictStore.dataset.bookings,
    providers: conflictStore.dataset.providers,
    policies: conflictStore.dataset.policies,
    demoPrompts: {
      ownerReference: REFERENCE_DEMO_PROMPT,
      guestDispute: GUEST_DEMO_PROMPT,
      guestLockout: GUEST_LOCKOUT_DEMO_PROMPT,
      guestLocksmith: GUEST_LOCKSMITH_DEMO_PROMPT,
    },
    trustGateProvider: trustGateService.getProviderStatus(),
    analytics: conflictStore.getAnalytics(),
    learningRecords: conflictStore.learningRecords,
    relatedIncidents: conflictStore.getRelatedIncidents(),
  });
});

conflictRouter.post('/conflicts/reset', requireRoles('ops_agent', 'admin'), (_req, res) => {
  clearIdempotencyCache();
  conflictStore.resetToSeed();
  trustGateService.resetAll();
  const analytics = conflictStore.getAnalytics();
  conflictRealtimeHub.broadcast({
    type: 'conflict:reset',
    analytics,
    learningRecords: conflictStore.learningRecords,
    timestamp: new Date().toISOString(),
  });
  res.json({
    reset: true,
    analytics,
    timestamp: new Date().toISOString(),
  });
});

// ============================================================================
// 1. POST /api/v1/tickets — Create Conflict Ticket & Execute Agents 1..6
// ============================================================================

conflictRouter.post('/tickets', withIdempotency, async (req, res) => {
  try {
    const body = req.body as {
      complaint?: string;
      message?: string;
      customerId?: string;
      apartmentId?: string;
      bookingId?: string;
      channel?: 'chat' | 'voice';
      skipExternalAi?: boolean;
      skipExternalKnowledge?: boolean;
    };

    const complaint = (body.complaint ?? body.message ?? '').trim();
    if (!complaint || complaint.length > 3000) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'A non-empty complaint message (1–3000 characters) is required.',
      });
      return;
    }

    const customer =
      (body.customerId
        ? conflictStore.dataset.customers.find((c) => c.id === body.customerId)
        : undefined) ?? conflictStore.dataset.customers[0];

    if (!customer) {
      res.status(404).json({
        error: 'CUSTOMER_NOT_FOUND',
        message: 'No matching Arbio customer record found.',
      });
      return;
    }

    // Tenant isolation check for explicit customer/owner header
    const requestedTenant = req.header('x-arbio-tenant-id')?.trim();
    if (
      (req.authContext?.role === 'customer' || req.authContext?.role === 'owner') &&
      requestedTenant &&
      requestedTenant !== customer.tenantId
    ) {
      res.status(403).json({
        error: 'TENANT_ISOLATION_VIOLATION',
        message: `Tenant "${requestedTenant}" cannot create a ticket for customer "${customer.id}".`,
      });
      return;
    }

    const { id, caseNumber } = conflictStore.nextTicketId();
    const nowIso = new Date().toISOString();

    // STEP 1: Intake Agent -> Submitted
    const t0 = Date.now();
    const intake = await runIntakeAgent({
      complaint,
      customer,
      apartmentCodeOrId: body.apartmentId,
      bookingId: body.bookingId,
      skipExternalAi: body.skipExternalAi,
    });
    const intakeMs = Math.max(8, Date.now() - t0);

    const ticket: ConflictTicket = {
      id,
      caseNumber,
      tenantId: customer.tenantId,
      state: 'Submitted',
      priority: intake.priority,
      subject:
        customer.type === 'owner'
          ? 'Availability Loss & Missed Cleaning Turnover'
          : 'Turnover Cleaning Delay & Guest Check-In Dispute',
      originalComplaint: complaint,
      customer,
      intake,
      entityGraph: [],
      evidence: [],
      approvals: [],
      executions: [],
      notifications: [],
      messages: [
        {
          id: `cmsg-${Date.now()}-1`,
          sender: 'customer',
          senderName: customer.name,
          text: complaint,
          channel: body.channel ?? 'chat',
          timestamp: nowIso,
        },
      ],
      timeline: [
        {
          id: `step-${Date.now()}-1`,
          stepNumber: 1,
          agent: 'IntakeAgent',
          stage: 'Customer Intake & Entity Extraction',
          fromState: null,
          toState: 'Submitted',
          status: 'completed',
          actor: customer.name,
          summary: `Classified "${intake.intent}" (${intake.priority} priority) and opened ${caseNumber}.`,
          durationMs: intakeMs,
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // STEP 2: Entity Resolution Agent -> Investigating
    const t1 = Date.now();
    const resolved = runEntityResolutionAgent({
      ticketId: id,
      customer,
      intake,
      dataset: conflictStore.dataset,
      explicitApartmentId: body.apartmentId,
      explicitBookingId: body.bookingId,
    });

    // Enforce owner apartment boundary if customer explicitly asked for another owner's apartment
    if (
      body.apartmentId &&
      customer.type === 'owner' &&
      resolved.apartment &&
      resolved.apartment.ownerId !== customer.id
    ) {
      res.status(403).json({
        error: 'UNAUTHORIZED_APARTMENT_ACCESS',
        message: `Owner "${customer.name}" is not authorized to open a dispute on "${resolved.apartment.name}".`,
      });
      return;
    }

    ticket.apartment = resolved.apartment;
    ticket.booking = resolved.booking;
    ticket.incident = resolved.incident;
    ticket.cleaningTask = resolved.cleaningTask;
    ticket.provider = resolved.provider;
    ticket.entityGraph = resolved.entityGraph;
    if (resolved.apartment && resolved.booking) {
      ticket.subject =
        intake.category === 'guest_access_lockout'
          ? `${resolved.apartment.name} (${resolved.booking.id}) — Guest Lockout & TrustGate Verification`
          : `${resolved.apartment.name} (${resolved.booking.id}) — ${
              customer.type === 'owner'
                ? '4-Day Unavailability & Missed Cleaning'
                : 'Check-In Cleaning Delay'
            }`;
    }

    conflictStore.transitionTicketState({
      ticket,
      toState: 'Investigating',
      agent: 'EntityResolutionAgent',
      stage: 'Entity & Relationship Graph Resolution',
      actor: 'EntityResolutionAgent',
      summary: `Resolved ${resolved.entityGraph.length} entity links: ${customer.name} → ${resolved.apartment?.name ?? 'Unit'} → ${resolved.booking?.id ?? 'Booking'} → ${resolved.cleaningTask?.id ?? 'Task'} → ${resolved.provider?.name ?? 'Provider'}.`,
      durationMs: Math.max(6, Date.now() - t1),
    });

    // TrustGate Branch: Guest Access Lockout / Lost Key (enhances existing conversational orchestration)
    if (intake.category === 'guest_access_lockout' && resolved.apartment) {
      const tgCase = trustGateService.openCase({
        incidentId: ticket.id,
        ticketId: ticket.id,
        caseNumber: ticket.caseNumber,
        guestMessage: complaint,
        guest: customer,
        booking: resolved.booking,
        apartment: resolved.apartment,
      });
      ticket.trustGate = tgCase;

      ticket.timeline.push({
        id: `step-${Date.now()}-tg`,
        stepNumber: ticket.timeline.length + 1,
        agent: 'TrustGateRiskService',
        stage: 'Identity Verification & Risk Gate Armed',
        fromState: 'Investigating',
        toState: 'Investigating',
        status: 'waiting_human',
        actor: 'RiskAssessmentService',
        summary: `Classified "${tgCase.riskAssessment.actionLabel}" (${tgCase.riskAssessment.riskLevel.toUpperCase()} risk). Verification via Vonage Verify v2 to ${customer.phoneMasked} required before authorization.`,
        durationMs: 6,
        timestamp: new Date().toISOString(),
      });

      ticket.messages.push({
        id: `cmsg-${Date.now()}-tg-intro`,
        sender: 'agent',
        senderName: 'Arbio TrustGate',
        text: `${intake.customerAcknowledgment}\n\nMatched Booking: ${resolved.booking?.id ?? 'None'} · ${resolved.apartment.name} · Registered Phone: ${customer.phoneMasked}.\nRisk Classification: ${tgCase.riskAssessment.riskLevel.toUpperCase()} (${tgCase.riskAssessment.actionLabel}). Use the TrustGate Verification panel above to send a one-time code via SMS (with Voice fallback).`,
        channel: 'chat',
        timestamp: new Date().toISOString(),
      });

      conflictStore.tickets.unshift(ticket);
      conflictStore.persist();

      const analytics = conflictStore.getAnalytics();
      conflictRealtimeHub.broadcast({
        type: 'ticket:created',
        ticketId: ticket.id,
        ticket,
        analytics,
        learningRecords: conflictStore.learningRecords,
        timestamp: new Date().toISOString(),
      });

      res.status(201).json({ ticket, analytics });
      return;
    }

    // STEP 3: Evidence Retrieval Agent
    const t2 = Date.now();
    const evidence = await runEvidenceRetrievalAgent({
      ticketId: id,
      customer,
      apartment: ticket.apartment,
      booking: ticket.booking,
      incident: ticket.incident,
      cleaningTask: ticket.cleaningTask,
      provider: ticket.provider,
      dataset: conflictStore.dataset,
      skipExternalKnowledge: body.skipExternalKnowledge,
    });
    ticket.evidence = evidence;
    ticket.timeline.push({
      id: `step-${Date.now()}-ev`,
      stepNumber: ticket.timeline.length + 1,
      agent: 'EvidenceRetrievalAgent',
      stage: 'Evidence Retrieval & Provenance Binding',
      fromState: 'Investigating',
      toState: 'Investigating',
      status: 'completed',
      actor: 'EvidenceRetrievalAgent',
      summary: `Collected ${evidence.length} timestamped business records across PMS, Calendar, Field Dispatch, Vendor SLA, Owner Agreement, and Policy Engine.`,
      durationMs: Math.max(10, Date.now() - t2),
      timestamp: new Date().toISOString(),
    });

    // STEP 4: Root-Cause Agent
    const t3 = Date.now();
    const rootCause = await runRootCauseAgent({
      ticketId: id,
      apartment: ticket.apartment,
      booking: ticket.booking,
      incident: ticket.incident,
      cleaningTask: ticket.cleaningTask,
      provider: ticket.provider,
      evidence,
      dataset: conflictStore.dataset,
      skipExternalAi: body.skipExternalAi,
    });
    ticket.rootCause = rootCause;
    ticket.timeline.push({
      id: `step-${Date.now()}-rc`,
      stepNumber: ticket.timeline.length + 1,
      agent: 'RootCauseAgent',
      stage: 'Root-Cause Analysis (Facts vs. Hypotheses)',
      fromState: 'Investigating',
      toState: 'Investigating',
      status: 'completed',
      actor: 'RootCauseAgent',
      summary: `Identified ${rootCause.responsibleEntity} failure (${rootCause.confidencePct}% confidence; ${rootCause.priorRelatedCount30d} provider incidents in 30d; ${rootCause.confirmedFacts.length} verified facts, ${rootCause.hypothesesAndGaps.length} open hypotheses).`,
      durationMs: Math.max(9, Date.now() - t3),
      timestamp: new Date().toISOString(),
    });

    // STEP 5: Business Impact Agent
    const t4 = Date.now();
    const impact = runBusinessImpactAgent({
      customer,
      apartment: ticket.apartment,
      booking: ticket.booking,
      incident: ticket.incident,
    });
    ticket.financialImpact = impact;
    ticket.timeline.push({
      id: `step-${Date.now()}-imp`,
      stepNumber: ticket.timeline.length + 1,
      agent: 'BusinessImpactAgent',
      stage: 'Deterministic Business & Revenue Impact',
      fromState: 'Investigating',
      toState: 'Investigating',
      status: 'completed',
      actor: 'BusinessImpactAgent',
      summary: `Calculated €${impact.estimatedLostRevenueEur} estimated impact (${impact.calculationFormula}). Not yet an approved payout.`,
      durationMs: Math.max(5, Date.now() - t4),
      timestamp: new Date().toISOString(),
    });

    // STEP 6: Resolution Agent -> RecommendationReady -> AwaitingApproval
    const t5 = Date.now();
    const proposal = runResolutionAgent({
      ticketId: id,
      customer,
      apartment: ticket.apartment,
      booking: ticket.booking,
      provider: ticket.provider,
      rootCause,
      impact,
      evidence,
      policies: conflictStore.dataset.policies,
    });
    ticket.proposal = proposal;

    ticket.entityGraph.push({
      fromType: 'ResolutionProposal',
      fromId: proposal.id,
      fromLabel: `€${proposal.recommendedCompensationEur} Review + Corrective Ops`,
      relation: 'ADDRESSES',
      toType: 'Ticket',
      toId: ticket.id,
      toLabel: ticket.caseNumber,
    });

    conflictStore.transitionTicketState({
      ticket,
      toState: 'RecommendationReady',
      agent: 'ResolutionAgent',
      stage: 'Policy-Grounded Resolution Recommendation',
      actor: 'ResolutionAgent',
      summary: `Generated ${proposal.actions.length}-action proposal citing ${proposal.referencedPolicyCodes.join(', ')}.`,
      durationMs: Math.max(7, Date.now() - t5),
    });

    conflictStore.transitionTicketState({
      ticket,
      toState: 'AwaitingApproval',
      agent: 'PolicyEngine',
      stage: 'Human Financial Governance Gate',
      actor: 'PolicyEngine (POL-FIN-01)',
      summary: proposal.approvalReason,
      status: 'waiting_human',
      durationMs: 4,
    });

    ticket.messages.push({
      id: `cmsg-${Date.now()}-2`,
      sender: 'agent',
      senderName: 'Arbio Resolution Center',
      text: `${intake.customerAcknowledgment}\n\nVerified Findings (${caseNumber}): ${ticket.apartment?.name ?? 'Your apartment'} (${ticket.booking?.id ?? 'booking'}) was blocked for ${impact.affectedNights} nights (${impact.affectedDates.join(', ')}) due to missed turnover cleaning task ${ticket.cleaningTask?.id ?? ''} (${ticket.provider?.name ?? 'cleaning provider'}). Estimated impact: €${impact.estimatedLostRevenueEur}. Because this resolution includes a financial compensation credit above €150 (POL-FIN-01), it is now queued for Arbio Operations Manager approval.`,
      channel: 'chat',
      timestamp: new Date().toISOString(),
      followUpPrompts: intake.clarifyingQuestions,
    });

    conflictStore.tickets.unshift(ticket);
    conflictStore.persist();

    const analytics = conflictStore.getAnalytics();
    conflictRealtimeHub.broadcast({
      type: 'ticket:created',
      ticketId: ticket.id,
      ticket,
      analytics,
      learningRecords: conflictStore.learningRecords,
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({ ticket, analytics });
  } catch (err) {
    sendConflictError(res, err);
  }
});

// ============================================================================
// 2. GET /api/v1/tickets & GET /api/v1/tickets/:ticket_id
// ============================================================================

conflictRouter.get('/tickets', (req, res) => {
  let list = conflictStore.tickets;
  const tenantHeader = req.header('x-arbio-tenant-id')?.trim();
  if (
    (req.authContext?.role === 'customer' || req.authContext?.role === 'owner') &&
    tenantHeader
  ) {
    list = list.filter((t) => t.tenantId === tenantHeader);
  }
  const stateFilter = typeof req.query.state === 'string' ? req.query.state : undefined;
  if (stateFilter) {
    list = list.filter((t) => t.state === stateFilter);
  }

  res.json({
    total: list.length,
    items: list,
    analytics: conflictStore.getAnalytics(),
  });
});

conflictRouter.get('/tickets/:ticket_id', (req, res) => {
  const ticket = conflictStore.getTicket(req.params.ticket_id);
  if (!ticket) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
    return;
  }
  const access = assertTenantTicketAccess(req, ticket);
  if (!access.allowed) {
    res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
    return;
  }
  res.json({ ticket });
});

// ============================================================================
// 2b. POST /api/v1/tickets/:ticket_id/messages — Dynamic Customer Follow-Up
// ============================================================================

conflictRouter.post('/tickets/:ticket_id/messages', (req, res) => {
  try {
    const ticket = conflictStore.getTicket(req.params.ticket_id);
    if (!ticket) {
      res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
      return;
    }
    const access = assertTenantTicketAccess(req, ticket);
    if (!access.allowed) {
      res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Follow-up message is required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    ticket.messages.push({
      id: `cmsg-${Date.now()}-cust`,
      sender: 'customer',
      senderName: ticket.customer.name,
      text: message,
      channel: req.body?.channel === 'voice' ? 'voice' : 'chat',
      timestamp: nowIso,
    });

    // If manager had requested additional evidence (EvidencePending), resume workflow cleanly
    if (ticket.state === 'EvidencePending') {
      ticket.evidence.push({
        id: `EV-${ticket.id}-CUST-${Date.now().toString().slice(-3)}`,
        ticketId: ticket.id,
        sourceSystem: 'Owner Agreement Vault',
        sourceRef: `CUST-SUBMISSION:${ticket.caseNumber}`,
        title: `Additional Clarification from ${ticket.customer.name}`,
        excerpt: message,
        timestamp: nowIso,
        epistemicStatus: 'confirmed_record',
        syntheticDemoData: true,
      });

      conflictStore.transitionTicketState({
        ticket,
        toState: 'Investigating',
        agent: 'EvidenceRetrievalAgent',
        stage: 'Customer Clarification Received',
        actor: ticket.customer.name,
        summary: `Appended customer follow-up evidence and resumed review.`,
      });
      conflictStore.transitionTicketState({
        ticket,
        toState: 'RecommendationReady',
        agent: 'ResolutionAgent',
        stage: 'Proposal Re-Validated',
        actor: 'ResolutionAgent',
        summary: 'Re-verified resolution proposal with customer clarification.',
      });
      conflictStore.transitionTicketState({
        ticket,
        toState: 'AwaitingApproval',
        agent: 'PolicyEngine',
        stage: 'Returned to Manager Approval Queue',
        actor: 'PolicyEngine (POL-FIN-01)',
        summary: 'Ready for Operations Manager decision.',
        status: 'waiting_human',
      });

      ticket.messages.push({
        id: `cmsg-${Date.now() + 1}-ag`,
        sender: 'agent',
        senderName: 'Arbio Resolution Center',
        text: `Thank you — we attached your clarification to case ${ticket.caseNumber} and returned the updated evidence bundle to the Operations Manager queue for final approval.`,
        channel: 'chat',
        timestamp: new Date().toISOString(),
      });
    } else {
      ticket.messages.push({
        id: `cmsg-${Date.now() + 1}-ag`,
        sender: 'agent',
        senderName: 'Arbio Resolution Center',
        text: `Recorded your preference on case ${ticket.caseNumber}. Current status: ${ticket.state}. You will receive an immediate update here as soon as Operations completes review.`,
        channel: 'chat',
        timestamp: new Date().toISOString(),
      });
    }

    ticket.updatedAt = new Date().toISOString();
    conflictStore.persist();

    const analytics = conflictStore.getAnalytics();
    conflictRealtimeHub.broadcast({
      type: 'ticket:updated',
      ticketId: ticket.id,
      ticket,
      analytics,
      timestamp: new Date().toISOString(),
    });

    res.json({ ticket, analytics });
  } catch (err) {
    sendConflictError(res, err);
  }
});

// ============================================================================
// 3. EVIDENCE, ANALYSIS, RESOLUTION, TIMELINE SUB-RESOURCES
// ============================================================================

conflictRouter.get('/tickets/:ticket_id/evidence', (req, res) => {
  const ticket = conflictStore.getTicket(req.params.ticket_id);
  if (!ticket) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
    return;
  }
  const access = assertTenantTicketAccess(req, ticket);
  if (!access.allowed) {
    res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
    return;
  }
  res.json({
    ticketId: ticket.id,
    caseNumber: ticket.caseNumber,
    entityGraph: ticket.entityGraph,
    evidence: ticket.evidence,
  });
});

conflictRouter.get('/tickets/:ticket_id/analysis', (req, res) => {
  const ticket = conflictStore.getTicket(req.params.ticket_id);
  if (!ticket) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
    return;
  }
  const access = assertTenantTicketAccess(req, ticket);
  if (!access.allowed) {
    res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
    return;
  }
  res.json({
    ticketId: ticket.id,
    caseNumber: ticket.caseNumber,
    rootCause: ticket.rootCause,
    financialImpact: ticket.financialImpact,
  });
});

conflictRouter.get('/tickets/:ticket_id/resolution', (req, res) => {
  const ticket = conflictStore.getTicket(req.params.ticket_id);
  if (!ticket) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
    return;
  }
  const access = assertTenantTicketAccess(req, ticket);
  if (!access.allowed) {
    res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
    return;
  }
  res.json({
    ticketId: ticket.id,
    caseNumber: ticket.caseNumber,
    state: ticket.state,
    proposal: ticket.proposal,
    approvals: ticket.approvals,
    executions: ticket.executions,
    learningRecord: ticket.learningRecord,
  });
});

conflictRouter.get('/tickets/:ticket_id/timeline', (req, res) => {
  const ticket = conflictStore.getTicket(req.params.ticket_id);
  if (!ticket) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
    return;
  }
  const access = assertTenantTicketAccess(req, ticket);
  if (!access.allowed) {
    res.status(403).json({ error: 'TENANT_ISOLATION_VIOLATION', message: access.reason });
    return;
  }
  res.json({
    ticketId: ticket.id,
    caseNumber: ticket.caseNumber,
    state: ticket.state,
    timeline: ticket.timeline,
  });
});

// ============================================================================
// 4. HUMAN APPROVAL, REJECTION / REQUEST MORE EVIDENCE, AND EXECUTION
// ============================================================================

conflictRouter.post(
  '/tickets/:ticket_id/approve',
  requireRoles('ops_agent', 'admin'),
  (req, res) => {
    try {
      const ticket = conflictStore.getTicket(req.params.ticket_id);
      if (!ticket) {
        res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
        return;
      }
      if (!ticket.proposal) {
        res.status(400).json({ error: 'PROPOSAL_MISSING', message: 'No resolution proposal exists.' });
        return;
      }

      const body = req.body as {
        notes?: string;
        modifiedCompensationEur?: number;
        approverName?: string;
      };

      const approverName =
        body.approverName?.trim() || req.authContext?.actorName || 'Operations Manager';
      const nowIso = new Date().toISOString();

      // Optional manager modification of proposed financial credit before sign-off
      let modifiedAmount: number | undefined;
      if (
        typeof body.modifiedCompensationEur === 'number' &&
        Number.isFinite(body.modifiedCompensationEur) &&
        body.modifiedCompensationEur >= 0 &&
        body.modifiedCompensationEur <= 10000
      ) {
        modifiedAmount = Math.round(body.modifiedCompensationEur);
        ticket.proposal.recommendedCompensationEur = modifiedAmount;
        for (const act of ticket.proposal.actions) {
          if (act.type === 'owner_compensation_credit') {
            act.amountEur = modifiedAmount;
            act.title = `Authorize Owner Revenue Compensation Credit (€${modifiedAmount})`;
          }
        }
        ticket.proposal.customerExplanationDraft = ticket.proposal.customerExplanationDraft.replace(
          /€\d+/g,
          `€${modifiedAmount}`
        );
        ticket.proposal.updatedAt = nowIso;
      }

      for (const act of ticket.proposal.actions) {
        if (act.status === 'proposed') {
          act.status = 'approved';
        }
      }

      const approval: ApprovalRecord = {
        id: `APR-${Date.now()}`,
        ticketId: ticket.id,
        proposalId: ticket.proposal.id,
        decision: 'approved',
        decidedBy: approverName,
        decidedByRole: req.authContext?.role === 'admin' ? 'admin' : 'ops_agent',
        notes:
          body.notes?.trim() ||
          `Approved resolution proposal (€${ticket.proposal.recommendedCompensationEur}) under POL-FIN-01.`,
        modifiedCompensationEur: modifiedAmount,
        timestamp: nowIso,
      };
      ticket.approvals.push(approval);

      ticket.entityGraph.push({
        fromType: 'Approval',
        fromId: approval.id,
        fromLabel: `${approverName} (€${ticket.proposal.recommendedCompensationEur})`,
        relation: 'AUTHORIZES',
        toType: 'Action',
        toId: ticket.proposal.actions[1]?.id ?? ticket.proposal.id,
        toLabel: 'Controlled Financial & Ops Actions',
      });

      conflictStore.transitionTicketState({
        ticket,
        toState: 'Approved',
        agent: 'ApprovalService',
        stage: 'Manager Approval Recorded',
        actor: approverName,
        summary: approval.notes,
        durationMs: 6,
      });

      ticket.messages.push({
        id: `cmsg-${Date.now()}-apr`,
        sender: 'operations',
        senderName: approverName,
        text: `Operations Manager approved your resolution (€${ticket.proposal.recommendedCompensationEur} compensation credit + corrective cleaning dispatch). Controlled execution is now authorized.`,
        channel: 'chat',
        timestamp: nowIso,
      });

      conflictStore.persist();
      const analytics = conflictStore.getAnalytics();

      conflictRealtimeHub.broadcast({
        type: 'ticket:approved',
        ticketId: ticket.id,
        ticket,
        analytics,
        timestamp: nowIso,
      });

      res.json({ ticket, approval, analytics });
    } catch (err) {
      sendConflictError(res, err);
    }
  }
);

conflictRouter.post(
  '/tickets/:ticket_id/reject',
  requireRoles('ops_agent', 'admin'),
  (req, res) => {
    try {
      const ticket = conflictStore.getTicket(req.params.ticket_id);
      if (!ticket) {
        res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
        return;
      }

      const body = req.body as {
        reason?: string;
        requestMoreEvidence?: boolean;
        approverName?: string;
      };
      const approverName =
        body.approverName?.trim() || req.authContext?.actorName || 'Operations Manager';
      const reason =
        body.reason?.trim() ||
        (body.requestMoreEvidence
          ? 'Please provide any additional correspondence or preferred payout account verification.'
          : 'Proposal rejected by Operations Manager pending further commercial review.');
      const nowIso = new Date().toISOString();

      const approval: ApprovalRecord = {
        id: `APR-${Date.now()}`,
        ticketId: ticket.id,
        proposalId: ticket.proposal?.id ?? 'none',
        decision: body.requestMoreEvidence ? 'more_evidence_requested' : 'rejected',
        decidedBy: approverName,
        decidedByRole: req.authContext?.role === 'admin' ? 'admin' : 'ops_agent',
        notes: reason,
        timestamp: nowIso,
      };
      ticket.approvals.push(approval);

      if (body.requestMoreEvidence) {
        conflictStore.transitionTicketState({
          ticket,
          toState: 'EvidencePending',
          agent: 'ApprovalService',
          stage: 'Additional Evidence Requested by Operations',
          actor: approverName,
          summary: reason,
          status: 'waiting_human',
        });

        ticket.messages.push({
          id: `cmsg-${Date.now()}-evreq`,
          sender: 'operations',
          senderName: approverName,
          text: `Additional information requested before final approval: ${reason}`,
          channel: 'chat',
          timestamp: nowIso,
        });
      } else {
        if (ticket.proposal) {
          for (const act of ticket.proposal.actions) {
            if (act.status === 'proposed') act.status = 'rejected';
          }
        }
        conflictStore.transitionTicketState({
          ticket,
          toState: 'Rejected',
          agent: 'ApprovalService',
          stage: 'Proposal Rejected by Manager',
          actor: approverName,
          summary: reason,
        });

        ticket.messages.push({
          id: `cmsg-${Date.now()}-rej`,
          sender: 'operations',
          senderName: approverName,
          text: `Update on case ${ticket.caseNumber}: Operations Manager placed the initial proposal on hold (${reason}). An account manager will follow up directly.`,
          channel: 'chat',
          timestamp: nowIso,
        });
      }

      conflictStore.persist();
      const analytics = conflictStore.getAnalytics();

      conflictRealtimeHub.broadcast({
        type: 'ticket:rejected',
        ticketId: ticket.id,
        ticket,
        analytics,
        timestamp: nowIso,
      });

      res.json({ ticket, approval, analytics });
    } catch (err) {
      sendConflictError(res, err);
    }
  }
);

conflictRouter.post(
  '/tickets/:ticket_id/execute',
  withIdempotency,
  requireRoles('ops_agent', 'admin'),
  async (req, res) => {
    try {
      const ticket = conflictStore.getTicket(req.params.ticket_id);
      if (!ticket) {
        res.status(404).json({ error: 'TICKET_NOT_FOUND', message: 'Conflict ticket not found.' });
        return;
      }

      const hasApproval = ticket.approvals.some((a) => a.decision === 'approved');
      if (!hasApproval) {
        res.status(403).json({
          error: 'APPROVAL_REQUIRED_BEFORE_EXECUTION',
          message:
            'Financial and operational execution is blocked until an Operations Manager records explicit approval (POL-FIN-01).',
        });
        return;
      }

      const body = req.body as {
        executedBy?: string;
        simulateExecutionFailure?: boolean;
        skipExternalSync?: boolean;
      };
      const executedBy = body.executedBy?.trim() || req.authContext?.actorName || 'Execution Service';

      // State: Approved (or ExecutionFailed retry) -> Executing
      conflictStore.transitionTicketState({
        ticket,
        toState: 'Executing',
        agent: 'ExecutionAgent',
        stage: 'Controlled Authorized Execution',
        actor: executedBy,
        summary: 'Running approved actions with idempotency safeguards and sandbox payout ledger.',
        guard: { hasManagerApproval: true },
      });

      if (body.simulateExecutionFailure) {
        conflictStore.transitionTicketState({
          ticket,
          toState: 'ExecutionFailed',
          agent: 'ExecutionAgent',
          stage: 'Execution Error Captured (Retryable)',
          actor: executedBy,
          summary: 'Simulated transient downstream ledger timeout; ticket preserved in retryable ExecutionFailed state.',
          status: 'failed',
        });
        conflictStore.persist();
        res.status(502).json({
          error: 'EXECUTION_TRANSIENT_FAILURE',
          message: 'Downstream action timed out; safe to retry idempotently.',
          ticket,
        });
        return;
      }

      const t0 = Date.now();
      const execResult = runExecutionAgent({
        ticket,
        executedBy,
        idempotencyKey: req.header('idempotency-key') || undefined,
        createCorrectiveTask: (aptId, bkId) =>
          conflictStore.createCorrectiveCleaningTask(aptId, bkId),
      });

      ticket.executions.push(...execResult.receipts);
      ticket.notifications.unshift(execResult.notification);
      if (ticket.apartment) {
        ticket.apartment.availabilityStatus = 'available';
      }
      if (ticket.incident) {
        ticket.incident.status = 'resolved';
      }

      ticket.entityGraph.push({
        fromType: 'Action',
        fromId: execResult.receipts[0]?.id ?? 'EXEC',
        fromLabel: `${execResult.receipts.length} Authorized Actions`,
        relation: 'UPDATES',
        toType: 'BusinessState',
        toId: ticket.apartment?.code ?? ticket.id,
        toLabel: `${ticket.apartment?.code ?? 'Unit'} Restored & Credit Logged`,
      });

      // State: Executing -> Resolved
      conflictStore.transitionTicketState({
        ticket,
        toState: 'Resolved',
        agent: 'ExecutionAgent',
        stage: 'Actions Completed & Customer Notified',
        actor: executedBy,
        summary: `Executed ${execResult.receipts.length} authorized actions (including sandbox payout simulation & corrective cleaning task ${execResult.correctiveTask?.id ?? 'N/A'}) and notified ${ticket.customer.name}.`,
        durationMs: Math.max(11, Date.now() - t0),
        guard: { allRequiredActionsExecuted: true },
      });

      ticket.messages.push({
        id: `cmsg-${Date.now()}-res`,
        sender: 'agent',
        senderName: 'Arbio Resolution Center',
        text: `${execResult.notification.title}\n\n${execResult.notification.body}`,
        channel: 'chat',
        timestamp: new Date().toISOString(),
      });

      // State: Resolved -> Learning
      conflictStore.transitionTicketState({
        ticket,
        toState: 'Learning',
        agent: 'LearningAgent',
        stage: 'Organizational Memory & Recurrence Analysis',
        actor: 'LearningAgent',
        summary: 'Extracting recurring provider patterns and updating operational knowledge graph.',
      });

      const tLearn = Date.now();
      const learningRecord = await runLearningAgent({
        ticket,
        dataset: conflictStore.dataset,
        skipExternalSync: body.skipExternalSync,
      });

      ticket.learningRecord = learningRecord;
      conflictStore.learningRecords.unshift(learningRecord);

      ticket.entityGraph.push({
        fromType: 'LearningRecord',
        fromId: learningRecord.id,
        fromLabel: `${learningRecord.providerName ?? 'Ops'} (${learningRecord.recurringIncidentCount30d}x/30d)`,
        relation: 'DERIVED_FROM',
        toType: 'ResolvedTicket',
        toId: ticket.id,
        toLabel: ticket.caseNumber,
      });

      // State: Learning -> Closed
      conflictStore.transitionTicketState({
        ticket,
        toState: 'Closed',
        agent: 'LearningAgent',
        stage: 'Knowledge Captured & Case Closed',
        actor: 'LearningAgent',
        summary: `${learningRecord.patternSummary} Recommendation: ${learningRecord.operationalRecommendation}`,
        durationMs: Math.max(9, Date.now() - tLearn),
        guard: { learningRecorded: true },
      });

      conflictStore.persist();
      const analytics = conflictStore.getAnalytics();

      conflictRealtimeHub.broadcast({
        type: 'ticket:executed',
        ticketId: ticket.id,
        ticket,
        analytics,
        learningRecords: conflictStore.learningRecords,
        timestamp: new Date().toISOString(),
      });

      res.json({
        ticket,
        receipts: execResult.receipts,
        correctiveTask: execResult.correctiveTask,
        notification: execResult.notification,
        learningRecord,
        analytics,
      });
    } catch (err) {
      sendConflictError(res, err);
    }
  }
);

// ============================================================================
// 5. OPERATIONS ANALYTICS & RELATED INCIDENTS KNOWLEDGE ENDPOINTS
// ============================================================================

conflictRouter.get('/operations/analytics', (_req, res) => {
  res.json(conflictStore.getAnalytics());
});

conflictRouter.get('/knowledge/related-incidents', (req, res) => {
  const providerId = typeof req.query.providerId === 'string' ? req.query.providerId : undefined;
  const apartmentId = typeof req.query.apartmentId === 'string' ? req.query.apartmentId : undefined;
  res.json(conflictStore.getRelatedIncidents({ providerId, apartmentId }));
});
