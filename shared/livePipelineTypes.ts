export type LiveChannel = 'whatsapp' | 'simulator';

export type LiveLane = 'info' | 'request' | 'problem' | 'urgent';

export type PipelineStageName =
  | 'INGEST'
  | 'EXTRACT'
  | 'GROUND'
  | 'VALIDATE'
  | 'EVIDENCE'
  | 'DECIDE'
  | 'ACT_REPLY'
  | 'LEARN';

export type PipelineStageStatus = 'pending' | 'running' | 'completed' | 'warning' | 'failed';

export interface LiveGuest {
  id: string;
  ontologyUri: string;
  name: string;
  phone: string;
  language: 'de' | 'en';
  role: 'guest' | 'owner';
  vip?: boolean;
}

export interface LiveProperty {
  id: string;
  ontologyUri: string;
  code: string;
  name: string;
  address: string;
  district: string;
  wifiNetwork: string;
  wifiPassword: string;
  parkingDetails: string;
  entrancePhotoUrl: string;
  checkInTime: string;
  checkOutTime: string;
  nightlyRateEur: number;
}

export interface LiveBooking {
  id: string;
  ontologyUri: string;
  guestId: string;
  propertyId: string;
  nights: number;
  status: 'checked_in' | 'upcoming' | 'checked_out';
  checkedInAt?: string;
  nextGuestArrivalTime?: string;
  totalAmountEur: number;
  baseNightlyValueEur: number;
  upsellsPaused: boolean;
  upsellsPausedReason?: string;
}

export interface LivePayment {
  id: string;
  ontologyUri: string;
  bookingId: string;
  guestId: string;
  amountEur: number;
  currency: 'EUR';
  cardLast4: string;
  timestamp: string;
  status: 'captured' | 'refund_pending_approval' | 'refunded';
  referenceCode: string;
}

export interface LiveAsset {
  id: string;
  ontologyUri: string;
  propertyId: string;
  type: 'heating' | 'ac' | 'router' | 'smart_lock';
  name: string;
  model: string;
  resetProcedure?: string[];
  backupPin?: string;
  status: 'operational' | 'fault' | 'warning';
}

export interface LiveLockEvent {
  id: string;
  assetId: string;
  propertyId: string;
  bookingId: string;
  result: 'failed_pin' | 'unlocked' | 'backup_pin_issued';
  minutesAgo: number;
  timestamp: string;
  note: string;
}

export interface LiveCleaningRecord {
  id: string;
  ontologyUri: string;
  propertyId: string;
  scheduledDate: string;
  status: 'completed' | 'missed' | 'backup_dispatched';
  providerName: string;
  providerMissesLast30Days: number;
  nextGuestArrivalTime: string;
  backupCleanerName: string;
  backupCleanerCompany: string;
  backupCleanerEta: string;
  protectedRevenueEur: number;
}

export interface LiveTechnician {
  id: string;
  ontologyUri: string;
  name: string;
  specialty: 'heating' | 'lock' | 'cleaning' | 'general';
  company: string;
  onCall: boolean;
  etaMinutes: number;
  phone: string;
}

export interface LivePolicy {
  id: string;
  ontologyUri: string;
  name: string;
  rule: string;
  thresholdEur?: number;
  requiresHumanApproval: boolean;
}

export interface LiveTicket {
  id: string;
  ontologyUri: string;
  bookingId: string;
  propertyId: string;
  guestId: string;
  category: 'heating' | 'billing' | 'lockout' | 'cleaning' | 'info' | 'safety';
  status: 'open' | 'dispatched' | 'awaiting_approval' | 'escalated_human' | 'resolved';
  summary: string;
  assignedTo?: string;
  etaMinutes?: number;
  createdAt: string;
  resolvedAt?: string;
}

export interface LiveApprovalAction {
  id: string;
  ontologyUri: string;
  conversationId: string;
  traceId: string;
  bookingId: string;
  guestId: string;
  guestName: string;
  propertyName: string;
  actionType: 'refund_duplicate_payment' | 'recovery_gesture' | 'human_escalation';
  policyId: string;
  title: string;
  description: string;
  amountEur: number;
  status: 'pending' | 'approved' | 'rejected';
  channel: LiveChannel;
  guestPhone: string;
  guestLanguage: 'de' | 'en';
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  paymentId?: string;
}

export interface LiveChatMessage {
  id: string;
  conversationId: string;
  sender: 'guest' | 'arbio' | 'human_ops';
  senderName: string;
  channel: LiveChannel;
  language: 'de' | 'en';
  text: string;
  mediaUrl?: string;
  timestamp: string;
  traceId?: string;
  isAcknowledgement?: boolean;
  twilioStatus?: 'twilio_live' | 'simulator_fallback';
}

