import type {
  AnalyticsSummary,
  ArbioPortfolioDataset,
  AuditEvent,
  Building,
  ClickHouseEvent,
  EvidenceAttachment,
  HistoricalIncidentRecord,
  Incident,
  KnowledgeRecord,
  OperationalGraphSnapshot,
  PortfolioCorrelationAlert,
  PreventiveRecommendation,
  Property,
  RecurrenceCluster,
  Reservation,
  ResolutionAnalyticsSummary,
  ResolutionLifecycleState,
  Supplier,
  Team,
  Technician,
  Ticket,
  TribalMemoryCard,
  UserRole,
  WorkOrder,
} from '../shared/types.js';
import {
  DEMO_SCENARIOS,
  INITIAL_ARBIO_DATASET,
  INITIAL_CLICKHOUSE_EVENTS,
  INITIAL_HISTORICAL_INCIDENTS,
} from './data/arbioDataset.js';
import { buildExpandedBerlinPortfolio } from './data/berlinPortfolioSeed.js';
import { runTechnicianSupportAgent } from './agents/agentPipeline.js';
import { localPersistence } from './persistence/localFileAdapter.js';
import {
  buildOperationalResolutionGraph,
  computeRecurrenceClusters,
  findPortfolioCorrelationForIncident,
  type CampaignOverrideState,
} from './services/graphEngine.js';
import { getProviderStatuses, persistEventToClickHouse } from './services/partners.js';
import { selectBestTechnician } from './services/policyEngine.js';
import {
  assertValidLifecycleTransition,
  createLifecycleEntry,
  mapLifecycleToLegacyStatus,
  RESOLUTION_LIFECYCLE_STATES,
  type TransitionGuardContext,
} from './workflow/lifecycleMachine.js';

interface PersistedStoreState {
  properties: Property[];
  reservations: Reservation[];
  buildings: Building[];
  teams: Team[];
  suppliers: Supplier[];
  historicalIncidents: HistoricalIncidentRecord[];
  technicians: Technician[];
  tribalMemory: TribalMemoryCard[];
  incidents: Incident[];
  workOrders: WorkOrder[];
  knowledgeRecords: KnowledgeRecord[];
  preventiveRecommendations: PreventiveRecommendation[];
  auditEvents: AuditEvent[];
  preventiveTickets: Ticket[];
  events: ClickHouseEvent[];
  campaignStates: Array<[string, CampaignOverrideState]>;
  incidentCounter: number;
  ticketCounter: number;
  workOrderCounter: number;
}

