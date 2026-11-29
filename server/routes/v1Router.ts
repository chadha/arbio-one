import { Router } from 'express';
import type { EvidenceAttachment, Incident, WorkOrderStatus } from '../../shared/types.js';
import {
  runContextIntelligenceAgent,
  runCustomerUnderstandingAgent,
  runOrganizationalLearningAgent,
  runPreventionIntelligenceAgent,
  runResolutionCoordinatorAgent,
  runVerificationAgent,
} from '../agents/agentPipeline.js';
import {
  assertPropertyAccess,
  attachAuthContext,
  clearIdempotencyCache,
  requireRoles,
  withIdempotency,
} from '../middleware/rbacAndIdempotency.js';
import { getProviderStatuses } from '../services/partners.js';
import { opsStore } from '../store.js';
import { LifecycleTransitionError } from '../workflow/lifecycleMachine.js';
import { conflictRouter } from '../conflict/conflictRouter.js';
import { playbookRouter } from '../playbook/playbookRouter.js';
import { evaluationRouter } from '../playbook/evaluationRouter.js';
import { ontologyRouter } from '../ontology/ontologyRouter.js';
import { trustGateRouter } from '../trustgate/trustgateRouter.js';
import { delightRouter } from '../delight/delightRouter.js';
import { guestJourneyRouter } from '../delight/guestJourneyRouter.js';
import { guestJourneyService } from '../delight/guestJourneyService.js';
import { unifiedInboxRouter } from '../inbox/unifiedInboxRouter.js';
import { unifiedInboxService } from '../inbox/unifiedInboxService.js';
import { liveDemoRouter } from '../liveDemo/liveDemoRouter.js';
import { liveDemoStore } from '../liveDemo/liveDemoStore.js';

export const v1Router = Router();

v1Router.use(attachAuthContext);
v1Router.use(conflictRouter);
v1Router.use('/arbio-one', playbookRouter);
v1Router.use('/evaluation', evaluationRouter);
v1Router.use('/ontology', ontologyRouter);
v1Router.use('/trustgate', trustGateRouter);
v1Router.use('/delight', delightRouter);
v1Router.use('/guest-journey', guestJourneyRouter);
v1Router.use('/inbox', unifiedInboxRouter);
v1Router.use('/live-demo', liveDemoRouter);

function sendLifecycleError(res: import('express').Response, err: unknown): void {
  if (err instanceof LifecycleTransitionError) {
    res.status(409).json({
      error: 'INVALID_STATE_TRANSITION',
      from: err.from,
      to: err.to,
      message: err.message,
    });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Unexpected workflow error.';
  res.status(400).json({ error: 'WORKFLOW_ERROR', message: msg });
}

// ============================================================================
// 1. HEALTH & OPENAPI & DEMO RESET
// ============================================================================

v1Router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'arbio-intelligence-api',
    version: '1.0.0',
    northStar: 'Open. Resolve. Learn. Prevent.',
    providers: getProviderStatuses(),
    counts: {
      buildings: opsStore.buildings.length,
      properties: opsStore.properties.length,
      teams: opsStore.teams.length,
      technicians: opsStore.technicians.length,
      incidents: opsStore.incidents.length,
      workOrders: opsStore.workOrders.length,
      knowledgeRecords: opsStore.knowledgeRecords.length,
      preventiveRecommendations: opsStore.preventiveRecommendations.length,
    },
    timestamp: new Date().toISOString(),
  });
});

v1Router.get('/openapi.json', (_req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Arbio Intelligence API',
      version: '1.0.0',
      description:
        'Closed-loop operational resolution platform: Open. Resolve. Learn. Prevent.',
    },
    paths: {
      '/api/v1/customer/messages': { post: { summary: 'Delegate a customer issue via text/voice' } },
      '/api/v1/incidents': { get: { summary: 'List incidents (paginated)' }, post: { summary: 'Create incident' } },
      '/api/v1/incidents/{id}': { get: { summary: 'Get incident detail' } },
      '/api/v1/incidents/{id}/timeline': { get: { summary: 'Get chronological lifecycle & audit timeline' } },
      '/api/v1/incidents/{id}/coordinate': { post: { summary: 'Coordinate dispatch or approve escalation' } },
      '/api/v1/incidents/{id}/verify': { post: { summary: 'Confirm or reject customer resolution' } },
      '/api/v1/incidents/{id}/reopen': { post: { summary: 'Reopen unresolved incident' } },
      '/api/v1/work-orders': { get: { summary: 'List work orders' }, post: { summary: 'Create work order' } },
      '/api/v1/work-orders/{id}': { patch: { summary: 'Technician accept/reject/progress/complete work order' } },
      '/api/v1/work-orders/{id}/evidence': { post: { summary: 'Attach completion evidence' } },
      '/api/v1/properties/{id}/knowledge': { get: { summary: 'Get property knowledge & provenance' } },
      '/api/v1/properties/{id}/incidents': { get: { summary: 'Get property incident history' } },
      '/api/v1/prevention/recommendations': { get: { summary: 'List preventive recommendations' } },
      '/api/v1/prevention/recommendations/{id}/approve': { post: { summary: 'Approve or reject preventive recommendation' } },
      '/api/v1/analytics/resolution': { get: { summary: 'North Star Verified Problem Resolution Rate & KPIs' } },
      '/api/v1/health': { get: { summary: 'Service health check' } },
      '/api/v1/demo/reset': { post: { summary: 'Reset synthetic Berlin demo data' } },
    },
  });
});

v1Router.post('/demo/reset', requireRoles('ops_agent', 'admin'), (_req, res) => {
  clearIdempotencyCache();
  opsStore.resetToSeed();
  unifiedInboxService.resetToSeed();
  liveDemoStore.resetToSeed();
  res.json({
    reset: true,
    analytics: opsStore.getResolutionAnalytics(),
    timestamp: new Date().toISOString(),
  });
});

