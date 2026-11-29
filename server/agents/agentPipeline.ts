import type {
  Building,
  DiagnosticChecklistItem,
  EvidenceItem,
  GeminiDiagnosis,
  HistoricalIncidentRecord,
  Incident,
  IncidentSeverity,
  KnowledgeRecord,
  PolicyDecision,
  PreventiveRecommendation,
  Property,
  Reservation,
  Team,
  Technician,
  TribalMemoryCard,
  WorkOrder,
} from '../../shared/types.js';
import { memoryService } from '../../services/MemoryService.js';
import { diagnoseIncidentWithGemini } from '../services/gemini.js';
import { markProviderCallError, markProviderCallSuccess, searchTavilyTroubleshooting } from '../services/partners.js';
import { evaluateResolutionPolicy, selectBestTechnician } from '../services/policyEngine.js';

// ============================================================================
// EXPLICIT TYPED AGENT CONTRACTS (Agents 1 through 7)
// Deterministic orchestrator owns state transitions; agents produce typed artifacts.
// ============================================================================

export interface CustomerUnderstandingOutput {
  agent: 'CustomerUnderstandingAgent';
  intent: 'report_issue' | 'confirm_resolution' | 'reopen_issue' | 'status_inquiry';
  category: 'heating' | 'network' | 'access' | 'appliance' | 'electrical' | 'general';
  urgency: 'immediate' | 'high' | 'normal';
  severity: IncidentSeverity;
  detectedLanguage: 'en' | 'de';
  symptoms: string[];
  containsSafetyHazard: boolean;
  customerAcknowledgment: string;
}

export interface ContextIntelligenceOutput {
  agent: 'ContextIntelligenceAgent';
  customerVerified: boolean;
  property?: Property;
  building?: Building;
  reservation?: Reservation;
  historicalIncidents: HistoricalIncidentRecord[];
  buildingHeatingHistoryCount: number;
  evidence: EvidenceItem[];
  knowledgeSourceStatus: 'live' | 'fallback_unavailable';
  missingHistoryFallbackUsed: boolean;
}

export interface ResolutionCoordinationOutput {
  agent: 'ResolutionCoordinatorAgent';
  policy: PolicyDecision;
  diagnosis: GeminiDiagnosis;
  requiresWorkOrder: boolean;
  requiresHumanEscalation: boolean;
  recommendedTeam?: Team;
  recommendedTechnician?: Technician;
  escalationReason?: string;
}

export interface TechnicianSupportOutput {
  agent: 'TechnicianSupportAgent';
  diagnosticChecklist: DiagnosticChecklistItem[];
  safetyInstructions: string[];
  requiredCompletionEvidence: string[];
  previousIncidentsSummary: string[];
  accessInstructions: string;
}

export interface VerificationAgentOutput {
  agent: 'VerificationAgent';
  confirmedResolved: boolean;
  canClose: boolean;
  nextAction: 'close_loop' | 'reopen_in_progress' | 'await_evidence';
  customerReply: string;
  rationale: string;
}

export interface OrganizationalLearningOutput {
  agent: 'OrganizationalLearningAgent';
  knowledgeRecord: KnowledgeRecord;
  syncedExternal: boolean;
  syncMessage: string;
}

export interface PreventionIntelligenceOutput {
  agent: 'PreventionIntelligenceAgent';
  patternDetected: boolean;
  recommendation?: PreventiveRecommendation;
  rationale: string;
}

/**
 * Agent 1: Customer Understanding Agent
 * Parses customer intent, issue category, urgency, safety hazards, and drafts an ownership-first reply.
 */
