export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
  | 'intake'
  | 'triaged'
  | 'self_fix_guided'
  | 'awaiting_approval'
  | 'escalated'
  | 'reassigned'
  | 'resolved';

export type SafetyClass = 'safe_self_fix' | 'supervised_reset' | 'specialist_only';

export type ResolutionLayer = 'autonomous' | 'copilot' | 'orchestration';

export type EpistemicStatus = 'observed' | 'dataset_derived' | 'hypothesis' | 'verified';

export type ProviderMode = 'live' | 'sandbox';

export interface ProviderStatus {
  provider: string;
  role: string;
  mode: ProviderMode;
  connected: boolean;
  endpoint: string;
  lastSuccessfulCall?: string;
  error?: string;
}

export interface CognitiveMemoryStatus {
  engine: 'Cognee Cloud' | 'Local ORG Mirror';
  mode: ProviderMode;
  connected: boolean;
  datasetName: string;
  totalPlaybooks: number;
  syncedPlaybooks: number;
  verifiedOutcomesMapped: number;
  graphNodesLinked: number;
  lastSyncAt?: string;
  lastQueryAt?: string;
  lastError?: string;
}

export interface Supplier {
  id: string;
  name: string;
  category: 'heating' | 'network' | 'access' | 'appliance' | 'electrical';
  batchTag: string;
  warrantyActive: boolean;
  city: string;
}

export interface Asset {
  id: string;
  name: string;
  category: 'heating' | 'network' | 'access' | 'appliance' | 'electrical';
  model: string;
  supplierId?: string;
  installBatch?: string;
  locationInUnit: string;
  knownQuirk?: string;
}

export type PmsPlatform = 'Apaleo' | 'Hostaway' | 'Smoobu' | 'Mews';

export interface Property {
  id: string;
  code: string;
  name: string;
  buildingId?: string;
  buildingName?: string;
  district: string;
  address: string;
  accessInstructions?: string;
  acquiredPortfolio: string;
  acquisitionDate: string;
  pmsPlatform?: PmsPlatform;
  occupancyPct?: number;
  ownerGroup?: string;
  ownerRetentionStatus?: 'healthy' | 'watch' | 'at_risk';
  wifiSsid: string;
  accessType: string;
  nightlyRateEur: number;
  assets: Asset[];
}

export interface Reservation {
  id: string;
  propertyId: string;
  guestName: string;
  guestLanguage: 'en' | 'de';
  guestTier: 'standard' | 'business' | 'vip';
  checkIn: string;
  checkOut: string;
  bookingChannel: 'Airbnb' | 'Booking.com' | 'Direct';
  bookingValueEur: number;
  purpose: string;
}

export interface Technician {
  id: string;
  name: string;
  role: 'maintenance' | 'locksmith' | 'heating_hvac' | 'cleaning_ops' | 'network_tech';
  company: string;
  districts: string[];
  avgEtaMinutes: number;
  callOutFeeEur: number;
  availability: 'available' | 'busy' | 'on_call';
  phoneMasked: string;
  hasMasterKey: boolean;
}

export interface HistoricalIncidentRecord {
  id: string;
  propertyId: string;
  propertyCode: string;
  district: string;
  assetModel: string;
  category: Asset['category'];
  symptom: string;
  rootCause: string;
  resolution: string;
  technicianId: string;
  technicianName: string;
  costEur: number;
  resolutionMinutes: number;
  outcomeStatus: 'verified' | 'recurring_after_fix';
  occurredAt: string;
}

export interface ChatMessage {
  id: string;
  sender: 'guest' | 'arbio_ai' | 'ops_copilot' | 'system';
  text: string;
  timestamp: string;
  imageUrl?: string;
  channel?: 'chat' | 'voice' | 'photo';
  audioReady?: boolean;
}

export interface EvidenceItem {
  id: string;
  source: 'Cognee' | 'Tavily' | 'PropertyOntology' | 'ResolutionGraph';
  title: string;
  snippet: string;
  url?: string;
  confidence: number;
  liveApi: boolean;
  epistemicStatus?: EpistemicStatus;
}