// ============================================================================
// 2. CUSTOMER DELEGATION (Flagship Entry Point)
// POST /api/v1/customer/messages
// ============================================================================

v1Router.post('/customer/messages', withIdempotency, async (req, res) => {
  const startedAt = Date.now();
  try {
    const body = req.body as {
      message?: string;
      channel?: 'chat' | 'voice' | 'photo';
      reservationId?: string;
      propertyId?: string;
      guestName?: string;
      imageUrl?: string;
      imageDataUrl?: string;
      simulateInvalidAiOutput?: boolean;
      simulateKnowledgeUnavailable?: boolean;
      simulateNotificationFailure?: boolean;
      skipExternalAi?: boolean;
    };

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 2000) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'A non-empty customer message (1–2000 chars) is required.',
      });
      return;
    }

    // Resolve customer identity & active reservation strictly from authorized records
    let reservation = body.reservationId ? opsStore.getReservation(body.reservationId) : undefined;
    if (!reservation && body.guestName) {
      const targetName = body.guestName.trim().toLowerCase();
      reservation = opsStore.reservations.find(
        (r) => r.guestName.toLowerCase() === targetName
      );
    }
    if (!reservation && body.propertyId && !body.reservationId && !body.guestName) {
      reservation = opsStore.reservations.find((r) => r.propertyId === body.propertyId);
    }

    // Adversarial Case #1: Unknown customer / reservation not found
    if (!reservation) {
      res.status(404).json({
        error: 'UNKNOWN_CUSTOMER_OR_RESERVATION',
        message:
          'Unable to verify an active Arbio reservation for this customer. Escalated safely to guest identity verification without exposing property records.',
      });
      return;
    }

    const resolvedPropertyId = body.propertyId || reservation.propertyId;
    const property = opsStore.getProperty(resolvedPropertyId);
    if (!property) {
      res.status(404).json({
        error: 'PROPERTY_NOT_FOUND',
        message: `Property "${resolvedPropertyId}" was not found.`,
      });
      return;
    }

    // Adversarial Case #2: Unauthorized property access (customer trying to report/query another apartment)
    if (body.propertyId && property.id !== reservation.propertyId) {
      res.status(403).json({
        error: 'UNAUTHORIZED_PROPERTY_ACCESS',
        message: `Reservation "${reservation.id}" is not authorized to access property "${property.code}".`,
      });
      return;
    }
    const accessCheck = assertPropertyAccess(req.authContext, property.id, reservation.id);
    if (!accessCheck.allowed) {
      res.status(403).json({
        error: 'UNAUTHORIZED_PROPERTY_ACCESS',
        message: accessCheck.reason,
      });
      return;
    }

    const building = opsStore.getBuilding(property.buildingId);
    const incidentId = opsStore.nextIncidentId();
    const nowIso = new Date().toISOString();

    // State 1: Delegated
    const incident: Incident = {
      id: incidentId,
      title: 'Incoming Guest Request',
      propertyId: property.id,
      buildingId: property.buildingId,
      reservationId: reservation.id,
      status: 'intake',
      lifecycleState: 'Delegated',
      lifecycleHistory: [
        {
          from: null,
          to: 'Delegated',
          actor: `Guest (${reservation.guestName})`,
          reason: `Customer delegated issue via ${body.channel ?? 'chat'}.`,
          timestamp: nowIso,
        },
      ],
      severity: 'medium',
      createdAt: nowIso,
      updatedAt: nowIso,
      deflectedAutonomously: false,
      customerConfirmed: false,
      reopenCount: 0,
      messages: [
        {
          id: `msg-${Date.now()}-guest`,
          sender: 'guest',
          text: message,
          timestamp: nowIso,
          imageUrl: body.imageDataUrl || body.imageUrl,
          channel: body.channel ?? 'chat',
        },
      ],
      evidence: [],
    };
    opsStore.incidents.unshift(incident);
    opsStore.appendAuditEvent({
      incidentId,
      propertyId: property.id,
      action: 'incident_delegated',
      actor: reservation.guestName,
      actorRole: 'customer',
      fromState: null,
      toState: 'Delegated',
      detail: `Customer delegated problem at ${property.code}: "${message.slice(0, 120)}"`,
    });

    // Agent 1 -> State 2: Understood
    const understanding = runCustomerUnderstandingAgent({
      message,
      guestName: reservation.guestName,
      propertyName: property.name,
    });
    incident.severity = understanding.severity;
    opsStore.transitionIncidentState({
      incident,
      toState: 'Understood',
      actor: understanding.agent,
      actorRole: 'system',
      reason: `Understood ${understanding.category} issue (${understanding.urgency} urgency, ${understanding.severity} severity).`,
    });

    // Agent 2 -> State 3: Investigating
    const context = await runContextIntelligenceAgent({
      message,
      property,
      building,
      reservation,
      historicalIncidents: opsStore.historicalIncidents,
      tribalMemory: opsStore.tribalMemory,
      simulateKnowledgeUnavailable: body.simulateKnowledgeUnavailable,
      skipExternalCalls: body.skipExternalAi,
    });
    incident.evidence = context.evidence;
    opsStore.transitionIncidentState({
      incident,
      toState: 'Investigating',
      actor: context.agent,
      actorRole: 'system',
      reason: `Resolved ${property.code} (${building?.name ?? property.district}) with ${context.historicalIncidents.length} unit records and ${context.buildingHeatingHistoryCount} building heating incidents.`,
    });

    // Agent 3 -> State 4: Coordinating (or HumanEscalation)
    const coordination = await runResolutionCoordinatorAgent({
      message,
      understanding,
      context,
      teams: opsStore.teams,
      technicians: opsStore.technicians,
      imageUrl: body.imageUrl,
      imageDataUrl: body.imageDataUrl,
      skipExternalAi: body.skipExternalAi,
      simulateInvalidAiOutput: body.simulateInvalidAiOutput,
    });

    incident.diagnosis = coordination.diagnosis;
    incident.policy = coordination.policy;
    incident.title = `${coordination.diagnosis.detectedDevice} — ${coordination.diagnosis.detectedErrorCode}`;
    incident.severity = coordination.diagnosis.severity;

    const correlation = opsStore.correlateIncidentAcrossPortfolio(incident, property);
    if (correlation) {
      incident.portfolioCorrelation = correlation;
    }

    let workOrder = undefined;
    let notificationWarning: string | undefined;

    // Resilient notification delivery check (Adversarial Case #10)
    if (body.simulateNotificationFailure) {
      notificationWarning =
        'External notification channel returned transient error; queued for retry and logged in audit trail without losing incident or work order state.';
      opsStore.appendAuditEvent({
        incidentId,
        propertyId: property.id,
        action: 'notification_retry_queued',
        actor: 'NotificationDispatcher',
        actorRole: 'system',
        detail: notificationWarning,
      });
    }

    if (coordination.requiresHumanEscalation && understanding.containsSafetyHazard) {
      opsStore.transitionIncidentState({
        incident,
        toState: 'HumanEscalation',
        actor: coordination.agent,
        actorRole: 'system',
        reason: coordination.escalationReason ?? 'Mandatory safety escalation to Human Ops.',
      });
    } else {
      opsStore.transitionIncidentState({
        incident,
        toState: 'Coordinating',
        actor: coordination.agent,
        actorRole: 'system',
        reason: coordination.policy.rationale,
      });

      if (coordination.requiresWorkOrder) {
        workOrder = opsStore.createWorkOrderForIncident({
          incident,
          property,
          technician: coordination.recommendedTechnician,
          team: coordination.recommendedTeam,
          reason: coordination.policy.rationale,
        });

        if (coordination.requiresHumanEscalation) {
          opsStore.transitionIncidentState({
            incident,
            toState: 'HumanEscalation',
            actor: coordination.agent,
            actorRole: 'system',
            reason: `Work order ${workOrder.id} drafted; awaiting Ops approval (estimated €${coordination.policy.estimatedCostEur} > €${coordination.policy.autoApproveBudgetLimitEur} cap).`,
          });
        } else {
          opsStore.transitionIncidentState({
            incident,
            toState: 'InProgress',
            actor: coordination.agent,
            actorRole: 'system',
            reason: `Dispatched work order ${workOrder.id} to ${workOrder.assignedTechnicianName} (${workOrder.teamName}).`,
          });
        }
      } else {
        opsStore.transitionIncidentState({
          incident,
          toState: 'AwaitingVerification',
          actor: coordination.agent,
          actorRole: 'system',
          reason: 'Guided safe self-service instructions delivered; awaiting customer confirmation.',
        });
      }
    }

    const firstResponseSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    incident.firstResponseSeconds = firstResponseSec;

    const replyText = workOrder
      ? `${understanding.customerAcknowledgment}\n\nWork Order ${workOrder.id} has been created for ${property.name} and assigned to ${workOrder.assignedTechnicianName} (${workOrder.teamName}). We will verify your comfort before closing this case.`
      : coordination.diagnosis.guestReply || understanding.customerAcknowledgment;

    incident.messages.push({
      id: `msg-${Date.now() + 1}-ai`,
      sender: 'arbio_ai',
      text: replyText,
      timestamp: new Date().toISOString(),
      channel: 'chat',
      audioReady: true,
    });

    opsStore.persist();

    // Sync Guest-Problem-to-Fixed incident opening into Guest Journey & Unified Guest Response Engine (pauses delighters & upsells)
    guestJourneyService.syncFromOperationalIncident({
      type: 'opened',
      incidentId: incident.id,
      propertyId: property.id,
      reservationId: reservation.id,
      title: incident.title,
      severity: incident.severity,
    });
    unifiedInboxService.syncExternalBasicIssue({
      propertyId: property.id,
      incidentId: incident.id,
      title: incident.title,
      status: 'opened',
    });

    res.status(201).json({
      incident,
      workOrder,
      understanding,
      contextSummary: {
        propertyCode: property.code,
        buildingName: building?.name,
        knowledgeSourceStatus: context.knowledgeSourceStatus,
        missingHistoryFallbackUsed: context.missingHistoryFallbackUsed,
        buildingHeatingHistoryCount: context.buildingHeatingHistoryCount,
      },
      notificationWarning,
      timeline: opsStore.auditEvents.filter((e) => e.incidentId === incident.id),
    });
  } catch (err) {
    sendLifecycleError(res, err);
  }
});

