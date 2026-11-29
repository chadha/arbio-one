import type { TrustGateCase } from './trustgateTypes.js';

export type ConflictTicketState =
  | 'Submitted'
  | 'Investigating'
  | 'EvidencePending'
  | 'RecommendationReady'
  | 'AwaitingApproval'
  | 'Approved'
  | 'Rejected'
  | 'Executing'
  | 'Resolved'
  | 'ExecutionFailed'
  | 'Learning'
  | 'Closed';

export type ConflictPriority = 'low' | 'medium' | 'high' | 'critical';
export type CustomerPersonaType = 'owner' | 'guest';

export interface ConflictCustomer {
  id: string;
  type: CustomerPersonaType;
  name: string;
  email: string;
  phoneMasked: string;
  tenantId: string;
  ownerAgreementId?: string;
  ownerRevenueSharePct?: number;
}

export interface ConflictApartment {
  id: string;
  code: string;
  name: string;
  district: string;
  address: string;
  ownerId: string;
  nightlyRateEur: number;
  availabilityStatus: 'available' | 'blocked_cleaning' | 'maintenance';
}

export interface ConflictBooking {
  id: string;
  apartmentId: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  nightlyRateEur: number;
  totalRevenueEur: number;
  status: 'confirmed' | 'cancelled_operational_failure' | 'completed';
  channel: string;
}

export interface CleaningProvider {
  id: string;
  name: string;
  contractId: string;
  slaWindowHours: number;
  activeSince: string;
  reliabilityScorePct: number;
}

export interface CleaningTask {
  id: string;
  apartmentId: string;
  bookingId?: string;
  providerId: string;
  scheduledAt: string;
  status: 'scheduled' | 'completed' | 'missed_no_show' | 'delayed' | 'corrective_dispatched';
  notes: string;
}

export interface AvailabilityIncident {
  id: string;
  apartmentId: string;
  bookingId?: string;
  cleaningTaskId?: string;
  providerId?: string;
  title: string;
  category: 'cleaning_failure' | 'availability_loss' | 'maintenance' | 'access';
  occurredAt: string;
  affectedDates: string[];
  affectedNights: number;
  status: 'open' | 'resolved';
  summary: string;
}

export interface ConflictPolicy {
  id: string;
  code: string;
  title: string;
  category: 'financial_approval' | 'operational_remediation' | 'vendor_governance' | 'owner_sla';
  autoApproveCapEur?: number;
  ruleSummary: string;
}

export interface EntityRelationshipEdge {
  fromType: string;
  fromId: string;
  fromLabel: string;
  relation:
    | 'OWNS'
    | 'HAS'
    | 'AFFECTS'
    | 'RELATED_TO'
    | 'ASSIGNED_TO'
    | 'REFERENCES'
    | 'CONTAINS'
    | 'ADDRESSES'
    | 'AUTHORIZES'
    | 'UPDATES'
    | 'DERIVED_FROM';
  toType: string;
  toId: string;
  toLabel: string;
}

export interface ConflictEvidence {
  id: string;
  ticketId: string;
  sourceSystem:
    | 'PMS Bookings Ledger'
    | 'Availability Calendar'
    | 'Field Operations Dispatch'
    | 'Vendor SLA Registry'
    | 'Owner Agreement Vault'
    | 'Operational Policy Engine'
    | 'Cognee Organizational Memory';
  sourceRef: string;
  title: string;
  excerpt: string;
  timestamp: string;
  epistemicStatus: 'confirmed_record' | 'policy_rule' | 'historical_pattern';
  syntheticDemoData: true;
}

export interface RootCauseReport {
  agent: 'RootCauseAgent';
  whatHappened: string;
  whenItHappened: string;
  failedProcess: string;
  responsibleEntity: string;
  responsibleEntityId: string;
  isRecurringPattern: boolean;
  priorRelatedCount30d: number;
  confidencePct: number;
  confirmedFacts: Array<{ statement: string; evidenceRef: string }>;
  hypothesesAndGaps: Array<{ statement: string; verificationNeeded: string }>;
  modelUsed: string;
  generatedAt: string;
}

export interface FinancialImpactReport {
  agent: 'BusinessImpactAgent';
  affectedDates: string[];
  affectedNights: number;
  applicableNightlyRateEur: number;
  grossBookingRevenueEur: number;
  ownerSharePct: number;
  estimatedLostRevenueEur: number;
  calculationFormula: string;
  methodologyNotes: string;
  confidencePct: number;
  dataCompletenessPct: number;
  isApprovedCompensation: false;
  disclaimer: string;
  generatedAt: string;
}

export interface ProposedResolutionAction {
  id: string;
  type:
    | 'owner_compensation_credit'
    | 'corrective_cleaning_task'
    | 'vendor_sla_escalation'
    | 'customer_explanation_notice';
  title: string;
  description: string;
  amountEur?: number;
  requiresManagerApproval: boolean;
  policyCode: string;
  executionMode: 'sandbox_simulation' | 'internal_ops_record';
  status: 'proposed' | 'approved' | 'rejected' | 'executed' | 'failed';
  executionReceipt?: string;
  executedAt?: string;
}