function buildFreshSeedState(): PersistedStoreState {
  const seededBerlin = buildExpandedBerlinPortfolio(
    INITIAL_ARBIO_DATASET.properties,
    INITIAL_ARBIO_DATASET.reservations
  );

  const initialIncidents: Incident[] = structuredClone(INITIAL_HISTORICAL_INCIDENTS).map((inc) => ({
    ...inc,
    buildingId: seededBerlin.properties.find((p) => p.id === inc.propertyId)?.buildingId,
    lifecycleState: 'Closed',
    customerConfirmed: true,
    reopenCount: 0,
    firstResponseSeconds: 38,
    learningCompleted: true,
    preventionAnalyzed: true,
    lifecycleHistory: [
      {
        from: null,
        to: 'Delegated',
        actor: 'Guest (Dr. Henrik Bauer)',
        reason: 'Guest reported cool underfloor heating.',
        timestamp: inc.createdAt,
      },
      {
        from: 'Delegated',
        to: 'Understood',
        actor: 'CustomerUnderstandingAgent',
        reason: 'Classified as heating comfort inquiry.',
        timestamp: inc.createdAt,
      },
      {
        from: 'Understood',
        to: 'Investigating',
        actor: 'ContextIntelligenceAgent',
        reason: 'Retrieved BER-CH-1C tado° V3+ profile.',
        timestamp: inc.createdAt,
      },
      {
        from: 'Investigating',
        to: 'Coordinating',
        actor: 'ResolutionCoordinatorAgent',
        reason: 'Policy approved safe autonomous thermostat guidance.',
        timestamp: inc.createdAt,
      },
      {
        from: 'Coordinating',
        to: 'AwaitingVerification',
        actor: 'ResolutionCoordinatorAgent',
        reason: 'Sent self-service override steps to guest.',
        timestamp: inc.createdAt,
      },
      {
        from: 'AwaitingVerification',
        to: 'Resolved',
        actor: 'VerificationAgent',
        reason: 'Guest confirmed floor warmed to 22°C.',
        timestamp: inc.resolvedAt ?? inc.updatedAt,
      },
      {
        from: 'Resolved',
        to: 'Learning',
        actor: 'OrganizationalLearningAgent',
        reason: 'Recorded verified thermostat resolution.',
        timestamp: inc.resolvedAt ?? inc.updatedAt,
      },
      {
        from: 'Learning',
        to: 'PreventionAnalysis',
        actor: 'PreventionIntelligenceAgent',
        reason: 'Checked building recurrence (isolated case).',
        timestamp: inc.resolvedAt ?? inc.updatedAt,
      },
      {
        from: 'PreventionAnalysis',
        to: 'Closed',
        actor: 'WorkflowOrchestrator',
        reason: 'All closure conditions satisfied.',
        timestamp: inc.resolvedAt ?? inc.updatedAt,
      },
    ],
  }));

  const initialKnowledgeRecords: KnowledgeRecord[] = INITIAL_ARBIO_DATASET.tribalMemory.map(
    (card) => {
      const prop = seededBerlin.properties.find((p) => p.id === card.propertyId);
      return {
        id: `kr-${card.id}`,
        propertyId: card.propertyId,
        propertyCode: card.propertyCode,
        buildingId: prop?.buildingId,
        equipmentModel: prop?.assets[0]?.model ?? 'Apartment System',
        title: card.title,
        symptom: card.symptom,
        rootCause: card.rootCause,
        verifiedResolution: card.verifiedResolution,
        safetyNote: card.safetyNote,
        provenance: 'Seeded Berlin acquisition handover playbook (synthetic demo data)',
        sourceEngine: card.syncedToCognee ? 'Cognee Cloud' : 'Local ORG Mirror',
        syncedExternal: card.syncedToCognee,
        reuseCount: 1,
        createdAt: card.createdAt,
      };
    }
  );

  // Seed one active building-level preventive recommendation for Kastanienhof (3 apartments with heating incidents)
  const initialRecommendations: PreventiveRecommendation[] = [
    {
      id: 'prev-rec-bld-kastanienhof',
      scope: 'building',
      buildingId: 'bld-kastanienhof',
      buildingName: 'Kastanienhof Prenzlauer Berg',
      equipmentModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      title: 'Building-Wide Preventive Heating Inspection · Kastanienhof Prenzlauer Berg',
      summary:
        'Recurring Vaillant ecoTEC plus F.28 ignition & condensate airlock faults verified across 3 apartments (BER-PB-4B, BER-PB-2C, BER-FH-5A) in Building 1. Propose consolidated preventive valve & electrode service for remaining at-risk units (BER-PB-7A, BER-FH-2C) before upcoming VIP winter check-ins.',
      affectedPropertyCodes: ['BER-PB-4B', 'BER-PB-2C', 'BER-FH-5A'],
      atRiskPropertyCodes: ['BER-PB-7A', 'BER-FH-2C'],
      evidenceIncidentIds: ['HIST-2026-101', 'HIST-2026-108', 'HIST-2026-114', 'HIST-2026-121'],
      confidenceScore: 0.91,
      estimatedPreventiveCostEur: 170,
      estimatedAvoidedCostEur: 490,
      status: 'pending',
      createdAt: '2026-11-28T08:00:00Z',
      updatedAt: '2026-11-28T08:00:00Z',
    },
  ];

  // Seed one open technician work order so the Technician Workspace is immediately actionable on first load
  const seedProp = seededBerlin.properties.find((p) => p.id === 'prop-ber-pb-2c') ?? seededBerlin.properties[0];
  const initialWorkOrders: WorkOrder[] = [
    {
      id: 'WO-2026-301',
      incidentId: 'HIST-2026-114',
      propertyId: seedProp.id,
      propertyCode: seedProp.code,
      propertyName: seedProp.name,
      buildingId: seedProp.buildingId,
      buildingName: seedProp.buildingName,
      address: seedProp.address,
      accessInstructions:
        seedProp.accessInstructions ??
        'Nuki Smart Lock 4.0 Pro temporary master PIN active; utility cupboard left of sink.',
      teamId: 'team-berlin-hvac',
      teamName: 'Berlin North Heating & Facility Team',
      assignedTechnicianId: 'tech-lukas',
      assignedTechnicianName: 'Lukas Schneider',
      assignedTechnicianCompany: 'Arbio Field Ops Berlin North',
      status: 'completed',
      priority: 'high',
      reportedSymptoms: 'Repeat Vaillant F.28 lockout during morning frost; radiators cold.',
      equipmentModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      equipmentLocation: 'Kitchen utility cupboard',
      previousIncidentsSummary: [
        '2026-11-04 (BER-PB-2C): Boiler displays F.28 after midnight temperature drop.',
      ],
      diagnosticChecklist: [
        { id: 'chk-1', step: 'Verify boiler power supply, gas isolation valve, and LCD fault code.', completed: true },
        { id: 'chk-2', step: 'Inspect condensate trap & siphon for blockage or airlock.', completed: true },
        { id: 'chk-3', step: 'Replace Q4-2024 ignition electrode assembly and verify burn cycle.', completed: true },
      ],
      safetyInstructions: [
        'Check ambient room for gas odor before opening boiler service panel.',
        'Isolate electrical power prior to servicing ignition electrode.',
      ],
      requiredCompletionEvidence: [
        'Boiler LCD normal flame photo',
        'Radiator outlet temperature reading (°C)',
      ],
      diagnosisNotes: 'Q4-2024 ignition electrode drifted out of tolerance; condensate siphon cleared.',
      technicianNotes: ['Completed under Thermotech warranty bulletin; radiators reached 54°C.'],
      partsUsed: ['Vaillant Ignition Electrode Kit (0020038540)', 'Condensate Seal Ring'],
      actionsTaken: ['Flushed condensate siphon', 'Replaced ignition electrode kit', 'Verified 1.5 bar operating pressure'],
      evidence: [
        {
          id: 'ev-wo-301-1',
          workOrderId: 'WO-2026-301',
          incidentId: 'HIST-2026-114',
          kind: 'thermal_reading',
          label: 'Radiator Flow Outlet Temp',
          valueOrUrl: '54.2°C steady · 1.5 bar · Flame OK',
          uploadedBy: 'Lukas Schneider',
          uploadedAt: '2026-11-15T08:25:00Z',
        },
      ],
      estimatedCostEur: 185,
      actualCostEur: 185,
      slaDeadlineIso: '2026-11-15T08:30:00Z',
      reassignmentHistory: [],
      createdAt: '2026-11-15T07:32:00Z',
      updatedAt: '2026-11-15T08:28:00Z',
      completedAt: '2026-11-15T08:28:00Z',
    },
  ];

  const initialAuditEvents: AuditEvent[] = [
    {
      id: 'aud-seed-1',
      incidentId: 'INC-2026-039',
      propertyId: 'prop-ber-ch-1c',
      action: 'lifecycle_closed',
      actor: 'WorkflowOrchestrator',
      actorRole: 'system',
      fromState: 'PreventionAnalysis',
      toState: 'Closed',
      detail: 'Guest Dr. Henrik Bauer verified heating restored to 22°C; learning persisted.',
      timestamp: '2026-11-28T07:16:00Z',
    },
  ];

  return {
    properties: structuredClone(seededBerlin.properties),
    reservations: structuredClone(seededBerlin.reservations),
    buildings: structuredClone(seededBerlin.buildings),
    teams: structuredClone(seededBerlin.teams),
    suppliers: structuredClone(seededBerlin.suppliers),
    historicalIncidents: structuredClone(seededBerlin.historicalIncidents),
    technicians: structuredClone(INITIAL_ARBIO_DATASET.technicians),
    tribalMemory: structuredClone(INITIAL_ARBIO_DATASET.tribalMemory),
    incidents: initialIncidents,
    workOrders: initialWorkOrders,
    knowledgeRecords: initialKnowledgeRecords,
    preventiveRecommendations: initialRecommendations,
    auditEvents: initialAuditEvents,
    preventiveTickets: [],
    events: structuredClone(INITIAL_CLICKHOUSE_EVENTS),
    campaignStates: [],
    incidentCounter: 40,
    ticketCounter: 204,
    workOrderCounter: 301,
  };
}