// ============================================================================
// 3. INCIDENTS CRUD, TIMELINE, COORDINATION, VERIFICATION & REOPEN
// ============================================================================

v1Router.post('/incidents', withIdempotency, requireRoles('ops_agent', 'admin', 'customer'), (req, res) => {
  const { propertyId, reservationId, title, severity } = req.body as {
    propertyId?: string;
    reservationId?: string;
    title?: string;
    severity?: Incident['severity'];
  };

  if (!propertyId || !title?.trim()) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'propertyId and title are required.' });
    return;
  }

  const property = opsStore.getProperty(propertyId);
  if (!property) {
    res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
    return;
  }

  const access = assertPropertyAccess(req.authContext, property.id, reservationId);
  if (!access.allowed) {
    res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
    return;
  }

  const reservation =
    (reservationId ? opsStore.getReservation(reservationId) : undefined) ??
    opsStore.reservations.find((r) => r.propertyId === property.id) ??
    opsStore.reservations[0];

  const nowIso = new Date().toISOString();
  const incident: Incident = {
    id: opsStore.nextIncidentId(),
    title: title.trim().slice(0, 240),
    propertyId: property.id,
    buildingId: property.buildingId,
    reservationId: reservation.id,
    status: 'intake',
    lifecycleState: 'Delegated',
    lifecycleHistory: [
      {
        from: null,
        to: 'Delegated',
        actor: req.authContext?.actorName ?? 'Ops Agent',
        reason: 'Incident created via API.',
        timestamp: nowIso,
      },
    ],
    severity: severity && ['low', 'medium', 'high', 'critical'].includes(severity) ? severity : 'medium',
    createdAt: nowIso,
    updatedAt: nowIso,
    deflectedAutonomously: false,
    customerConfirmed: false,
    reopenCount: 0,
    firstResponseSeconds: 2,
    messages: [],
    evidence: [],
  };

  opsStore.incidents.unshift(incident);
  opsStore.appendAuditEvent({
    incidentId: incident.id,
    propertyId: property.id,
    action: 'incident_created',
    actor: req.authContext?.actorName ?? 'Ops Agent',
    actorRole: req.authContext?.role ?? 'ops_agent',
    fromState: null,
    toState: 'Delegated',
    detail: `Created incident "${incident.title}" for ${property.code}.`,
  });
  opsStore.persist();

  guestJourneyService.syncFromOperationalIncident({
    type: 'opened',
    incidentId: incident.id,
    propertyId: property.id,
    reservationId: reservation.id,
    title: incident.title,
    severity: incident.severity,
  });
  unifiedInboxService.syncExternalBasicIssue({
    propertyId: property.id,
    incidentId: incident.id,
    title: incident.title,
    status: 'opened',
  });

  res.status(201).json({ incident });
});