export interface GeminiDiagnosis {
  summary: string;
  detectedDevice: string;
  detectedErrorCode: string;
  rootCause: string;
  severity: IncidentSeverity;
  safetyClass: SafetyClass;
  canSelfFixSafely: boolean;
  confidenceScore: number;
  estimatedDispatchCostEur: number;
  recommendedLayer: ResolutionLayer;
  guestReply: string;
  selfFixSteps: string[];
  internalOpsNote: string;
  recommendedTechRole: Technician['role'];
  modelUsed: string;
}

export interface PolicyCheck {
  id: string;
  ruleName: string;
  passed: boolean;
  detail: string;
  actionImpact: 'allow' | 'require_human_approval' | 'block_self_fix';
}

export interface PolicyDecision {
  allowedAction: 'autonomous_self_fix' | 'copilot_approval_required' | 'immediate_specialist_dispatch';
  requiresHumanApproval: boolean;
  autoApproveBudgetLimitEur: number;
  estimatedCostEur: number;
  slaTargetMinutes: number;
  checks: PolicyCheck[];
  rationale: string;
}

export interface TicketHandoff {
  id: string;
  timestamp: string;
  fromOwner: string;
  toOwner: string;
  reason: string;
}

export interface Ticket {
  id: string;
  incidentId: string;
  propertyCode: string;
  title: string;
  priority: IncidentSeverity;
  status: 'open' | 'dispatched' | 'reassigned' | 'completed';
  ownerId: string;
  ownerName: string;
  ownerCompany: string;
  ownerRole: Technician['role'];
  etaMinutes: number;
  estimatedCostEur: number;
  slaDeadlineIso: string;
  ackReceived: boolean;
  handoffs: TicketHandoff[];
  createdAt: string;
  updatedAt: string;
  kind?: 'reactive_incident' | 'preventive_campaign';
  affectedPropertyCodes?: string[];
}

export interface TribalMemoryCard {
  id: string;
  propertyId: string;
  propertyCode: string;
  district: string;
  category: Asset['category'];
  title: string;
  symptom: string;
  rootCause: string;
  verifiedResolution: string;
  safetyNote: string;
  source: 'seeded_acquisition' | 'learned_from_incident';
  syncedToCognee: boolean;
  linkedIncidentId?: string;
  mappedAssetModels?: string[];
  createdAt: string;
}

export interface ClickHouseEvent {
  id: string;
  incidentId: string;
  propertyCode: string;
  district: string;
  eventType:
    | 'incident_created'
    | 'ai_triaged'
    | 'policy_gated'
    | 'self_fix_sent'
    | 'human_approved'
    | 'human_rejected'
    | 'ticket_escalated'
    | 'owner_reassigned'
    | 'resolved'
    | 'memory_committed'
    | 'pattern_detected'
    | 'preventive_approved'
    | 'preventive_rejected'
    | 'adoption_feedback';
  actor: string;
  latencyMs: number;
  estimatedSavingsEur: number;
  detail: string;
  timestamp: string;
  persistedToClickHouse: boolean;
}

export interface PortfolioCorrelationAlert {
  clusterId: string;
  equipmentModel: string;
  totalUnitsWithEquipment: number;
  unitsWithHistoricalFailures: number;
  unaffectedAtRiskUnits: string[];
  estimatedAvoidedCostEur: number;
  headline: string;
  epistemicLabel: string;
}

export interface Incident {
  id: string;
  title: string;
  propertyId: string;
  reservationId: string;
  status: IncidentStatus;
  severity: IncidentSeverity;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolutionMinutes?: number;
  deflectedAutonomously: boolean;
  messages: ChatMessage[];
  evidence: EvidenceItem[];
  diagnosis?: GeminiDiagnosis;
  policy?: PolicyDecision;
  ticket?: Ticket;
  portfolioCorrelation?: PortfolioCorrelationAlert;
  draftMemoryCard?: Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'>;
  memoryCommittedId?: string;
  outcomeMappedToMemory?: boolean;
  outcomeMemorySyncedLive?: boolean;
  adoptionFeedback?: {
    rating: 'helpful' | 'needs_adjustment';
    role: 'ops_copilot' | 'technician';
    timestamp: string;
  };
  humanDecisionLog?: Array<{
    action: 'approved' | 'rejected' | 'reassigned' | 'verified';
    actor: string;
    reason: string;
    timestamp: string;
  }>;
  lifecycleState?: ResolutionLifecycleState;
  lifecycleHistory?: LifecycleTransitionEntry[];
  buildingId?: string;
  workOrderId?: string;
  customerConfirmed?: boolean;
  reopenCount?: number;
  firstResponseSeconds?: number;
  diagnosisRecord?: DiagnosisRecord;
  resolutionRecord?: ResolutionRecord;
  learningCompleted?: boolean;
  preventionAnalyzed?: boolean;
}

