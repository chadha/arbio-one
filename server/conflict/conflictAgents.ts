import { GoogleGenAI, Type } from '@google/genai';
import type {
  AvailabilityIncident,
  CleaningProvider,
  CleaningTask,
  ConflictApartment,
  ConflictBooking,
  ConflictCustomer,
  ConflictEvidence,
  ConflictPolicy,
  ConflictTicket,
  CustomerNotification,
  EntityRelationshipEdge,
  ExecutionActionReceipt,
  FinancialImpactReport,
  LearningRecord,
  ProposedResolutionAction,
  ResolutionProposal,
  RootCauseReport,
  StructuredComplaintIntake,
} from '../../shared/conflictTypes.ts';
import { memoryService } from '../../services/MemoryService.ts';
import { opsStore } from '../store.ts';
import type { ConflictBusinessDataset } from './conflictSeed.ts';

function isAccessOrLockoutMessage(text: string): boolean {
  return /\b(locked out|lost (my )?key|keybox|lockbox|smart lock|pin code|access code|can'?t get in|locksmith)\b/i.test(
    text
  );
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  return new GoogleGenAI({ apiKey: key });
}

function getFastModel(): string {
  return process.env.GEMINI_FAST_MODEL?.trim() || 'gemini-2.5-flash';
}

function getReasoningModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

// ============================================================================
// AGENT 1: INTAKE AGENT
// ============================================================================