v1Router.get('/incidents', (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const stateFilter = typeof req.query.state === 'string' ? req.query.state : undefined;

  let list = opsStore.incidents;
  if (req.authContext?.role === 'customer' && req.authContext.customerPropertyId) {
    list = list.filter((i) => i.propertyId === req.authContext!.customerPropertyId);
  }
  if (stateFilter) {
    list = list.filter((i) => i.lifecycleState === stateFilter);
  }

  res.json({
    total: list.length,
    limit,
    offset,
    items: list.slice(offset, offset + limit),
  });
});

v1Router.get('/incidents/:id', (req, res) => {
  const incident = opsStore.getIncident(req.params.id);
  if (!incident) {
    res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
    return;
  }
  const access = assertPropertyAccess(req.authContext, incident.propertyId, incident.reservationId);
  if (!access.allowed) {
    res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
    return;
  }
  const workOrder = opsStore.getWorkOrderByIncident(incident.id);
  const property = opsStore.getProperty(incident.propertyId);
  const reservation = opsStore.getReservation(incident.reservationId);
  res.json({ incident, workOrder, property, reservation });
});

v1Router.get('/incidents/:id/timeline', (req, res) => {
  const incident = opsStore.getIncident(req.params.id);
  if (!incident) {
    res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
    return;
  }
  const access = assertPropertyAccess(req.authContext, incident.propertyId, incident.reservationId);
  if (!access.allowed) {
    res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
    return;
  }
  const auditEvents = opsStore.auditEvents
    .filter((e) => e.incidentId === incident.id)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  res.json({
    incidentId: incident.id,
    lifecycleState: incident.lifecycleState,
    lifecycleHistory: incident.lifecycleHistory ?? [],
    auditEvents,
  });
});

v1Router.post(
  '/incidents/:id/coordinate',
  requireRoles('ops_agent', 'admin'),
  (req, res) => {
    try {
      const incident = opsStore.getIncident(req.params.id);
      if (!incident) {
        res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
        return;
      }
      const property = opsStore.getProperty(incident.propertyId);
      if (!property) {
        res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
        return;
      }

      const { technicianId, reason } = req.body as { technicianId?: string; reason?: string };
      const chosenTech = technicianId
        ? opsStore.technicians.find((t) => t.id === technicianId)
        : undefined;

      // Advance deterministically if currently in Delegated/Understood/Investigating/HumanEscalation
      const curr = incident.lifecycleState ?? 'Delegated';
      if (curr === 'Delegated') {
        opsStore.transitionIncidentState({
          incident,
          toState: 'Understood',
          actor: req.authContext!.actorName,
          actorRole: req.authContext!.role,
          reason: 'Ops agent reviewed and understood incident.',
        });
      }
      if (incident.lifecycleState === 'Understood') {
        opsStore.transitionIncidentState({
          incident,
          toState: 'Investigating',
          actor: req.authContext!.actorName,
          actorRole: req.authContext!.role,
          reason: 'Ops agent retrieved property context.',
        });
      }
      if (incident.lifecycleState === 'Investigating') {
        opsStore.transitionIncidentState({
          incident,
          toState: 'Coordinating',
          actor: req.authContext!.actorName,
          actorRole: req.authContext!.role,
          reason: reason || 'Ops agent initiated technician coordination.',
        });
      }

      const workOrder = opsStore.createWorkOrderForIncident({
        incident,
        property,
        technician: chosenTech,
        reason: reason || 'Coordinated and approved by Operations.',
      });

      if (incident.lifecycleState === 'HumanEscalation' || incident.lifecycleState === 'Coordinating') {
        opsStore.transitionIncidentState({
          incident,
          toState: 'InProgress',
          actor: req.authContext!.actorName,
          actorRole: req.authContext!.role,
          reason: reason || `Approved and dispatched work order ${workOrder.id} to ${workOrder.assignedTechnicianName}.`,
        });
      }

      incident.messages.push({
        id: `msg-${Date.now()}-ops`,
        sender: 'ops_copilot',
        text: `Operations update: ${workOrder.assignedTechnicianName} (${workOrder.teamName}) has been confirmed on Work Order ${workOrder.id} for ${property.code}.`,
        timestamp: new Date().toISOString(),
        audioReady: true,
      });
      opsStore.persist();

      res.json({ incident, workOrder });
    } catch (err) {
      sendLifecycleError(res, err);
    }
  }
);