export interface LiveConversation {
  id: string;
  guestId: string;
  guestName: string;
  guestPhone: string;
  guestLanguage: 'de' | 'en';
  bookingId: string;
  propertyId: string;
  propertyName: string;
  channel: LiveChannel;
  status: 'active' | 'awaiting_human' | 'resolved';
  upsellsPaused: boolean;
  activeUseCase?: 'UC1_HEATING' | 'UC2_DOUBLE_CHARGE' | 'UC3_LOCKOUT' | 'UC4_CLEANING' | 'UC5_INFO' | 'SAFETY';
  heatingResetSent?: boolean;
  backupPinIssued?: boolean;
  messages: LiveChatMessage[];
  updatedAt: string;
}

export interface RdfTriple {
  subject: string;
  predicate: string;
  object: string;
  subjectType: 'Guest' | 'Booking' | 'Property' | 'Asset' | 'Issue' | 'Action' | 'Payment' | 'Provider' | 'Policy';
  objectType: 'Guest' | 'Booking' | 'Property' | 'Asset' | 'Issue' | 'Action' | 'Payment' | 'Provider' | 'Policy';
}

export interface ShaclCheckResult {
  shapeId: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'violation' | 'warning' | 'info';
}

export interface SparqlEvidenceResult {
  queryName: string;
  sparqlQuery: string;
  rows: Array<Record<string, string | number | boolean>>;
  summary: string;
}

export interface PipelineStageRecord {
  stage: PipelineStageName;
  order: number;
  label: string;
  status: PipelineStageStatus;
  startedAt: string;
  completedAt?: string;
  durationMs: number;
  summary: string;
  data: Record<string, unknown>;
}

export interface PipelineRunTrace {
  id: string;
  conversationId: string;
  guestId: string;
  guestName: string;
  bookingId: string;
  propertyId: string;
  propertyName: string;
  channel: LiveChannel;
  language: 'de' | 'en';
  lane: LiveLane;
  useCase: string;
  inputMessage: string;
  inputMediaUrl?: string;
  startedAt: string;
  completedAt?: string;
  firstReplyMs: number;
  totalDurationMs: number;
  extractorSource: 'gemini_live' | 'deterministic_fallback';
  extractorNotice?: string;
  stages: PipelineStageRecord[];
  triples: RdfTriple[];
  shaclChecks: ShaclCheckResult[];
  evidence?: SparqlEvidenceResult;
  finalReply: string;
  finalReplyMediaUrl?: string;
  decisionSummary: string;
  requiresHumanApproval: boolean;
  approvalActionId?: string;
  upsellsPaused: boolean;
  memoryRecordId?: string;
}

export interface OrganizationalMemoryItem {
  id: string;
  kind: 'incident_learning' | 'provider_pattern' | 'anticipation_miss' | 'policy_execution';
  title: string;
  detail: string;
  propertyId: string;
  propertyName: string;
  rootCause: string;
  recommendation: string;
  timeToFixMinutes?: number;
  cogneeSynced: boolean;
  cogneeStatus: string;
  createdAt: string;
}

export interface LiveDemoKpis {
  avgFirstReplyMs: number;
  avgResolutionMinutes: number;
  messagesPerIncident: number;
  firstContactResolutionPct: number;
  netStayValueEur: number;
  revenueProtectedEur: number;
  recoveryCostEur: number;
  refundsApprovedEur: number;
  totalTracesRun: number;
  anticipationMissesLogged: number;
}

export interface TwilioConfigStatus {
  configured: boolean;
  whatsappFromMasked: string | null;
  signatureValidationEnabled: boolean;
  webhookPath: string;
  cogneeConfigured: boolean;
  geminiConfigured: boolean;
}

export interface LiveDemoStateSnapshot {
  conversations: LiveConversation[];
  traces: PipelineRunTrace[];
  approvals: LiveApprovalAction[];
  tickets: LiveTicket[];
  memory: OrganizationalMemoryItem[];
  kpis: LiveDemoKpis;
  twilioStatus: TwilioConfigStatus;
  seedEntities: {
    guests: LiveGuest[];
    properties: LiveProperty[];
    bookings: LiveBooking[];
    payments: LivePayment[];
    assets: LiveAsset[];
    lockEvents: LiveLockEvent[];
    cleaningRecords: LiveCleaningRecord[];
    technicians: LiveTechnician[];
    policies: LivePolicy[];
  };
  updatedAt: string;
}

export interface LiveEvalCaseResult {
  caseId: string;
  useCase: string;
  variantLabel: string;
  guestName: string;
  language: 'de' | 'en';
  inputMessage: string;
  expectedSummary: string;
  actualSummary: string;
  passed: boolean;
  latencyMs: number;
  firstReplyMs: number;
  extractorSource: 'gemini_live' | 'deterministic_fallback';
  checks: {
    laneCorrect: boolean;
    entitiesGrounded: boolean;
    shaclValid: boolean;
    evidenceFound: boolean;
    decisionCorrect: boolean;
    policyGateRespected: boolean;
    languageAndSingleQuestion: boolean;
    zeroInventedFacts: boolean;
  };
  failures: string[];
  replyPreview: string;
}

export interface LiveEvalSuiteReport {
  runId: string;
  ranAt: string;
  passed: number;
  total: number;
  passRatePct: number;
  avgFirstReplyMs: number;
  avgLatencyMs: number;
  results: LiveEvalCaseResult[];
}