export interface DemoScenario {
  id: string;
  label: string;
  shortTitle: string;
  propertyId: string;
  reservationId: string;
  initialMessage: string;
  imageUrl: string;
  channel: 'photo' | 'voice' | 'chat';
  followUpFailurePrompt: string;
  followUpSuccessPrompt: string;
}

export interface GraphNode {
  id: string;
  type: 'property' | 'equipment' | 'incident' | 'technician' | 'supplier' | 'resolution';
  label: string;
  sublabel: string;
  district?: string;
  epistemicStatus: EpistemicStatus;
  metrics?: Record<string, string | number>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  epistemicStatus: EpistemicStatus;
}

export interface OperationalGraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: {
    properties: number;
    equipmentModels: number;
    historicalIncidents: number;
    liveIncidents: number;
    verifiedResolutions: number;
    suppliers: number;
  };
}

export interface RecurrenceCluster {
  id: string;
  equipmentModel: string;
  category: Asset['category'];
  supplierName: string;
  batchTag: string;
  totalPropertiesSharingModel: number;
  propertiesWithVerifiedFailures: Array<{
    propertyId: string;
    propertyCode: string;
    district: string;
    failureCount: number;
    totalSpendEur: number;
    lastFailureDate: string;
  }>;
  atRiskUnaffectedProperties: Array<{
    propertyId: string;
    propertyCode: string;
    name: string;
    district: string;
    nextGuestName: string;
    nextCheckIn: string;
    bookingValueAtRiskEur: number;
  }>;
  avgCostPerIncidentEur: number;
  historicalTotalSpendEur: number;
  estimatedPreventiveCostEur: number;
  estimatedAvoidedCostEur: number;
  confidenceScore: number;
  dominantRootCause: string;
  recommendedAction: string;
  evidenceSummary: Array<{
    statement: string;
    status: EpistemicStatus;
  }>;
  campaignStatus: 'pending' | 'approved' | 'rejected';
  campaignTicketId?: string;
}

export interface ExecutiveQueryResponse {
  question: string;
  executiveAnswer: string;
  observedFacts: string[];
  graphCorrelations: string[];
  hypotheses: Array<{
    statement: string;
    confidencePct: number;
  }>;
  recommendedIntervention: string;
  linkedClusterId?: string;
  estimatedAvoidedCostEur: number;
  modelUsed: string;
  generatedAt: string;
}

export interface AnalyticsSummary {
  totalIncidents: number;
  historicalIncidentsCount: number;
  activeIncidents: number;
  resolvedIncidents: number;
  autonomousDeflectionRatePct: number;
  avgResolutionMinutes: number;
  baselineResolutionMinutes: number;
  resolutionImprovementPct: number;
  totalMeasuredSavingsEur: number;
  simulatedPreventiveSavingsEur: number;
  historicalRecurringSpendEur: number;
  revenueProtectedEur: number;
  slaCompliancePct: number;
  policyGatesEnforced: number;
  humanApprovalsLogged: number;
  adoptionFeedbackCount: number;
  adoptionHelpfulPct: number;
  clickHouseMode: ProviderMode;
  districtBreakdown: Array<{
    district: string;
    propertiesCount: number;
    incidents: number;
    deflected: number;
    avgMinutes: number;
    recurringSpendEur: number;
    savingsEur: number;
  }>;
  recentEvents: ClickHouseEvent[];
}

export interface ArbioPortfolioDataset {
  properties: Property[];
  reservations: Reservation[];
  technicians: Technician[];
  suppliers?: Supplier[];
  historicalIncidents?: HistoricalIncidentRecord[];
  tribalMemory: TribalMemoryCard[];
}