v1Router.post('/incidents/:id/verify', async (req, res) => {
  try {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
      return;
    }
    const access = assertPropertyAccess(req.authContext, incident.propertyId, incident.reservationId);
    if (!access.allowed) {
      res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
      return;
    }

    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
      return;
    }

    const { confirmed, feedback, skipExternalSync } = req.body as {
      confirmed?: boolean;
      feedback?: string;
      skipExternalSync?: boolean;
    };

    if (typeof confirmed !== 'boolean') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: '"confirmed" boolean field is required.',
      });
      return;
    }

    const workOrder = opsStore.getWorkOrderByIncident(incident.id);
    const verification = runVerificationAgent({
      incident,
      workOrder,
      confirmed,
      customerFeedback: feedback,
    });

    incident.messages.push({
      id: `msg-${Date.now()}-guest-ver`,
      sender: 'guest',
      text:
        feedback?.trim() ||
        (confirmed
          ? 'Yes, the heating is working properly now and the apartment is warm. Thank you!'
          : 'No, the problem is still not fixed. Please send someone back.'),
      timestamp: new Date().toISOString(),
      channel: 'chat',
    });

    if (!confirmed) {
      incident.customerConfirmed = false;
      incident.reopenCount = (incident.reopenCount ?? 0) + 1;

      opsStore.transitionIncidentState({
        incident,
        toState: 'InProgress',
        actor: verification.agent,
        actorRole: 'customer',
        reason: `Customer refused resolution and reopened incident (#${incident.reopenCount}): ${verification.rationale}`,
      });

      if (workOrder) {
        workOrder.status = 'in_progress';
        workOrder.technicianNotes.push(
          `REOPENED BY CUSTOMER: ${feedback || 'Issue persisted after repair.'}`
        );
        workOrder.updatedAt = new Date().toISOString();
      }

      incident.messages.push({
        id: `msg-${Date.now() + 1}-ai`,
        sender: 'arbio_ai',
        text: verification.customerReply,
        timestamp: new Date().toISOString(),
        audioReady: true,
      });
      opsStore.persist();

      res.json({
        verified: false,
        reopened: true,
        incident,
        workOrder,
        verification,
      });
      return;
    }

    if (!verification.canClose) {
      res.status(409).json({
        error: 'CLOSURE_CONDITIONS_UNMET',
        message: verification.rationale,
        incident,
        workOrder,
      });
      return;
    }

    // Customer confirmed AND completion evidence verified -> Execute Closed-Loop:
    // AwaitingVerification -> Resolved -> Learning -> PreventionAnalysis -> Closed
    incident.customerConfirmed = true;
    incident.deflectedAutonomously = !workOrder;
    incident.resolutionRecord = {
      id: `res-${Date.now()}`,
      incidentId: incident.id,
      workOrderId: workOrder?.id,
      summary: workOrder?.diagnosisNotes || incident.diagnosis?.summary || 'Verified resolution',
      actionsTaken: workOrder?.actionsTaken ?? incident.diagnosis?.selfFixSteps ?? [],
      partsUsed: workOrder?.partsUsed ?? [],
      costEur: workOrder?.actualCostEur ?? workOrder?.estimatedCostEur ?? 0,
      customerConfirmed: true,
      customerFeedback: feedback,
      verifiedAt: new Date().toISOString(),
    };

    const guardCtx = {
      customerConfirmed: true,
      hasCompletionEvidence: (workOrder?.evidence.length ?? 0) > 0,
      autonomousResolution: !workOrder,
      learningCompleted: false,
      preventionAnalyzed: false,
    };

    opsStore.transitionIncidentState({
      incident,
      toState: 'Resolved',
      actor: verification.agent,
      actorRole: 'customer',
      reason: feedback || 'Customer confirmed issue is completely resolved.',
      guardCtx,
    });

    // Step 11: Learning state via Agent 6
    opsStore.transitionIncidentState({
      incident,
      toState: 'Learning',
      actor: 'OrganizationalLearningAgent',
      actorRole: 'system',
      reason: 'Persisting verified diagnosis, repair actions, and provenance into organizational memory.',
    });

    const learning = await runOrganizationalLearningAgent({
      incident,
      property,
      workOrder,
      verificationNote: feedback || 'Customer verified problem resolved.',
      skipExternalSync,
    });
    opsStore.knowledgeRecords.unshift(learning.knowledgeRecord);
    incident.learningCompleted = true;
    incident.outcomeMappedToMemory = true;
    incident.outcomeMemorySyncedLive = learning.syncedExternal;
    guardCtx.learningCompleted = true;

    // Step 12: PreventionAnalysis state via Agent 7
    opsStore.transitionIncidentState({
      incident,
      toState: 'PreventionAnalysis',
      actor: 'PreventionIntelligenceAgent',
      actorRole: 'system',
      reason: 'Evaluating building-level and fleet-level recurrence patterns.',
    });

    const building = opsStore.getBuilding(property.buildingId);
    const prevention = runPreventionIntelligenceAgent({
      incident,
      property,
      building,
      allProperties: opsStore.properties,
      historicalIncidents: opsStore.historicalIncidents,
      liveIncidents: opsStore.incidents,
      existingRecommendations: opsStore.preventiveRecommendations,
    });

    if (prevention.patternDetected && prevention.recommendation) {
      const idx = opsStore.preventiveRecommendations.findIndex(
        (r) => r.id === prevention.recommendation!.id
      );
      if (idx >= 0) {
        opsStore.preventiveRecommendations[idx] = prevention.recommendation;
      } else {
        opsStore.preventiveRecommendations.unshift(prevention.recommendation);
      }
      opsStore.appendAuditEvent({
        incidentId: incident.id,
        propertyId: property.id,
        action: 'preventive_recommendation_generated',
        actor: prevention.agent,
        actorRole: 'system',
        detail: `${prevention.recommendation.title}: ${prevention.rationale}`,
      });
    }
    incident.preventionAnalyzed = true;
    guardCtx.preventionAnalyzed = true;

    // Step 13: Closed
    opsStore.transitionIncidentState({
      incident,
      toState: 'Closed',
      actor: 'WorkflowOrchestrator',
      actorRole: 'system',
      reason: 'Customer confirmation, completion evidence, organizational learning, and prevention analysis all satisfied.',
      guardCtx,
    });

    incident.messages.push({
      id: `msg-${Date.now() + 1}-ai`,
      sender: 'arbio_ai',
      text: verification.customerReply,
      timestamp: new Date().toISOString(),
      audioReady: true,
    });

    opsStore.persist();

    // Sync verified Guest-Problem-to-Fixed resolution into Guest Journey (feeds resolution time & proposes RecoveryGesture)
    const elapsedMinutes = Math.max(
      15,
      Math.round((Date.now() - new Date(incident.createdAt).getTime()) / 60000) || 42
    );
    guestJourneyService.syncFromOperationalIncident({
      type: 'resolved',
      incidentId: incident.id,
      propertyId: property.id,
      reservationId: incident.reservationId,
      resolutionMinutes: Math.min(elapsedMinutes, 42),
    });
    unifiedInboxService.syncExternalBasicIssue({
      propertyId: property.id,
      incidentId: incident.id,
      title: incident.title,
      status: 'resolved',
    });

    res.json({
      verified: true,
      incident,
      workOrder,
      learning,
      prevention,
      analytics: opsStore.getResolutionAnalytics(),
    });
  } catch (err) {
    sendLifecycleError(res, err);
  }
});