class ArbioOpsStore {
  public properties: Property[] = [];
  public reservations: Reservation[] = [];
  public buildings: Building[] = [];
  public teams: Team[] = [];
  public suppliers: Supplier[] = [];
  public historicalIncidents: HistoricalIncidentRecord[] = [];
  public technicians: Technician[] = [];
  public tribalMemory: TribalMemoryCard[] = [];
  public incidents: Incident[] = [];
  public workOrders: WorkOrder[] = [];
  public knowledgeRecords: KnowledgeRecord[] = [];
  public preventiveRecommendations: PreventiveRecommendation[] = [];
  public auditEvents: AuditEvent[] = [];
  public preventiveTickets: Ticket[] = [];
  public events: ClickHouseEvent[] = [];
  public campaignStates = new Map<string, CampaignOverrideState>();

  private incidentCounter = 40;
  private ticketCounter = 204;
  private workOrderCounter = 301;

  constructor() {
    const persisted = localPersistence.load<PersistedStoreState>();
    if (persisted && Array.isArray(persisted.properties) && persisted.properties.length > 0) {
      this.hydrate(persisted);
    } else {
      this.hydrate(buildFreshSeedState());
    }
  }

  private hydrate(state: PersistedStoreState): void {
    this.properties = state.properties;
    this.reservations = state.reservations;
    this.buildings = state.buildings;
    this.teams = state.teams;
    this.suppliers = state.suppliers;
    this.historicalIncidents = state.historicalIncidents;
    this.technicians = state.technicians;
    this.tribalMemory = state.tribalMemory;
    this.incidents = state.incidents;
    this.workOrders = state.workOrders;
    this.knowledgeRecords = state.knowledgeRecords;
    this.preventiveRecommendations = state.preventiveRecommendations;
    this.auditEvents = state.auditEvents;
    this.preventiveTickets = state.preventiveTickets;
    this.events = state.events;
    this.campaignStates = new Map(state.campaignStates ?? []);
    this.incidentCounter = state.incidentCounter ?? 40;
    this.ticketCounter = state.ticketCounter ?? 204;
    this.workOrderCounter = state.workOrderCounter ?? 301;
  }

  public persist(): void {
    localPersistence.save({
      properties: this.properties,
      reservations: this.reservations,
      buildings: this.buildings,
      teams: this.teams,
      suppliers: this.suppliers,
      historicalIncidents: this.historicalIncidents,
      technicians: this.technicians,
      tribalMemory: this.tribalMemory,
      incidents: this.incidents,
      workOrders: this.workOrders,
      knowledgeRecords: this.knowledgeRecords,
      preventiveRecommendations: this.preventiveRecommendations,
      auditEvents: this.auditEvents,
      preventiveTickets: this.preventiveTickets,
      events: this.events,
      campaignStates: Array.from(this.campaignStates.entries()),
      incidentCounter: this.incidentCounter,
      ticketCounter: this.ticketCounter,
      workOrderCounter: this.workOrderCounter,
    });
  }

  public resetToSeed(): void {
    localPersistence.clear();
    this.hydrate(buildFreshSeedState());
    this.persist();
  }

  public nextIncidentId(): string {
    this.incidentCounter += 1;
    return `INC-2026-0${this.incidentCounter}`;
  }

  public nextTicketId(): string {
    this.ticketCounter += 1;
    return `TKT-${this.ticketCounter}`;
  }

  public nextWorkOrderId(): string {
    this.workOrderCounter += 1;
    return `WO-2026-${this.workOrderCounter}`;
  }

  public getProperty(propertyId: string): Property | undefined {
    return this.properties.find((p) => p.id === propertyId || p.code === propertyId);
  }

  public getBuilding(buildingId?: string): Building | undefined {
    if (!buildingId) return undefined;
    return this.buildings.find((b) => b.id === buildingId);
  }

  public getReservation(reservationId: string): Reservation | undefined {
    return this.reservations.find((r) => r.id === reservationId);
  }

  public getIncident(incidentId: string): Incident | undefined {
    return this.incidents.find((i) => i.id === incidentId);
  }

  public getWorkOrder(workOrderId: string): WorkOrder | undefined {
    return this.workOrders.find((w) => w.id === workOrderId);
  }

  public getWorkOrderByIncident(incidentId: string): WorkOrder | undefined {
    return this.workOrders.find((w) => w.incidentId === incidentId);
  }

  public getDemoScenarios() {
    return DEMO_SCENARIOS;
  }

