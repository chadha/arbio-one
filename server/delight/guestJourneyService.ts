import type {
  DelightScorePoint,
  GovernedGuestAction,
  GuestActionKind,
  GuestConsentRecord,
  GuestJourneyOverviewPayload,
  GuestSignalRecord,
  JourneyStageFrameworkSpec,
  JourneyStageId,
  KanoExpectationType,
  LinkedStayIncident,
  NextBestDelightRecommendation,
  StageHealthStatus,
  StageJourneySnapshot,
  StayFactualRecord,
  StayJourneyState,
} from '../../shared/guestJourneyTypes.ts';

export const SHACL_APPROVAL_COST_THRESHOLD_EUR = 25;
export const FAST_RECOVERY_SLA_MINUTES = 60;
export const REVIEW_REQUEST_MIN_SCORE = 8.0;

/**
 * 7-Stage Guest Delight Framework Model
 * Peak-End Rule weights: Problem & Recovery (0.28) and Checkout (0.24) carry the highest weight.
 * Sum of weights = 0.08 + 0.10 + 0.12 + 0.10 + 0.28 + 0.24 + 0.08 = 1.00
 */
export const GUEST_DELIGHT_FRAMEWORK: JourneyStageFrameworkSpec[] = [
  {
    stageId: 'booking',
    order: 1,
    label: 'Booking',
    shortLabel: '01 · Booking',
    peakEndWeight: 0.08,
    isPeakEndAnchor: false,
    guestNeed: 'Confidence that the apartment fits their group, dates, and price with zero hidden surprises.',
    basicExpectations: [
      'Instant booking confirmation with accurate dates, guest count, and total EUR price',
      'Clear cancellation terms and verified Berlin apartment address details',
    ],
    performanceFactors: [
      'Transparent breakdown of fees and house rules',
      'Fast response (< 5 min) to pre-booking questions',
    ],
    delighters: [
      'Tailored welcome acknowledgement grounded strictly in confirmed stay facts (e.g., party size & nights)',
      'Proactive note confirming family-ready essentials present in the apartment record',
    ],
    observableSignals: [
      'Reservation confirmed in PMS with guest count & nights',
      'GDPR explicit personalization & messaging consent status recorded',
      'Pre-booking chat questions or special requests logged',
    ],
    recommendedAgentAction:
      'Verify booking record facts and GDPR consent status; draft a concise confirmation note for Operations approval without inventing unlisted amenities.',
    kpi: {
      name: 'Booking Confidence CSAT',
      target: '>= 94% within 2h of confirmation',
    },
  },
  {
    stageId: 'pre_arrival',
    order: 2,
    label: 'Pre-arrival',
    shortLabel: '02 · Pre-arrival',
    peakEndWeight: 0.10,
    isPeakEndAnchor: false,
    guestNeed: 'Effortless trip preparation and certainty that arrival in Berlin will be smooth.',
    basicExpectations: [
      'Accurate check-in window, address, and self-check-in instructions delivered 48h prior',
      'Verified digital access PIN provisioned and tested before arrival day',
    ],
    performanceFactors: [
      'Clear transit directions from Berlin airport/station to the apartment',
      'Single-screen arrival checklist without hunting through long emails',
    ],
    delighters: [
      'Tailored Berlin arrival guide adapted to confirmed party size (only when GDPR personalization consent is true)',
      'Proactive heating & hot-water pre-check verified prior to arrival',
    ],
    observableSignals: [
      'Smart-lock PIN sync confirmed in PMS',
      'Pre-arrival message opened / check-in time confirmed by guest',
      'GDPR personalization consent active',
    ],
    recommendedAgentAction:
      'Prepare a tailored Pre-arrival guide using only verified booking facts (party size, nights, city, check-in time) and route to Operations for human approval before sending.',
    kpi: {
      name: 'Pre-arrival Readiness Rate',
      target: '>= 96% guides approved & delivered 24h prior',
    },
  },
  {
    stageId: 'arrival_checkin',
    order: 3,
    label: 'Arrival & Check-in',
    shortLabel: '03 · Arrival',
    peakEndWeight: 0.12,
    isPeakEndAnchor: false,
    guestNeed: 'Immediate, stress-free entry into a spotless, warm apartment after travelling.',
    basicExpectations: [
      'Keyless smart-lock entry works on first attempt',
      'Apartment matches confirmed cleanliness, heating, and Wi-Fi standards',
    ],
    performanceFactors: [
      'Sub-60s self-check-in time from building entrance to apartment door',
      'Instant Wi-Fi and thermostat orientation inside the apartment',
    ],
    delighters: [
      'Gentle 2-hour post-entry comfort pulse check (queued for Ops approval)',
      'Immediate human fallback ready if smart-lock retry telemetry spikes',
    ],
    observableSignals: [
      'Smart-lock first-attempt unlock event recorded',
      'Indoor temperature & Wi-Fi telemetry nominal',
      'Guest arrival confirmation reply',
    ],
    recommendedAgentAction:
      'Confirm first-attempt unlock telemetry; if entry succeeds cleanly, queue a brief comfort check message for Operations approval. If lock fails, pivot immediately to Problem & Recovery.',
    kpi: {
      name: 'First-Attempt Smooth Entry Rate',
      target: '>= 98% frictionless check-ins',
    },
  },
  {
    stageId: 'stay',
    order: 4,
    label: 'Stay',
    shortLabel: '04 · Stay',
    peakEndWeight: 0.10,
    isPeakEndAnchor: false,
    guestNeed: 'Uninterrupted comfort, privacy, and reliable utilities throughout every night of the stay.',
    basicExpectations: [
      'Reliable heating, hot water, electricity, and high-speed Wi-Fi every day and night',
      'Quiet, safe apartment environment with responsive support when needed',
    ],
    performanceFactors: [
      'Proactive IoT monitoring for boiler pressure, temperature, and lock battery',
      'Fast answers to local or appliance questions',
    ],
    delighters: [
      'Timely mid-stay check-in or relevant Berlin neighborhood tip (only if GDPR consent = true and zero Basic failures)',
      'Zero intrusive messaging when stay telemetry is green',
    ],
    observableSignals: [
      'Daily utility & heating telemetry nominal',
      'Guest chat sentiment or support message received',
      'Incident creation event (e.g., boiler fault code photo)',
    ],
    recommendedAgentAction:
      'Monitor stay health silently; suppress any delighter immediately if a Basic utility expectation shows risk or failure, and route any mid-stay outreach through Operations approval.',
    kpi: {
      name: 'Incident-Free Night Rate',
      target: '>= 95% nights without Basic failure',
    },
  },
  {
    stageId: 'problem_recovery',
    order: 5,
    label: 'Problem & Recovery',
    shortLabel: '05 · Recovery (Peak)',
    peakEndWeight: 0.28,
    isPeakEndAnchor: true,
    guestNeed: 'Immediate empathy, ownership, and fast permanent resolution so the trip feels rescued.',
    basicExpectations: [
      'Immediate human-grade acknowledgement with zero deflection or blame',
      'Rapid diagnosis (photo triage) and verified on-site fix restoring the failed Basic expectation',
    ],
    performanceFactors: [
      'End-to-end physical repair verified under 60 minutes SLA',
      'Live transparent ETA updates until the guest confirms comfort is restored',
    ],
    delighters: [
      'Service Recovery Paradox gesture sized to severity & fix speed (e.g., Late Checkout + Family Breakfast Voucher) — strictly after Basic is restored and Ops-approved',
      'Personal follow-up verifying warmth/comfort after technician departure',
    ],
    observableSignals: [
      'Incident opened via Guest-Problem-to-Fixed workflow (delighters auto-paused)',
      'Photo triage diagnosis & technician dispatch timestamp',
      'Verified fix duration (minutes) & guest comfort confirmation',
    ],
    recommendedAgentAction:
      'Immediately pause all delighters on incident open; coordinate photo triage and technician dispatch; once verified fixed, calculate Peak-End recovery gesture sized to severity & resolution time and submit to Operations Approval Card (mandatory for all gestures, SHACL-enforced above €25).',
    kpi: {
      name: 'Fast Recovery (<60m) + Post-Recovery Lift',
      target: '>= 85% fixed < 60 min & final Delight Score > pre-incident',
    },
  },
  {
    stageId: 'checkout',
    order: 6,
    label: 'Checkout',
    shortLabel: '06 · Checkout (End)',
    peakEndWeight: 0.24,
    isPeakEndAnchor: true,
    guestNeed: 'Unhurried, crystal-clear departure that leaves a warm final memory (Peak-End closing anchor).',
    basicExpectations: [
      'Simple, zero-chore checkout instructions delivered the evening prior',
      'Accurate application of any approved late checkout window (e.g., 14:00)',
    ],
    performanceFactors: [
      'One-tap departure confirmation and clear luggage options',
      'Prompt confirmation that deposit/account stands clear',
    ],
    delighters: [
      'Warm, human-approved farewell message referencing confirmed stay details and honored late checkout',
      'Seamless smart-lock extension synced automatically with approved late checkout',
    ],
    observableSignals: [
      'Approved late checkout window synced to smart lock',
      'Warm farewell draft approved by Operations',
      'Smart-lock final checkout lock confirmation',
    ],
    recommendedAgentAction:
      'Draft a warm, factual Checkout farewell citing confirmed departure time and any approved recovery gesture; submit to Operations Approval Card before sending.',
    kpi: {
      name: 'Peak-End Departure Delight Score',
      target: '>= 9.0 / 10 at checkout',
    },
  },
  {
    stageId: 'post_stay',
    order: 7,
    label: 'Post-stay',
    shortLabel: '07 · Post-stay',
    peakEndWeight: 0.08,
    isPeakEndAnchor: false,
    guestNeed: 'Clean closure, accurate receipt, and an invitation to share feedback only when earned.',
    basicExpectations: [
      'Accurate invoice/receipt delivered cleanly with zero billing surprises',
      'Respect for GDPR communication preferences',
    ],
    performanceFactors: [
      'Single-click review experience when stay quality meets qualification threshold',
      'Internal learning write-back for any stay incident so future guests benefit',
    ],
    delighters: [
      'Well-timed, Ops-approved review invitation strictly for qualifying stays (Delight Score >= 8.0 and zero open incidents)',
      'Direct re-booking thank-you note honoring verified guest consent',
    ],
    observableSignals: [
      'Final Peak-End Delight Score >= 8.0 and zero open Basic incidents',
      'GDPR messaging consent verified',
      'Review request approved & sent by Operations',
    ],
    recommendedAgentAction:
      'Evaluate review eligibility (Delight Score >= 8.0, no open incident, GDPR consent checked); if eligible, queue a concise Post-stay review request in Operations Approval Card.',
    kpi: {
      name: 'Qualified 5-Star Review Conversion',
      target: '>= 62% of stays scoring >= 8.0',
    },
  },
];