v1Router.post('/incidents/:id/reopen', (req, res) => {
  try {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
      return;
    }
    const access = assertPropertyAccess(req.authContext, incident.propertyId, incident.reservationId);
    if (!access.allowed) {
      res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Customer reported the issue is still unresolved.';

    incident.customerConfirmed = false;
    incident.reopenCount = (incident.reopenCount ?? 0) + 1;

    opsStore.transitionIncidentState({
      incident,
      toState: 'InProgress',
      actor: req.authContext?.actorName ?? 'Customer',
      actorRole: req.authContext?.role ?? 'customer',
      reason: `Reopened (#${incident.reopenCount}): ${reason}`,
    });

    const workOrder = opsStore.getWorkOrderByIncident(incident.id);
    if (workOrder) {
      workOrder.status = 'in_progress';
      workOrder.technicianNotes.push(`Reopened by customer: ${reason}`);
      workOrder.updatedAt = new Date().toISOString();
    }

    incident.messages.push({
      id: `msg-${Date.now()}-reopen`,
      sender: 'system',
      text: `Incident reopened by customer: ${reason}. Re-engaged field technician immediately.`,
      timestamp: new Date().toISOString(),
    });
    opsStore.persist();

    res.json({ incident, workOrder });
  } catch (err) {
    sendLifecycleError(res, err);
  }
});

// ============================================================================
// 4. WORK ORDERS & TECHNICIAN WORKSPACE ENDPOINTS
// ============================================================================

v1Router.get('/work-orders', requireRoles('technician', 'ops_agent', 'admin'), (req, res) => {
  const techId = typeof req.query.technicianId === 'string' ? req.query.technicianId : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const incidentId = typeof req.query.incidentId === 'string' ? req.query.incidentId : undefined;

  let items = opsStore.workOrders;
  if (techId) items = items.filter((w) => w.assignedTechnicianId === techId);
  if (status) items = items.filter((w) => w.status === status);
  if (incidentId) items = items.filter((w) => w.incidentId === incidentId);

  res.json({
    total: items.length,
    items,
  });
});

v1Router.post('/work-orders', withIdempotency, requireRoles('ops_agent', 'admin'), (req, res) => {
  const { incidentId, technicianId, reason } = req.body as {
    incidentId?: string;
    technicianId?: string;
    reason?: string;
  };
  if (!incidentId) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'incidentId is required.' });
    return;
  }
  const incident = opsStore.getIncident(incidentId);
  if (!incident) {
    res.status(404).json({ error: 'INCIDENT_NOT_FOUND', message: 'Incident not found.' });
    return;
  }
  const property = opsStore.getProperty(incident.propertyId);
  if (!property) {
    res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
    return;
  }
  const tech = technicianId
    ? opsStore.technicians.find((t) => t.id === technicianId)
    : undefined;

  const workOrder = opsStore.createWorkOrderForIncident({
    incident,
    property,
    technician: tech,
    reason: reason || 'Work order created via API.',
  });

  res.status(201).json({ workOrder, incident });
});