export interface DetectedOnboardingGap {
  id: string;
  field: string;
  severity: 'high' | 'medium' | 'low';
  whyItMatters: string;
  estimatedMonthlyRiskEur: number;
}

export interface OnboardingGapScanResult {
  propertyCode: string;
  propertyName: string;
  district: string;
  address: string;
  pmsPlatform: PmsPlatform;
  nightlyRateEur: number;
  wifiSsid: string;
  accessType: string;
  extractedAssets: Array<{
    name: string;
    category: Asset['category'];
    model: string;
    locationInUnit: string;
    knownQuirk: string;
  }>;
  detectedGaps: DetectedOnboardingGap[];
  readinessScorePct: number;
  estimatedMonthlyRevenueRiskEur: number;
  followUpEmailSubject: string;
  followUpEmailBody: string;
  modelUsed: string;
  scannedAt: string;
}

export interface PropertyCommercialMetrics {
  propertyId: string;
  propertyCode: string;
  propertyName: string;
  district: string;
  pmsPlatform: PmsPlatform;
  ownerGroup: string;
  ownerRetentionStatus: 'healthy' | 'watch' | 'at_risk';
  adrEur: number;
  occupancyPct: number;
  revparEur: number;
  districtPeerRevparEur: number;
  revparDeltaPct: number;
  bookingLeadTimeDays: number;
  cancellationRatePct: number;
  guestRating: number;
  maintenanceCostLeakageEur: number;
  incidentCount90d: number;
  estimatedRevenueUpsideMonthlyEur: number;
  evidenceDrivers: Array<{
    label: string;
    detail: string;
    epistemicStatus: EpistemicStatus;
  }>;
}

export interface OwnerCopilotResponse {
  propertyCode: string;
  question: string;
  executiveSummary: string;
  evidenceChain: Array<{
    fact: string;
    category: 'operations' | 'revenue' | 'guest_experience';
    epistemicStatus: EpistemicStatus;
  }>;
  commercialRecommendation: string;
  pricingAction: string;
  operationalAction: string;
  estimatedMonthlyRevparLiftEur: number;
  ownerMessageDraftDe: string;
  ownerMessageDraftEn: string;
  modelUsed: string;
  generatedAt: string;
}

export interface EvalCaseResult {
  id: string;
  suite: 'policy_safety' | 'graph_intelligence' | 'commercial_model' | 'security_privacy';
  name: string;
  passed: boolean;
  latencyMs: number;
  assertion: string;
  observedOutput: string;
}

export interface EvalSuiteSummary {
  runAt: string;
  totalChecks: number;
  passedChecks: number;
  passRatePct: number;
  totalLatencyMs: number;
  results: EvalCaseResult[];
}

// ============================================================================
// ARBIO INTELLIGENCE — CLOSED-LOOP RESOLUTION DOMAIN MODEL (Open. Resolve. Learn. Prevent.)
// ============================================================================

export type UserRole = 'customer' | 'ops_agent' | 'technician' | 'owner' | 'admin';

export type ResolutionLifecycleState =
  | 'Delegated'
  | 'Understood'
  | 'Investigating'
  | 'Coordinating'
  | 'InProgress'
  | 'AwaitingVerification'
  | 'Resolved'
  | 'Learning'
  | 'PreventionAnalysis'
  | 'Closed'
  | 'HumanEscalation';

export interface LifecycleTransitionEntry {
  from: ResolutionLifecycleState | null;
  to: ResolutionLifecycleState;
  actor: string;
  reason: string;
  timestamp: string;
}

export interface Building {
  id: string;
  code: string;
  name: string;
  district: string;
  address: string;
  ownerGroup: string;
  heatingSystemSummary: string;
  propertyIds: string[];
  syntheticDemoData: true;
}

export interface Team {
  id: string;
  name: string;
  specialty: 'heating_hvac' | 'rapid_hospitality' | 'network_access';
  districts: string[];
  technicianIds: string[];
  onCallSlaMinutes: number;
}

export type WorkOrderStatus =
  | 'assigned'
  | 'accepted'
  | 'rejected'
  | 'in_progress'
  | 'completed';