  public appendAuditEvent(params: {
    incidentId: string;
    workOrderId?: string;
    propertyId?: string;
    action: string;
    actor: string;
    actorRole: UserRole | 'system';
    fromState?: ResolutionLifecycleState | null;
    toState?: ResolutionLifecycleState;
    detail: string;
    metadata?: Record<string, string | number | boolean>;
  }): AuditEvent {
    const entry: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      incidentId: params.incidentId,
      workOrderId: params.workOrderId,
      propertyId: params.propertyId,
      action: params.action,
      actor: params.actor,
      actorRole: params.actorRole,
      fromState: params.fromState,
      toState: params.toState,
      detail: params.detail,
      metadata: params.metadata,
      timestamp: new Date().toISOString(),
    };
    this.auditEvents.unshift(entry);
    if (this.auditEvents.length > 500) {
      this.auditEvents.length = 500;
    }
    return entry;
  }

  /**
   * Advances an incident strictly through the deterministic 11-state finite state machine.
   */
  public transitionIncidentState(params: {
    incident: Incident;
    toState: ResolutionLifecycleState;
    actor: string;
    actorRole: UserRole | 'system';
    reason: string;
    guardCtx?: TransitionGuardContext;
  }): Incident {
    const fromState: ResolutionLifecycleState = params.incident.lifecycleState ?? 'Delegated';
    assertValidLifecycleTransition(fromState, params.toState, params.guardCtx);

    const entry = createLifecycleEntry({
      from: fromState,
      to: params.toState,
      actor: params.actor,
      reason: params.reason,
    });

    params.incident.lifecycleState = params.toState;
    params.incident.lifecycleHistory = [...(params.incident.lifecycleHistory ?? []), entry];
    params.incident.status = mapLifecycleToLegacyStatus(
      params.toState,
      Boolean(params.incident.workOrderId || params.incident.ticket)
    );
    params.incident.updatedAt = entry.timestamp;

    if (params.toState === 'Closed' && !params.incident.resolvedAt) {
      params.incident.resolvedAt = entry.timestamp;
      params.incident.resolutionMinutes = Math.max(
        2,
        Math.round(
          (new Date(entry.timestamp).getTime() - new Date(params.incident.createdAt).getTime()) /
            60000
        )
      );
    }

    this.appendAuditEvent({
      incidentId: params.incident.id,
      workOrderId: params.incident.workOrderId,
      propertyId: params.incident.propertyId,
      action: `lifecycle_${params.toState.toLowerCase()}`,
      actor: params.actor,
      actorRole: params.actorRole,
      fromState,
      toState: params.toState,
      detail: params.reason,
    });

    this.persist();
    return params.incident;
  }

  public createWorkOrderForIncident(params: {
    incident: Incident;
    property: Property;
    technician?: Technician;
    team?: Team;
    reason: string;
  }): WorkOrder {
    const existing = this.getWorkOrderByIncident(params.incident.id);
    if (existing) return existing;

    const role = params.incident.diagnosis?.recommendedTechRole ?? 'heating_hvac';
    const tech =
      params.technician ?? selectBestTechnician(this.technicians, role, params.property.district);
    const team =
      params.team ??
      this.teams.find((t) => t.technicianIds.includes(tech.id)) ??
      this.teams[0];
    const building = this.getBuilding(params.property.buildingId);
    const propertyHistory = this.historicalIncidents.filter(
      (h) => h.propertyId === params.property.id || h.district === params.property.district
    );

    const brief = runTechnicianSupportAgent({
      property: params.property,
      diagnosis: params.incident.diagnosis ?? {
        summary: params.incident.title,
        detectedDevice: params.property.assets[0]?.model ?? 'Apartment Equipment',
        detectedErrorCode: 'OPS_FAULT',
        rootCause: 'Pending on-site technician diagnosis.',
        severity: params.incident.severity,
        safetyClass: 'specialist_only',
        canSelfFixSafely: false,
        confidenceScore: 0.8,
        estimatedDispatchCostEur: tech.callOutFeeEur,
        recommendedLayer: 'orchestration',
        guestReply: '',
        selfFixSteps: [],
        internalOpsNote: '',
        recommendedTechRole: role,
        modelUsed: 'deterministic',
      },
      historicalIncidents: propertyHistory.slice(0, 4),
      buildingName: building?.name,
    });

    const now = new Date();
    const slaMinutes = params.incident.policy?.slaTargetMinutes ?? team.onCallSlaMinutes ?? 30;
    const woId = this.nextWorkOrderId();
    const primaryAsset =
      params.property.assets.find((a) => a.category === 'heating') ?? params.property.assets[0];

    const workOrder: WorkOrder = {
      id: woId,
      incidentId: params.incident.id,
      propertyId: params.property.id,
      propertyCode: params.property.code,
      propertyName: params.property.name,
      buildingId: params.property.buildingId,
      buildingName: building?.name ?? params.property.buildingName,
      address: params.property.address,
      accessInstructions: brief.accessInstructions,
      teamId: team.id,
      teamName: team.name,
      assignedTechnicianId: tech.id,
      assignedTechnicianName: tech.name,
      assignedTechnicianCompany: tech.company,
      status: 'assigned',
      priority: params.incident.severity,
      reportedSymptoms: params.incident.messages[0]?.text ?? params.incident.title,
      equipmentModel:
        params.incident.diagnosis?.detectedDevice ?? primaryAsset?.model ?? 'Building Equipment',
      equipmentLocation: primaryAsset?.locationInUnit ?? 'Utility cabinet',
      previousIncidentsSummary: brief.previousIncidentsSummary,
      diagnosticChecklist: brief.diagnosticChecklist,
      safetyInstructions: brief.safetyInstructions,
      requiredCompletionEvidence: brief.requiredCompletionEvidence,
      diagnosisNotes: '',
      technicianNotes: [],
      partsUsed: [],
      actionsTaken: [],
      evidence: [],
      estimatedCostEur: tech.callOutFeeEur,
      slaDeadlineIso: new Date(now.getTime() + slaMinutes * 60 * 1000).toISOString(),
      reassignmentHistory: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.workOrders.unshift(workOrder);
    params.incident.workOrderId = woId;

    // Keep legacy ticket synchronized for existing Command Center / OperationsPanel views
    if (!params.incident.ticket) {
      params.incident.ticket = {
        id: woId,
        incidentId: params.incident.id,
        propertyCode: params.property.code,
        title: `${params.property.code} · ${workOrder.equipmentModel}`,
        priority: params.incident.severity,
        status: 'dispatched',
        kind: 'reactive_incident',
        ownerId: tech.id,
        ownerName: tech.name,
        ownerCompany: tech.company,
        ownerRole: tech.role,
        etaMinutes: tech.avgEtaMinutes,
        estimatedCostEur: tech.callOutFeeEur,
        slaDeadlineIso: workOrder.slaDeadlineIso,
        ackReceived: false,
        handoffs: [
          {
            id: `ho-${Date.now()}`,
            timestamp: now.toISOString(),
            fromOwner: 'ResolutionCoordinatorAgent',
            toOwner: `${tech.name} (${tech.company})`,
            reason: params.reason,
          },
        ],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
    }

    this.appendAuditEvent({
      incidentId: params.incident.id,
      workOrderId: woId,
      propertyId: params.property.id,
      action: 'work_order_created',
      actor: 'ResolutionCoordinatorAgent',
      actorRole: 'system',
      detail: `Created work order ${woId} assigned to ${tech.name} (${team.name}). ${params.reason}`,
    });

    this.persist();
    return workOrder;
  }

  public addWorkOrderEvidence(
    workOrderId: string,
    payload: {
      kind: EvidenceAttachment['kind'];
      label: string;
      valueOrUrl: string;
      uploadedBy: string;
    }
  ): EvidenceAttachment {
    const wo = this.getWorkOrder(workOrderId);
    if (!wo) {
      throw new Error(`Work order ${workOrderId} not found.`);
    }

    const attachment: EvidenceAttachment = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workOrderId: wo.id,
      incidentId: wo.incidentId,
      kind: payload.kind,
      label: payload.label.trim().slice(0, 140),
      valueOrUrl: payload.valueOrUrl.trim().slice(0, 1000),
      uploadedBy: payload.uploadedBy.trim().slice(0, 120),
      uploadedAt: new Date().toISOString(),
    };

    wo.evidence.push(attachment);
    wo.updatedAt = attachment.uploadedAt;

    this.appendAuditEvent({
      incidentId: wo.incidentId,
      workOrderId: wo.id,
      propertyId: wo.propertyId,
      action: 'work_order_evidence_uploaded',
      actor: payload.uploadedBy,
      actorRole: 'technician',
      detail: `Attached ${attachment.kind} evidence: ${attachment.label}`,
    });

    this.persist();
    return attachment;
  }

  public reassignWorkOrderAfterRejection(
    workOrder: WorkOrder,
    reason: string
  ): { workOrder: WorkOrder; backupTechnician: Technician } {
    const property = this.getProperty(workOrder.propertyId);
    const currentTech = this.technicians.find((t) => t.id === workOrder.assignedTechnicianId);
    const role = currentTech?.role ?? 'heating_hvac';
    const backup = selectBestTechnician(
      this.technicians,
      role,
      property?.district ?? 'Prenzlauer Berg',
      workOrder.assignedTechnicianId
    );

    const nowIso = new Date().toISOString();
    workOrder.reassignmentHistory.push({
      fromTechnicianId: workOrder.assignedTechnicianId,
      fromTechnicianName: workOrder.assignedTechnicianName,
      toTechnicianId: backup.id,
      toTechnicianName: backup.name,
      reason,
      timestamp: nowIso,
    });
    workOrder.rejectionReason = reason;
    workOrder.assignedTechnicianId = backup.id;
    workOrder.assignedTechnicianName = backup.name;
    workOrder.assignedTechnicianCompany = backup.company;
    workOrder.status = 'assigned';
    workOrder.estimatedCostEur = backup.callOutFeeEur;
    workOrder.updatedAt = nowIso;

    const incident = this.getIncident(workOrder.incidentId);
    if (incident?.ticket) {
      incident.ticket.ownerId = backup.id;
      incident.ticket.ownerName = backup.name;
      incident.ticket.ownerCompany = backup.company;
      incident.ticket.status = 'reassigned';
      incident.ticket.updatedAt = nowIso;
      incident.ticket.handoffs.push({
        id: `ho-${Date.now()}`,
        timestamp: nowIso,
        fromOwner: currentTech?.name ?? 'Previous Technician',
        toOwner: `${backup.name} (${backup.company})`,
        reason,
      });
    }

    this.appendAuditEvent({
      incidentId: workOrder.incidentId,
      workOrderId: workOrder.id,
      propertyId: workOrder.propertyId,
      action: 'work_order_reassigned',
      actor: 'ResolutionCoordinatorAgent',
      actorRole: 'system',
      detail: `Reassigned ${workOrder.id} from ${currentTech?.name ?? 'tech'} to ${backup.name}: ${reason}`,
    });

    this.persist();
    return { workOrder, backupTechnician: backup };
  }

  public getRecurrenceClusters(): RecurrenceCluster[] {
    return computeRecurrenceClusters({
      properties: this.properties,
      reservations: this.reservations,
      suppliers: this.suppliers,
      historicalIncidents: this.historicalIncidents,
      liveIncidents: this.incidents,
      campaignStates: this.campaignStates,
    });
  }

  public getOperationalGraph(): OperationalGraphSnapshot {
    return buildOperationalResolutionGraph({
      properties: this.properties,
      suppliers: this.suppliers,
      technicians: this.technicians,
      historicalIncidents: this.historicalIncidents,
      liveIncidents: this.incidents,
      tribalMemory: this.tribalMemory,
    });
  }

  public correlateIncidentAcrossPortfolio(
    incident: Incident,
    property: Property
  ): PortfolioCorrelationAlert | undefined {
    const clusters = this.getRecurrenceClusters();
    return findPortfolioCorrelationForIncident(incident, property, clusters);
  }

  public async recordEvent(params: {
    incidentId: string;
    propertyCode: string;
    district: string;
    eventType: ClickHouseEvent['eventType'];
    actor: string;
    latencyMs: number;
    estimatedSavingsEur?: number;
    detail: string;
  }): Promise<ClickHouseEvent> {
    const event: ClickHouseEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      incidentId: params.incidentId,
      propertyCode: params.propertyCode,
      district: params.district,
      eventType: params.eventType,
      actor: params.actor,
      latencyMs: params.latencyMs,
      estimatedSavingsEur: params.estimatedSavingsEur ?? 0,
      detail: params.detail,
      timestamp: new Date().toISOString(),
      persistedToClickHouse: false,
    };

    const persisted = await persistEventToClickHouse(event);
    event.persistedToClickHouse = persisted;
    this.events.unshift(event);
    if (this.events.length > 200) {
      this.events.length = 200;
    }
    this.persist();
    return event;
  }

  public createOrUpdateTicketForIncident(
    incident: Incident,
    property: Property,
    reason: string,
    overrideRole?: Technician['role']
  ): Ticket {
    const role = overrideRole ?? incident.diagnosis?.recommendedTechRole ?? 'maintenance';
    const tech = selectBestTechnician(this.technicians, role, property.district);
    const slaMinutes = incident.policy?.slaTargetMinutes ?? 30;
    const now = new Date();
    const slaDeadline = new Date(now.getTime() + slaMinutes * 60 * 1000).toISOString();

    const ticket: Ticket = {
      id: incident.ticket?.id ?? this.nextTicketId(),
      incidentId: incident.id,
      propertyCode: property.code,
      title: `${property.code} · ${incident.diagnosis?.detectedDevice ?? incident.title}`,
      priority: incident.severity,
      status: 'dispatched',
      kind: 'reactive_incident',
      ownerId: tech.id,
      ownerName: tech.name,
      ownerCompany: tech.company,
      ownerRole: tech.role,
      etaMinutes: tech.avgEtaMinutes,
      estimatedCostEur: tech.callOutFeeEur,
      slaDeadlineIso: slaDeadline,
      ackReceived: true,
      handoffs: incident.ticket?.handoffs ?? [
        {
          id: `ho-${Date.now()}`,
          timestamp: now.toISOString(),
          fromOwner: 'Arbio Autonomous Orchestrator',
          toOwner: `${tech.name} (${tech.company})`,
          reason,
        },
      ],
      createdAt: incident.ticket?.createdAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
    };

    incident.ticket = ticket;
    incident.status = 'escalated';
    incident.updatedAt = now.toISOString();

    // Ensure a matching structured WorkOrder exists for the Technician Workspace
    if (!this.getWorkOrderByIncident(incident.id)) {
      this.createWorkOrderForIncident({
        incident,
        property,
        technician: tech,
        reason,
      });
    }

    this.persist();
    return ticket;
  }

  public async executePreventiveCampaignAction(
    clusterId: string,
    decision: 'approve' | 'reject'
  ): Promise<{ cluster: RecurrenceCluster; ticket?: Ticket }> {
    const clusters = this.getRecurrenceClusters();
    const cluster = clusters.find((c) => c.id === clusterId);
    if (!cluster) {
      throw new Error('Recurrence cluster not found.');
    }

    const firstUnit = cluster.atRiskUnaffectedProperties[0];
    const targetCodes = cluster.atRiskUnaffectedProperties.map((u) => u.propertyCode);

    if (decision === 'reject') {
      this.campaignStates.set(clusterId, { status: 'rejected' });
      await this.recordEvent({
        incidentId: `PREV-${clusterId.slice(-6).toUpperCase()}`,
        propertyCode: targetCodes.join(', '),
        district: firstUnit?.district ?? 'Berlin',
        eventType: 'preventive_rejected',
        actor: 'Human Ops Manager',
        latencyMs: 18,
        detail: `Rejected preventive campaign for ${cluster.equipmentModel}; keeping units under observation.`,
      });
      const updated = this.getRecurrenceClusters().find((c) => c.id === clusterId)!;
      return { cluster: updated };
    }

    const techRole: Technician['role'] =
      cluster.category === 'heating'
        ? 'heating_hvac'
        : cluster.category === 'network'
          ? 'network_tech'
          : 'locksmith';

    const tech = selectBestTechnician(
      this.technicians,
      techRole,
      firstUnit?.district ?? 'Prenzlauer Berg'
    );

    const now = new Date();
    const ticketId = this.nextTicketId();
    const ticket: Ticket = {
      id: ticketId,
      incidentId: `PREV-${clusterId.slice(-6).toUpperCase()}`,
      propertyCode: targetCodes.join(', '),
      title: `Preventive Inspection Batch · ${cluster.equipmentModel}`,
      priority: 'high',
      status: 'dispatched',
      kind: 'preventive_campaign',
      affectedPropertyCodes: targetCodes,
      ownerId: tech.id,
      ownerName: tech.name,
      ownerCompany: tech.company,
      ownerRole: tech.role,
      etaMinutes: 90,
      estimatedCostEur: cluster.estimatedPreventiveCostEur,
      slaDeadlineIso: new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(),
      ackReceived: true,
      handoffs: [
        {
          id: `ho-prev-${Date.now()}`,
          timestamp: now.toISOString(),
          fromOwner: 'Arbio Predictive Intelligence',
          toOwner: `${tech.name} (${tech.company})`,
          reason: `Approved consolidated preventive sweep for ${targetCodes.length} at-risk units (${targetCodes.join(', ')}).`,
        },
      ],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.preventiveTickets.unshift(ticket);
    this.campaignStates.set(clusterId, { status: 'approved', ticketId });

    // Sync matching building preventive recommendation if applicable
    const matchingRec = this.preventiveRecommendations.find(
      (r) => r.equipmentModel === cluster.equipmentModel && r.status === 'pending'
    );
    if (matchingRec) {
      matchingRec.status = 'approved';
      matchingRec.approvedBy = 'Human Ops Manager';
      matchingRec.generatedWorkOrderId = ticketId;
      matchingRec.updatedAt = now.toISOString();
    }

    await this.recordEvent({
      incidentId: ticket.incidentId,
      propertyCode: targetCodes.join(', '),
      district: firstUnit?.district ?? 'Berlin',
      eventType: 'preventive_approved',
      actor: 'Human Ops Manager',
      latencyMs: 26,
      estimatedSavingsEur: cluster.estimatedAvoidedCostEur,
      detail: `Approved preventive sweep ${ticketId} for ${targetCodes.join(', ')} (${cluster.equipmentModel}). Simulated net avoidance €${cluster.estimatedAvoidedCostEur}.`,
    });

    const updated = this.getRecurrenceClusters().find((c) => c.id === clusterId)!;
    return { cluster: updated, ticket };
  }

  public reassignTicketOwner(incident: Incident, property: Property, reason: string): Ticket {
    if (!incident.ticket) {
      return this.createOrUpdateTicketForIncident(incident, property, reason);
    }

    const previousOwner = `${incident.ticket.ownerName} (${incident.ticket.ownerCompany})`;
    const backupTech = selectBestTechnician(
      this.technicians,
      incident.ticket.ownerRole,
      property.district,
      incident.ticket.ownerId
    );

    const nowIso = new Date().toISOString();
    incident.ticket.ownerId = backupTech.id;
    incident.ticket.ownerName = backupTech.name;
    incident.ticket.ownerCompany = backupTech.company;
    incident.ticket.ownerRole = backupTech.role;
    incident.ticket.etaMinutes = backupTech.avgEtaMinutes;
    incident.ticket.estimatedCostEur = backupTech.callOutFeeEur;
    incident.ticket.status = 'reassigned';
    incident.ticket.ackReceived = true;
    incident.ticket.updatedAt = nowIso;
    incident.ticket.handoffs.push({
      id: `ho-${Date.now()}`,
      timestamp: nowIso,
      fromOwner: previousOwner,
      toOwner: `${backupTech.name} (${backupTech.company})`,
      reason,
    });

    incident.status = 'reassigned';
    incident.updatedAt = nowIso;

    const wo = this.getWorkOrderByIncident(incident.id);
    if (wo) {
      wo.assignedTechnicianId = backupTech.id;
      wo.assignedTechnicianName = backupTech.name;
      wo.assignedTechnicianCompany = backupTech.company;
      wo.updatedAt = nowIso;
    }

    this.persist();
    return incident.ticket;
  }

  public importPortfolioDataset(payload: Partial<ArbioPortfolioDataset>): {
    propertiesCount: number;
    reservationsCount: number;
    techniciansCount: number;
    memoryCount: number;
  } {
    if (Array.isArray(payload.properties) && payload.properties.length > 0) {
      this.properties = payload.properties;
    }
    if (Array.isArray(payload.reservations) && payload.reservations.length > 0) {
      this.reservations = payload.reservations;
    }
    if (Array.isArray(payload.technicians) && payload.technicians.length > 0) {
      this.technicians = payload.technicians;
    }
    if (Array.isArray(payload.suppliers) && payload.suppliers.length > 0) {
      this.suppliers = payload.suppliers;
    }
    if (Array.isArray(payload.historicalIncidents) && payload.historicalIncidents.length > 0) {
      this.historicalIncidents = payload.historicalIncidents;
    }
    if (Array.isArray(payload.tribalMemory) && payload.tribalMemory.length > 0) {
      this.tribalMemory = payload.tribalMemory;
    }

    this.persist();
    return {
      propertiesCount: this.properties.length,
      reservationsCount: this.reservations.length,
      techniciansCount: this.technicians.length,
      memoryCount: this.tribalMemory.length,
    };
  }

  /**
   * Computes the North Star Metric (Verified Problem Resolution Rate) + all 9 supporting KPIs
   * strictly from actual transactional records in the store (zero fabricated business claims).
   */
  public getResolutionAnalytics(): ResolutionAnalyticsSummary {
    const allIncidents = this.incidents;
    const totalCount = allIncidents.length;
    const verifiedClosed = allIncidents.filter(
      (i) =>
        (i.lifecycleState === 'Closed' || i.status === 'resolved') &&
        i.customerConfirmed !== false
    );
    const verifiedProblemResolutionRatePct =
      totalCount > 0 ? Math.round((verifiedClosed.length / totalCount) * 100) : 0;

    const firstResponses = allIncidents
      .map((i) => i.firstResponseSeconds)
      .filter((s): s is number => typeof s === 'number' && s >= 0);
    const timeToFirstResponseSec =
      firstResponses.length > 0
        ? Math.round(firstResponses.reduce((a, b) => a + b, 0) / firstResponses.length)
        : 0;

    const resolvedDurations = verifiedClosed
      .map((i) => i.resolutionMinutes)
      .filter((m): m is number => typeof m === 'number' && m > 0);
    const meanTimeToResolutionMin =
      resolvedDurations.length > 0
        ? Math.round(resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length)
        : 0;

    const reopenedCount = allIncidents.filter((i) => (i.reopenCount ?? 0) > 0).length;
    const firstTimeResolvedCount = verifiedClosed.filter((i) => (i.reopenCount ?? 0) === 0).length;
    const firstTimeResolutionRatePct =
      verifiedClosed.length > 0
        ? Math.round((firstTimeResolvedCount / verifiedClosed.length) * 100)
        : 0;

    const verificationAttempts = allIncidents.filter(
      (i) =>
        i.lifecycleState === 'AwaitingVerification' ||
        i.lifecycleState === 'Resolved' ||
        i.lifecycleState === 'Learning' ||
        i.lifecycleState === 'PreventionAnalysis' ||
        i.lifecycleState === 'Closed' ||
        (i.reopenCount ?? 0) > 0
    );
    const customerConfirmationRatePct =
      verificationAttempts.length > 0
        ? Math.round((verifiedClosed.length / verificationAttempts.length) * 100)
        : 0;

    const reopenedIncidentRatePct =
      totalCount > 0 ? Math.round((reopenedCount / totalCount) * 100) : 0;

    const completedWorkOrders = this.workOrders.filter((w) => w.status === 'completed');
    const totalResolutionSpend = completedWorkOrders.reduce(
      (sum, w) => sum + (w.actualCostEur ?? w.estimatedCostEur),
      0
    );
    const costPerResolutionEur =
      verifiedClosed.length > 0 ? Math.round(totalResolutionSpend / verifiedClosed.length) : 0;

    const recurringHistorical = this.historicalIncidents.filter(
      (h) => h.outcomeStatus === 'recurring_after_fix'
    ).length;
    const preventableRecurrenceRatePct =
      this.historicalIncidents.length > 0
        ? Math.round((recurringHistorical / this.historicalIncidents.length) * 100)
        : 0;

    const incidentsUsingKnowledge = allIncidents.filter((i) =>
      i.evidence.some((e) => e.source === 'Cognee' || e.source === 'ResolutionGraph')
    ).length;
    const knowledgeReuseRatePct =
      totalCount > 0 ? Math.round((incidentsUsingKnowledge / totalCount) * 100) : 0;

    const decidedRecs = this.preventiveRecommendations.filter((r) => r.status !== 'pending');
    const approvedRecs = decidedRecs.filter((r) => r.status === 'approved').length;
    const preventiveRecommendationsAcceptedPct =
      decidedRecs.length > 0 ? Math.round((approvedRecs / decidedRecs.length) * 100) : 0;

    const lifecycleDistribution = RESOLUTION_LIFECYCLE_STATES.reduce(
      (acc, state) => {
        acc[state] = allIncidents.filter((i) => (i.lifecycleState ?? 'Delegated') === state).length;
        return acc;
      },
      {} as Record<ResolutionLifecycleState, number>
    );

    return {
      datasetDisclaimer:
        'Computed directly from active and seeded synthetic Berlin portfolio records (no fabricated production claims).',
      northStar: {
        name: 'Verified Problem Resolution Rate',
        verifiedProblemResolutionRatePct,
        verifiedClosedCount: verifiedClosed.length,
        totalIncidentsCount: totalCount,
      },
      supportingMetrics: {
        timeToFirstResponseSec,
        meanTimeToResolutionMin,
        firstTimeResolutionRatePct,
        customerConfirmationRatePct,
        reopenedIncidentRatePct,
        costPerResolutionEur,
        preventableRecurrenceRatePct,
        knowledgeReuseRatePct,
        preventiveRecommendationsAcceptedPct,
      },
      lifecycleDistribution,
      workOrderSummary: {
        total: this.workOrders.length,
        assigned: this.workOrders.filter((w) => w.status === 'assigned').length,
        accepted: this.workOrders.filter((w) => w.status === 'accepted').length,
        inProgress: this.workOrders.filter((w) => w.status === 'in_progress').length,
        completed: completedWorkOrders.length,
        rejected: this.workOrders.filter((w) => w.status === 'rejected').length,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  public getAnalyticsSummary(): AnalyticsSummary {
    const totalIncidents = this.incidents.length;
    const resolved = this.incidents.filter(
      (i) => i.status === 'resolved' || i.lifecycleState === 'Closed'
    );
    const activeIncidents = totalIncidents - resolved.length;
    const deflected = resolved.filter((i) => i.deflectedAutonomously).length;

    const avgResolutionMinutes =
      resolved.length > 0
        ? Math.round(
            resolved.reduce((acc, i) => acc + (i.resolutionMinutes ?? 5), 0) / resolved.length
          )
        : 5;

    const baselineResolutionMinutes =
      this.historicalIncidents.length > 0
        ? Math.round(
            this.historicalIncidents.reduce((sum, h) => sum + h.resolutionMinutes, 0) /
              this.historicalIncidents.length
          )
        : 58;

    const resolutionImprovementPct =
      baselineResolutionMinutes > 0
        ? Math.max(
            0,
            Math.round(
              ((baselineResolutionMinutes - avgResolutionMinutes) / baselineResolutionMinutes) *
                100
            )
          )
        : 0;

    const totalMeasuredSavingsEur = this.events
      .filter((e) => e.eventType !== 'preventive_approved')
      .reduce((acc, ev) => acc + (ev.estimatedSavingsEur || 0), 0);

    const clusters = this.getRecurrenceClusters();
    const simulatedPreventiveSavingsEur = clusters
      .filter((c) => c.campaignStatus !== 'rejected')
      .reduce((acc, c) => acc + c.estimatedAvoidedCostEur, 0);

    const historicalRecurringSpendEur = this.historicalIncidents.reduce(
      (sum, h) => sum + h.costEur,
      0
    );

    const revenueProtectedEur = this.reservations.reduce(
      (acc, r) => acc + r.bookingValueEur,
      0
    );

    const districtMap = new Map<
      string,
      {
        propertiesCount: number;
        incidents: number;
        deflected: number;
        totalMin: number;
        resolvedCount: number;
        recurringSpendEur: number;
        savingsEur: number;
      }
    >();

    for (const prop of this.properties) {
      const curr = districtMap.get(prop.district) ?? {
        propertiesCount: 0,
        incidents: 0,
        deflected: 0,
        totalMin: 0,
        resolvedCount: 0,
        recurringSpendEur: 0,
        savingsEur: 0,
      };
      curr.propertiesCount += 1;
      districtMap.set(prop.district, curr);
    }

    for (const h of this.historicalIncidents) {
      const entry = districtMap.get(h.district);
      if (entry) {
        entry.incidents += 1;
        entry.recurringSpendEur += h.costEur;
      }
    }

    for (const inc of this.incidents) {
      const prop = this.getProperty(inc.propertyId);
      const district = prop?.district ?? 'Berlin';
      const entry = districtMap.get(district);
      if (!entry) continue;
      entry.incidents += 1;
      if (inc.status === 'resolved' || inc.lifecycleState === 'Closed') {
        entry.resolvedCount += 1;
        entry.totalMin += inc.resolutionMinutes ?? 5;
        if (inc.deflectedAutonomously) entry.deflected += 1;
      }
    }

    for (const ev of this.events) {
      const entry = districtMap.get(ev.district);
      if (entry) {
        entry.savingsEur += ev.estimatedSavingsEur || 0;
      }
    }

    const districtBreakdown = Array.from(districtMap.entries()).map(([district, stats]) => ({
      district,
      propertiesCount: stats.propertiesCount,
      incidents: stats.incidents,
      deflected: stats.deflected,
      avgMinutes:
        stats.resolvedCount > 0 ? Math.round(stats.totalMin / stats.resolvedCount) : 0,
      recurringSpendEur: stats.recurringSpendEur,
      savingsEur: stats.savingsEur,
    }));

    const providers = getProviderStatuses();
    const clickHouseProvider = providers.find((p) => p.provider === 'ClickHouse');

    const policyGatesEnforced =
      this.events.filter((e) => e.eventType === 'policy_gated').length +
      this.incidents.filter((i) => Boolean(i.policy)).length;
    const humanApprovalsLogged = this.events.filter(
      (e) =>
        e.eventType === 'human_approved' ||
        e.eventType === 'human_rejected' ||
        e.eventType === 'preventive_approved' ||
        e.eventType === 'preventive_rejected'
    ).length;

    const ratedIncidents = this.incidents.filter((i) => Boolean(i.adoptionFeedback));
    const helpfulCount = ratedIncidents.filter(
      (i) => i.adoptionFeedback?.rating === 'helpful'
    ).length;
    const adoptionHelpfulPct =
      ratedIncidents.length > 0 ? Math.round((helpfulCount / ratedIncidents.length) * 100) : 100;

    return {
      totalIncidents,
      historicalIncidentsCount: this.historicalIncidents.length,
      activeIncidents,
      resolvedIncidents: resolved.length,
      autonomousDeflectionRatePct:
        resolved.length > 0 ? Math.round((deflected / resolved.length) * 100) : 0,
      avgResolutionMinutes,
      baselineResolutionMinutes,
      resolutionImprovementPct,
      totalMeasuredSavingsEur,
      simulatedPreventiveSavingsEur,
      historicalRecurringSpendEur,
      revenueProtectedEur,
      slaCompliancePct: 100,
      policyGatesEnforced,
      humanApprovalsLogged,
      adoptionFeedbackCount: ratedIncidents.length,
      adoptionHelpfulPct,
      clickHouseMode: clickHouseProvider?.mode ?? 'sandbox',
      districtBreakdown,
      recentEvents: this.events.slice(0, 30),
    };
  }
}

export const opsStore = new ArbioOpsStore();
