export type TrustGateProviderMode = 'vonage_live' | 'vonage_sandbox_mock';

export type TrustGateActionType =
  | 'access_lockout_temporary_code'
  | 'backup_keybox_release'
  | 'emergency_locksmith_dispatch'
  | 'permanent_lock_rekey'
  | 'third_party_access_grant'
  | 'general_property_inquiry';

export type TrustGateRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type VerificationChannel = 'sms' | 'voice';

export type OtpDeliveryStatus =
  | 'not_requested'
  | 'pending_delivery'
  | 'delivered_sms'
  | 'fallback_voice_triggered'
  | 'delivered_voice'
  | 'service_unavailable'
  | 'failed';

export type VerificationOutcome =
  | 'not_required'
  | 'pending'
  | 'verified'
  | 'failed_invalid_otp'
  | 'failed_expired'
  | 'failed_max_attempts'
  | 'failed_binding_mismatch'
  | 'service_unavailable';

export type AuthorizationOutcome =
  | 'pending_verification'
  | 'authorized'
  | 'denied'
  | 'awaiting_approval';

export type OperationalResolutionStatus =
  | 'blocked'
  | 'awaiting_human_approval'
  | 'executed'
  | 'denied';

export interface TrustGateRiskAssessment {
  actionType: TrustGateActionType;
  actionLabel: string;
  riskLevel: TrustGateRiskLevel;
  verificationRequired: boolean;
  primaryChannel: VerificationChannel;
  fallbackChannel?: VerificationChannel;
  hasApprovedAutomatedPolicy: boolean;
  requiresHumanApproval: boolean;
  rationale: string;
  evaluatedAt: string;
}

export interface VerificationChallengeView {
  challengeId: string;
  vonageRequestId?: string;
  providerMode: TrustGateProviderMode;
  providerLabel: string;
  guestId: string;
  bookingId: string;
  incidentId: string;
  sessionId: string;
  requestedAction: TrustGateActionType;
  maskedPhone: string;
  primaryChannel: VerificationChannel;
  fallbackChannel?: VerificationChannel;
  deliveryStatus: OtpDeliveryStatus;
  verificationStatus: VerificationOutcome;
  attemptsUsed: number;
  maxAttempts: number;
  expiresAt: string;
  createdAt: string;
  verifiedAt?: string;
  consumedAt?: string;
}

export interface PolicyEvaluationResult {
  evaluated: boolean;
  policyCodes: string[];
  outcome: AuthorizationOutcome;
  verifiedIdentity: boolean;
  bookingActive: boolean;
  guestMatchesBooking: boolean;
  automatedPolicyApplies: boolean;
  requiresHumanApproval: boolean;
  reason: string;
  evaluatedAt: string;
}

export interface TrustGateHumanApproval {
  id: string;
  decision: 'approved' | 'denied';
  decidedBy: string;
  decidedByRole: 'ops_agent' | 'admin';
  reason: string;
  timestamp: string;
}

export interface TrustGateOperationalResolution {
  status: OperationalResolutionStatus;
  actionType: TrustGateActionType;
  executionMode: 'sandbox_access_controller' | 'ops_dispatch_record';
  referenceCode?: string;
  accessGrantSummary?: string;
  expiresAt?: string;
  executedBy?: string;
  executedAt?: string;
}

export interface TrustGateTimelineStage {
  stageKey:
    | 'incident_detected'
    | 'verification_requested'
    | 'otp_delivery'
    | 'verification_result'
    | 'policy_evaluation'
    | 'authorization_outcome'
    | 'operational_resolution';
  order: number;
  label: string;
  status: 'completed' | 'active' | 'pending' | 'warning' | 'denied' | 'awaiting_approval';
  summary: string;
  timestamp?: string;
}

export interface TrustGateAuditEvent {
  id: string;
  incidentId: string;
  challengeId?: string;
  eventType:
    | 'incident_detected'
    | 'risk_assessed'
    | 'verification_initiated'
    | 'verification_duplicate_prevented'
    | 'otp_delivery_updated'
    | 'otp_check_succeeded'
    | 'otp_check_failed'
    | 'verification_service_unavailable'
    | 'webhook_verified'
    | 'webhook_rejected'
    | 'policy_evaluated'
    | 'human_approval_recorded'
    | 'operational_action_executed'
    | 'operational_action_blocked';
  actor: string;
  providerMode: TrustGateProviderMode;
  summary: string;
  metadata?: Record<string, string | number | boolean>;
  timestamp: string;
}

export interface TrustGateCase {
  incidentId: string;
  ticketId?: string;
  caseNumber?: string;
  guestId: string;
  guestName: string;
  maskedPhone: string;
  bookingId: string;
  bookingStatus: string;
  apartmentId: string;
  apartmentName: string;
  sessionId: string;
  providerMode: TrustGateProviderMode;
  providerNotice: string;
  riskAssessment: TrustGateRiskAssessment;
  challenge?: VerificationChallengeView;
  policyEvaluation?: PolicyEvaluationResult;
  humanApproval?: TrustGateHumanApproval;
  resolution: TrustGateOperationalResolution;
  timeline: TrustGateTimelineStage[];
  auditTrail: TrustGateAuditEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface TrustGateProviderStatus {
  provider: 'Vonage Verify API v2';
  mode: TrustGateProviderMode;
  liveConfigured: boolean;
  channels: VerificationChannel[];
  webhookSignatureConfigured: boolean;
  notice: string;
}