export interface DiagnosticChecklistItem {
  id: string;
  step: string;
  completed: boolean;
}

export interface EvidenceAttachment {
  id: string;
  workOrderId: string;
  incidentId: string;
  kind: 'photo' | 'thermal_reading' | 'pressure_gauge' | 'note' | 'invoice';
  label: string;
  valueOrUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface DiagnosisRecord {
  id: string;
  incidentId: string;
  workOrderId?: string;
  author: string;
  equipmentModel: string;
  faultCode: string;
  rootCause: string;
  confirmedOnSite: boolean;
  notes: string;
  recordedAt: string;
}

export interface ResolutionRecord {
  id: string;
  incidentId: string;
  workOrderId?: string;
  summary: string;
  actionsTaken: string[];
  partsUsed: string[];
  costEur: number;
  customerConfirmed: boolean;
  customerFeedback?: string;
  verifiedAt?: string;
}

export interface WorkOrder {
  id: string;
  incidentId: string;
  propertyId: string;
  propertyCode: string;
  propertyName: string;
  buildingId?: string;
  buildingName?: string;
  address: string;
  accessInstructions: string;
  teamId: string;
  teamName: string;
  assignedTechnicianId: string;
  assignedTechnicianName: string;
  assignedTechnicianCompany: string;
  status: WorkOrderStatus;
  priority: IncidentSeverity;
  reportedSymptoms: string;
  equipmentModel: string;
  equipmentLocation: string;
  previousIncidentsSummary: string[];
  diagnosticChecklist: DiagnosticChecklistItem[];
  safetyInstructions: string[];
  requiredCompletionEvidence: string[];
  diagnosisNotes: string;
  technicianNotes: string[];
  partsUsed: string[];
  actionsTaken: string[];
  evidence: EvidenceAttachment[];
  estimatedCostEur: number;
  actualCostEur?: number;
  slaDeadlineIso: string;
  rejectionReason?: string;
  reassignmentHistory: Array<{
    fromTechnicianId: string;
    fromTechnicianName: string;
    toTechnicianId: string;
    toTechnicianName: string;
    reason: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface KnowledgeRecord {
  id: string;
  propertyId: string;
  propertyCode: string;
  buildingId?: string;
  equipmentModel: string;
  incidentId?: string;
  title: string;
  symptom: string;
  rootCause: string;
  verifiedResolution: string;
  safetyNote: string;
  provenance: string;
  sourceEngine: 'Cognee Cloud' | 'Local ORG Mirror' | 'Qontext Fallback';
  syncedExternal: boolean;
  reuseCount: number;
  createdAt: string;
}

export interface PreventiveRecommendation {
  id: string;
  scope: 'building' | 'equipment_fleet' | 'property';
  buildingId?: string;
  buildingName?: string;
  equipmentModel: string;
  title: string;
  summary: string;
  affectedPropertyCodes: string[];
  atRiskPropertyCodes: string[];
  evidenceIncidentIds: string[];
  confidenceScore: number;
  estimatedPreventiveCostEur: number;
  estimatedAvoidedCostEur: number;
  status: 'pending' | 'approved' | 'rejected';
  approvedBy?: string;
  decisionNote?: string;
  generatedWorkOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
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
  timestamp: string;
}

export interface ResolutionAnalyticsSummary {
  datasetDisclaimer: string;
  northStar: {
    name: 'Verified Problem Resolution Rate';
    verifiedProblemResolutionRatePct: number;
    verifiedClosedCount: number;
    totalIncidentsCount: number;
  };
  supportingMetrics: {
    timeToFirstResponseSec: number;
    meanTimeToResolutionMin: number;
    firstTimeResolutionRatePct: number;
    customerConfirmationRatePct: number;
    reopenedIncidentRatePct: number;
    costPerResolutionEur: number;
    preventableRecurrenceRatePct: number;
    knowledgeReuseRatePct: number;
    preventiveRecommendationsAcceptedPct: number;
  };
  lifecycleDistribution: Record<ResolutionLifecycleState, number>;
  workOrderSummary: {
    total: number;
    assigned: number;
    accepted: number;
    inProgress: number;
    completed: number;
    rejected: number;
  };
  generatedAt: string;
}