v1Router.patch(
  '/work-orders/:id',
  requireRoles('technician', 'ops_agent', 'admin'),
  (req, res) => {
    try {
      const wo = opsStore.getWorkOrder(req.params.id);
      if (!wo) {
        res.status(404).json({ error: 'WORK_ORDER_NOT_FOUND', message: 'Work order not found.' });
        return;
      }

      const body = req.body as {
        status?: WorkOrderStatus;
        diagnosisNotes?: string;
        note?: string;
        partsUsed?: string[];
        actionsTaken?: string[];
        checklistItemId?: string;
        checklistCompleted?: boolean;
        rejectionReason?: string;
        repairUnsuccessful?: boolean;
        actualCostEur?: number;
      };

      const incident = opsStore.getIncident(wo.incidentId);
      const nowIso = new Date().toISOString();

      // Update checklist toggle
      if (body.checklistItemId) {
        wo.diagnosticChecklist = wo.diagnosticChecklist.map((item) =>
          item.id === body.checklistItemId
            ? { ...item, completed: Boolean(body.checklistCompleted) }
            : item
        );
      }
      if (typeof body.diagnosisNotes === 'string') {
        wo.diagnosisNotes = body.diagnosisNotes.trim().slice(0, 2000);
        if (incident && wo.diagnosisNotes) {
          incident.diagnosisRecord = {
            id: `diag-${Date.now()}`,
            incidentId: incident.id,
            workOrderId: wo.id,
            author: wo.assignedTechnicianName,
            equipmentModel: wo.equipmentModel,
            faultCode: incident.diagnosis?.detectedErrorCode ?? 'FIELD_DIAGNOSIS',
            rootCause: wo.diagnosisNotes,
            confirmedOnSite: true,
            notes: wo.diagnosisNotes,
            recordedAt: nowIso,
          };
        }
      }
      if (typeof body.note === 'string' && body.note.trim()) {
        wo.technicianNotes.push(body.note.trim().slice(0, 1000));
      }
      if (Array.isArray(body.partsUsed)) {
        wo.partsUsed = body.partsUsed
          .map((p) => String(p).trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 20);
      }
      if (Array.isArray(body.actionsTaken)) {
        wo.actionsTaken = body.actionsTaken
          .map((a) => String(a).trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 20);
      }
      if (typeof body.actualCostEur === 'number' && body.actualCostEur >= 0) {
        wo.actualCostEur = body.actualCostEur;
      }

      // Adversarial Case #5: Technician rejects assignment -> auto-reassign to backup technician
      if (body.status === 'rejected') {
        const reason =
          body.rejectionReason?.trim() ||
          'Assigned technician unavailable; requesting backup specialist dispatch.';
        const { workOrder: reassigned, backupTechnician } =
          opsStore.reassignWorkOrderAfterRejection(wo, reason);
        if (incident) {
          incident.messages.push({
            id: `msg-${Date.now()}-reassign`,
            sender: 'system',
            text: `Technician reassignment: ${reassigned.id} re-routed to ${backupTechnician.name} (${backupTechnician.company}) because primary technician declined (${reason}).`,
            timestamp: nowIso,
          });
        }
        opsStore.persist();
        res.json({
          workOrder: reassigned,
          reassignedTo: backupTechnician,
          incident,
        });
        return;
      }

      // Adversarial Case #6: Unsuccessful repair attempt -> escalate to HumanEscalation / specialist
      if (body.repairUnsuccessful) {
        wo.status = 'in_progress';
        wo.updatedAt = nowIso;
        const note =
          body.note?.trim() ||
          'Initial repair unsuccessful; specialist part or escalation required.';
        wo.technicianNotes.push(`ESCALATED: ${note}`);

        if (incident && incident.lifecycleState === 'InProgress') {
          opsStore.transitionIncidentState({
            incident,
            toState: 'HumanEscalation',
            actor: wo.assignedTechnicianName,
            actorRole: 'technician',
            reason: `On-site repair unsuccessful: ${note}`,
          });
          incident.messages.push({
            id: `msg-${Date.now()}-esc`,
            sender: 'arbio_ai',
            text: `Update from your technician: the first repair attempt did not restore stable heat (${note}). Arbio Operations has immediately escalated your case to our senior HVAC specialist and will keep you updated.`,
            timestamp: nowIso,
            audioReady: true,
          });
        }
        opsStore.persist();
        res.json({ workOrder: wo, incident, escalated: true });
        return;
      }

      if (body.status === 'accepted') {
        wo.status = 'accepted';
        if (incident?.ticket) {
          incident.ticket.ackReceived = true;
          incident.ticket.updatedAt = nowIso;
        }
        if (incident && incident.lifecycleState === 'Coordinating') {
          opsStore.transitionIncidentState({
            incident,
            toState: 'InProgress',
            actor: wo.assignedTechnicianName,
            actorRole: 'technician',
            reason: `Technician ${wo.assignedTechnicianName} accepted work order ${wo.id}.`,
          });
        }
        opsStore.appendAuditEvent({
          incidentId: wo.incidentId,
          workOrderId: wo.id,
          propertyId: wo.propertyId,
          action: 'work_order_accepted',
          actor: wo.assignedTechnicianName,
          actorRole: 'technician',
          detail: `Accepted work order ${wo.id} for ${wo.propertyCode}.`,
        });
      } else if (body.status === 'in_progress') {
        wo.status = 'in_progress';
        if (incident && (incident.lifecycleState === 'Coordinating' || incident.lifecycleState === 'HumanEscalation')) {
          opsStore.transitionIncidentState({
            incident,
            toState: 'InProgress',
            actor: wo.assignedTechnicianName,
            actorRole: 'technician',
            reason: `Technician ${wo.assignedTechnicianName} arrived on-site and started work.`,
          });
        }
        opsStore.appendAuditEvent({
          incidentId: wo.incidentId,
          workOrderId: wo.id,
          propertyId: wo.propertyId,
          action: 'work_order_in_progress',
          actor: wo.assignedTechnicianName,
          actorRole: 'technician',
          detail: `On-site diagnosis & repair underway at ${wo.propertyCode}.`,
        });
      } else if (body.status === 'completed') {
        // Completion guard: must have diagnosis notes AND at least 1 piece of completion evidence
        if (wo.evidence.length === 0) {
          res.status(400).json({
            error: 'COMPLETION_EVIDENCE_REQUIRED',
            message:
              'Upload at least one completion evidence item (photo, temperature reading, or pressure gauge) before submitting work completion.',
          });
          return;
        }
        wo.status = 'completed';
        wo.completedAt = nowIso;
        if (incident?.ticket) {
          incident.ticket.status = 'completed';
          incident.ticket.updatedAt = nowIso;
        }

        if (incident) {
          if (incident.lifecycleState === 'Coordinating' || incident.lifecycleState === 'HumanEscalation') {
            opsStore.transitionIncidentState({
              incident,
              toState: 'InProgress',
              actor: wo.assignedTechnicianName,
              actorRole: 'technician',
              reason: 'Technician executed repair work.',
            });
          }
          if (incident.lifecycleState === 'InProgress') {
            opsStore.transitionIncidentState({
              incident,
              toState: 'AwaitingVerification',
              actor: wo.assignedTechnicianName,
              actorRole: 'technician',
              reason: `Technician completed work order ${wo.id} with ${wo.evidence.length} evidence attachment(s). Awaiting customer confirmation before closure.`,
            });
          }
          incident.messages.push({
            id: `msg-${Date.now()}-verify-req`,
            sender: 'arbio_ai',
            text: `Good news — ${wo.assignedTechnicianName} has completed the repair on ${wo.equipmentModel} (${wo.diagnosisNotes || 'heating restored and pressure verified'}). Could you please confirm that your apartment is warming up comfortably so we can close this case?`,
            timestamp: nowIso,
            audioReady: true,
          });
        }
      }

      wo.updatedAt = nowIso;
      opsStore.persist();
      res.json({ workOrder: wo, incident });
    } catch (err) {
      sendLifecycleError(res, err);
    }
  }
);