export function runCustomerUnderstandingAgent(params: {
  message: string;
  guestName?: string;
  propertyName?: string;
}): CustomerUnderstandingOutput {
  const text = params.message.trim();
  const lower = text.toLowerCase();

  const isGerman =
    /\b(heizung|kalt|warm|nicht|bitte|wohnung|schloss|internet|danke)\b/.test(lower);
  const detectedLanguage: 'en' | 'de' = isGerman ? 'de' : 'en';

  const isGasHazard =
    /\b(gas smell|smells like gas|gasgeruch|sparks|smoke|fire|burning|flooding)\b/.test(lower);

  let category: CustomerUnderstandingOutput['category'] = 'general';
  if (/(heat|heating|cold|boiler|vaillant|f\.?28|radiator|hot water|heizung|kalt|thermostat)/.test(lower)) {
    category = 'heating';
  } else if (/(wifi|wi-fi|internet|router|fritz|dsl|zoom)/.test(lower)) {
    category = 'network';
  } else if (/(lock|door|key|pin|keypad|nuki|stuck outside|schloss)/.test(lower)) {
    category = 'access';
  } else if (/(power|fuse|breaker|electricity|outlet)/.test(lower)) {
    category = 'electrical';
  } else if (/(dishwasher|washer|oven|stove|fridge)/.test(lower)) {
    category = 'appliance';
  }

  let intent: CustomerUnderstandingOutput['intent'] = 'report_issue';
  if (/(still cold|still not working|not fixed|stopped working again|didn't work|broken again|reopen)/.test(lower)) {
    intent = 'reopen_issue';
  } else if (/(works now|warm now|fixed|resolved|thank you.*warm|all good now)/.test(lower)) {
    intent = 'confirm_resolution';
  } else if (/(status|update|when will|eta)/.test(lower) && text.length < 70) {
    intent = 'status_inquiry';
  }

  const urgency: CustomerUnderstandingOutput['urgency'] =
    isGasHazard || category === 'heating' || category === 'access'
      ? 'immediate'
      : category === 'network'
        ? 'high'
        : 'normal';

  const severity: IncidentSeverity = isGasHazard
    ? 'critical'
    : category === 'heating' || category === 'access'
      ? 'high'
      : category === 'network'
        ? 'medium'
        : 'low';

  const symptoms: string[] = [];
  if (category === 'heating') {
    if (lower.includes('cold') || lower.includes('freezing') || lower.includes('kalt')) {
      symptoms.push('Apartment temperature dropping / cold rooms');
    }
    if (lower.includes('hot water')) symptoms.push('No domestic hot water');
    if (lower.includes('f.28') || lower.includes('orange')) symptoms.push('Boiler orange LCD fault (F.28)');
    if (symptoms.length === 0) symptoms.push('Heating system not delivering heat');
  } else {
    symptoms.push(text.slice(0, 140));
  }

  const guestPrefix = params.guestName ? `Hi ${params.guestName.split(' ')[0]}, ` : 'Hi, ';
  const unitLabel = params.propertyName ? ` at ${params.propertyName}` : '';

  const customerAcknowledgment = isGasHazard
    ? `${guestPrefix}your safety comes first. Please leave the apartment immediately, do not operate any switches or appliances, and call emergency services if you smell gas. Arbio Operations has taken immediate ownership and escalated an emergency certified specialist.`
    : detectedLanguage === 'de'
      ? `${guestPrefix}wir übernehmen das sofort für Sie${unitLabel}. Ich prüfe gerade die Anlagendaten und koordiniere die schnellste Lösung — Sie müssen nichts weiter veranlassen.`
      : `${guestPrefix}I'm taking full ownership of this heating/comfort issue${unitLabel} right now. I've retrieved your apartment's equipment history and am coordinating resolution immediately — I'll keep you updated at every step.`;

  return {
    agent: 'CustomerUnderstandingAgent',
    intent,
    category,
    urgency,
    severity,
    detectedLanguage,
    symptoms,
    containsSafetyHazard: isGasHazard,
    customerAcknowledgment,
  };
}

/**
 * Agent 2: Context Intelligence Agent
 * Resolves customer identity, active reservation, property, building, equipment, historical incidents,
 * and queries Cognee Cloud (with deterministic fallback if the external knowledge service is offline).
 */
export async function runContextIntelligenceAgent(params: {
  message: string;
  property?: Property;
  building?: Building;
  reservation?: Reservation;
  historicalIncidents: HistoricalIncidentRecord[];
  tribalMemory: TribalMemoryCard[];
  simulateKnowledgeUnavailable?: boolean;
  skipExternalCalls?: boolean;
}): Promise<ContextIntelligenceOutput> {
  if (!params.property || !params.reservation) {
    return {
      agent: 'ContextIntelligenceAgent',
      customerVerified: false,
      historicalIncidents: [],
      buildingHeatingHistoryCount: 0,
      evidence: [],
      knowledgeSourceStatus: 'fallback_unavailable',
      missingHistoryFallbackUsed: true,
    };
  }

  const propertyHistory = params.historicalIncidents.filter(
    (h) => h.propertyId === params.property!.id
  );
  const buildingPropIds = new Set(params.building?.propertyIds ?? [params.property.id]);
  const buildingHeatingHistory = params.historicalIncidents.filter(
    (h) => buildingPropIds.has(h.propertyId) && h.category === 'heating'
  );

  let knowledgeSourceStatus: 'live' | 'fallback_unavailable' = 'live';
  let evidence: EvidenceItem[] = [];

  if (params.simulateKnowledgeUnavailable) {
    knowledgeSourceStatus = 'fallback_unavailable';
    evidence = [
      {
        id: `ev-fallback-${Date.now()}`,
        source: 'PropertyOntology',
        title: `Deterministic Fallback Context · ${params.property.code}`,
        snippet:
          'External knowledge service temporarily unavailable; proceeding safely using verified transactional property & equipment records.',
        confidence: 0.85,
        liveApi: false,
        epistemicStatus: 'observed',
      },
    ];
  } else if (params.skipExternalCalls) {
    const localCards = params.tribalMemory.filter(
      (m) => m.propertyId === params.property!.id || m.category === 'heating'
    );
    evidence = localCards.slice(0, 3).map((card) => ({
      id: `ev-local-${card.id}`,
      source: 'Cognee',
      title: card.title,
      snippet: `${card.rootCause} Verified fix: ${card.verifiedResolution}`,
      confidence: 0.92,
      liveApi: false,
      epistemicStatus: 'verified',
    }));
  } else {
    try {
      const [playbookLookup, tavilyEvidence] = await Promise.all([
        memoryService.fetchOrganizationalPlaybook({
          query: params.message,
          property: params.property,
          localPlaybooks: params.tribalMemory,
        }),
        searchTavilyTroubleshooting(params.message, params.property),
      ]);
      evidence = [...playbookLookup.evidence, ...tavilyEvidence];
      knowledgeSourceStatus = playbookLookup.cogneeLiveHits > 0 ? 'live' : 'fallback_unavailable';
    } catch {
      knowledgeSourceStatus = 'fallback_unavailable';
      evidence = [
        {
          id: `ev-fallback-${Date.now()}`,
          source: 'PropertyOntology',
          title: `Local Equipment Fallback · ${params.property.code}`,
          snippet: `Equipment on record: ${params.property.assets.map((a) => a.model).join(', ') || 'Standard apartment infrastructure'}.`,
          confidence: 0.84,
          liveApi: false,
          epistemicStatus: 'observed',
        },
      ];
    }
  }

  const missingHistoryFallbackUsed = propertyHistory.length === 0;
  if (missingHistoryFallbackUsed) {
    evidence.push({
      id: `ev-no-history-${params.property.id}`,
      source: 'PropertyOntology',
      title: `No Prior Unit Incidents Recorded (${params.property.code})`,
      snippet:
        'First reported incident for this unit. Escalating with standard diagnostic inspection checklist and conservative safety policy.',
      confidence: 0.8,
      liveApi: false,
      epistemicStatus: 'observed',
    });
  } else {
    evidence.push({
      id: `ev-history-${params.property.id}`,
      source: 'ResolutionGraph',
      title: `Historical Maintenance Context (${propertyHistory.length} unit / ${buildingHeatingHistory.length} building heating records)`,
      snippet: propertyHistory
        .slice(0, 2)
        .map((h) => `${h.occurredAt.slice(0, 10)}: ${h.symptom} -> ${h.rootCause}`)
        .join(' | '),
      confidence: 0.95,
      liveApi: false,
      epistemicStatus: 'dataset_derived',
    });
  }

  return {
    agent: 'ContextIntelligenceAgent',
    customerVerified: true,
    property: params.property,
    building: params.building,
    reservation: params.reservation,
    historicalIncidents: propertyHistory,
    buildingHeatingHistoryCount: buildingHeatingHistory.length,
    evidence,
    knowledgeSourceStatus,
    missingHistoryFallbackUsed,
  };
}

/**
 * Validates AI diagnosis structure and falls back deterministically if LLM output is malformed or offline.
 */
function buildDeterministicDiagnosisFallback(params: {
  understanding: CustomerUnderstandingOutput;
  property: Property;
}): GeminiDiagnosis {
  const heatingAsset =
    params.property.assets.find((a) => a.category === params.understanding.category) ??
    params.property.assets[0];

  const isHeating = params.understanding.category === 'heating';
  const isGasHazard = params.understanding.containsSafetyHazard;

  return {
    summary: isHeating
      ? `Heating failure reported at ${params.property.code} (${heatingAsset?.model ?? 'Apartment Heating Unit'}).`
      : `${params.understanding.category} incident reported at ${params.property.code}.`,
    detectedDevice: heatingAsset?.model ?? 'Apartment Building System',
    detectedErrorCode: isHeating ? 'F.28 / NO_HEAT' : 'OPS_FAULT',
    rootCause:
      heatingAsset?.knownQuirk ??
      (isHeating
        ? 'Suspected boiler ignition lockout, condensate trap blockage, or pressure drop.'
        : 'Equipment malfunction requiring structured diagnostic inspection.'),
    severity: params.understanding.severity,
    safetyClass: isGasHazard || isHeating ? 'specialist_only' : 'supervised_reset',
    canSelfFixSafely: !isGasHazard && !isHeating,
    confidenceScore: 0.86,
    estimatedDispatchCostEur: isHeating ? 185 : 110,
    recommendedLayer: isGasHazard || isHeating ? 'orchestration' : 'copilot',
    guestReply: params.understanding.customerAcknowledgment,
    selfFixSteps: isHeating
      ? [
          'Do not open the boiler cover or adjust gas valves.',
          'Keep interior doors closed to retain warmth while our Berlin heating technician is dispatched.',
        ]
      : ['Please wait while Arbio Operations coordinates remote check or technician dispatch.'],
    internalOpsNote:
      'Deterministic workflow diagnosis generated (safe schema fallback active).',
    recommendedTechRole:
      params.understanding.category === 'heating'
        ? 'heating_hvac'
        : params.understanding.category === 'network'
          ? 'network_tech'
          : params.understanding.category === 'access'
            ? 'locksmith'
            : 'maintenance',
    modelUsed: 'deterministic-policy-fallback',
  };
}

function isValidDiagnosisOutput(d: unknown): d is GeminiDiagnosis {
  if (!d || typeof d !== 'object') return false;
  const obj = d as Partial<GeminiDiagnosis>;
  return (
    typeof obj.summary === 'string' &&
    obj.summary.length > 0 &&
    typeof obj.detectedDevice === 'string' &&
    typeof obj.rootCause === 'string' &&
    ['low', 'medium', 'high', 'critical'].includes(String(obj.severity)) &&
    ['safe_self_fix', 'supervised_reset', 'specialist_only'].includes(String(obj.safetyClass)) &&
    typeof obj.guestReply === 'string' &&
    Array.isArray(obj.selfFixSteps)
  );
}

/**
 * Agent 3: Resolution Coordinator Agent
 * Synthesizes diagnosis (via Gemini with strict schema validation + safe fallback),
 * evaluates deterministic policy gates, selects team & technician, and determines work order / escalation.
 */
export async function runResolutionCoordinatorAgent(params: {
  message: string;
  understanding: CustomerUnderstandingOutput;
  context: ContextIntelligenceOutput;
  teams: Team[];
  technicians: Technician[];
  imageUrl?: string;
  imageDataUrl?: string;
  skipExternalAi?: boolean;
  simulateInvalidAiOutput?: boolean;
}): Promise<ResolutionCoordinationOutput> {
  const property = params.context.property!;
  const reservation = params.context.reservation!;

  let diagnosis: GeminiDiagnosis;
  if (params.simulateInvalidAiOutput) {
    // Adversarial test path: malformed AI output rejected by schema validator -> deterministic fallback
    const malformed: unknown = { summary: 12345, severity: 'INVALID_ENUM' };
    diagnosis = isValidDiagnosisOutput(malformed)
      ? malformed
      : buildDeterministicDiagnosisFallback({
          understanding: params.understanding,
          property,
        });
  } else if (params.skipExternalAi) {
    diagnosis = buildDeterministicDiagnosisFallback({
      understanding: params.understanding,
      property,
    });
  } else {
    try {
      const candidate = await diagnoseIncidentWithGemini({
        guestMessage: params.message,
        property,
        reservation,
        evidence: params.context.evidence,
        imageUrl: params.imageUrl,
        imageDataUrl: params.imageDataUrl,
      });
      if (isValidDiagnosisOutput(candidate)) {
        diagnosis = candidate;
        markProviderCallSuccess('Google Gemini');
      } else {
        diagnosis = buildDeterministicDiagnosisFallback({
          understanding: params.understanding,
          property,
        });
      }
    } catch (err) {
      markProviderCallError(
        'Google Gemini',
        err instanceof Error ? err.message : 'Gemini diagnosis error'
      );
      diagnosis = buildDeterministicDiagnosisFallback({
        understanding: params.understanding,
        property,
      });
    }
  }

  // Enforce heating & gas hazard safety override deterministically regardless of LLM output
  if (params.understanding.containsSafetyHazard) {
    diagnosis = {
      ...diagnosis,
      severity: 'critical',
      safetyClass: 'specialist_only',
      canSelfFixSafely: false,
      recommendedLayer: 'orchestration',
      recommendedTechRole: 'heating_hvac',
    };
  }

  const policy = evaluateResolutionPolicy({
    diagnosis,
    property,
    reservation,
  });

  const recommendedTechnician = selectBestTechnician(
    params.technicians,
    diagnosis.recommendedTechRole,
    property.district
  );

  const recommendedTeam =
    params.teams.find((t) => t.technicianIds.includes(recommendedTechnician.id)) ??
    params.teams[0];

  const requiresHumanEscalation =
    params.understanding.containsSafetyHazard ||
    policy.requiresHumanApproval ||
    diagnosis.severity === 'critical';

  const requiresWorkOrder =
    policy.allowedAction !== 'autonomous_self_fix' ||
    params.understanding.category === 'heating';

  return {
    agent: 'ResolutionCoordinatorAgent',
    policy,
    diagnosis,
    requiresWorkOrder,
    requiresHumanEscalation,
    recommendedTeam,
    recommendedTechnician,
    escalationReason: requiresHumanEscalation
      ? params.understanding.containsSafetyHazard
        ? 'Potential gas/safety hazard detected — mandatory human ops escalation.'
        : policy.rationale
      : undefined,
  };
}

/**
 * Agent 4: Technician Support Agent
 * Builds an actionable mobile-first technician brief: diagnostic checklist, safety instructions,
 * required completion evidence, access instructions, and historical incident context.
 */
export function runTechnicianSupportAgent(params: {
  property: Property;
  diagnosis: GeminiDiagnosis;
  historicalIncidents: HistoricalIncidentRecord[];
  buildingName?: string;
}): TechnicianSupportOutput {
  const heatingAsset =
    params.property.assets.find((a) => a.category === 'heating') ?? params.property.assets[0];

  const isHeating =
    params.diagnosis.recommendedTechRole === 'heating_hvac' ||
    heatingAsset?.category === 'heating';

  const diagnosticChecklist: DiagnosticChecklistItem[] = isHeating
    ? [
        { id: 'chk-1', step: 'Verify boiler power supply, gas isolation valve, and LCD fault code (F.28/F.29).', completed: false },
        { id: 'chk-2', step: 'Inspect condensate trap & siphon for blockage or winter airlock.', completed: false },
        { id: 'chk-3', step: 'Check system water pressure (target 1.2–1.8 bar) and bleed nearest radiator if needed.', completed: false },
        { id: 'chk-4', step: 'Test ignition electrode spark & run full 5-minute heating + hot water burn cycle.', completed: false },
        { id: 'chk-5', step: 'Measure radiator outlet temperature (>= 48°C) and log reading as completion evidence.', completed: false },
      ]
    : [
        { id: 'chk-1', step: `Locate ${heatingAsset?.name ?? 'target equipment'} (${heatingAsset?.locationInUnit ?? 'in apartment'}).`, completed: false },
        { id: 'chk-2', step: `Verify reported fault (${params.diagnosis.detectedErrorCode}) and inspect wiring/mechanical fit.`, completed: false },
        { id: 'chk-3', step: 'Execute corrective repair and run end-to-end functional test.', completed: false },
        { id: 'chk-4', step: 'Capture completion photo/reading and tidy work area.', completed: false },
      ];

  const safetyInstructions = isHeating
    ? [
        'Check ambient room for gas odor before opening boiler service panel.',
        'Isolate electrical power prior to inspecting ignition electrode assembly.',
        'Confirm flue vent seal integrity and carbon monoxide safety clearance before departure.',
      ]
    : [
        'Follow Arbio guest privacy protocol: knock twice and announce entry.',
        'Do not share guest contact details outside the Arbio Technician Workspace.',
      ];

  const requiredCompletionEvidence = isHeating
    ? [
        'Photo of boiler LCD showing normal operating pressure & steady flame icon',
        'Radiator surface / flow temperature confirmation reading (°C)',
        'Written root-cause diagnosis & parts replaced list',
      ]
    : [
        'Photo or functional test confirmation of repaired equipment',
        'Written diagnosis summary & parts used',
      ];

  const previousIncidentsSummary =
    params.historicalIncidents.length > 0
      ? params.historicalIncidents.map(
          (h) => `${h.occurredAt.slice(0, 10)} (${h.propertyCode}): ${h.symptom} — Root cause: ${h.rootCause}`
        )
      : [`No prior incidents logged for ${params.property.code}${params.buildingName ? ` (${params.buildingName})` : ''}.`];

  return {
    agent: 'TechnicianSupportAgent',
    diagnosticChecklist,
    safetyInstructions,
    requiredCompletionEvidence,
    previousIncidentsSummary,
    accessInstructions:
      params.property.accessInstructions ??
      `${params.property.address} · Access via ${params.property.accessType}.`,
  };
}

/**
 * Agent 5: Verification Agent
 * Evaluates customer confirmation or refusal; enforces strict closure conditions.
 */
export function runVerificationAgent(params: {
  incident: Incident;
  workOrder?: WorkOrder;
  confirmed: boolean;
  customerFeedback?: string;
}): VerificationAgentOutput {
  const isAutonomous = !params.workOrder;
  const hasEvidence = (params.workOrder?.evidence.length ?? 0) > 0;

  if (!params.confirmed) {
    return {
      agent: 'VerificationAgent',
      confirmedResolved: false,
      canClose: false,
      nextAction: 'reopen_in_progress',
      customerReply:
        "Thank you for letting us know right away — I'm sorry the problem is still persisting. I have reopened this incident immediately and re-engaged our field operations team with priority escalation.",
      rationale:
        params.customerFeedback ||
        'Customer reported the issue is not resolved; incident transitioned back to InProgress.',
    };
  }

  if (!isAutonomous && !hasEvidence) {
    return {
      agent: 'VerificationAgent',
      confirmedResolved: true,
      canClose: false,
      nextAction: 'await_evidence',
      customerReply:
        'Thank you for confirming! We are waiting for our technician to attach final completion evidence before formally closing your case.',
      rationale: 'Work order completion evidence missing; closure gate held.',
    };
  }

  return {
    agent: 'VerificationAgent',
    confirmedResolved: true,
    canClose: true,
    nextAction: 'close_loop',
    customerReply:
      'Wonderful — thank you for confirming that your apartment is comfortable again! We are closing this case now and recording what we learned so this does not happen again.',
    rationale: 'Customer confirmed resolution and all evidence/closure conditions are satisfied.',
  };
}

/**
 * Agent 6: Organizational Learning Agent
 * Converts a verified resolution into a durable KnowledgeRecord with provenance and syncs to Cognee Cloud.
 */
export async function runOrganizationalLearningAgent(params: {
  incident: Incident;
  property: Property;
  workOrder?: WorkOrder;
  verificationNote: string;
  skipExternalSync?: boolean;
}): Promise<OrganizationalLearningOutput> {
  const equipmentModel =
    params.workOrder?.equipmentModel ??
    params.incident.diagnosis?.detectedDevice ??
    params.property.assets[0]?.model ??
    'Apartment Equipment';

  const rootCause =
    params.workOrder?.diagnosisNotes ||
    params.incident.diagnosisRecord?.rootCause ||
    params.incident.diagnosis?.rootCause ||
    'Verified operational fault';

  const verifiedResolution =
    params.workOrder && params.workOrder.actionsTaken.length > 0
      ? `${params.workOrder.actionsTaken.join('; ')}.${
          params.workOrder.partsUsed.length > 0
            ? ` Parts used: ${params.workOrder.partsUsed.join(', ')}.`
            : ''
        }`
      : params.verificationNote;

  let syncedExternal = false;
  let syncMessage = 'Stored in Arbio Organizational Memory.';
  let sourceEngine: KnowledgeRecord['sourceEngine'] = 'Local ORG Mirror';

  if (!params.skipExternalSync) {
    try {
      const outcomeSync = await memoryService.mapResolutionToMemory({
        incident: params.incident,
        property: params.property,
        verificationNote: `${verifiedResolution} (${params.verificationNote})`,
        savingsEur: params.incident.deflectedAutonomously
          ? params.incident.diagnosis?.estimatedDispatchCostEur ?? 115
          : 0,
      });
      syncedExternal = outcomeSync.synced;
      syncMessage = outcomeSync.message;
      sourceEngine = outcomeSync.synced ? 'Cognee Cloud' : 'Local ORG Mirror';
    } catch {
      syncedExternal = false;
      syncMessage = 'Cognee Cloud unreachable; persisted safely to local transactional Knowledge Store.';
      sourceEngine = 'Local ORG Mirror';
    }
  }

  const knowledgeRecord: KnowledgeRecord = {
    id: `kr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    propertyId: params.property.id,
    propertyCode: params.property.code,
    buildingId: params.property.buildingId,
    equipmentModel,
    incidentId: params.incident.id,
    title: `${params.property.code} Verified Resolution · ${equipmentModel}`,
    symptom: params.incident.messages[0]?.text.slice(0, 180) ?? params.incident.title,
    rootCause,
    verifiedResolution,
    safetyNote:
      params.workOrder?.safetyInstructions[0] ??
      'Follow certified technician safety protocol for gas/heating equipment.',
    provenance: `Verified by customer on ${params.incident.id}${
      params.workOrder ? ` via work order ${params.workOrder.id}` : ' (autonomous resolution)'
    }`,
    sourceEngine,
    syncedExternal,
    reuseCount: 0,
    createdAt: new Date().toISOString(),
  };

  return {
    agent: 'OrganizationalLearningAgent',
    knowledgeRecord,
    syncedExternal,
    syncMessage,
  };
}

/**
 * Agent 7: Prevention Intelligence Agent
 * Inspects building-level and equipment-level recurrence after every verified resolution
 * and generates a human-governed PreventiveRecommendation when >= 2 apartments are affected.
 */
export function runPreventionIntelligenceAgent(params: {
  incident: Incident;
  property: Property;
  building?: Building;
  allProperties: Property[];
  historicalIncidents: HistoricalIncidentRecord[];
  liveIncidents: Incident[];
  existingRecommendations: PreventiveRecommendation[];
}): PreventionIntelligenceOutput {
  const equipmentModel =
    params.incident.diagnosis?.detectedDevice ??
    params.property.assets[0]?.model ??
    'Vaillant ecoTEC plus VUW GB 246/5-5';

  const buildingId = params.building?.id ?? params.property.buildingId;
  const buildingProps = buildingId
    ? params.allProperties.filter((p) => p.buildingId === buildingId)
    : [params.property];

  const buildingPropIds = new Set(buildingProps.map((p) => p.id));

  const matchingHistorical = params.historicalIncidents.filter(
    (h) =>
      buildingPropIds.has(h.propertyId) &&
      (h.category === 'heating' || h.assetModel.toLowerCase().includes(equipmentModel.toLowerCase().slice(0, 12)))
  );

  const matchingLive = params.liveIncidents.filter(
    (i) =>
      buildingPropIds.has(i.propertyId) &&
      (i.diagnosis?.detectedDevice?.toLowerCase().includes('vaillant') ||
        i.diagnosis?.recommendedTechRole === 'heating_hvac' ||
        i.title.toLowerCase().includes('heat') ||
        i.title.toLowerCase().includes('boiler'))
  );

  const affectedUnitCodes = Array.from(
    new Set([
      ...matchingHistorical.map((h) => h.propertyCode),
      ...matchingLive
        .map((i) => params.allProperties.find((p) => p.id === i.propertyId)?.code)
        .filter((c): c is string => Boolean(c)),
    ])
  );

  if (affectedUnitCodes.length < 2) {
    return {
      agent: 'PreventionIntelligenceAgent',
      patternDetected: false,
      rationale: `Single-unit incident (${affectedUnitCodes.length} unit affected); monitoring for recurrence.`,
    };
  }

  const atRiskUnits = buildingProps
    .filter((p) => !affectedUnitCodes.includes(p.code))
    .map((p) => p.code);

  const evidenceIncidentIds = Array.from(
    new Set([
      ...matchingHistorical.map((h) => h.id),
      ...matchingLive.map((i) => i.id),
    ])
  );

  const existing = params.existingRecommendations.find(
    (r) => r.buildingId === buildingId && r.scope === 'building'
  );

  const nowIso = new Date().toISOString();
  const recommendation: PreventiveRecommendation = existing
    ? {
        ...existing,
        affectedPropertyCodes: affectedUnitCodes,
        atRiskPropertyCodes: atRiskUnits,
        evidenceIncidentIds,
        summary: `Recurring heating fault detected across ${affectedUnitCodes.length} apartments (${affectedUnitCodes.join(', ')}) in ${params.building?.name ?? 'this building'}. Recommend building-wide condensate manifold & ignition electrode preventive service for remaining at-risk units (${atRiskUnits.join(', ') || 'all building units'}).`,
        updatedAt: nowIso,
      }
    : {
        id: `prev-rec-${buildingId ?? Date.now()}`,
        scope: 'building',
        buildingId,
        buildingName: params.building?.name ?? params.property.buildingName ?? params.property.district,
        equipmentModel,
        title: `Building-Wide Preventive Heating Inspection · ${params.building?.name ?? params.property.district}`,
        summary: `Recurring heating failures confirmed across ${affectedUnitCodes.length} apartments (${affectedUnitCodes.join(', ')}) sharing ${equipmentModel}. Schedule consolidated preventive inspection before winter peak check-ins.`,
        affectedPropertyCodes: affectedUnitCodes,
        atRiskPropertyCodes: atRiskUnits,
        evidenceIncidentIds,
        confidenceScore: Math.min(0.96, 0.72 + affectedUnitCodes.length * 0.06),
        estimatedPreventiveCostEur: Math.max(160, (atRiskUnits.length || 2) * 85),
        estimatedAvoidedCostEur: Math.max(420, (atRiskUnits.length || 2) * 240),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  return {
    agent: 'PreventionIntelligenceAgent',
    patternDetected: true,
    recommendation,
    rationale: `Detected building-level recurring heating pattern across ${affectedUnitCodes.length} apartments (${evidenceIncidentIds.length} evidence incidents).`,
  };
}
