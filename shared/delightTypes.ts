export type DelightCategory = 'low_delight' | 'surface_delight' | 'deep_delight';
export type DelightPersona = 'guest' | 'owner';
export type DelightSeason = 'winter' | 'spring' | 'summer' | 'autumn';

export type DelighterName =
  | 'Humanization'
  | 'Surprise'
  | 'Personalization'
  | 'Seasonality'
  | 'Celebration'
  | 'Partnership'
  | 'Fun'
  | 'Community'
  | 'Values';

export interface ArrivalWalkthroughStep {
  stepNumber: number;
  instruction: string;
}

export interface ArrivalHumanFallback {
  triggered: boolean;
  triggerReason?: 'two_failed_smart_lock_attempts' | 'guest_cant_find_door';
  triggeredAt?: string;
  assignedSpecialist?: string;
  channel?: 'priority_human_call_and_photo_assist';
  bypassedAiQa: boolean;
  status: 'standby' | 'active_priority_assist' | 'resolved';
  message?: string;
}

export interface ArrivalGuardianCard {
  id: string;
  bookingId: string;
  guestName: string;
  apartmentName: string;
  city: string;
  district: string;
  arrivalWindow: string;
  triggerLeadHours: number;
  flightOrTrainRef: string;
  noLoginCardUrl: string;
  // Utility-first fields (Anti-Distraction Guardrail: ALWAYS rendered above seasonal/local content)
  doorAccessCode: string;
  offlineCached: boolean;
  wifiNetwork: string;
  wifiPassword: string;
  // Weather-aware smart comfort prep
  outsideTempC: number;
  weatherSummary: string;
  preWarmedTargetTempC: number;
  thermostatMessage: string;
  // Visual walkthrough
  walkthroughDurationSec: number;
  walkthroughSummary: string;
  walkthroughSteps: ArrivalWalkthroughStep[];
  imageSlot: 'arrival_courtyard';
  // Live fallback tracking
  failedSmartLockAttempts: number;
  humanFallback: ArrivalHumanFallback;
  // Post-check-in 1-tap emotional pulse
  checkInPulse?: {
    rating: 'effortless' | 'okay' | 'stressful';
    recordedAt: string;
  };
  seasonalBannerBySeason: Record<DelightSeason, string>;
}

export interface EmpathyGuardrailEvaluation {
  sentimentClass: 'neutral_minor_friction' | 'distress_or_crisis' | 'active_unresolved_complaint';
  allowSurpriseOrCelebration: boolean;
  allowAutomatedUpsell: boolean;
  recommendedTone: 'warm_humanized' | 'calm_empathetic_concise';
  routeToHumanImmediately: boolean;
  triggeredSignals: string[];
  guardrailExplanation: string;
}

export interface LocalPartnerVoucher {
  voucherCode: string;
  partnerName: string;
  partnerCategory: string;
  distanceMeters: number;
  amountEur: number;
  offerDescription: string;
  redeemed: boolean;
  redeemedAt?: string;
  imageSlot: 'partner_bakery';
}

export interface MicroRecoveryCase {
  id: string;
  bookingId: string;
  guestName: string;
  apartmentName: string;
  bookingValueEur: number;
  microBudgetCapEur: number;
  issueSummary: string;
  guestMessage: string;
  createdAt: string;
  guardrail: EmpathyGuardrailEvaluation;
  decision: 'autonomous_micro_recovery' | 'calm_human_escalation' | 'manager_budget_escalation';
  agentResponse: string;
  operationalAction: string;
  voucher?: LocalPartnerVoucher;
}

export interface OwnerCareProofItem {
  id: string;
  inspectedAt: string;
  inspectorName: string;
  conditionScoreLabel: string;
  proactiveMaintenanceNote: string;
  checklistVerified: string[];
  imageSlot: 'owner_care_proof';
}

export interface OwnerYieldStoryDigest {
  id: string;
  ownerId: string;
  ownerName: string;
  apartmentId: string;
  apartmentName: string;
  neighborhood: string;
  city: string;
  monthLabel: string;
  // 60-second narrative summary
  outperformancePct: number;
  revenueEur: number;
  occupancyPct: number;
  revenueNarrative: string;
  pricingClarityHighlight: string;
  careProof: OwnerCareProofItem;
  guestLoveSnippet: {
    quote: string;
    guestFirstName: string;
    stayDates: string;
    reviewRating: number;
  };
  milestoneCelebration: {
    title: string;
    detail: string;
    yearlyWrappedLabel: string;
  };
  seasonalCareFocus: Record<DelightSeason, string>;
  ownerTrustPulse?: {
    score: number; // 1-5 HaTS ("I trust Arbio with my property")
    recordedAt: string;
  };
}

export interface DelightGridEntry {
  category: DelightCategory;
  label: string;
  subtitle: string;
  guestExamples: string[];
  ownerExamples: string[];
}

export interface RoadmapAllocation {
  bucket: DelightCategory;
  label: string;
  percentage: number;
  focusArea: string;
  priorities: string[];
}

export interface DelightMeasurementMetrics {
  guestBehavioral: {
    repeatDirectBookingRatePct: number;
    checkInTicketRatePer100: number;
    voucherRedemptionRatePct: number;
    vouchersIssued: number;
    vouchersRedeemed: number;
  };
  guestEmotional: {
    smoothCheckInPulsePct: number;
    pulsesRecorded: number;
    positiveKeywordSentimentPct: number;
    topKeywords: string[];
  };
  ownerBehavioral: {
    weeklyActiveDashboardPct: number;
    pricingSupportTicketRatePer100: number;
    ownerRetentionRatePct: number;
  };
  ownerEmotional: {
    ownerNps: number;
    trustHatsScoreOutOf5: number;
    trustRatingsCount: number;
  };
  guardrailHealth: {
    empathySuppressionsTriggered: number;
    priorityHumanFallbacksTriggered: number;
    antiDistractionCompliant: boolean;
  };
}

export interface DelightOverviewPayload {
  thesis: string;
  activeSeason: DelightSeason;
  arrivalCards: ArrivalGuardianCard[];
  recoveryCases: MicroRecoveryCase[];
  ownerDigests: OwnerYieldStoryDigest[];
  delightGrid: DelightGridEntry[];
  roadmapAllocation: RoadmapAllocation[];
  motivationalSegments: Array<{
    persona: DelightPersona;
    personaLabel: string;
    functionalMotivators: string[];
    emotionalMotivators: string[];
    hmwOpportunities: Array<{
      statement: string;
      pillar: string;
      delighters: DelighterName[];
    }>;
  }>;
  guardrailChecklist: Array<{
    id: string;
    title: string;
    rule: string;
    northStarAlignment: string;
  }>;
  metrics: DelightMeasurementMetrics;
}