export interface ResolutionProposal {
  id: string;
  ticketId: string;
  agent: 'ResolutionAgent';
  summary: string;
  reasoning: string;
  recommendedCompensationEur: number;
  requiresManagerApproval: boolean;
  approvalReason: string;
  referencedPolicyCodes: string[];
  referencedEvidenceRefs: string[];
  customerExplanationDraft: string;
  actions: ProposedResolutionAction[];
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalRecord {
  id: string;
  ticketId: string;
  proposalId: string;
  decision: 'approved' | 'rejected' | 'more_evidence_requested';
  decidedBy: string;
  decidedByRole: 'ops_agent' | 'admin';
  notes: string;
  modifiedCompensationEur?: number;
  timestamp: string;
}

export interface ExecutionActionReceipt {
  id: string;
  ticketId: string;
  actionId: string;
  actionType: ProposedResolutionAction['type'];
  label: string;
  executionMode: 'sandbox_simulation' | 'internal_ops_record';
  status: 'executed' | 'failed';
  externalReference: string;
  detail: string;
  idempotencyKey?: string;
  executedBy: string;
  executedAt: string;
}

export interface CustomerNotification {
  id: string;
  ticketId: string;
  recipientId: string;
  recipientName: string;
  channel: 'in_app' | 'voice_ready' | 'email_sandbox';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface LearningRecord {
  id: string;
  ticketId: string;
  derivedFromIncidentId: string;
  providerId?: string;
  providerName?: string;
  apartmentCode: string;
  patternSummary: string;
  recurringIncidentCount30d: number;
  operationalRecommendation: string;
  syncedToCognee: boolean;
  syncMessage: string;
  createdAt: string;
}

export interface TicketChatMessage {
  id: string;
  sender: 'customer' | 'agent' | 'operations' | 'system';
  senderName: string;
  text: string;
  channel: 'chat' | 'voice';
  timestamp: string;
  followUpPrompts?: string[];
}

export interface AgentTimelineStep {
  id: string;
  stepNumber: number;
  agent: string;
  stage: string;
  fromState: ConflictTicketState | null;
  toState: ConflictTicketState;
  status: 'completed' | 'waiting_human' | 'failed';
  actor: string;
  summary: string;
  durationMs: number;
  timestamp: string;
}

export interface StructuredComplaintIntake {
  agent: 'IntakeAgent';
  intent: string;
  category:
    | 'operational_failure_revenue_loss'
    | 'guest_service_dispute'
    | 'guest_access_lockout'
    | 'billing_discrepancy'
    | 'general_inquiry';
  priority: ConflictPriority;
  extractedEntities: {
    customerRole: CustomerPersonaType;
    apartmentMention?: string;
    bookingRef?: string;
    affectedDaysMentioned?: number;
    issueType: string;
  };
  clarifyingQuestions: string[];
  needsMoreCustomerInfo: boolean;
  customerAcknowledgment: string;
  modelUsed: string;
}

export interface ConflictTicket {
  id: string;
  caseNumber: string;
  tenantId: string;
  state: ConflictTicketState;
  priority: ConflictPriority;
  subject: string;
  originalComplaint: string;
  customer: ConflictCustomer;
  apartment?: ConflictApartment;
  booking?: ConflictBooking;
  cleaningTask?: CleaningTask;
  provider?: CleaningProvider;
  incident?: AvailabilityIncident;
  intake: StructuredComplaintIntake;
  entityGraph: EntityRelationshipEdge[];
  evidence: ConflictEvidence[];
  rootCause?: RootCauseReport;
  financialImpact?: FinancialImpactReport;
  proposal?: ResolutionProposal;
  approvals: ApprovalRecord[];
  executions: ExecutionActionReceipt[];
  notifications: CustomerNotification[];
  learningRecord?: LearningRecord;
  trustGate?: TrustGateCase;
  messages: TicketChatMessage[];
  timeline: AgentTimelineStep[];
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

export interface ConflictOperationsAnalytics {
  totalTickets: number;
  openTickets: number;
  awaitingApprovalCount: number;
  resolvedOrClosedCount: number;
  totalEstimatedImpactEur: number;
  totalApprovedCompensationEur: number;
  recurringProviderAlerts: Array<{
    providerId: string;
    providerName: string;
    incidentsLast30Days: number;
    slaStatus: 'healthy' | 'warning' | 'breach_escalation';
    recommendation: string;
  }>;
  stateDistribution: Record<ConflictTicketState, number>;
  learningRecordsCount: number;
  analyticsBackend: 'clickhouse_live' | 'local_transactional_fallback';
  datasetDisclaimer: string;
  generatedAt: string;
}

export interface ConflictRealtimeEvent {
  type:
    | 'conflict:init'
    | 'ticket:created'
    | 'ticket:updated'
    | 'ticket:approved'
    | 'ticket:rejected'
    | 'ticket:executed'
    | 'conflict:reset';
  ticketId?: string;
  ticket?: ConflictTicket;
  analytics?: ConflictOperationsAnalytics;
  learningRecords?: LearningRecord[];
  timestamp: string;
}
