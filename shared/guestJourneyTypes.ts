export type JourneyStageId =
  | 'booking'
  | 'pre_arrival'
  | 'arrival_checkin'
  | 'stay'
  | 'problem_recovery'
  | 'checkout'
  | 'post_stay';

export type StageHealthStatus = 'ok' | 'at_risk' | 'failed' | 'pending';

export type KanoExpectationType = 'basic' | 'performance' | 'delighter';

export interface JourneyStageFrameworkSpec {
  stageId: JourneyStageId;
  order: number;
  label: string;
  shortLabel: string;
  peakEndWeight: number;
  isPeakEndAnchor: boolean;
  guestNeed: string;
  basicExpectations: string[];
  performanceFactors: string[];
  delighters: string[];
  observableSignals: string[];
  recommendedAgentAction: string;
  kpi: {
    name: string;
    target: string;
  };
}

export interface GuestConsentRecord {
  personalizationConsent: boolean;
  messagingConsent: boolean;
  legalBasis: 'gdpr_art_6_1_a_explicit_consent' | 'gdpr_art_6_1_b_contract_only';
  updatedAt: string;
  updatedBy: string;
}

export interface StayFactualRecord {
  stayId: string;
  bookingCode: string;
  reservationId: string;
  guestName: string;
  adultsCount: number;
  childrenCount: number;
  partySize: number;
  nights: number;
  city: string;
  propertyId: string;
  propertyName: string;
  apartmentCode: string;
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  keylessEntryCodeReady: boolean;
}

export interface GuestSignalRecord {
  id: string;
  stageId: JourneyStageId;
  timestamp: string;
  source: 'pms' | 'smart_lock' | 'guest_chat' | 'photo_triage' | 'field_ops' | 'iot_sensor' | 'ops_manager';
  signalType: 'positive' | 'neutral' | 'risk' | 'basic_failure' | 'recovery';
  summary: string;
  kanoType: KanoExpectationType;
  factualReference: string;
}

export interface LinkedStayIncident {
  incidentId: string;
  title: string;
  category: 'heating_boiler' | 'access' | 'cleanliness' | 'wifi' | 'plumbing';
  severity: 'low' | 'medium' | 'high' | 'critical';
  nightNumber: number;
  status: 'open' | 'triaging' | 'dispatched' | 'resolved';
  openedAt: string;
  resolvedAt?: string;
  resolutionMinutes?: number;
  triageSummary: string;
  technicianName?: string;
  evidenceSummary?: string;
  basicExpectationImpacted: string;
}

export type GuestActionKind =
  | 'message'
  | 'gift'
  | 'refund'
  | 'upsell'
  | 'recovery_gesture'
  | 'review_request';

export type ApprovalActionStatus = 'pending_approval' | 'approved_sent' | 'rejected';

export interface GovernedGuestAction {
  id: string;
  stayId: string;
  guestName: string;
  propertyName: string;
  stageId: JourneyStageId;
  kind: GuestActionKind;
  kanoType: KanoExpectationType;
  title: string;
  rationale: string;
  draftMessage: string;
  costEur: number;
  requiresHumanApproval: true;
  shaclThresholdTriggered: boolean;
  shaclRuleNote: string;
  personalizationUsed: boolean;
  gdprConsentChecked: boolean;
  groundedFacts: string[];
  status: ApprovalActionStatus;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
}

export interface StageJourneySnapshot {
  stageId: JourneyStageId;
  status: StageHealthStatus;
  stageScore: number;
  signalsReceived: GuestSignalRecord[];
  actionsTaken: string[];
  basicFailureOpen: boolean;
  delightersPaused: boolean;
  completedAt?: string;
}

export interface DelightScorePoint {
  stepIndex: number;
  stageId: JourneyStageId;
  label: string;
  score: number;
  eventNote: string;
  isPeakEndMoment?: boolean;
  isIncidentDip?: boolean;
}

export interface NextBestDelightRecommendation {
  eligible: boolean;
  blockedReason?: string;
  stageId: JourneyStageId;
  actionKind: GuestActionKind;
  kanoType: KanoExpectationType;
  title: string;
  summary: string;
  estimatedCostEur: number;
  requiresHumanApproval: true;
  usesPersonalization: boolean;
  groundedFacts: string[];
}

export interface StayJourneyState {
  stayId: string;
  facts: StayFactualRecord;
  consent: GuestConsentRecord;
  currentStageId: JourneyStageId;
  delightersPaused: boolean;
  openBasicFailure: boolean;
  liveDelightScore: number;
  preIncidentScore: number | null;
  peakEndBreakdown: {
    weightedBaseScore: number;
    recoveryPeakContribution: number;
    checkoutEndContribution: number;
    finalPeakEndScore: number;
    finishedHigherThanPreIncident: boolean;
  };
  reviewRequestEligible: boolean;
  reviewEligibilityReason: string;
  stages: StageJourneySnapshot[];
  scoreCurve: DelightScorePoint[];
  activeIncident: LinkedStayIncident | null;
  incidentHistory: LinkedStayIncident[];
  nextBestAction: NextBestDelightRecommendation;
  demoStepIndex: number;
  updatedAt: string;
}

export interface GuestJourneyOverviewPayload {
  framework: JourneyStageFrameworkSpec[];
  peakEndRuleSummary: {
    problemRecoveryWeight: number;
    checkoutWeight: number;
    slaFastRecoveryMinutes: number;
    reviewQualificationMinScore: number;
    shaclApprovalThresholdEur: number;
  };
  stays: StayJourneyState[];
  pendingApprovals: GovernedGuestAction[];
  approvalHistory: GovernedGuestAction[];
  propertyStageAverages: Array<{
    propertyId: string;
    propertyName: string;
    averageScore: number;
    openBasicFailures: number;
    fastRecoveriesUnder60Min: number;
    reviewEligibleStays: number;
  }>;
}