export async function runIntakeAgent(params: {
  complaint: string;
  customer: ConflictCustomer;
  apartmentCodeOrId?: string;
  bookingId?: string;
  skipExternalAi?: boolean;
}): Promise<StructuredComplaintIntake> {
  const text = params.complaint.trim();
  const lower = text.toLowerCase();

  // Deterministic entity extraction
  const bookingMatch = text.match(/\bBK-\d{4}-\d{4}\b/i)?.[0]?.toUpperCase() || params.bookingId;
  const aptMatch =
    text.match(/apartment\s*(\d{3})/i)?.[0] ||
    text.match(/BER-APT-\d{3}/i)?.[0] ||
    params.apartmentCodeOrId;
  const daysMatch =
    lower.includes('four days') || lower.includes('4 days')
      ? 4
      : lower.includes('three days') || lower.includes('3 days')
        ? 3
        : lower.includes('two days') || lower.includes('2 days')
          ? 2
          : undefined;

  const isGuestLockout = isAccessOrLockoutMessage(text);

  const isRevenueLoss =
    !isGuestLockout &&
    (lower.includes('lost revenue') ||
      lower.includes('unavailable') ||
      lower.includes('cleaning') ||
      params.customer.type === 'owner');

  const isGuestCleanliness =
    !isGuestLockout &&
    params.customer.type === 'guest' &&
    (lower.includes('clean') || lower.includes('wait') || lower.includes('check'));

  const category: StructuredComplaintIntake['category'] = isGuestLockout
    ? 'guest_access_lockout'
    : isRevenueLoss
      ? 'operational_failure_revenue_loss'
      : isGuestCleanliness
        ? 'guest_service_dispute'
        : lower.includes('invoice') || lower.includes('payout') || lower.includes('bill')
          ? 'billing_discrepancy'
          : 'general_inquiry';

  const priority: StructuredComplaintIntake['priority'] = isGuestLockout
    ? 'high'
    : isRevenueLoss && (daysMatch ?? 0) >= 3
      ? 'high'
      : lower.includes('urgent') || lower.includes('lost revenue')
        ? 'high'
        : 'medium';

  const clarifyingQuestions: string[] = [];
  if (isGuestLockout) {
    clarifyingQuestions.push(
      'Could you confirm your apartment code and whether the smart keypad is flashing or unresponsive so Operations can verify your booking and assist immediately?'
    );
  } else if (!aptMatch && !bookingMatch && params.customer.type === 'owner') {
    clarifyingQuestions.push(
      'Could you confirm which apartment or booking reference was affected so we can pull the exact PMS calendar logs?'
    );
  } else if (isRevenueLoss) {
    clarifyingQuestions.push(
      'Would you prefer any approved owner credit to be applied to your next monthly payout statement or issued as a standalone SEPA transfer?'
    );
  } else if (isGuestCleanliness) {
    clarifyingQuestions.push(
      'Did you incur any out-of-pocket expenses (such as café or luggage storage receipts) while waiting for turnover completion?'
    );
  }

  let customerAcknowledgment = isGuestLockout
    ? `I see you are locked outside, ${params.customer.name}. We have opened an urgent access case and are verifying your booking and smart-lock telemetry so we can restore entry or dispatch on-call support.`
    : params.customer.type === 'owner'
      ? `Thank you for raising this, ${params.customer.name}. We have opened a formal resolution case and immediately started pulling your apartment's booking, calendar availability, and cleaning provider logs so you receive a verified timeline and resolution proposal.`
      : `Thank you for letting us know, ${params.customer.name}. We have opened a formal resolution case to review your check-in and turnover logs and prepare an evidence-backed resolution.`;

  let modelUsed = 'deterministic-intake-v1';

  // Optional Gemini enhancement strictly for nuanced wording & intent refinement, validated deterministically
  const ai = params.skipExternalAi ? null : getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: getFastModel(),
        contents: `You are Arbio's Conflict Intake Agent (inspired by PayPal Resolution Center).
Customer Role: ${params.customer.type} (${params.customer.name})
Complaint: "${text}"
Return concise JSON summarizing the intent and a calm, accountable 2-sentence acknowledgment without inventing facts or promising unauthorized payouts.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intentSummary: { type: Type.STRING },
              customerAcknowledgment: { type: Type.STRING },
            },
            required: ['intentSummary', 'customerAcknowledgment'],
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}') as {
        intentSummary?: string;
        customerAcknowledgment?: string;
      };
      if (
        typeof parsed.customerAcknowledgment === 'string' &&
        parsed.customerAcknowledgment.trim().length > 20
      ) {
        customerAcknowledgment = parsed.customerAcknowledgment.trim();
        modelUsed = getFastModel();
      }
    } catch {
      // Deterministic fallback already populated
    }
  }

  return {
    agent: 'IntakeAgent',
    intent: isGuestLockout
      ? 'Guest locked outside apartment requesting identity-verified access recovery'
      : isRevenueLoss
        ? 'Operational failure causing calendar unavailability and owner revenue loss'
        : isGuestCleanliness
          ? 'Guest check-in delay due to turnover cleaning failure'
          : 'Customer operational conflict inquiry',
    category,
    priority,
    extractedEntities: {
      customerRole: params.customer.type,
      apartmentMention: aptMatch,
      bookingRef: bookingMatch,
      affectedDaysMentioned: daysMatch,
      issueType: isGuestLockout
        ? 'Lost key / apartment lockout access request'
        : isRevenueLoss
          ? 'Missed cleaning turnover & 4-day unavailability'
          : 'Cleaning quality / turnaround delay',
    },
    clarifyingQuestions,
    needsMoreCustomerInfo: false,
    customerAcknowledgment,
    modelUsed,
  };
}

// ============================================================================
// AGENT 2: ENTITY RESOLUTION AGENT
// ============================================================================

export function runEntityResolutionAgent(params: {
  ticketId: string;
  customer: ConflictCustomer;
  intake: StructuredComplaintIntake;
  dataset: ConflictBusinessDataset;
  explicitApartmentId?: string;
  explicitBookingId?: string;
}): {
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  incident?: AvailabilityIncident;
  cleaningTask?: CleaningTask;
  provider?: CleaningProvider;
  entityGraph: EntityRelationshipEdge[];
} {
  const { dataset, customer, intake } = params;

  // Resolve apartment strictly within authorized customer scope when owner
  let apartment = params.explicitApartmentId
    ? dataset.apartments.find((a) => a.id === params.explicitApartmentId)
    : undefined;

  if (!apartment && intake.extractedEntities.apartmentMention) {
    const mention = intake.extractedEntities.apartmentMention.toLowerCase();
    apartment = dataset.apartments.find(
      (a) =>
        a.name.toLowerCase().includes(mention) ||
        a.code.toLowerCase().includes(mention) ||
        mention.includes(a.code.toLowerCase())
    );
  }

  let booking = params.explicitBookingId
    ? dataset.bookings.find((b) => b.id === params.explicitBookingId)
    : intake.extractedEntities.bookingRef
      ? dataset.bookings.find((b) => b.id === intake.extractedEntities.bookingRef)
      : undefined;

  if (!apartment && booking) {
    apartment = dataset.apartments.find((a) => a.id === booking!.apartmentId);
  }
  if (!apartment && customer.type === 'owner') {
    apartment = dataset.apartments.find((a) => a.ownerId === customer.id);
  }
  if (!apartment && customer.type === 'guest') {
    const guestBooking = dataset.bookings.find(
      (b) => b.guestName.toLowerCase() === customer.name.toLowerCase()
    );
    if (guestBooking) {
      booking = booking ?? guestBooking;
      apartment = dataset.apartments.find((a) => a.id === guestBooking.apartmentId);
    }
  }

  if (!booking && apartment) {
    booking = dataset.bookings.find((b) => b.apartmentId === apartment!.id);
  }

  const incident =
    (booking ? dataset.incidents.find((i) => i.bookingId === booking!.id) : undefined) ??
    (apartment ? dataset.incidents.find((i) => i.apartmentId === apartment!.id) : undefined);

  const cleaningTask =
    (incident?.cleaningTaskId
      ? dataset.cleaningTasks.find((c) => c.id === incident.cleaningTaskId)
      : undefined) ??
    (booking ? dataset.cleaningTasks.find((c) => c.bookingId === booking!.id) : undefined) ??
    (apartment ? dataset.cleaningTasks.find((c) => c.apartmentId === apartment!.id) : undefined);

  const provider = cleaningTask
    ? dataset.providers.find((p) => p.id === cleaningTask.providerId)
    : incident?.providerId
      ? dataset.providers.find((p) => p.id === incident.providerId)
      : undefined;

  const owner = apartment
    ? dataset.customers.find((c) => c.id === apartment!.ownerId) ?? customer
    : customer;

  const entityGraph: EntityRelationshipEdge[] = [];

  if (apartment) {
    entityGraph.push({
      fromType: 'Owner',
      fromId: owner.id,
      fromLabel: owner.name,
      relation: 'OWNS',
      toType: 'Apartment',
      toId: apartment.id,
      toLabel: apartment.name,
    });
  }
  if (apartment && booking) {
    entityGraph.push({
      fromType: 'Apartment',
      fromId: apartment.id,
      fromLabel: apartment.name,
      relation: 'HAS',
      toType: 'Booking',
      toId: booking.id,
      toLabel: `${booking.id} (${booking.checkIn} → ${booking.checkOut})`,
    });
  }
  if (apartment && incident) {
    entityGraph.push({
      fromType: 'Apartment',
      fromId: apartment.id,
      fromLabel: apartment.name,
      relation: 'HAS',
      toType: 'Incident',
      toId: incident.id,
      toLabel: incident.title,
    });
  }
  if (incident && booking) {
    entityGraph.push({
      fromType: 'Incident',
      fromId: incident.id,
      fromLabel: incident.id,
      relation: 'AFFECTS',
      toType: 'Booking',
      toId: booking.id,
      toLabel: booking.id,
    });
  }
  if (incident && cleaningTask) {
    entityGraph.push({
      fromType: 'Incident',
      fromId: incident.id,
      fromLabel: incident.id,
      relation: 'RELATED_TO',
      toType: 'CleaningTask',
      toId: cleaningTask.id,
      toLabel: `${cleaningTask.id} (${cleaningTask.status})`,
    });
  }
  if (cleaningTask && provider) {
    entityGraph.push({
      fromType: 'CleaningTask',
      fromId: cleaningTask.id,
      fromLabel: cleaningTask.id,
      relation: 'ASSIGNED_TO',
      toType: 'Provider',
      toId: provider.id,
      toLabel: provider.name,
    });
  }
  if (incident) {
    entityGraph.push({
      fromType: 'Ticket',
      fromId: params.ticketId,
      fromLabel: params.ticketId,
      relation: 'REFERENCES',
      toType: 'Incident',
      toId: incident.id,
      toLabel: incident.id,
    });
  }

  return { apartment, booking, incident, cleaningTask, provider, entityGraph };
}

// ============================================================================
// AGENT 3: EVIDENCE RETRIEVAL AGENT
// ============================================================================

export async function runEvidenceRetrievalAgent(params: {
  ticketId: string;
  customer: ConflictCustomer;
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  incident?: AvailabilityIncident;
  cleaningTask?: CleaningTask;
  provider?: CleaningProvider;
  dataset: ConflictBusinessDataset;
  skipExternalKnowledge?: boolean;
}): Promise<ConflictEvidence[]> {
  const items: ConflictEvidence[] = [];
  const { ticketId, customer, apartment, booking, incident, cleaningTask, provider, dataset } =
    params;

  if (booking) {
    items.push({
      id: `EV-${ticketId}-BK`,
      ticketId,
      sourceSystem: 'PMS Bookings Ledger',
      sourceRef: `PMS:BOOKING:${booking.id}`,
      title: `Booking Record ${booking.id} (${booking.status.replace(/_/g, ' ')})`,
      excerpt: `${booking.nights} nights (${booking.checkIn} to ${booking.checkOut}) at €${booking.nightlyRateEur}/night = €${booking.totalRevenueEur} gross booking revenue via ${booking.channel}. Guest: ${booking.guestName}.`,
      timestamp: `${booking.checkIn}T08:00:00Z`,
      epistemicStatus: 'confirmed_record',
      syntheticDemoData: true,
    });
  }

  if (apartment && incident) {
    items.push({
      id: `EV-${ticketId}-AVAIL`,
      ticketId,
      sourceSystem: 'Availability Calendar',
      sourceRef: `CAL:${apartment.code}:${incident.affectedDates[0] ?? '2026-11-18'}`,
      title: `Calendar Availability Block — ${apartment.name}`,
      excerpt: `Status "${apartment.availabilityStatus}". Blocked dates: ${incident.affectedDates.join(', ')} (${incident.affectedNights} nights). Trigger: ${incident.summary}`,
      timestamp: incident.occurredAt,
      epistemicStatus: 'confirmed_record',
      syntheticDemoData: true,
    });
  }

  if (cleaningTask) {
    items.push({
      id: `EV-${ticketId}-CLN`,
      ticketId,
      sourceSystem: 'Field Operations Dispatch',
      sourceRef: `OPS:TASK:${cleaningTask.id}`,
      title: `Cleaning Task ${cleaningTask.id} — ${cleaningTask.status.toUpperCase()}`,
      excerpt: `Scheduled ${cleaningTask.scheduledAt}. ${cleaningTask.notes}`,
      timestamp: cleaningTask.scheduledAt,
      epistemicStatus: 'confirmed_record',
      syntheticDemoData: true,
    });
  }

  if (provider) {
    const relatedIncidents = dataset.incidents.filter((i) => i.providerId === provider.id);
    items.push({
      id: `EV-${ticketId}-VEND`,
      ticketId,
      sourceSystem: 'Vendor SLA Registry',
      sourceRef: `VEND:${provider.contractId}`,
      title: `Provider Assignment & 30-Day History — ${provider.name}`,
      excerpt: `Contract ${provider.contractId} (SLA window: ${provider.slaWindowHours}h, reliability: ${provider.reliabilityScorePct}%). ${relatedIncidents.length} cleaning failure/delay incidents logged in last 30 days: ${relatedIncidents.map((i) => `${i.id} (${i.occurredAt.slice(0, 10)})`).join(', ')}.`,
      timestamp: new Date().toISOString(),
      epistemicStatus: 'historical_pattern',
      syntheticDemoData: true,
    });
  }

  if (customer.ownerAgreementId) {
    items.push({
      id: `EV-${ticketId}-AGR`,
      ticketId,
      sourceSystem: 'Owner Agreement Vault',
      sourceRef: `CONTRACT:${customer.ownerAgreementId}:§7.3`,
      title: `Owner Agreement ${customer.ownerAgreementId} — Availability Protection`,
      excerpt: `Owner ${customer.name} receives ${customer.ownerRevenueSharePct ?? 80}% net share of booking revenue. Clause §7.3 covers owner compensation review when Arbio-managed turnover failure causes verified calendar unavailability.`,
      timestamp: '2025-03-01T09:00:00Z',
      epistemicStatus: 'policy_rule',
      syntheticDemoData: true,
    });
  }

  for (const pol of dataset.policies) {
    items.push({
      id: `EV-${ticketId}-${pol.code}`,
      ticketId,
      sourceSystem: 'Operational Policy Engine',
      sourceRef: `POLICY:${pol.code}`,
      title: `${pol.code} — ${pol.title}`,
      excerpt: pol.ruleSummary,
      timestamp: '2026-01-01T00:00:00Z',
      epistemicStatus: 'policy_rule',
      syntheticDemoData: true,
    });
  }

  // Optional Cognee Cloud organizational memory lookup (non-blocking)
  if (!params.skipExternalKnowledge && opsStore.properties[0]) {
    try {
      const memResult = await memoryService.fetchOrganizationalPlaybook({
        query: `${apartment?.name ?? 'Berlin Apartment'} cleaning turnover failure`,
        property: opsStore.properties[0],
        localPlaybooks: opsStore.tribalMemory,
      });
      if (memResult.cogneeLiveHits > 0 && memResult.evidence[0]) {
        items.push({
          id: `EV-${ticketId}-COGNEE`,
          ticketId,
          sourceSystem: 'Cognee Organizational Memory',
          sourceRef: `COGNEE:${memResult.datasetName}`,
          title: memResult.evidence[0].title,
          excerpt: memResult.evidence[0].snippet,
          timestamp: new Date().toISOString(),
          epistemicStatus: 'historical_pattern',
          syntheticDemoData: true,
        });
      }
    } catch {
      // Never block resolution if external memory is offline
    }
  }

  return items;
}

// ============================================================================
// AGENT 4: ROOT-CAUSE AGENT
// ============================================================================

export async function runRootCauseAgent(params: {
  ticketId: string;
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  incident?: AvailabilityIncident;
  cleaningTask?: CleaningTask;
  provider?: CleaningProvider;
  evidence: ConflictEvidence[];
  dataset: ConflictBusinessDataset;
  skipExternalAi?: boolean;
}): Promise<RootCauseReport> {
  const { apartment, booking, incident, cleaningTask, provider, dataset } = params;
  const providerIncidents = provider
    ? dataset.incidents.filter((i) => i.providerId === provider.id)
    : [];
  const isRecurring = providerIncidents.length >= 2;

  const confirmedFacts: Array<{ statement: string; evidenceRef: string }> = [];
  if (cleaningTask) {
    confirmedFacts.push({
      statement: `Scheduled turnover cleaning task ${cleaningTask.id} (${cleaningTask.scheduledAt.slice(0, 16).replace('T', ' ')} UTC) recorded status "${cleaningTask.status}".`,
      evidenceRef: `OPS:TASK:${cleaningTask.id}`,
    });
  }
  if (booking) {
    confirmedFacts.push({
      statement: `Booking ${booking.id} (${booking.checkIn} to ${booking.checkOut}, ${booking.nights} nights at €${booking.nightlyRateEur}/night) was impacted (${booking.status.replace(/_/g, ' ')}).`,
      evidenceRef: `PMS:BOOKING:${booking.id}`,
    });
  }
  if (incident && apartment) {
    confirmedFacts.push({
      statement: `${apartment.name} availability calendar remained blocked for ${incident.affectedNights} nights (${incident.affectedDates.join(', ')}).`,
      evidenceRef: `CAL:${apartment.code}:${incident.affectedDates[0] ?? '2026-11-18'}`,
    });
  }
  if (provider) {
    confirmedFacts.push({
      statement: `${provider.name} (${provider.contractId}) is linked to ${providerIncidents.length} delayed/missed cleaning incidents within the past 30 days.`,
      evidenceRef: `VEND:${provider.contractId}`,
    });
  }

  const hypothesesAndGaps: Array<{ statement: string; verificationNeeded: string }> = [
    {
      statement:
        'Unconfirmed whether provider dispatcher notified Arbio Operations before the 11:00 UTC check-in cutoff or failed to escalate silently.',
      verificationNeeded:
        'Audit vendor WhatsApp/dispatch webhook timestamps during vendor SLA review.',
    },
    {
      statement:
        'PMS auto-block remained active across all 4 nights rather than lifting after 24 hours; possible gap in automated re-inspection alert routing.',
      verificationNeeded:
        'Verify Operations shift handover log for Nov 18–19 to confirm why backup crew was not dispatched on Day 1.',
    },
  ];

  return {
    agent: 'RootCauseAgent',
    whatHappened:
      incident?.summary ||
      'Scheduled turnover cleaning was not completed, leaving the apartment unready and blocking booking availability.',
    whenItHappened: incident?.occurredAt || cleaningTask?.scheduledAt || new Date().toISOString(),
    failedProcess: 'Turnover Cleaning Execution & Missed-Task Escalation Watchdog',
    responsibleEntity: provider?.name || 'Assigned Cleaning Provider',
    responsibleEntityId: provider?.id || 'unknown-provider',
    isRecurringPattern: isRecurring,
    priorRelatedCount30d: providerIncidents.length,
    confidencePct: confirmedFacts.length >= 3 ? 93 : 74,
    confirmedFacts,
    hypothesesAndGaps,
    modelUsed: 'deterministic-root-cause-v1',
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 5: BUSINESS IMPACT AGENT (Strictly Deterministic Math)
// ============================================================================

export function runBusinessImpactAgent(params: {
  customer: ConflictCustomer;
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  incident?: AvailabilityIncident;
}): FinancialImpactReport {
  const affectedDates = params.incident?.affectedDates ?? [
    '2026-11-18',
    '2026-11-19',
    '2026-11-20',
    '2026-11-21',
  ];
  const affectedNights = params.incident?.affectedNights ?? params.booking?.nights ?? affectedDates.length;
  const nightlyRate = params.booking?.nightlyRateEur ?? params.apartment?.nightlyRateEur ?? 215;
  const grossBookingRevenueEur = affectedNights * nightlyRate;
  const ownerSharePct = params.customer.type === 'owner' ? params.customer.ownerRevenueSharePct ?? 80 : 100;
  const estimatedLostRevenueEur =
    params.customer.type === 'owner'
      ? Math.round((grossBookingRevenueEur * ownerSharePct) / 100)
      : Math.round(nightlyRate * 0.35);

  const hasFullData = Boolean(params.apartment && params.booking && params.incident);

  return {
    agent: 'BusinessImpactAgent',
    affectedDates,
    affectedNights,
    applicableNightlyRateEur: nightlyRate,
    grossBookingRevenueEur,
    ownerSharePct,
    estimatedLostRevenueEur,
    calculationFormula:
      params.customer.type === 'owner'
        ? `${affectedNights} affected nights × €${nightlyRate}/night = €${grossBookingRevenueEur} gross booking revenue × ${ownerSharePct}% owner share (AGR §7.3) = €${estimatedLostRevenueEur} estimated net owner impact`
        : `Guest service inconvenience credit guideline: 35% of 1 night (€${nightlyRate}) = €${estimatedLostRevenueEur}`,
    methodologyNotes:
      'Derived deterministically from PMS Booking Ledger nightly rate, confirmed calendar block dates, and Owner Agreement revenue share terms. Excludes speculative future bookings.',
    confidencePct: hasFullData ? 95 : 70,
    dataCompletenessPct: hasFullData ? 100 : 65,
    isApprovedCompensation: false,
    disclaimer:
      'Estimated business impact only — NOT an approved compensation payout. Financial credit requires explicit Operations Manager authorization under POL-FIN-01.',
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 6: RESOLUTION AGENT (Policy-Gated, Outside LLM Prompt)
// ============================================================================

export function runResolutionAgent(params: {
  ticketId: string;
  customer: ConflictCustomer;
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  provider?: CleaningProvider;
  rootCause: RootCauseReport;
  impact: FinancialImpactReport;
  evidence: ConflictEvidence[];
  policies: ConflictPolicy[];
}): ResolutionProposal {
  const finPolicy = params.policies.find((p) => p.code === 'POL-FIN-01');
  const autoApproveCap = finPolicy?.autoApproveCapEur ?? 150;
  const recommendedCompensationEur = params.impact.estimatedLostRevenueEur;
  const requiresManagerApproval = recommendedCompensationEur > autoApproveCap || params.customer.type === 'owner';

  const actions: ProposedResolutionAction[] = [
    {
      id: `ACT-${params.ticketId}-NOTICE`,
      type: 'customer_explanation_notice',
      title: 'Send Verified Timeline & Formal Apology to Customer',
      description: `Deliver transparent explanation citing booking ${params.booking?.id ?? 'N/A'} and missed turnover task, confirming corrective actions taken.`,
      requiresManagerApproval: false,
      policyCode: 'POL-OWN-07',
      executionMode: 'internal_ops_record',
      status: 'proposed',
    },
    {
      id: `ACT-${params.ticketId}-COMP`,
      type: 'owner_compensation_credit',
      title:
        params.customer.type === 'owner'
          ? `Authorize Owner Revenue Compensation Credit (€${recommendedCompensationEur})`
          : `Authorize Guest Service Recovery Credit (€${recommendedCompensationEur})`,
      description:
        params.customer.type === 'owner'
          ? `Issue €${recommendedCompensationEur} owner net-share credit under ${params.customer.ownerAgreementId ?? 'Owner Agreement'} §7.3 (${params.impact.calculationFormula}). Executed via sandbox payout ledger only after manager approval.`
          : `Issue €${recommendedCompensationEur} hospitality recovery credit for delayed check-in turnover.`,
      amountEur: recommendedCompensationEur,
      requiresManagerApproval: true,
      policyCode: 'POL-FIN-01',
      executionMode: 'sandbox_simulation',
      status: 'proposed',
    },
    {
      id: `ACT-${params.ticketId}-CLEAN`,
      type: 'corrective_cleaning_task',
      title: `Dispatch Corrective Deep Clean & Quality Verification (${params.apartment?.code ?? 'Unit'})`,
      description:
        'Assign SpreeClean Rapid Turnaround (backup provider, 97% reliability) to perform verified turnover inspection and lift PMS availability block.',
      requiresManagerApproval: false,
      policyCode: 'POL-OPS-04',
      executionMode: 'internal_ops_record',
      status: 'proposed',
    },
  ];

  if (params.rootCause.isRecurringPattern && params.provider) {
    actions.push({
      id: `ACT-${params.ticketId}-VEND`,
      type: 'vendor_sla_escalation',
      title: `Escalate Recurring SLA Breach — ${params.provider.name}`,
      description: `Trigger formal vendor SLA review under POL-VEND-03 (${params.rootCause.priorRelatedCount30d} cleaning incidents in last 30 days) and shift ${params.apartment?.name ?? 'unit'} primary turnover route to SpreeClean.`,
      requiresManagerApproval: false,
      policyCode: 'POL-VEND-03',
      executionMode: 'internal_ops_record',
      status: 'proposed',
    });
  }

  const nowIso = new Date().toISOString();
  const referencedPolicyCodes = Array.from(new Set(actions.map((a) => a.policyCode)));
  const referencedEvidenceRefs = params.evidence.slice(0, 5).map((e) => e.sourceRef);

  return {
    id: `PROP-${params.ticketId}`,
    ticketId: params.ticketId,
    agent: 'ResolutionAgent',
    summary: `Acknowledge missed turnover at ${params.apartment?.name ?? 'apartment'}, review €${recommendedCompensationEur} ${params.customer.type === 'owner' ? 'owner compensation credit' : 'guest credit'} for manager sign-off, dispatch corrective cleaning via backup provider, and escalate recurring SLA failures at ${params.provider?.name ?? 'cleaning provider'}.`,
    reasoning: `Verified records confirm ${params.rootCause.whatHappened} Deterministic revenue calculation yields €${recommendedCompensationEur} (${params.impact.calculationFormula}). Because proposed compensation (€${recommendedCompensationEur}) exceeds the €${autoApproveCap} autonomous ceiling (POL-FIN-01), manager authorization is mandatory before execution.`,
    recommendedCompensationEur,
    requiresManagerApproval,
    approvalReason: `POL-FIN-01 requires Operations Manager authorization for financial credits above €${autoApproveCap} (proposed: €${recommendedCompensationEur}).`,
    referencedPolicyCodes,
    referencedEvidenceRefs,
    customerExplanationDraft: `Dear ${params.customer.name}, we completed our investigation into ${params.apartment?.name ?? 'your apartment'} (${params.booking?.id ?? 'your booking'}). Our records confirm the assigned cleaning team (${params.provider?.name ?? 'cleaning partner'}) failed to arrive for the scheduled turnover, causing the ${params.impact.affectedNights}-day calendar block (${params.impact.affectedDates.join(', ')}). We have approved a €${recommendedCompensationEur} compensation credit (applied via payout statement), dispatched a verified backup cleaning team to restore calendar availability, and placed the cleaning provider under formal SLA escalation.`,
    actions,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ============================================================================
// AGENT 7: EXECUTION AGENT (Runs ONLY After Explicit Human Approval)
// ============================================================================

export function runExecutionAgent(params: {
  ticket: ConflictTicket;
  executedBy: string;
  idempotencyKey?: string;
  createCorrectiveTask: (apartmentId: string, bookingId?: string) => CleaningTask;
}): {
  receipts: ExecutionActionReceipt[];
  correctiveTask?: CleaningTask;
  notification: CustomerNotification;
} {
  const { ticket, executedBy, idempotencyKey } = params;
  const proposal = ticket.proposal;
  if (!proposal) {
    throw new Error('Cannot execute ticket without a resolution proposal.');
  }

  const nowIso = new Date().toISOString();
  const receipts: ExecutionActionReceipt[] = [];
  let correctiveTask: CleaningTask | undefined;

  for (const action of proposal.actions) {
    if (action.status === 'rejected') continue;

    // Idempotency: do not double-execute an already-executed action
    if (action.status === 'executed') {
      continue;
    }

    if (action.type === 'owner_compensation_credit') {
      const amount = action.amountEur ?? proposal.recommendedCompensationEur;
      const extRef = `SANDBOX-PAYOUT-${ticket.caseNumber}-${Date.now().toString().slice(-4)}`;
      action.status = 'executed';
      action.executedAt = nowIso;
      action.executionReceipt = extRef;
      receipts.push({
        id: `EXEC-${Date.now()}-COMP`,
        ticketId: ticket.id,
        actionId: action.id,
        actionType: action.type,
        label: action.title,
        executionMode: 'sandbox_simulation',
        status: 'executed',
        externalReference: extRef,
        detail: `[SANDBOX SIMULATION] Authorized €${amount} compensation credit queued in simulated SEPA/Owner Ledger (no live bank transfer executed).`,
        idempotencyKey,
        executedBy,
        executedAt: nowIso,
      });
    } else if (action.type === 'corrective_cleaning_task' && ticket.apartment) {
      correctiveTask = params.createCorrectiveTask(ticket.apartment.id, ticket.booking?.id);
      action.status = 'executed';
      action.executedAt = nowIso;
      action.executionReceipt = correctiveTask.id;
      receipts.push({
        id: `EXEC-${Date.now() + 1}-CLN`,
        ticketId: ticket.id,
        actionId: action.id,
        actionType: action.type,
        label: action.title,
        executionMode: 'internal_ops_record',
        status: 'executed',
        externalReference: correctiveTask.id,
        detail: `Created corrective cleaning task ${correctiveTask.id} assigned to SpreeClean Rapid Turnaround and lifted calendar block on ${ticket.apartment.code}.`,
        idempotencyKey,
        executedBy,
        executedAt: nowIso,
      });
    } else if (action.type === 'vendor_sla_escalation') {
      const ref = `SLA-ESC-${ticket.provider?.contractId ?? 'VEND'}-${Date.now().toString().slice(-3)}`;
      action.status = 'executed';
      action.executedAt = nowIso;
      action.executionReceipt = ref;
      receipts.push({
        id: `EXEC-${Date.now() + 2}-VEND`,
        ticketId: ticket.id,
        actionId: action.id,
        actionType: action.type,
        label: action.title,
        executionMode: 'internal_ops_record',
        status: 'executed',
        externalReference: ref,
        detail: `Logged formal POL-VEND-03 vendor SLA escalation (${ref}) for ${ticket.provider?.name ?? 'provider'} and switched ${ticket.apartment?.code ?? 'unit'} backup routing.`,
        idempotencyKey,
        executedBy,
        executedAt: nowIso,
      });
    } else if (action.type === 'customer_explanation_notice') {
      const ref = `NTF-${ticket.caseNumber}`;
      action.status = 'executed';
      action.executedAt = nowIso;
      action.executionReceipt = ref;
      receipts.push({
        id: `EXEC-${Date.now() + 3}-NTF`,
        ticketId: ticket.id,
        actionId: action.id,
        actionType: action.type,
        label: action.title,
        executionMode: 'internal_ops_record',
        status: 'executed',
        externalReference: ref,
        detail: `Delivered verified timeline and decision summary notification (${ref}) to ${ticket.customer.name}.`,
        idempotencyKey,
        executedBy,
        executedAt: nowIso,
      });
    }
  }

  const finalComp = proposal.recommendedCompensationEur;
  const notification: CustomerNotification = {
    id: `NOTIF-${Date.now()}`,
    ticketId: ticket.id,
    recipientId: ticket.customer.id,
    recipientName: ticket.customer.name,
    channel: 'in_app',
    title: `Case ${ticket.caseNumber} Resolved — €${finalComp} Credit Approved & Corrective Actions Executed`,
    body: proposal.customerExplanationDraft,
    createdAt: nowIso,
    read: false,
  };

  return { receipts, correctiveTask, notification };
}

// ============================================================================
// AGENT 8: LEARNING AGENT
// ============================================================================

export async function runLearningAgent(params: {
  ticket: ConflictTicket;
  dataset: ConflictBusinessDataset;
  skipExternalSync?: boolean;
}): Promise<LearningRecord> {
  const { ticket, dataset } = params;
  const provider = ticket.provider;
  const providerCount = provider
    ? dataset.incidents.filter((i) => i.providerId === provider.id).length
    : 1;

  const patternSummary = provider
    ? `${provider.name} has been associated with ${providerCount} delayed or missed cleaning incidents in the last 30 days.`
    : `Resolved availability & turnover conflict at ${ticket.apartment?.name ?? 'Berlin portfolio unit'}.`;

  const operationalRecommendation = provider && providerCount >= 3
    ? `Place ${provider.name} (${provider.contractId}) on 30-day SLA probation, shift high-ADR Prenzlauer Berg & Mitte units to SpreeClean Rapid Turnaround, and enable automated 60-minute Nuki smart-lock check-in watchdog alerts.`
    : 'Enforce automated 60-minute post-checkout smart-lock arrival alerts to detect missed cleaning teams before check-in cutoffs.';

  let syncedToCognee = false;
  let syncMessage = 'Stored in Arbio Conflict Organizational Memory (local transactional store).';

  if (!params.skipExternalSync && opsStore.properties[0]) {
    try {
      const sync = await memoryService.mapResolutionToMemory({
        property: opsStore.properties[0],
        verificationNote: `${ticket.caseNumber}: ${patternSummary} Recommended improvement: ${operationalRecommendation}`,
        savingsEur: ticket.proposal?.recommendedCompensationEur ?? 0,
      });
      syncedToCognee = sync.synced;
      syncMessage = sync.message;
    } catch {
      // Keep local persistence authoritative
    }
  }

  return {
    id: `LRN-${Date.now()}`,
    ticketId: ticket.id,
    derivedFromIncidentId: ticket.incident?.id ?? ticket.id,
    providerId: provider?.id,
    providerName: provider?.name,
    apartmentCode: ticket.apartment?.code ?? 'BER-APT-204',
    patternSummary,
    recurringIncidentCount30d: providerCount,
    operationalRecommendation,
    syncedToCognee,
    syncMessage,
    createdAt: new Date().toISOString(),
  };
}
