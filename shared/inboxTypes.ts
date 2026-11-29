export type InboxChannel = 'whatsapp' | 'sms' | 'voice' | 'email';

export type MessageLane = 'info' | 'request' | 'problem' | 'emotion_risk';

export type FixDelightEarnPhase = 'fix' | 'delight' | 'earn';

export type RevenueMomentCategory =
  | 'early_checkin'
  | 'late_checkout'
  | 'stay_extension'
  | 'paid_extra'
  | 'partner_voucher'
  | 'direct_rebooking'
  | 'recovery_gesture';

export interface FixDelightEarnEvaluation {
  activePhase: FixDelightEarnPhase;
  basicsHealthy: boolean;
  openBasicIssues: string[];
  allowDelighter: boolean;
  allowUpsellOrRevenueAction: boolean;
  blockedReason?: string;
}

export interface StayOfferProposal {
  id: string;
  category: RevenueMomentCategory;
  label: string;
  amountEur: number;
  isCost: boolean; // true for recovery gesture cost, false for positive revenue
  otaCommissionSavedEur: number;
  status:
    | 'pending_ops_approval'
    | 'approved_sent_to_guest'
    | 'guest_accepted'
    | 'guest_declined'
    | 'rejected_by_ops'
    | 'paused_for_basic_fix';
  decidedAt?: string;
}

export interface ReplyCardDraft {
  id: string;
  stayId: string;
  messageId: string;
  channel: InboxChannel;
  lane: MessageLane;
  rulePhase: FixDelightEarnPhase;
  guestLanguage: 'en' | 'de';
  draftText: string;
  whyLine: string;
  groundedFacts: string[];
  involvesMoney: boolean;
  requiresHumanApproval: boolean;
  handoffToHuman: boolean;
  offersSuppressedReason?: string;
  decisionHierarchy?: FixDelightEarnEvaluation;
  offer?: StayOfferProposal;
  status: 'awaiting_approval' | 'sent' | 'rejected' | 'paused_for_basic_fix';
  approvedBy?: string;
  approvedAt?: string;
}

export interface InboxMessage {
  id: string;
  stayId: string;
  sender: 'guest' | 'arbio_team' | 'system';
  senderName: string;
  channel: InboxChannel;
  text: string;
  timestamp: string;
  lane?: MessageLane;
  rulePhase?: FixDelightEarnPhase;
  replyCardId?: string;
}

export interface NetStayValueEvent {
  id: string;
  timestamp: string;
  type: 'revenue_generated' | 'revenue_protected' | 'recovery_cost';
  category: RevenueMomentCategory | 'avoided_refund' | 'partner_commission';
  label: string;
  amountEur: number; // positive magnitude; sign determined by type
  otaCommissionSavedEur?: number;
}

export interface NetStayValueSummary {
  baseBookingEur: number;
  revenueGeneratedEur: number;
  revenueProtectedEur: number;
  recoveryCostEur: number;
  otaCommissionSavedEur: number;
  netValueCreatedEur: number; // revenueGenerated + revenueProtected - recoveryCost
  totalStayValueEur: number; // baseBooking + revenueGenerated - recoveryCost
  events: NetStayValueEvent[];
}

export interface DelightScorePoint {
  step: number;
  label: string;
  score: number;
  note: string;
  isDip?: boolean;
  isPeakEnd?: boolean;
}

export interface CogneeLearningRecord {
  id: string;
  timestamp: string;
  stayId: string;
  guestName: string;
  propertyName: string;
  kind: 'offer_accepted' | 'offer_declined' | 'issue_resolved' | 'provider_pattern_prevented';
  title: string;
  insight: string;
  cogneeNodeUri: string;
  impactLabel: string;
}

export interface UnifiedStayRecord {
  stayId: string;
  bookingCode: string;
  guestName: string;
  guestLanguage: 'en' | 'de';
  partyLabel: string;
  nights: number;
  city: string;
  propertyId: string;
  propertyName: string;
  apartmentCode: string;
  checkInDate: string;
  checkOutDate: string;
  checkInWindow: string;
  checkOutWindow: string;
  cleanedByTime: string;
  wifiNetwork: string;
  wifiPassword: string;
  parkingNote: string;
  heatingTempC: number;
  smartLockReady: boolean;
  gdprPersonalizationConsent: boolean;
  activeRulePhase: FixDelightEarnPhase;
  decisionHierarchy?: FixDelightEarnEvaluation;
  openProblem: {
    incidentId: string;
    title: string;
    openedAt: string;
    status: 'open' | 'dispatched' | 'resolved';
    resolutionMinutes?: number;
    technicianName?: string;
  } | null;
  delightScore: number;
  preIncidentScore: number | null;
  scoreHistory: DelightScorePoint[];
  netStayValue: NetStayValueSummary;
  messages: InboxMessage[];
  replyCards: ReplyCardDraft[];
  demoBeatIndex: number; // 0..4 for Sophia's 3-minute demo
  updatedAt: string;
}

export interface PortfolioHarmonyMetrics {
  totalRevenueGeneratedEur: number;
  totalRevenueProtectedEur: number;
  totalRecoveryCostEur: number;
  totalNetValueCreatedEur: number;
  totalOtaCommissionSavedEur: number;
  pendingApprovalCount: number;
  averageDelightScore: number;
  recurringIssuesPreventedCount: number;
}

export interface UnifiedInboxOverviewPayload {
  headline: string;
  ruleTagline: string;
  stays: UnifiedStayRecord[];
  pendingReplyCards: Array<ReplyCardDraft & { guestName: string; propertyName: string }>;
  learningLoop: CogneeLearningRecord[];
  portfolioMetrics: PortfolioHarmonyMetrics;
}