v1Router.post(
  '/work-orders/:id/evidence',
  requireRoles('technician', 'ops_agent', 'admin'),
  (req, res) => {
    try {
      const { kind, label, valueOrUrl, uploadedBy } = req.body as {
        kind?: EvidenceAttachment['kind'];
        label?: string;
        valueOrUrl?: string;
        uploadedBy?: string;
      };

      if (!label?.trim() || !valueOrUrl?.trim()) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'label and valueOrUrl are required for completion evidence.',
        });
        return;
      }

      const validKinds: EvidenceAttachment['kind'][] = [
        'photo',
        'thermal_reading',
        'pressure_gauge',
        'note',
        'invoice',
      ];
      const normalizedKind: EvidenceAttachment['kind'] =
        kind && validKinds.includes(kind) ? kind : 'photo';

      const wo = opsStore.getWorkOrder(req.params.id);
      if (!wo) {
        res.status(404).json({ error: 'WORK_ORDER_NOT_FOUND', message: 'Work order not found.' });
        return;
      }

      const attachment = opsStore.addWorkOrderEvidence(wo.id, {
        kind: normalizedKind,
        label,
        valueOrUrl,
        uploadedBy: uploadedBy || wo.assignedTechnicianName,
      });

      res.status(201).json({ evidence: attachment, workOrder: wo });
    } catch (err) {
      sendLifecycleError(res, err);
    }
  }
);

// ============================================================================
// 5. PROPERTY KNOWLEDGE, PROPERTY INCIDENTS, PREVENTION & ANALYTICS
// ============================================================================

v1Router.get('/properties/:id/knowledge', (req, res) => {
  const property = opsStore.getProperty(req.params.id);
  if (!property) {
    res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
    return;
  }
  const access = assertPropertyAccess(req.authContext, property.id);
  if (!access.allowed) {
    res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
    return;
  }

  const building = opsStore.getBuilding(property.buildingId);
  const knowledge = opsStore.knowledgeRecords.filter(
    (k) => k.propertyId === property.id || (property.buildingId && k.buildingId === property.buildingId)
  );
  res.json({
    property,
    building,
    equipment: property.assets,
    knowledgeRecords: knowledge,
  });
});

v1Router.get('/properties/:id/incidents', (req, res) => {
  const property = opsStore.getProperty(req.params.id);
  if (!property) {
    res.status(404).json({ error: 'PROPERTY_NOT_FOUND', message: 'Property not found.' });
    return;
  }
  const access = assertPropertyAccess(req.authContext, property.id);
  if (!access.allowed) {
    res.status(403).json({ error: 'UNAUTHORIZED_PROPERTY_ACCESS', message: access.reason });
    return;
  }

  res.json({
    propertyId: property.id,
    propertyCode: property.code,
    activeAndClosedIncidents: opsStore.incidents.filter((i) => i.propertyId === property.id),
    historicalIncidents: opsStore.historicalIncidents.filter((h) => h.propertyId === property.id),
  });
});

v1Router.get('/prevention/recommendations', requireRoles('ops_agent', 'admin', 'owner'), (_req, res) => {
  res.json({
    total: opsStore.preventiveRecommendations.length,
    items: opsStore.preventiveRecommendations,
    buildings: opsStore.buildings,
  });
});

v1Router.post(
  '/prevention/recommendations/:id/approve',
  requireRoles('ops_agent', 'admin'),
  (req, res) => {
    const rec = opsStore.preventiveRecommendations.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({
        error: 'RECOMMENDATION_NOT_FOUND',
        message: 'Preventive recommendation not found.',
      });
      return;
    }

    const decision = req.body?.decision === 'reject' ? 'rejected' : 'approved';
    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim()
        : decision === 'approved'
          ? 'Approved preventive inspection campaign by Human Operations.'
          : 'Deferred preventive campaign by Human Operations.';

    rec.status = decision;
    rec.approvedBy = req.authContext?.actorName ?? 'Human Ops Manager';
    rec.decisionNote = note;
    rec.updatedAt = new Date().toISOString();

    if (decision === 'approved' && !rec.generatedWorkOrderId) {
      rec.generatedWorkOrderId = opsStore.nextWorkOrderId();
    }

    opsStore.appendAuditEvent({
      incidentId: rec.evidenceIncidentIds[0] ?? rec.id,
      workOrderId: rec.generatedWorkOrderId,
      action: `preventive_recommendation_${decision}`,
      actor: rec.approvedBy,
      actorRole: req.authContext?.role ?? 'ops_agent',
      detail: `${rec.title} ${decision} (${note}).`,
    });
    opsStore.persist();

    res.json({
      recommendation: rec,
      analytics: opsStore.getResolutionAnalytics(),
    });
  }
);

v1Router.get('/analytics/resolution', (_req, res) => {
  res.json(opsStore.getResolutionAnalytics());
});