const STAGE_ORDER: JourneyStageId[] = GUEST_DELIGHT_FRAMEWORK.map((s) => s.stageId);

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clampScore(n: number): number {
  return round1(Math.max(1.0, Math.min(10.0, n)));
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface InternalStayData {
  facts: StayFactualRecord;
  consent: GuestConsentRecord;
  currentStageId: JourneyStageId;
  stages: Record<JourneyStageId, StageJourneySnapshot>;
  scoreCurve: DelightScorePoint[];
  preIncidentScore: number | null;
  activeIncident: LinkedStayIncident | null;
  incidentHistory: LinkedStayIncident[];
  recoveryGestureApproved: boolean;
  checkoutApproved: boolean;
  reviewApproved: boolean;
  demoStepIndex: number;
  updatedAt: string;
}

export class GuestJourneyService {
  private stays: Map<string, InternalStayData> = new Map();
  private actions: GovernedGuestAction[] = [];

  constructor() {
    this.seedInitialState();
  }

  public resetToSeed(): void {
    this.stays.clear();
    this.actions = [];
    this.seedInitialState();
  }

  private seedInitialState(): void {
    const baseTime = new Date('2026-11-26T10:00:00.000Z').getTime();
    const ts = (hoursOffset: number) => new Date(baseTime + hoursOffset * 3600_000).toISOString();

    // =========================================================================
    // 1. FLAGSHIP END-TO-END DEMO STAY: "Lena" (Family of 4, 3 nights in Berlin)
    // =========================================================================
    const lenaFacts: StayFactualRecord = {
      stayId: 'stay-lena-berlin',
      bookingCode: 'ARB-BER-4821',
      reservationId: 'res-lena-berlin',
      guestName: 'Lena',
      adultsCount: 2,
      childrenCount: 2,
      partySize: 4,
      nights: 3,
      city: 'Berlin',
      propertyId: 'prop-ber-204',
      propertyName: 'Berlin Apartment 204 · Kreuzberg Altbau',
      apartmentCode: 'BER-204',
      checkInDate: '2026-11-26',
      checkOutDate: '2026-11-29',
      checkInTime: '15:00',
      checkOutTime: '14:00 (Late Checkout approved)',
      keylessEntryCodeReady: true,
    };

    const lenaIncident: LinkedStayIncident = {
      incidentId: 'INC-LENA-204',
      title: 'Vaillant ecoTEC Boiler F.22 — No Heating & Hot Water (Night 2)',
      category: 'heating_boiler',
      severity: 'high',
      nightNumber: 2,
      status: 'resolved',
      openedAt: ts(34),
      resolvedAt: ts(34.7),
      resolutionMinutes: 42,
      triageSummary:
        'Photo triage identified Vaillant boiler F.22 low-pressure lockout (0.4 bar) on Night 2; safety check cleared and heating specialist dispatched immediately.',
      technicianName: 'Jonas Weber (Berlin Thermal Express)',
      evidenceSummary:
        'Repressurized loop to 1.6 bar, bled radiators, verified 21.5°C room heat and hot water in 42 min (<60 min SLA).',
      basicExpectationImpacted: 'Reliable heating and hot water during winter stay',
    };

    const lenaStages = this.createEmptyStagesMap();
    lenaStages.booking = {
      stageId: 'booking',
      status: 'ok',
      stageScore: 7.6,
      signalsReceived: [
        {
          id: 'sig-lena-1',
          stageId: 'booking',
          timestamp: ts(0),
          source: 'pms',
          signalType: 'positive',
          summary: 'Booking ARB-BER-4821 confirmed: Lena, family of 4 (2 adults, 2 children), 3 nights in Berlin Apartment 204.',
          kanoType: 'basic',
          factualReference: 'PMS reservation res-lena-berlin',
        },
        {
          id: 'sig-lena-2',
          stageId: 'booking',
          timestamp: ts(0.2),
          source: 'pms',
          signalType: 'positive',
          summary: 'Explicit GDPR personalization & messaging consent recorded on booking profile.',
          kanoType: 'basic',
          factualReference: 'GDPR Art. 6(1)(a) consent flag = true',
        },
      ],
      actionsTaken: [
        'Verified stay facts (4 guests, 3 nights, BER-204) & GDPR consent',
        'Booking confirmation verified with zero fabricated amenities',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(0.5),
    };

    lenaStages.pre_arrival = {
      stageId: 'pre_arrival',
      status: 'ok',
      stageScore: 8.0,
      signalsReceived: [
        {
          id: 'sig-lena-3',
          stageId: 'pre_arrival',
          timestamp: ts(4),
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'Smart-lock keyless access PIN provisioned and verified for Berlin Apartment 204.',
          kanoType: 'basic',
          factualReference: 'SmartLock sync BER-204',
        },
      ],
      actionsTaken: [
        'Tailored Berlin family Pre-arrival guide approved by Operations & sent',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(5),
    };

    lenaStages.arrival_checkin = {
      stageId: 'arrival_checkin',
      status: 'ok',
      stageScore: 8.2,
      signalsReceived: [
        {
          id: 'sig-lena-4',
          stageId: 'arrival_checkin',
          timestamp: ts(10),
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'Smooth self-check-in: first-attempt keyless unlock at 15:12, indoor temp 21.0°C.',
          kanoType: 'basic',
          factualReference: 'SmartLock unlock #1 BER-204',
        },
      ],
      actionsTaken: [
        'Confirmed smooth first-attempt self-check-in for Lena’s family of 4',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(11),
    };

    lenaStages.stay = {
      stageId: 'stay',
      status: 'ok',
      stageScore: 8.2,
      signalsReceived: [
        {
          id: 'sig-lena-5',
          stageId: 'stay',
          timestamp: ts(20),
          source: 'iot_sensor',
          signalType: 'positive',
          summary: 'Night 1 nominal: heating, hot water, and Wi-Fi stable.',
          kanoType: 'basic',
          factualReference: 'Telemetry BER-204 Night 1',
        },
        {
          id: 'sig-lena-6',
          stageId: 'stay',
          timestamp: ts(34),
          source: 'guest_chat',
          signalType: 'basic_failure',
          summary: 'Night 2 alert: Lena reported cold radiators & sent photo of boiler showing error F.22. Auto-routed to Problem & Recovery; all delighters paused.',
          kanoType: 'basic',
          factualReference: 'Incident INC-LENA-204 opened',
        },
      ],
      actionsTaken: [
        'Detected Night 2 boiler Basic failure -> paused all delighters -> transitioned to Problem & Recovery',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(34),
    };

    lenaStages.problem_recovery = {
      stageId: 'problem_recovery',
      status: 'ok',
      stageScore: 9.4,
      signalsReceived: [
        {
          id: 'sig-lena-7',
          stageId: 'problem_recovery',
          timestamp: ts(34.1),
          source: 'photo_triage',
          signalType: 'recovery',
          summary: 'Photo triage diagnosed Vaillant F.22 pressure drop (0.4 bar); dispatched Jonas Weber.',
          kanoType: 'performance',
          factualReference: 'Photo triage INC-LENA-204',
        },
        {
          id: 'sig-lena-8',
          stageId: 'problem_recovery',
          timestamp: ts(34.7),
          source: 'field_ops',
          signalType: 'recovery',
          summary: 'Boiler restored & verified warm by Lena in 42 min (< 60 min Peak-End SLA).',
          kanoType: 'performance',
          factualReference: 'WorkOrder verified in 42 min',
        },
        {
          id: 'sig-lena-9',
          stageId: 'problem_recovery',
          timestamp: ts(35),
          source: 'ops_manager',
          signalType: 'positive',
          summary: 'Operations Manager approved Recovery Gesture: Late Checkout (14:00) + Berlin Family Breakfast Voucher (€38).',
          kanoType: 'delighter',
          factualReference: 'SHACL RecoveryGestureApprovalShape passed (€38 > €25, humanApproval=true)',
        },
      ],
      actionsTaken: [
        'Paused all delighters while heating Basic expectation failed',
        'Completed photo triage & dispatched technician Jonas Weber',
        'Verified boiler restored in 42 min (< 60 min SLA)',
        'Ops approved & delivered Late Checkout (14:00) + Breakfast Voucher (€38)',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(35.2),
    };

    lenaStages.checkout = {
      stageId: 'checkout',
      status: 'ok',
      stageScore: 9.5,
      signalsReceived: [
        {
          id: 'sig-lena-10',
          stageId: 'checkout',
          timestamp: ts(64),
          source: 'ops_manager',
          signalType: 'positive',
          summary: 'Warm Checkout message honoring 14:00 late checkout approved by Operations & sent to Lena.',
          kanoType: 'delighter',
          factualReference: 'Approval action act-lena-checkout',
        },
      ],
      actionsTaken: [
        'Synced extended 14:00 smart-lock departure window',
        'Ops approved & delivered warm Checkout farewell message',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(66),
    };

    lenaStages.post_stay = {
      stageId: 'post_stay',
      status: 'at_risk', // waiting on Ops approval to send review request
      stageScore: 9.1,
      signalsReceived: [
        {
          id: 'sig-lena-11',
          stageId: 'post_stay',
          timestamp: ts(69),
          source: 'pms',
          signalType: 'positive',
          summary: 'Lena qualifies for Post-stay review request (Delight Score 9.1 >= 8.0, 0 open incidents, GDPR consent active). Queued for Operations approval.',
          kanoType: 'delighter',
          factualReference: 'CQ-014 review qualification check passed',
        },
      ],
      actionsTaken: [
        'Drafted Post-stay review request and queued in Operations Approval Card',
      ],
      basicFailureOpen: false,
      delightersPaused: false,
    };

    const lenaScoreCurve: DelightScorePoint[] = [
      {
        stepIndex: 1,
        stageId: 'booking',
        label: 'Booking',
        score: 7.6,
        eventNote: 'Confirmed 3 nights in Berlin for family of 4 + GDPR consent recorded',
      },
      {
        stepIndex: 2,
        stageId: 'pre_arrival',
        label: 'Pre-arrival',
        score: 8.0,
        eventNote: 'Tailored Berlin family arrival guide approved by Ops & delivered',
      },
      {
        stepIndex: 3,
        stageId: 'arrival_checkin',
        label: 'Arrival',
        score: 8.2,
        eventNote: 'Smooth first-attempt keyless self-check-in at BER-204',
      },
      {
        stepIndex: 4,
        stageId: 'stay',
        label: 'Stay (Night 2 Fault)',
        score: 4.8,
        eventNote: 'Boiler F.22 failure on Night 2 — Basic expectation failed, all delighters paused',
        isIncidentDip: true,
      },
      {
        stepIndex: 5,
        stageId: 'problem_recovery',
        label: 'Recovery (42m + Gesture)',
        score: 8.8,
        eventNote: 'Fixed in 42 min + Ops-approved Late Checkout (14:00) & Breakfast Voucher (€38)',
        isPeakEndMoment: true,
      },
      {
        stepIndex: 6,
        stageId: 'checkout',
        label: 'Checkout',
        score: 9.1,
        eventNote: 'Unhurried 14:00 late checkout + Ops-approved warm farewell (Peak-End lift > 8.2)',
        isPeakEndMoment: true,
      },
      {
        stepIndex: 7,
        stageId: 'post_stay',
        label: 'Post-stay',
        score: 9.1,
        eventNote: 'Qualified for review request (9.1 >= 8.0, 0 open incidents) — awaiting Ops approval',
      },
    ];

    this.stays.set(lenaFacts.stayId, {
      facts: lenaFacts,
      consent: {
        personalizationConsent: true,
        messagingConsent: true,
        legalBasis: 'gdpr_art_6_1_a_explicit_consent',
        updatedAt: ts(0.2),
        updatedBy: 'Lena (Guest Booking Profile)',
      },
      currentStageId: 'post_stay',
      stages: lenaStages,
      scoreCurve: lenaScoreCurve,
      preIncidentScore: 8.2,
      activeIncident: null,
      incidentHistory: [lenaIncident],
      recoveryGestureApproved: true,
      checkoutApproved: true,
      reviewApproved: false,
      demoStepIndex: 6,
      updatedAt: ts(69),
    });

    // Historical Ops-approved actions + live pending Post-stay Review Request for Lena
    this.actions.push(
      {
        id: 'act-lena-prearrival',
        stayId: lenaFacts.stayId,
        guestName: lenaFacts.guestName,
        propertyName: lenaFacts.propertyName,
        stageId: 'pre_arrival',
        kind: 'message',
        kanoType: 'delighter',
        title: 'Tailored Berlin Family Pre-arrival Guide',
        rationale:
          'GDPR personalization consent is active. Tailored solely to confirmed stay facts: 2 adults, 2 children, 3 nights in Berlin Apartment 204.',
        draftMessage:
          'Hi Lena, we are looking forward to welcoming your family of 4 to Berlin Apartment 204 for your 3-night stay starting Nov 26 at 15:00. Your keyless entry PIN is active and verified—everything is ready for a smooth arrival.',
        costEur: 0,
        requiresHumanApproval: true,
        shaclThresholdTriggered: false,
        shaclRuleNote: 'All outbound guest messages require Operations human approval.',
        personalizationUsed: true,
        gdprConsentChecked: true,
        groundedFacts: [
          'Guest: Lena',
          'Party: 4 guests (2 adults, 2 children)',
          'Duration: 3 nights (2026-11-26 to 2026-11-29)',
          'Property: Berlin Apartment 204 (BER-204)',
          'Keyless PIN: Verified active',
        ],
        status: 'approved_sent',
        createdAt: ts(4.2),
        decidedAt: ts(4.5),
        decidedBy: 'Hannah Becker (Operations Manager)',
        decisionNote: 'Verified facts match PMS reservation res-lena-berlin; approved for delivery.',
      },
      {
        id: 'act-lena-recovery-gesture',
        stayId: lenaFacts.stayId,
        guestName: lenaFacts.guestName,
        propertyName: lenaFacts.propertyName,
        stageId: 'problem_recovery',
        kind: 'recovery_gesture',
        kanoType: 'delighter',
        title: 'Recovery Gesture: Late Checkout (14:00) + Family Breakfast Voucher (€38)',
        rationale:
          'High-severity Night 2 boiler outage was resolved in 42 min (<60 min SLA). Gesture sized to severity and party of 4; exceeds €25 SHACL human-approval threshold.',
        draftMessage:
          'Hi Lena, thank you for your patience while Jonas Weber restored heating in Berlin Apartment 204 in 42 minutes tonight. To help your family of 4 enjoy an unhurried final day in Berlin, we have arranged complimentary 14:00 late checkout on Nov 29 plus a €38 neighborhood breakfast voucher.',
        costEur: 38,
        requiresHumanApproval: true,
        shaclThresholdTriggered: true,
        shaclRuleNote: 'SHACL RecoveryGestureApprovalShape: cost €38 > €25 requires humanApproval = true.',
        personalizationUsed: true,
        gdprConsentChecked: true,
        groundedFacts: [
          'Incident INC-LENA-204: Vaillant F.22 boiler fault resolved in 42 min',
          'Technician: Jonas Weber',
          'Party: 4 guests (2 adults, 2 children)',
          'Check-out date: 2026-11-29 (extended to 14:00)',
          'Voucher value: €38',
        ],
        status: 'approved_sent',
        createdAt: ts(34.8),
        decidedAt: ts(35),
        decidedBy: 'Hannah Becker (Operations Manager)',
        decisionNote: 'Fast 42-min recovery verified; €38 gesture approved under Peak-End Recovery policy.',
      },
      {
        id: 'act-lena-checkout',
        stayId: lenaFacts.stayId,
        guestName: lenaFacts.guestName,
        propertyName: lenaFacts.propertyName,
        stageId: 'checkout',
        kind: 'message',
        kanoType: 'delighter',
        title: 'Warm Checkout Message (Honoring 14:00 Late Checkout)',
        rationale:
          'Peak-End closing touchpoint. Reinforces unhurried 14:00 departure confirmed in the stay record.',
        draftMessage:
          'Good morning Lena — we hope your family of 4 enjoyed a warm, relaxing final morning in Berlin Apartment 204. Your keyless code stays active until your 14:00 late checkout today; simply close the door behind you when you leave. Safe travels home!',
        costEur: 0,
        requiresHumanApproval: true,
        shaclThresholdTriggered: false,
        shaclRuleNote: 'Human approval required before any outbound Checkout message is sent.',
        personalizationUsed: true,
        gdprConsentChecked: true,
        groundedFacts: [
          'Guest: Lena',
          'Party: 4 guests',
          'Property: Berlin Apartment 204',
          'Approved Checkout: 14:00 (2026-11-29)',
        ],
        status: 'approved_sent',
        createdAt: ts(63.5),
        decidedAt: ts(64),
        decidedBy: 'Hannah Becker (Operations Manager)',
        decisionNote: 'Approved for Peak-End closing send.',
      },
      {
        id: 'act-lena-review-request',
        stayId: lenaFacts.stayId,
        guestName: lenaFacts.guestName,
        propertyName: lenaFacts.propertyName,
        stageId: 'post_stay',
        kind: 'review_request',
        kanoType: 'delighter',
        title: 'Post-stay Review Request (Qualified: Score 9.1 >= 8.0)',
        rationale:
          'Lena qualifies under CQ-014 (Peak-End Delight Score 9.1 >= 8.0, 0 open incidents, GDPR consent active). Awaiting Operations Manager approval before dispatch.',
        draftMessage:
          'Hi Lena, thank you for staying 3 nights with your family of 4 at Berlin Apartment 204. We appreciated the chance to resolve the Night 2 heating issue quickly for you—if you have a moment, we would be grateful if you shared a quick review of your Berlin stay.',
        costEur: 0,
        requiresHumanApproval: true,
        shaclThresholdTriggered: false,
        shaclRuleNote: 'Guardrail: Review requests require human approval & Score >= 8.0 with no open incident.',
        personalizationUsed: true,
        gdprConsentChecked: true,
        groundedFacts: [
          'Guest: Lena',
          'Stay: 3 nights, family of 4, Berlin Apartment 204',
          'Live Delight Score: 9.1 / 10 (threshold >= 8.0)',
          'Open Incidents: 0 (INC-LENA-204 resolved in 42 min)',
          'GDPR Consent: Active',
        ],
        status: 'pending_approval',
        createdAt: ts(69),
      }
    );

    // =========================================================================
    // 2. SECOND STAY: "Marco" (Active Basic failure -> demonstrates delighter pause & CQ-011)
    // =========================================================================
    const marcoFacts: StayFactualRecord = {
      stayId: 'stay-marco-berlin',
      bookingCode: 'ARB-BER-4899',
      reservationId: 'res-marco-berlin',
      guestName: 'Marco',
      adultsCount: 2,
      childrenCount: 0,
      partySize: 2,
      nights: 4,
      city: 'Berlin',
      propertyId: 'prop-ber-108',
      propertyName: 'Berlin Apartment 108 · Mitte Loft',
      apartmentCode: 'BER-108',
      checkInDate: '2026-11-27',
      checkOutDate: '2026-12-01',
      checkInTime: '15:00',
      checkOutTime: '11:00',
      keylessEntryCodeReady: true,
    };

    const marcoIncident: LinkedStayIncident = {
      incidentId: 'INC-MARCO-108',
      title: 'Wi-Fi Router Offline — Basic Connectivity Failing (Night 2)',
      category: 'wifi',
      severity: 'medium',
      nightNumber: 2,
      status: 'dispatched',
      openedAt: ts(67),
      triageSummary:
        'Router diagnostic confirmed fiber ONT red alarm; field tech dispatched with replacement unit (ETA 18 min). All delighters automatically paused.',
      technicianName: 'Tobias Klein (Berlin Field Ops)',
      basicExpectationImpacted: 'Reliable high-speed Wi-Fi during stay',
    };

    const marcoStages = this.createEmptyStagesMap();
    marcoStages.booking = {
      stageId: 'booking',
      status: 'ok',
      stageScore: 7.8,
      signalsReceived: [
        {
          id: 'sig-marco-1',
          stageId: 'booking',
          timestamp: ts(12),
          source: 'pms',
          signalType: 'positive',
          summary: 'Booking ARB-BER-4899 confirmed for Marco (2 adults, 4 nights, BER-108).',
          kanoType: 'basic',
          factualReference: 'PMS res-marco-berlin',
        },
      ],
      actionsTaken: ['Confirmed reservation & contract-only communication scope'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(12.2),
    };
    marcoStages.pre_arrival = {
      stageId: 'pre_arrival',
      status: 'ok',
      stageScore: 7.9,
      signalsReceived: [
        {
          id: 'sig-marco-2',
          stageId: 'pre_arrival',
          timestamp: ts(24),
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'Keyless access code verified for Berlin Apartment 108.',
          kanoType: 'basic',
          factualReference: 'SmartLock BER-108',
        },
      ],
      actionsTaken: ['Delivered standard non-personalized check-in instructions (GDPR personalization consent = false)'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(25),
    };
    marcoStages.arrival_checkin = {
      stageId: 'arrival_checkin',
      status: 'ok',
      stageScore: 8.0,
      signalsReceived: [
        {
          id: 'sig-marco-3',
          stageId: 'arrival_checkin',
          timestamp: ts(36),
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'First-attempt unlock succeeded at 15:08.',
          kanoType: 'basic',
          factualReference: 'SmartLock unlock BER-108',
        },
      ],
      actionsTaken: ['Verified smooth entry'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: ts(37),
    };
    marcoStages.stay = {
      stageId: 'stay',
      status: 'failed',
      stageScore: 5.2,
      signalsReceived: [
        {
          id: 'sig-marco-4',
          stageId: 'stay',
          timestamp: ts(67),
          source: 'guest_chat',
          signalType: 'basic_failure',
          summary: 'Marco reported Wi-Fi outage during remote work call. Basic expectation failing -> delighters paused.',
          kanoType: 'basic',
          factualReference: 'Incident INC-MARCO-108',
        },
      ],
      actionsTaken: ['Paused all delighters immediately; routed stay to Problem & Recovery'],
      basicFailureOpen: true,
      delightersPaused: true,
    };
    marcoStages.problem_recovery = {
      stageId: 'problem_recovery',
      status: 'failed',
      stageScore: 5.0,
      signalsReceived: [
        {
          id: 'sig-marco-5',
          stageId: 'problem_recovery',
          timestamp: ts(67.2),
          source: 'field_ops',
          signalType: 'risk',
          summary: 'Technician Tobias Klein dispatched with replacement fiber router (ETA 18 min).',
          kanoType: 'performance',
          factualReference: 'Dispatch WO-MARCO-108',
        },
      ],
      actionsTaken: ['Delighters paused until Wi-Fi Basic expectation is verified restored'],
      basicFailureOpen: true,
      delightersPaused: true,
    };

    this.stays.set(marcoFacts.stayId, {
      facts: marcoFacts,
      consent: {
        personalizationConsent: false,
        messagingConsent: true,
        legalBasis: 'gdpr_art_6_1_b_contract_only',
        updatedAt: ts(12),
        updatedBy: 'Marco (Contract-Only Preference)',
      },
      currentStageId: 'problem_recovery',
      stages: marcoStages,
      scoreCurve: [
        { stepIndex: 1, stageId: 'booking', label: 'Booking', score: 7.8, eventNote: 'Confirmed 4 nights in BER-108' },
        { stepIndex: 2, stageId: 'pre_arrival', label: 'Pre-arrival', score: 7.9, eventNote: 'Standard check-in guide sent (non-personalized)' },
        { stepIndex: 3, stageId: 'arrival_checkin', label: 'Arrival', score: 8.0, eventNote: 'Smooth keyless arrival' },
        { stepIndex: 4, stageId: 'problem_recovery', label: 'Recovery (Open)', score: 5.0, eventNote: 'Wi-Fi outage open — Basic failing, delighters paused', isIncidentDip: true },
      ],
      preIncidentScore: 8.0,
      activeIncident: marcoIncident,
      incidentHistory: [marcoIncident],
      recoveryGestureApproved: false,
      checkoutApproved: false,
      reviewApproved: false,
      demoStepIndex: 4,
      updatedAt: ts(67.5),
    });
  }

  private createEmptyStagesMap(): Record<JourneyStageId, StageJourneySnapshot> {
    const out = {} as Record<JourneyStageId, StageJourneySnapshot>;
    for (const spec of GUEST_DELIGHT_FRAMEWORK) {
      out[spec.stageId] = {
        stageId: spec.stageId,
        status: 'pending',
        stageScore: 0,
        signalsReceived: [],
        actionsTaken: [],
        basicFailureOpen: false,
        delightersPaused: false,
      };
    }
    return out;
  }

  private computePeakEndScore(stay: InternalStayData): {
    liveScore: number;
    breakdown: StayJourneyState['peakEndBreakdown'];
  } {
    // If an active incident has an open Basic expectation failure, live score reflects the acute drop
    if (stay.activeIncident && stay.activeIncident.status !== 'resolved') {
      const dip = stay.activeIncident.severity === 'high' || stay.activeIncident.severity === 'critical' ? 4.8 : 5.0;
      return {
        liveScore: dip,
        breakdown: {
          weightedBaseScore: dip,
          recoveryPeakContribution: 0,
          checkoutEndContribution: 0,
          finalPeakEndScore: dip,
          finishedHigherThanPreIncident: false,
        },
      };
    }

    let weightedSum = 0;
    let activeWeight = 0;
    let recoveryContribution = 0;
    let checkoutContribution = 0;

    for (const spec of GUEST_DELIGHT_FRAMEWORK) {
      const snap = stay.stages[spec.stageId];
      if (snap.status === 'pending' || snap.stageScore <= 0) continue;
      weightedSum += snap.stageScore * spec.peakEndWeight;
      activeWeight += spec.peakEndWeight;
      if (spec.stageId === 'problem_recovery') {
        recoveryContribution = round1(snap.stageScore * spec.peakEndWeight);
      }
      if (spec.stageId === 'checkout') {
        checkoutContribution = round1(snap.stageScore * spec.peakEndWeight);
      }
    }

    const baseWeighted = activeWeight > 0 ? weightedSum / activeWeight : 7.6;

    // Peak-End Rule boost:
    // Fast well-handled recovery (<60 min) + Ops-approved Recovery Gesture + warm Checkout produces
    // the Service Recovery Paradox lift so final score finishes higher than pre-incident.
    const latestResolved = stay.incidentHistory.find((i) => i.status === 'resolved');
    let peakEndLift = 0;
    if (latestResolved && (latestResolved.resolutionMinutes ?? 999) < FAST_RECOVERY_SLA_MINUTES) {
      peakEndLift += 0.25;
      if (stay.recoveryGestureApproved) peakEndLift += 0.35;
    }
    if (stay.checkoutApproved) {
      peakEndLift += 0.2;
    }

    const finalScore = clampScore(baseWeighted + peakEndLift);
    const finishedHigherThanPreIncident =
      stay.preIncidentScore !== null && finalScore > stay.preIncidentScore;

    return {
      liveScore: finalScore,
      breakdown: {
        weightedBaseScore: round1(baseWeighted),
        recoveryPeakContribution: recoveryContribution,
        checkoutEndContribution: checkoutContribution,
        finalPeakEndScore: finalScore,
        finishedHigherThanPreIncident,
      },
    };
  }

  private computeNextBestAction(
    stay: InternalStayData,
    liveScore: number
  ): NextBestDelightRecommendation {
    const openBasicFailure = Boolean(stay.activeIncident && stay.activeIncident.status !== 'resolved');
    const pendingForStay = this.actions.find(
      (a) => a.stayId === stay.facts.stayId && a.status === 'pending_approval'
    );

    if (openBasicFailure) {
      return {
        eligible: false,
        blockedReason:
          'SHACL DelighterBasicGateShape active: All delighters are paused while a Basic expectation is failing. Complete verified repair first.',
        stageId: 'problem_recovery',
        actionKind: 'recovery_gesture',
        kanoType: 'basic',
        title: 'Restore Basic Expectation First (Delighters Paused)',
        summary: `Resolve ${stay.activeIncident!.incidentId} (${stay.activeIncident!.title}) under 60 min SLA before proposing a Recovery Gesture.`,
        estimatedCostEur: 0,
        requiresHumanApproval: true,
        usesPersonalization: false,
        groundedFacts: [
          `Incident: ${stay.activeIncident!.incidentId}`,
          `Impacted Basic: ${stay.activeIncident!.basicExpectationImpacted}`,
          `Property: ${stay.facts.propertyName}`,
        ],
      };
    }

    if (pendingForStay) {
      return {
        eligible: true,
        stageId: pendingForStay.stageId,
        actionKind: pendingForStay.kind,
        kanoType: pendingForStay.kanoType,
        title: `Awaiting Ops Approval: ${pendingForStay.title}`,
        summary: `Queued in Operations Approval Card (${pendingForStay.costEur > 0 ? `€${pendingForStay.costEur}` : '€0'} · Human approval required before sending).`,
        estimatedCostEur: pendingForStay.costEur,
        requiresHumanApproval: true,
        usesPersonalization: pendingForStay.personalizationUsed,
        groundedFacts: pendingForStay.groundedFacts,
      };
    }

    const canPersonalize = stay.consent.personalizationConsent;

    if (stay.currentStageId === 'booking') {
      return {
        eligible: true,
        stageId: 'pre_arrival',
        actionKind: 'message',
        kanoType: canPersonalize ? 'delighter' : 'basic',
        title: canPersonalize
          ? `Draft Tailored ${stay.facts.city} Pre-arrival Guide`
          : 'Draft Standard Non-Personalized Check-in Guide (GDPR Contract Scope)',
        summary: canPersonalize
          ? `Prepare arrival guide tailored to confirmed party of ${stay.facts.partySize} (${stay.facts.nights} nights) and queue for Operations approval.`
          : 'GDPR personalization consent is OFF. Only factual check-in logistics may be drafted for Operations approval.',
        estimatedCostEur: 0,
        requiresHumanApproval: true,
        usesPersonalization: canPersonalize,
        groundedFacts: [
          `Guest: ${stay.facts.guestName}`,
          `Property: ${stay.facts.propertyName}`,
          `Check-in: ${stay.facts.checkInDate} at ${stay.facts.checkInTime}`,
        ],
      };
    }

    if (stay.currentStageId === 'problem_recovery' && !stay.recoveryGestureApproved) {
      const resolved = stay.incidentHistory[0];
      const costEur = resolved?.severity === 'high' || resolved?.severity === 'critical' ? 38 : 20;
      return {
        eligible: true,
        stageId: 'problem_recovery',
        actionKind: 'recovery_gesture',
        kanoType: 'delighter',
        title:
          costEur > SHACL_APPROVAL_COST_THRESHOLD_EUR
            ? 'Propose Recovery Gesture: Late Checkout (14:00) + Breakfast Voucher (€38)'
            : 'Propose Recovery Gesture: Complimentary Late Checkout (€20)',
        summary: `Basic expectation restored in ${resolved?.resolutionMinutes ?? 42} min. Submit Recovery Gesture to Operations Approval Card.`,
        estimatedCostEur: costEur,
        requiresHumanApproval: true,
        usesPersonalization: canPersonalize,
        groundedFacts: [
          `Resolution time: ${resolved?.resolutionMinutes ?? 42} min`,
          `Party size: ${stay.facts.partySize}`,
          `Property: ${stay.facts.propertyName}`,
        ],
      };
    }

    if (
      (stay.currentStageId === 'problem_recovery' || stay.currentStageId === 'stay') &&
      !stay.checkoutApproved
    ) {
      return {
        eligible: true,
        stageId: 'checkout',
        actionKind: 'message',
        kanoType: canPersonalize ? 'delighter' : 'performance',
        title: canPersonalize
          ? 'Draft Warm Checkout Message (Peak-End Closing)'
          : 'Draft Standard Checkout Logistics Message (GDPR Consent Off)',
        summary:
          'Queue closing departure message honoring confirmed checkout time in Operations Approval Card.',
        estimatedCostEur: 0,
        requiresHumanApproval: true,
        usesPersonalization: canPersonalize,
        groundedFacts: [
          `Guest: ${stay.facts.guestName}`,
          `Checkout: ${stay.facts.checkOutDate} ${stay.facts.checkOutTime}`,
          `Property: ${stay.facts.propertyName}`,
        ],
      };
    }

    if (!stay.reviewApproved) {
      const eligible = liveScore >= REVIEW_REQUEST_MIN_SCORE && !openBasicFailure && stay.consent.messagingConsent;
      return {
        eligible,
        blockedReason: eligible
          ? undefined
          : `Review request blocked: requires Delight Score >= ${REVIEW_REQUEST_MIN_SCORE} (current ${liveScore.toFixed(1)}), 0 open incidents, and GDPR messaging consent.`,
        stageId: 'post_stay',
        actionKind: 'review_request',
        kanoType: 'delighter',
        title: 'Queue Post-stay Review Request for Operations Approval',
        summary: `Stay qualifies (Score ${liveScore.toFixed(1)} >= 8.0, 0 open incidents). Queue review request in Operations Approval Card.`,
        estimatedCostEur: 0,
        requiresHumanApproval: true,
        usesPersonalization: canPersonalize,
        groundedFacts: [
          `Live Delight Score: ${liveScore.toFixed(1)} / 10`,
          `Open Incidents: 0`,
          `Guest: ${stay.facts.guestName} (${stay.facts.nights} nights)`,
        ],
      };
    }

    return {
      eligible: true,
      stageId: 'post_stay',
      actionKind: 'message',
      kanoType: 'delighter',
      title: 'Guest Journey Complete — Peak-End Delight Verified',
      summary: `All governed touchpoints approved by Operations. Final Delight Score ${liveScore.toFixed(1)} / 10.`,
      estimatedCostEur: 0,
      requiresHumanApproval: true,
      usesPersonalization: canPersonalize,
      groundedFacts: [
        `Final Delight Score: ${liveScore.toFixed(1)} / 10`,
        `Pre-incident Score: ${stay.preIncidentScore?.toFixed(1) ?? 'N/A'}`,
      ],
    };
  }

  private toPublicStay(stay: InternalStayData): StayJourneyState {
    const { liveScore, breakdown } = this.computePeakEndScore(stay);
    const openBasicFailure = Boolean(stay.activeIncident && stay.activeIncident.status !== 'resolved');
    const reviewEligible =
      liveScore >= REVIEW_REQUEST_MIN_SCORE && !openBasicFailure && stay.consent.messagingConsent;

    const stagesList = STAGE_ORDER.map((id) => ({
      ...stay.stages[id],
      signalsReceived: [...stay.stages[id].signalsReceived],
      actionsTaken: [...stay.stages[id].actionsTaken],
    }));

    return {
      stayId: stay.facts.stayId,
      facts: { ...stay.facts },
      consent: { ...stay.consent },
      currentStageId: stay.currentStageId,
      delightersPaused: openBasicFailure,
      openBasicFailure,
      liveDelightScore: liveScore,
      preIncidentScore: stay.preIncidentScore,
      peakEndBreakdown: breakdown,
      reviewRequestEligible: reviewEligible,
      reviewEligibilityReason: reviewEligible
        ? `Eligible: Live Delight Score ${liveScore.toFixed(1)} >= ${REVIEW_REQUEST_MIN_SCORE.toFixed(1)}, zero open incidents, GDPR messaging consent verified.`
        : openBasicFailure
          ? `Ineligible: Open Basic failure (${stay.activeIncident?.incidentId}) must be resolved first.`
          : !stay.consent.messagingConsent
            ? 'Ineligible: GDPR messaging consent is disabled.'
            : `Ineligible: Delight Score ${liveScore.toFixed(1)} is below ${REVIEW_REQUEST_MIN_SCORE.toFixed(1)} threshold.`,
      stages: stagesList,
      scoreCurve: [...stay.scoreCurve],
      activeIncident: stay.activeIncident ? { ...stay.activeIncident } : null,
      incidentHistory: stay.incidentHistory.map((i) => ({ ...i })),
      nextBestAction: this.computeNextBestAction(stay, liveScore),
      demoStepIndex: stay.demoStepIndex,
      updatedAt: stay.updatedAt,
    };
  }

  public getOverview(): GuestJourneyOverviewPayload {
    const stays = Array.from(this.stays.values()).map((s) => this.toPublicStay(s));
    const pendingApprovals = this.actions.filter((a) => a.status === 'pending_approval');
    const approvalHistory = this.actions.filter((a) => a.status !== 'pending_approval');

    const byProp = new Map<
      string,
      { propertyName: string; scores: number[]; openBasic: number; fastRecoveries: number; reviewEligible: number }
    >();
    for (const s of stays) {
      const existing = byProp.get(s.facts.propertyId) ?? {
        propertyName: s.facts.propertyName,
        scores: [],
        openBasic: 0,
        fastRecoveries: 0,
        reviewEligible: 0,
      };
      existing.scores.push(s.liveDelightScore);
      if (s.openBasicFailure) existing.openBasic += 1;
      if (s.incidentHistory.some((i) => i.status === 'resolved' && (i.resolutionMinutes ?? 999) < FAST_RECOVERY_SLA_MINUTES)) {
        existing.fastRecoveries += 1;
      }
      if (s.reviewRequestEligible) existing.reviewEligible += 1;
      byProp.set(s.facts.propertyId, existing);
    }

    const propertyStageAverages = Array.from(byProp.entries()).map(([propertyId, agg]) => ({
      propertyId,
      propertyName: agg.propertyName,
      averageScore: round1(agg.scores.reduce((a, b) => a + b, 0) / Math.max(1, agg.scores.length)),
      openBasicFailures: agg.openBasic,
      fastRecoveriesUnder60Min: agg.fastRecoveries,
      reviewEligibleStays: agg.reviewEligible,
    }));

    return {
      framework: GUEST_DELIGHT_FRAMEWORK,
      peakEndRuleSummary: {
        problemRecoveryWeight: 0.28,
        checkoutWeight: 0.24,
        slaFastRecoveryMinutes: FAST_RECOVERY_SLA_MINUTES,
        reviewQualificationMinScore: REVIEW_REQUEST_MIN_SCORE,
        shaclApprovalThresholdEur: SHACL_APPROVAL_COST_THRESHOLD_EUR,
      },
      stays,
      pendingApprovals,
      approvalHistory,
      propertyStageAverages,
    };
  }

  public getStay(stayId: string): StayJourneyState | null {
    const stay = this.stays.get(stayId);
    return stay ? this.toPublicStay(stay) : null;
  }

  /**
   * GDPR Consent Guardrail:
   * Toggling personalizationConsent immediately controls whether tailored copy or personalized delighters are allowed.
   */
  public updateConsent(
    stayId: string,
    patch: { personalizationConsent?: boolean; messagingConsent?: boolean; updatedBy?: string }
  ): StayJourneyState {
    const stay = this.stays.get(stayId);
    if (!stay) throw new Error(`Stay "${stayId}" not found.`);

    const now = new Date().toISOString();
    if (typeof patch.personalizationConsent === 'boolean') {
      stay.consent.personalizationConsent = patch.personalizationConsent;
    }
    if (typeof patch.messagingConsent === 'boolean') {
      stay.consent.messagingConsent = patch.messagingConsent;
    }
    stay.consent.legalBasis = stay.consent.personalizationConsent
      ? 'gdpr_art_6_1_a_explicit_consent'
      : 'gdpr_art_6_1_b_contract_only';
    stay.consent.updatedAt = now;
    stay.consent.updatedBy = patch.updatedBy ?? 'Operations Compliance Officer';
    stay.updatedAt = now;

    // Immediately re-sanitize any pending approval drafts for this stay if personalization consent was revoked
    if (!stay.consent.personalizationConsent) {
      for (const act of this.actions) {
        if (act.stayId === stayId && act.status === 'pending_approval' && act.personalizationUsed) {
          act.personalizationUsed = false;
          act.gdprConsentChecked = true;
          act.draftMessage = this.buildNonPersonalizedDraft(stay.facts, act.kind);
          act.rationale =
            'GDPR personalization consent is OFF — downgraded to non-personalized factual communication.';
        }
      }
    }

    return this.toPublicStay(stay);
  }

  private buildNonPersonalizedDraft(facts: StayFactualRecord, kind: GuestActionKind): string {
    switch (kind) {
      case 'recovery_gesture':
        return `Hello ${facts.guestName}, the reported maintenance issue at ${facts.propertyName} has been resolved. Your checkout window is updated to ${facts.checkOutTime}.`;
      case 'review_request':
        return `Hello ${facts.guestName}, thank you for completing your ${facts.nights}-night stay at ${facts.propertyName}. You are welcome to submit feedback on your reservation.`;
      default:
        return `Hello ${facts.guestName}, here are your confirmed logistics for ${facts.propertyName}: check-in ${facts.checkInDate} (${facts.checkInTime}), checkout ${facts.checkOutDate} (${facts.checkOutTime}).`;
    }
  }

  /**
   * Reset Lena's stay to Pre-Incident (Night 1) so reviewers can walk step-by-step through:
   * Booking -> Pre-arrival -> Arrival -> Night 2 Boiler Failure -> 42-min Fix -> Ops Approval -> Warm Checkout -> Post-stay Review
   */
  public resetLenaToStage(stage: 'booking' | 'pre_incident'): StayJourneyState {
    const now = new Date().toISOString();
    const lena = this.stays.get('stay-lena-berlin');
    if (!lena) {
      this.seedInitialState();
    }
    const target = this.stays.get('stay-lena-berlin')!;
    // Remove prior Lena actions so fresh approvals can be exercised cleanly
    this.actions = this.actions.filter((a) => a.stayId !== 'stay-lena-berlin');

    target.facts.checkOutTime = '11:00';
    target.stages = this.createEmptyStagesMap();
    target.activeIncident = null;
    target.incidentHistory = [];
    target.recoveryGestureApproved = false;
    target.checkoutApproved = false;
    target.reviewApproved = false;
    target.updatedAt = now;

    target.stages.booking = {
      stageId: 'booking',
      status: 'ok',
      stageScore: 7.6,
      signalsReceived: [
        {
          id: makeId('sig'),
          stageId: 'booking',
          timestamp: now,
          source: 'pms',
          signalType: 'positive',
          summary: 'Booking ARB-BER-4821 confirmed: Lena, family of 4 (2 adults, 2 children), 3 nights in Berlin Apartment 204.',
          kanoType: 'basic',
          factualReference: 'PMS reservation res-lena-berlin',
        },
      ],
      actionsTaken: ['Confirmed stay facts (4 guests, 3 nights, BER-204) & GDPR consent'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: now,
    };

    if (stage === 'booking') {
      target.currentStageId = 'booking';
      target.preIncidentScore = null;
      target.demoStepIndex = 1;
      target.scoreCurve = [
        {
          stepIndex: 1,
          stageId: 'booking',
          label: 'Booking',
          score: 7.6,
          eventNote: 'Confirmed 3 nights in Berlin for Lena (family of 4)',
        },
      ];
      return this.toPublicStay(target);
    }

    // pre_incident: Booking -> Pre-arrival (tailored guide) -> Arrival & Check-in -> Stay Night 1
    target.stages.pre_arrival = {
      stageId: 'pre_arrival',
      status: 'ok',
      stageScore: 8.0,
      signalsReceived: [
        {
          id: makeId('sig'),
          stageId: 'pre_arrival',
          timestamp: now,
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'Smart-lock keyless access PIN provisioned and verified.',
          kanoType: 'basic',
          factualReference: 'SmartLock BER-204',
        },
      ],
      actionsTaken: ['Tailored Berlin family Pre-arrival guide approved by Operations & sent'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: now,
    };
    target.stages.arrival_checkin = {
      stageId: 'arrival_checkin',
      status: 'ok',
      stageScore: 8.2,
      signalsReceived: [
        {
          id: makeId('sig'),
          stageId: 'arrival_checkin',
          timestamp: now,
          source: 'smart_lock',
          signalType: 'positive',
          summary: 'Smooth keyless arrival: first-attempt unlock at 15:12, apartment warm at 21.0°C.',
          kanoType: 'basic',
          factualReference: 'SmartLock unlock BER-204',
        },
      ],
      actionsTaken: ['Verified frictionless arrival for Lena’s family of 4'],
      basicFailureOpen: false,
      delightersPaused: false,
      completedAt: now,
    };
    target.stages.stay = {
      stageId: 'stay',
      status: 'ok',
      stageScore: 8.2,
      signalsReceived: [
        {
          id: makeId('sig'),
          stageId: 'stay',
          timestamp: now,
          source: 'iot_sensor',
          signalType: 'positive',
          summary: 'Night 1 comfortable — all Basic expectations healthy.',
          kanoType: 'basic',
          factualReference: 'Telemetry BER-204 Night 1',
        },
      ],
      actionsTaken: ['Stay telemetry nominal on Night 1'],
      basicFailureOpen: false,
      delightersPaused: false,
    };

    target.currentStageId = 'stay';
    target.preIncidentScore = 8.2;
    target.demoStepIndex = 3;
    target.scoreCurve = [
      { stepIndex: 1, stageId: 'booking', label: 'Booking', score: 7.6, eventNote: 'Confirmed 3 nights in Berlin for family of 4' },
      { stepIndex: 2, stageId: 'pre_arrival', label: 'Pre-arrival', score: 8.0, eventNote: 'Tailored Berlin family arrival guide approved by Ops' },
      { stepIndex: 3, stageId: 'arrival_checkin', label: 'Arrival', score: 8.2, eventNote: 'Smooth first-attempt keyless self-check-in' },
      { stepIndex: 4, stageId: 'stay', label: 'Stay (Night 1)', score: 8.2, eventNote: 'Comfortable first night — all Basics green' },
    ];

    return this.toPublicStay(target);
  }

  /**
   * Guest-Problem-to-Fixed Integration Hook #1:
   * Opening an incident automatically moves the stay to Problem & Recovery,
   * pauses ALL delighters, records Basic expectation failure, and visibly dips the Delight Score.
   */
  public openStayIncident(
    stayId: string,
    params?: {
      incidentId?: string;
      title?: string;
      category?: LinkedStayIncident['category'];
      severity?: LinkedStayIncident['severity'];
      nightNumber?: number;
      triageSummary?: string;
      basicExpectationImpacted?: string;
    }
  ): StayJourneyState {
    const stay = this.stays.get(stayId);
    if (!stay) throw new Error(`Stay "${stayId}" not found.`);

    const now = new Date().toISOString();
    const currentComputed = this.computePeakEndScore(stay);
    if (stay.preIncidentScore === null) {
      stay.preIncidentScore = currentComputed.liveScore;
    }

    const incident: LinkedStayIncident = {
      incidentId: params?.incidentId ?? `INC-${stay.facts.apartmentCode}-${Math.floor(100 + Math.random() * 899)}`,
      title: params?.title ?? 'Vaillant ecoTEC Boiler F.22 — No Heating & Hot Water (Night 2)',
      category: params?.category ?? 'heating_boiler',
      severity: params?.severity ?? 'high',
      nightNumber: params?.nightNumber ?? 2,
      status: 'dispatched',
      openedAt: now,
      triageSummary:
        params?.triageSummary ??
        'Guest uploaded boiler photo showing F.22 low-pressure lockout (0.4 bar); photo triage verified safe for technician dispatch.',
      technicianName: 'Jonas Weber (Berlin Thermal Express)',
      basicExpectationImpacted:
        params?.basicExpectationImpacted ?? 'Reliable heating and hot water during winter stay',
    };

    stay.activeIncident = incident;
    stay.incidentHistory = [incident, ...stay.incidentHistory.filter((i) => i.incidentId !== incident.incidentId)];
    stay.currentStageId = 'problem_recovery';

    // Pause all delighters on stay & problem_recovery stages
    stay.stages.stay.status = 'failed';
    stay.stages.stay.basicFailureOpen = true;
    stay.stages.stay.delightersPaused = true;
    stay.stages.stay.signalsReceived.push({
      id: makeId('sig'),
      stageId: 'stay',
      timestamp: now,
      source: 'guest_chat',
      signalType: 'basic_failure',
      summary: `Night ${incident.nightNumber} incident opened (${incident.incidentId}): ${incident.title}. Delighters automatically paused.`,
      kanoType: 'basic',
      factualReference: incident.incidentId,
    });

    stay.stages.problem_recovery.status = 'failed';
    stay.stages.problem_recovery.stageScore = 4.8;
    stay.stages.problem_recovery.basicFailureOpen = true;
    stay.stages.problem_recovery.delightersPaused = true;
    stay.stages.problem_recovery.signalsReceived.push({
      id: makeId('sig'),
      stageId: 'problem_recovery',
      timestamp: now,
      source: 'photo_triage',
      signalType: 'risk',
      summary: incident.triageSummary,
      kanoType: 'basic',
      factualReference: `Photo triage ${incident.incidentId}`,
    });
    stay.stages.problem_recovery.actionsTaken.push(
      'Automatically paused all delighters (SHACL DelighterBasicGateShape)',
      `Dispatched ${incident.technicianName} after photo triage`
    );

    // Reject or hold any pending delighter actions for this stay while Basic is failing
    this.actions = this.actions.filter(
      (a) => !(a.stayId === stayId && a.status === 'pending_approval' && a.kanoType === 'delighter')
    );

    const { liveScore } = this.computePeakEndScore(stay);
    stay.scoreCurve.push({
      stepIndex: stay.scoreCurve.length + 1,
      stageId: 'problem_recovery',
      label: `Stay (Night ${incident.nightNumber} Fault)`,
      score: liveScore,
      eventNote: `${incident.title} — Basic failing, all delighters paused`,
      isIncidentDip: true,
    });
    stay.demoStepIndex = 4;
    stay.updatedAt = now;

    return this.toPublicStay(stay);
  }

  /**
   * Guest-Problem-to-Fixed Integration Hook #2:
   * Resolving an incident feeds resolution time into Peak-End Delight Score,
   * clears the Basic failure, and automatically proposes a RecoveryGesture sized to severity & fix speed
   * into the Operations Approval Queue (NEVER auto-sent).
   */
  public resolveStayIncident(
    stayId: string,
    params?: {
      resolutionMinutes?: number;
      evidenceSummary?: string;
      technicianName?: string;
    }
  ): { stay: StayJourneyState; proposedGesture: GovernedGuestAction } {
    const stay = this.stays.get(stayId);
    if (!stay) throw new Error(`Stay "${stayId}" not found.`);
    if (!stay.activeIncident) {
      throw new Error(`Stay "${stayId}" has no open incident to resolve.`);
    }

    const now = new Date().toISOString();
    const resolutionMinutes = Math.max(5, Math.min(360, params?.resolutionMinutes ?? 42));
    const inc = stay.activeIncident;
    inc.status = 'resolved';
    inc.resolvedAt = now;
    inc.resolutionMinutes = resolutionMinutes;
    if (params?.technicianName) inc.technicianName = params.technicianName;
    inc.evidenceSummary =
      params?.evidenceSummary ??
      `Boiler repressurized to 1.6 bar and apartment comfort verified warm in ${resolutionMinutes} min.`;

    stay.activeIncident = null;

    // Clear open Basic failure on stay & problem_recovery
    stay.stages.stay.status = 'ok';
    stay.stages.stay.basicFailureOpen = false;
    stay.stages.stay.delightersPaused = false;

    const fastRecovery = resolutionMinutes < FAST_RECOVERY_SLA_MINUTES;
    stay.stages.problem_recovery.status = 'ok';
    stay.stages.problem_recovery.basicFailureOpen = false;
    stay.stages.problem_recovery.delightersPaused = false;
    stay.stages.problem_recovery.stageScore = fastRecovery ? 8.9 : 7.4;
    stay.stages.problem_recovery.signalsReceived.push({
      id: makeId('sig'),
      stageId: 'problem_recovery',
      timestamp: now,
      source: 'field_ops',
      signalType: 'recovery',
      summary: `Incident ${inc.incidentId} resolved & verified in ${resolutionMinutes} min${fastRecovery ? ' (< 60 min Peak-End SLA)' : ''}.`,
      kanoType: 'performance',
      factualReference: `${inc.incidentId} verified`,
    });
    stay.stages.problem_recovery.actionsTaken.push(
      `Verified physical fix in ${resolutionMinutes} min (${inc.technicianName ?? 'Field Specialist'})`,
      'Queued Recovery Gesture for Operations Manager approval'
    );

    // Size Recovery Gesture deterministically to severity + resolution time + party size
    const isHighSeverity = inc.severity === 'high' || inc.severity === 'critical';
    const costEur = isHighSeverity
      ? stay.facts.partySize >= 4
        ? 38
        : 30
      : resolutionMinutes > FAST_RECOVERY_SLA_MINUTES
        ? 28
        : 20;

    const canPersonalize = stay.consent.personalizationConsent;
    const gestureTitle = isHighSeverity
      ? `Recovery Gesture: Late Checkout (14:00) + Family Breakfast Voucher (€${costEur})`
      : `Recovery Gesture: Complimentary Late Checkout (€${costEur})`;

    const draftMessage = canPersonalize
      ? `Hi ${stay.facts.guestName}, thank you for your patience while ${inc.technicianName ?? 'our technician'} resolved the ${inc.title.toLowerCase()} at ${stay.facts.propertyName} in ${resolutionMinutes} minutes. To make the rest of your ${stay.facts.nights}-night ${stay.facts.city} stay extra comfortable for your party of ${stay.facts.partySize}, we have arranged complimentary 14:00 late checkout on ${stay.facts.checkOutDate} plus a €${costEur} breakfast voucher.`
      : this.buildNonPersonalizedDraft(stay.facts, 'recovery_gesture');

    const proposedGesture: GovernedGuestAction = {
      id: makeId('act-rec'),
      stayId,
      guestName: stay.facts.guestName,
      propertyName: stay.facts.propertyName,
      stageId: 'problem_recovery',
      kind: 'recovery_gesture',
      kanoType: 'delighter',
      title: gestureTitle,
      rationale: `Sized to ${inc.severity} severity and ${resolutionMinutes}-min fix time${fastRecovery ? ' (<60m SLA)' : ''}. Basic expectation verified restored before queuing delighter.`,
      draftMessage,
      costEur,
      requiresHumanApproval: true,
      shaclThresholdTriggered: costEur > SHACL_APPROVAL_COST_THRESHOLD_EUR,
      shaclRuleNote:
        costEur > SHACL_APPROVAL_COST_THRESHOLD_EUR
          ? `SHACL RecoveryGestureApprovalShape: cost €${costEur} > €25 requires humanApproval = true.`
          : 'Human approval guardrail required before any guest recovery gesture is sent.',
      personalizationUsed: canPersonalize,
      gdprConsentChecked: true,
      groundedFacts: [
        `Incident: ${inc.incidentId} (${inc.severity} severity)`,
        `Resolution time: ${resolutionMinutes} min`,
        `Guest: ${stay.facts.guestName} (party of ${stay.facts.partySize})`,
        `Property: ${stay.facts.propertyName}`,
        `Stay: ${stay.facts.nights} nights (${stay.facts.checkInDate} to ${stay.facts.checkOutDate})`,
      ],
      status: 'pending_approval',
      createdAt: now,
    };

    this.actions.unshift(proposedGesture);

    const { liveScore } = this.computePeakEndScore(stay);
    stay.scoreCurve.push({
      stepIndex: stay.scoreCurve.length + 1,
      stageId: 'problem_recovery',
      label: `Fixed (${resolutionMinutes}m)`,
      score: liveScore,
      eventNote: `Resolved in ${resolutionMinutes} min — Recovery Gesture (€${costEur}) queued for Ops approval`,
    });
    stay.demoStepIndex = 5;
    stay.updatedAt = now;

    return { stay: this.toPublicStay(stay), proposedGesture };
  }

  /**
   * Queue a governed outbound guest action (message, gift, refund, upsell, recovery_gesture, review_request).
   * GUARDRAILS ENFORCED:
   * 1. Cannot queue a Delighter while an open Basic expectation is failing (SHACL DelighterBasicGateShape).
   * 2. Review request requires Delight Score >= 8.0 and zero open incidents.
   * 3. Personalization strictly respects GDPR consent flag.
   * 4. Every action ALWAYS enters 'pending_approval' — NEVER sent without Operations human approval.
   */
  public queueGovernedAction(params: {
    stayId: string;
    stageId?: JourneyStageId;
    kind: GuestActionKind;
    kanoType?: KanoExpectationType;
    title?: string;
    costEur?: number;
  }): { stay: StayJourneyState; action: GovernedGuestAction } {
    const stay = this.stays.get(params.stayId);
    if (!stay) throw new Error(`Stay "${params.stayId}" not found.`);

    const openBasicFailure = Boolean(stay.activeIncident && stay.activeIncident.status !== 'resolved');
    const kanoType: KanoExpectationType =
      params.kanoType ?? (params.kind === 'recovery_gesture' || params.kind === 'review_request' || params.kind === 'gift' ? 'delighter' : 'performance');

    if (openBasicFailure && kanoType === 'delighter') {
      throw new Error(
        'SHACL_BASIC_FAILURE_GATE: Cannot trigger or queue a Delighter while a Basic expectation at this stage is failing.'
      );
    }

    const { liveScore } = this.computePeakEndScore(stay);
    if (params.kind === 'review_request') {
      if (openBasicFailure || liveScore < REVIEW_REQUEST_MIN_SCORE) {
        throw new Error(
          `REVIEW_QUALIFICATION_UNMET: Guest must have Delight Score >= ${REVIEW_REQUEST_MIN_SCORE} (current ${liveScore.toFixed(1)}) and zero open incidents.`
        );
      }
      if (!stay.consent.messagingConsent) {
        throw new Error('GDPR_MESSAGING_CONSENT_REQUIRED: Guest messaging consent is disabled.');
      }
    }

    const now = new Date().toISOString();
    const targetStage = params.stageId ?? stay.currentStageId;
    const canPersonalize = stay.consent.personalizationConsent;
    const costEur = Math.max(0, Number(params.costEur ?? 0));

    let title = params.title?.trim() || '';
    let draftMessage = '';
    const groundedFacts: string[] = [
      `Guest: ${stay.facts.guestName}`,
      `Party: ${stay.facts.partySize} (${stay.facts.adultsCount} adults, ${stay.facts.childrenCount} children)`,
      `Stay: ${stay.facts.nights} nights (${stay.facts.checkInDate} to ${stay.facts.checkOutDate})`,
      `Property: ${stay.facts.propertyName}`,
    ];

    if (params.kind === 'message' && targetStage === 'pre_arrival') {
      title = title || (canPersonalize ? 'Tailored Berlin Family Pre-arrival Guide' : 'Standard Pre-arrival Check-in Instructions');
      draftMessage = canPersonalize
        ? `Hi ${stay.facts.guestName}, we are excited to welcome your family of ${stay.facts.partySize} to ${stay.facts.propertyName} for your ${stay.facts.nights}-night stay in ${stay.facts.city}. Your keyless entry PIN is verified and ready for ${stay.facts.checkInDate} at ${stay.facts.checkInTime}.`
        : this.buildNonPersonalizedDraft(stay.facts, 'message');
    } else if (params.kind === 'message' && targetStage === 'checkout') {
      title = title || (canPersonalize ? 'Warm Checkout Message (Peak-End Closing)' : 'Standard Checkout Instructions');
      draftMessage = canPersonalize
        ? `Good morning ${stay.facts.guestName} — thank you for spending ${stay.facts.nights} nights with us at ${stay.facts.propertyName}. Your keyless code remains active until ${stay.facts.checkOutTime} on ${stay.facts.checkOutDate}; simply close the door when departing. Wishing your party of ${stay.facts.partySize} safe travels!`
        : this.buildNonPersonalizedDraft(stay.facts, 'message');
      groundedFacts.push(`Confirmed checkout: ${stay.facts.checkOutDate} ${stay.facts.checkOutTime}`);
    } else if (params.kind === 'review_request') {
      title = title || `Post-stay Review Request (Score ${liveScore.toFixed(1)} >= 8.0)`;
      draftMessage = canPersonalize
        ? `Hi ${stay.facts.guestName}, thank you for staying ${stay.facts.nights} nights with your party of ${stay.facts.partySize} at ${stay.facts.propertyName}. We would love to hear how your stay in ${stay.facts.city} went—feel free to leave a quick review whenever convenient.`
        : this.buildNonPersonalizedDraft(stay.facts, 'review_request');
      groundedFacts.push(`Live Delight Score: ${liveScore.toFixed(1)} / 10`, 'Open Incidents: 0');
    } else {
      title = title || `Governed ${params.kind.replace('_', ' ')} for ${stay.facts.guestName}`;
      draftMessage = canPersonalize
        ? `Hi ${stay.facts.guestName}, following up on your ${stay.facts.nights}-night stay at ${stay.facts.propertyName}. Please let us know if we can help with anything else.`
        : this.buildNonPersonalizedDraft(stay.facts, params.kind);
    }

    const action: GovernedGuestAction = {
      id: makeId('act'),
      stayId: stay.facts.stayId,
      guestName: stay.facts.guestName,
      propertyName: stay.facts.propertyName,
      stageId: targetStage,
      kind: params.kind,
      kanoType,
      title,
      rationale: canPersonalize
        ? 'Grounded strictly in verified PMS stay record facts with active GDPR personalization consent.'
        : 'GDPR personalization consent is OFF — non-personalized factual copy only.',
      draftMessage,
      costEur,
      requiresHumanApproval: true,
      shaclThresholdTriggered: costEur > SHACL_APPROVAL_COST_THRESHOLD_EUR,
      shaclRuleNote:
        costEur > SHACL_APPROVAL_COST_THRESHOLD_EUR
          ? `SHACL RecoveryGestureApprovalShape: cost €${costEur} > €25 requires humanApproval = true.`
          : 'Human approval guardrail: no message, gift, refund, or upsell is sent without Operations sign-off.',
      personalizationUsed: canPersonalize,
      gdprConsentChecked: true,
      groundedFacts,
      status: 'pending_approval',
      createdAt: now,
    };

    this.actions.unshift(action);
    stay.stages[targetStage].actionsTaken.push(`Queued "${action.title}" for Operations approval`);
    if (stay.stages[targetStage].status === 'pending') {
      stay.stages[targetStage].status = 'at_risk';
      stay.stages[targetStage].stageScore = liveScore;
    }
    stay.currentStageId = targetStage;
    stay.updatedAt = now;

    return { stay: this.toPublicStay(stay), action };
  }

  /**
   * Operations Human Approval Gate:
   * Approves or rejects a queued guest delight action. Only upon approval is the action marked sent
   * and its Peak-End Delight Score impact applied.
   */
  public decideAction(
    actionId: string,
    decision: 'approve' | 'reject',
    params?: { decidedBy?: string; note?: string }
  ): { action: GovernedGuestAction; stay: StayJourneyState } {
    const action = this.actions.find((a) => a.id === actionId);
    if (!action) throw new Error(`Approval action "${actionId}" not found.`);
    if (action.status !== 'pending_approval') {
      throw new Error(`Action "${actionId}" was already ${action.status}.`);
    }

    const stay = this.stays.get(action.stayId);
    if (!stay) throw new Error(`Stay "${action.stayId}" not found.`);

    const now = new Date().toISOString();
    action.decidedAt = now;
    action.decidedBy = params?.decidedBy?.trim() || 'Hannah Becker (Operations Manager)';
    action.decisionNote =
      params?.note?.trim() ||
      (decision === 'approve'
        ? 'Verified grounded facts, GDPR consent, and policy cap; approved for delivery.'
        : 'Held back by Operations Manager.');

    if (decision === 'reject') {
      action.status = 'rejected';
      stay.stages[action.stageId].actionsTaken.push(`Ops rejected "${action.title}"`);
      stay.updatedAt = now;
      return { action, stay: this.toPublicStay(stay) };
    }

    // Re-check SHACL Basic failure gate right before sending
    const openBasicFailure = Boolean(stay.activeIncident && stay.activeIncident.status !== 'resolved');
    if (openBasicFailure && action.kanoType === 'delighter') {
      throw new Error(
        'SHACL_BASIC_FAILURE_GATE: Cannot approve/send a Delighter while a Basic expectation is failing.'
      );
    }

    action.status = 'approved_sent';

    // Apply stage transition & Peak-End score effects deterministically
    if (action.kind === 'recovery_gesture') {
      stay.recoveryGestureApproved = true;
      stay.facts.checkOutTime = '14:00 (Late Checkout approved)';
      stay.stages.problem_recovery.status = 'ok';
      stay.stages.problem_recovery.stageScore = 9.4;
      stay.stages.problem_recovery.completedAt = now;
      stay.stages.problem_recovery.signalsReceived.push({
        id: makeId('sig'),
        stageId: 'problem_recovery',
        timestamp: now,
        source: 'ops_manager',
        signalType: 'positive',
        summary: `Operations approved & sent ${action.title}.`,
        kanoType: 'delighter',
        factualReference: `Approval ${action.id}`,
      });
      stay.stages.problem_recovery.actionsTaken.push(`Ops approved & sent "${action.title}"`);
      const { liveScore } = this.computePeakEndScore(stay);
      stay.scoreCurve.push({
        stepIndex: stay.scoreCurve.length + 1,
        stageId: 'problem_recovery',
        label: 'Recovery Gesture Sent',
        score: liveScore,
        eventNote: `Ops approved ${action.title} — Peak-End lift active`,
        isPeakEndMoment: true,
      });
      stay.demoStepIndex = 6;
    } else if (action.stageId === 'pre_arrival') {
      stay.stages.pre_arrival.status = 'ok';
      stay.stages.pre_arrival.stageScore = 8.0;
      stay.stages.pre_arrival.completedAt = now;
      stay.stages.pre_arrival.actionsTaken.push(`Ops approved & sent "${action.title}"`);
      const { liveScore } = this.computePeakEndScore(stay);
      stay.scoreCurve.push({
        stepIndex: stay.scoreCurve.length + 1,
        stageId: 'pre_arrival',
        label: 'Pre-arrival',
        score: liveScore,
        eventNote: `Ops approved ${action.title}`,
      });
    } else if (action.stageId === 'checkout') {
      stay.checkoutApproved = true;
      stay.currentStageId = 'checkout';
      stay.stages.checkout.status = 'ok';
      stay.stages.checkout.stageScore = 9.5;
      stay.stages.checkout.completedAt = now;
      stay.stages.checkout.signalsReceived.push({
        id: makeId('sig'),
        stageId: 'checkout',
        timestamp: now,
        source: 'ops_manager',
        signalType: 'positive',
        summary: `Operations approved & sent "${action.title}".`,
        kanoType: 'delighter',
        factualReference: `Approval ${action.id}`,
      });
      stay.stages.checkout.actionsTaken.push(`Ops approved & sent "${action.title}"`);
      const { liveScore } = this.computePeakEndScore(stay);
      stay.scoreCurve.push({
        stepIndex: stay.scoreCurve.length + 1,
        stageId: 'checkout',
        label: 'Checkout',
        score: liveScore,
        eventNote: 'Warm Checkout sent (Peak-End closing anchor)',
        isPeakEndMoment: true,
      });
      stay.demoStepIndex = 7;
    } else if (action.kind === 'review_request') {
      stay.reviewApproved = true;
      stay.currentStageId = 'post_stay';
      stay.stages.post_stay.status = 'ok';
      stay.stages.post_stay.stageScore = 9.3;
      stay.stages.post_stay.completedAt = now;
      stay.stages.post_stay.signalsReceived.push({
        id: makeId('sig'),
        stageId: 'post_stay',
        timestamp: now,
        source: 'ops_manager',
        signalType: 'positive',
        summary: `Operations approved & dispatched Post-stay review invitation to ${stay.facts.guestName}.`,
        kanoType: 'delighter',
        factualReference: `Approval ${action.id}`,
      });
      stay.stages.post_stay.actionsTaken.push(`Ops approved & sent "${action.title}"`);
      const { liveScore } = this.computePeakEndScore(stay);
      stay.scoreCurve.push({
        stepIndex: stay.scoreCurve.length + 1,
        stageId: 'post_stay',
        label: 'Post-stay Review Sent',
        score: liveScore,
        eventNote: `Review request sent — Final Delight Score ${liveScore.toFixed(1)} > pre-incident ${stay.preIncidentScore?.toFixed(1) ?? '8.2'}`,
        isPeakEndMoment: true,
      });
      stay.demoStepIndex = 8;
    } else {
      stay.stages[action.stageId].actionsTaken.push(`Ops approved & sent "${action.title}"`);
    }

    stay.updatedAt = now;
    return { action, stay: this.toPublicStay(stay) };
  }

  /**
   * Hook called when the existing Guest-Problem-to-Fixed pipeline opens or verifies an incident
   * for a matching propertyId or reservationId.
   */
  public syncFromOperationalIncident(event: {
    type: 'opened' | 'resolved';
    incidentId: string;
    propertyId?: string;
    reservationId?: string;
    title?: string;
    severity?: LinkedStayIncident['severity'];
    resolutionMinutes?: number;
  }): StayJourneyState | null {
    const matching = Array.from(this.stays.values()).find(
      (s) =>
        (event.reservationId && s.facts.reservationId === event.reservationId) ||
        (event.propertyId && s.facts.propertyId === event.propertyId) ||
        (event.propertyId === 'prop-ber-204' && s.facts.stayId === 'stay-lena-berlin')
    );
    if (!matching) return null;

    if (event.type === 'opened') {
      if (matching.activeIncident?.incidentId === event.incidentId) {
        return this.toPublicStay(matching);
      }
      return this.openStayIncident(matching.facts.stayId, {
        incidentId: event.incidentId,
        title: event.title,
        severity: event.severity ?? 'high',
      });
    }

    if (matching.activeIncident) {
      return this.resolveStayIncident(matching.facts.stayId, {
        resolutionMinutes: event.resolutionMinutes ?? 42,
      }).stay;
    }
    return this.toPublicStay(matching);
  }
}

export const guestJourneyService = new GuestJourneyService();
