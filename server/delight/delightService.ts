import crypto from 'node:crypto';
import type {
  ArrivalGuardianCard,
  DelightGridEntry,
  DelightMeasurementMetrics,
  DelightOverviewPayload,
  DelightSeason,
  EmpathyGuardrailEvaluation,
  MicroRecoveryCase,
  OwnerYieldStoryDigest,
  RoadmapAllocation,
} from '../../shared/delightTypes.js';

const DISTRESS_OR_CRISIS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'bereavement_or_loss', regex: /\b(bereavement|funeral|passed away|death in the family|died)\b/i },
  { label: 'medical_emergency', regex: /\b(medical emergency|hospital|ambulance|injured|allergic reaction|sick|fever|urgent doctor)\b/i },
  { label: 'lockout_in_adverse_weather', regex: /\b(locked out|lockout|stuck outside|can'?t get in).*(rain|storm|freezing|snow|midnight|alone|cold)\b/i },
  { label: 'safety_or_security_concern', regex: /\b(unsafe|break-?in|intruder|gas leak|smoke|fire|harassment|police|stolen|scared)\b/i },
];

const MINOR_FRICTION_PATTERNS: Array<{
  type: 'coffee_machine' | 'towels' | 'kettle' | 'street_noise' | 'general_minor';
  regex: RegExp;
  defaultVoucherEur: number;
  partnerName: string;
  partnerCategory: string;
  distanceMeters: number;
  offerDescription: string;
  operationalAction: string;
}> = [
  {
    type: 'coffee_machine',
    regex: /\b(coffee|espresso|nespresso|machine)\b/i,
    defaultVoucherEur: 15,
    partnerName: 'Bäckerei Morgenrot',
    partnerCategory: 'Neighborhood Bakery & Coffee Roaster',
    distanceMeters: 150,
    offerDescription: 'Morning coffee & fresh cardamom pastries for two — on Arbio',
    operationalAction: 'Dispatched technician for 10:00 AM swap with replacement espresso machine.',
  },
  {
    type: 'kettle',
    regex: /\b(kettle|tea|toaster|blender)\b/i,
    defaultVoucherEur: 15,
    partnerName: 'Bäckerei Morgenrot',
    partnerCategory: 'Neighborhood Bakery & Coffee Roaster',
    distanceMeters: 150,
    offerDescription: 'Complimentary morning tea, coffee & warm pastries while we replace the kettle',
    operationalAction: 'Scheduled same-day small-appliance swap via Berlin field runner (ETA 10:00 AM).',
  },
  {
    type: 'towels',
    regex: /\b(towel|towels|linen|pillow|blanket)\b/i,
    defaultVoucherEur: 15,
    partnerName: 'Café Oranien Eck',
    partnerCategory: 'Local Bistro & Espresso Bar',
    distanceMeters: 180,
    offerDescription: 'Enjoy a warm drink & pastry nearby while fresh linens arrive',
    operationalAction: 'Dispatched express housekeeping linen drop-off within 45 minutes.',
  },
  {
    type: 'street_noise',
    regex: /\b(noise|noisy|loud|construction|street)\b/i,
    defaultVoucherEur: 20,
    partnerName: 'Weinbar Kottbusser Damm',
    partnerCategory: 'Neighborhood Wine & Tapas Bar',
    distanceMeters: 210,
    offerDescription: 'Evening aperitif or coffee credit + acoustic sleep kit delivered to your door',
    operationalAction: 'Delivered white-noise & soft ear-plug sleep kit and logged window-seal check for maintenance.',
  },
];

/**
 * Deterministic Anti-Exclusion & Empathy Guardrail (Changuel's Checklist Gate #1).
 * Never applies Fun, Celebration, Surprise, or automated Upsells when negative sentiment,
 * distress, safety risk, or an active unresolved complaint is detected.
 */
export function evaluateEmpathyGuardrail(params: {
  guestMessage: string;
  hasActiveUnresolvedComplaint?: boolean;
}): EmpathyGuardrailEvaluation {
  const msg = params.guestMessage.trim();
  const matchedSignals: string[] = [];

  for (const pattern of DISTRESS_OR_CRISIS_PATTERNS) {
    if (pattern.regex.test(msg)) {
      matchedSignals.push(pattern.label);
    }
  }

  if (matchedSignals.length > 0) {
    return {
      sentimentClass: 'distress_or_crisis',
      allowSurpriseOrCelebration: false,
      allowAutomatedUpsell: false,
      recommendedTone: 'calm_empathetic_concise',
      routeToHumanImmediately: true,
      triggeredSignals: matchedSignals,
      guardrailExplanation:
        'Anti-Exclusion & Empathy Guardrail activated: high-stress or sensitive context detected. Suppressed Surprise/Fun/Celebration tones and blocked automated upsells; routed directly to a human specialist with calm, concise support.',
    };
  }

  if (params.hasActiveUnresolvedComplaint) {
    return {
      sentimentClass: 'active_unresolved_complaint',
      allowSurpriseOrCelebration: false,
      allowAutomatedUpsell: false,
      recommendedTone: 'calm_empathetic_concise',
      routeToHumanImmediately: false,
      triggeredSignals: ['active_unresolved_complaint'],
      guardrailExplanation:
        'Anti-Exclusion Guardrail: guest has an active open complaint. Automated upsells and cheerful celebratory copy are suppressed until full verified resolution.',
    };
  }

  return {
    sentimentClass: 'neutral_minor_friction',
    allowSurpriseOrCelebration: true,
    allowAutomatedUpsell: false,
    recommendedTone: 'warm_humanized',
    routeToHumanImmediately: false,
    triggeredSignals: [],
    guardrailExplanation:
      'Empathy check passed: verified minor stay friction without safety or emotional distress signals. Warm local partner recovery gesture permitted within micro-budget cap.',
  };
}

/**
 * Deterministic micro-budget cap (€30–€50 scaled by booking value).
 */
export function computeMicroBudgetCapEur(bookingValueEur: number): number {
  if (bookingValueEur >= 900) return 50;
  if (bookingValueEur >= 500) return 40;
  return 30;
}

function buildInitialArrivalCards(): ArrivalGuardianCard[] {
  return [
    {
      id: 'arr-ber-108',
      bookingId: 'BK-2026-1089',
      guestName: 'Sophia Weber',
      apartmentName: 'Berlin Apartment 108 · Kreuzberg',
      city: 'Berlin',
      district: 'Kreuzberg',
      arrivalWindow: 'Tonight · 21:45 CET (Flight LH198 tracked on-time)',
      triggerLeadHours: 3,
      flightOrTrainRef: 'LH198 → BER Terminal 1',
      noLoginCardUrl: 'https://arbio.com/arrive/bk-1089-offline',
      doorAccessCode: '492816#',
      offlineCached: true,
      wifiNetwork: 'Arbio-Kreuzberg-108',
      wifiPassword: 'AltbauWarmth2026',
      outsideTempC: 4,
      weatherSummary: 'Crisp 4°C evening in Berlin-Kreuzberg',
      preWarmedTargetTempC: 21,
      thermostatMessage:
        "It's 4°C in Berlin tonight — we've pre-warmed the apartment to 21°C for your arrival.",
      walkthroughDurationSec: 10,
      walkthroughSummary:
        'Enter the main archway at Oranienstraße 65, walk straight across the cobblestone courtyard to the oak door under the warm brass lamp, and enter 492816# on the matte-black keypad.',
      walkthroughSteps: [
        { stepNumber: 1, instruction: 'Street gate buzzes open automatically after entering 492816#.' },
        { stepNumber: 2, instruction: 'Walk 18 meters into the lit rear courtyard (Gartenhaus).' },
        { stepNumber: 3, instruction: 'Tap the keypad beside the solid oak door and enter 492816#.' },
      ],
      imageSlot: 'arrival_courtyard',
      failedSmartLockAttempts: 0,
      humanFallback: {
        triggered: false,
        bypassedAiQa: false,
        status: 'standby',
      },
      seasonalBannerBySeason: {
        winter: 'Gendarmenmarkt & Kreuzberg winter markets are open until 22:00 — warm spiced apple cider is 6 minutes away.',
        spring: 'Cherry blossoms along Landwehr Canal are in full bloom — a calm 7-minute morning walk from your courtyard.',
        summer: 'Maybachufer sunset strolls and outdoor cafés along the canal are lively tonight until 23:00.',
        autumn: 'Golden foliage in Viktoriapark and cozy neighborhood bakeries await around the corner.',
      },
    },
    {
      id: 'arr-vie-302',
      bookingId: 'BK-2026-2144',
      guestName: 'Daniel Hofstetter',
      apartmentName: 'Vienna Apartment 302 · Neubau',
      city: 'Vienna',
      district: 'Neubau',
      arrivalWindow: 'Tonight · 22:15 CET (Railjet RJX 64)',
      triggerLeadHours: 3,
      flightOrTrainRef: 'ÖBB RJX 64 → Wien Hbf',
      noLoginCardUrl: 'https://arbio.com/arrive/bk-2144-offline',
      doorAccessCode: '774105#',
      offlineCached: true,
      wifiNetwork: 'Arbio-Neubau-302',
      wifiPassword: 'ViennaCalm2026',
      outsideTempC: 4,
      weatherSummary: 'Chilly 4°C night in Vienna-Neubau',
      preWarmedTargetTempC: 21,
      thermostatMessage:
        "It's 4°C in Vienna tonight — we've pre-warmed the apartment to 21°C for you.",
      walkthroughDurationSec: 10,
      walkthroughSummary:
        'Step through the timber carriage door at Lindengasse 28, take the quiet lift on the left to Floor 3, and tap 774105# on the apartment smart lock.',
      walkthroughSteps: [
        { stepNumber: 1, instruction: 'Tap 774105# at the outer brass intercom panel.' },
        { stepNumber: 2, instruction: 'Take the courtyard lift to 3. Stock (Door 302 on the right).' },
        { stepNumber: 3, instruction: 'Enter 774105# on the door lock — click confirms unlock.' },
      ],
      imageSlot: 'arrival_courtyard',
      failedSmartLockAttempts: 0,
      humanFallback: {
        triggered: false,
        bypassedAiQa: false,
        status: 'standby',
      },
      seasonalBannerBySeason: {
        winter: 'Spittelberg Christmas market alleys are just 4 minutes on foot from Lindengasse.',
        spring: 'MuseumsQuartier courtyards are open for spring espresso in the sun.',
        summer: 'Evening open-air cinema at Rathausplatz is a short tram ride away.',
        autumn: 'Heuriger new-wine season is underway in the Vienna hills this weekend.',
      },
    },
  ];
}

function buildInitialRecoveryCases(): MicroRecoveryCase[] {
  return [
    {
      id: 'rec-seed-01',
      bookingId: 'BK-2026-1089',
      guestName: 'Sophia Weber',
      apartmentName: 'Berlin Apartment 108 · Kreuzberg',
      bookingValueEur: 680,
      microBudgetCapEur: 40,
      issueSummary: 'Broken espresso coffee machine reported at breakfast',
      guestMessage:
        'Good morning, the coffee machine in the kitchen is leaking water and won’t brew espresso.',
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      guardrail: {
        sentimentClass: 'neutral_minor_friction',
        allowSurpriseOrCelebration: true,
        allowAutomatedUpsell: false,
        recommendedTone: 'warm_humanized',
        routeToHumanImmediately: false,
        triggeredSignals: [],
        guardrailExplanation:
          'Empathy check passed: verified minor appliance friction. Warm local partner gesture authorized within €40 booking micro-budget.',
      },
      decision: 'autonomous_micro_recovery',
      agentResponse:
        "We're sending a technician at 10:00 AM tomorrow to swap the coffee machine. In the meantime, enjoy morning coffee & pastries on us at Bäckerei Morgenrot (150m away) — here's a €15 voucher.",
      operationalAction:
        'Dispatched technician for 10:00 AM swap with replacement espresso machine.',
      voucher: {
        voucherCode: 'ARB-KBG-15M9',
        partnerName: 'Bäckerei Morgenrot',
        partnerCategory: 'Neighborhood Bakery & Coffee Roaster',
        distanceMeters: 150,
        amountEur: 15,
        offerDescription: 'Morning coffee & fresh cardamom pastries for two — on Arbio',
        redeemed: true,
        redeemedAt: new Date(Date.now() - 75 * 60 * 1000).toISOString(),
        imageSlot: 'partner_bakery',
      },
    },
  ];
}

function buildInitialOwnerDigests(): OwnerYieldStoryDigest[] {
  return [
    {
      id: 'dig-ber-204',
      ownerId: 'own-lindner-01',
      ownerName: 'Marcus Lindner',
      apartmentId: 'apt-ber-204',
      apartmentName: 'Berlin Apartment 204 · Kreuzberg Altbau',
      neighborhood: 'Kreuzberg',
      city: 'Berlin',
      monthLabel: 'November 2026',
      outperformancePct: 18,
      revenueEur: 4680,
      occupancyPct: 91,
      revenueNarrative:
        'Your Kreuzberg apartment outperformed the neighborhood average by +18% this month because our pricing engine captured the Berlin tech conference surge 3 weeks early while protecting mid-week occupancy.',
      pricingClarityHighlight:
        'Tuesday nights shifted to €118 to hold 91% occupancy during the quiet gap, while conference Thursday–Sunday peaked at €215/night (+34% above baseline).',
      careProof: {
        id: 'cp-ber-204-nov',
        inspectedAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
        inspectorName: 'Hannah Richter · Berlin Care Lead',
        conditionScoreLabel: 'Pristine · 24/24 points verified',
        proactiveMaintenanceNote:
          'Replaced a loose upper kitchen cabinet hinge and oiled the oak balcony latch before any guest ever noticed.',
        checklistVerified: [
          'Herringbone oak parquet polished & moisture-checked',
          'Smart-lock battery verified at 94%',
          'Linen & pillow freshness audit signed off',
          'Kitchen hinge tightened proactively (zero guest impact)',
        ],
        imageSlot: 'owner_care_proof',
      },
      guestLoveSnippet: {
        quote:
          'Arriving at 11 PM in Berlin was effortless — the apartment was already warm and spotless, and it genuinely felt like staying in a cared-for friend’s home.',
        guestFirstName: 'Elena M.',
        stayDates: 'Nov 14–18',
        reviewRating: 5.0,
      },
      milestoneCelebration: {
        title: '100th Happy Guest Hosted',
        detail:
          'Your Kreuzberg apartment just welcomed its 100th five-star stay with a 4.94 lifetime cleanliness and care rating.',
        yearlyWrappedLabel: '2026 Year with Arbio Wrap-Up Ready in December',
      },
      seasonalCareFocus: {
        winter: 'Pre-winter radiator bleed & window-draft seal check completed to keep heating bills lean.',
        spring: 'Balcony cedar slats oiled and spring deep-clean of tall Altbau casement windows scheduled.',
        summer: 'Blackout linen drapes & whisper-quiet airflow fans inspected ahead of peak summer nights.',
        autumn: 'Smart thermostat autumn comfort curves calibrated for crisp October evenings.',
      },
    },
    {
      id: 'dig-vie-302',
      ownerId: 'own-krause-03',
      ownerName: 'Clara Krause',
      apartmentId: 'apt-vie-302',
      apartmentName: 'Vienna Apartment 302 · Neubau Loft',
      neighborhood: 'Neubau',
      city: 'Vienna',
      monthLabel: 'November 2026',
      outperformancePct: 14,
      revenueEur: 4120,
      occupancyPct: 88,
      revenueNarrative:
        'Your Neubau loft beat the local district yield by +14% this month by locking in early direct bookings for Vienna Art Week and lifting weekend stays to a 3-night minimum.',
      pricingClarityHighlight:
        'Direct arbio.com bookings accounted for 42% of nights this month, saving €290 in OTA commission fees.',
      careProof: {
        id: 'cp-vie-302-nov',
        inspectedAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
        inspectorName: 'Lukas Berger · Vienna Care Lead',
        conditionScoreLabel: 'Pristine · 24/24 points verified',
        proactiveMaintenanceNote:
          'Descaled the espresso brewer and swapped a dim bathroom vanity bulb during turnaround inspection.',
        checklistVerified: [
          'Stucco ceilings & parquet floors inspected spotless',
          'Smart thermostat comfort pre-warming verified',
          'Espresso grouphead descaled proactively',
          'Entry intercom & keypad response verified < 1s',
        ],
        imageSlot: 'owner_care_proof',
      },
      guestLoveSnippet: {
        quote:
          'Walking in from a 4°C Vienna evening to a 21°C apartment with a crystal-clear door code made our entire trip start with a deep exhale.',
        guestFirstName: 'Jonas K.',
        stayDates: 'Nov 8–12',
        reviewRating: 5.0,
      },
      milestoneCelebration: {
        title: '12 Consecutive Months Above 4.9★',
        detail:
          'Neubau Loft has maintained a 4.93 average rating for a full year with zero pricing-related escalations.',
        yearlyWrappedLabel: '2026 Year with Arbio Financial & Guest Impact Report',
      },
      seasonalCareFocus: {
        winter: 'Double-box Altbau window seals inspected for winter warmth & acoustic quiet.',
        spring: 'Courtyard planter refresh and spring upholstery steam care scheduled.',
        summer: 'Exterior sun-blinds calibrated to keep rooms cool before afternoon arrivals.',
        autumn: 'Pre-heating inspection completed before early November cold snaps.',
      },
    },
  ];
}

const DELIGHT_GRID: DelightGridEntry[] = [
  {
    category: 'low_delight',
    label: 'Low Delight',
    subtitle: 'Functional only — Table Stakes',
    guestExamples: [
      'Clean apartment, working Wi-Fi, clear check-in PIN',
      'Fast OTA / direct booking confirmation',
    ],
    ownerExamples: [
      'Automated payout & tax-ready monthly PDF statements',
      'Live occupancy calendar & AI dynamic pricing engine',
    ],
  },
  {
    category: 'surface_delight',
    label: 'Surface Delight',
    subtitle: 'Emotional only — Brand Personality',
    guestExamples: [
      'Warm seasonal welcome banner in the Guest Portal (e.g. Berlin Christmas markets in Dec)',
      'Subtle celebratory animation on direct booking confirmation',
    ],
    ownerExamples: [
      'Milestone badges ("Your apartment just hosted its 100th happy guest!")',
      'Holiday thank-you card & yearly wrap-up email',
    ],
  },
  {
    category: 'deep_delight',
    label: 'Deep Delight',
    subtitle: 'Functional + Emotional — The Moat',
    guestExamples: [
      '1. Proactive Arrival Guardian (flight-aware offline code + comfort prep + human fallback)',
      '2. Context-Aware "Local Host" Micro-Guide',
      '3. Instant Frictionless Issue Recovery with local partner surprise',
    ],
    ownerExamples: [
      '1. The "Yield Story" Monthly Digest (60-second narrative replacing spreadsheets)',
      '2. Post-Turnaround "Care Proof" Snapshot & proactive maintenance notes',
      '3. Smart Acquisition / Portfolio Onboarding Companion',
    ],
  },
];

const ROADMAP_ALLOCATION: RoadmapAllocation[] = [
  {
    bucket: 'low_delight',
    label: '50% Low Delight',
    percentage: 50,
    focusArea: 'Core reliability & scale',
    priorities: [
      'Smart-lock uptime, OTA sync accuracy, zero-error owner payouts & accounting',
      'Fast AI ticket triage & maintenance routing',
    ],
  },
  {
    bucket: 'deep_delight',
    label: '40% Deep Delight',
    percentage: 40,
    focusArea: 'Functional + Emotional moat',
    priorities: [
      'Proactive Arrival Guardian (flight-aware check-in & smart comfort)',
      'Owner "Yield Story & Care Digest"',
      'Instant Micro-Recovery with local partner vouchers',
    ],
  },
  {
    bucket: 'surface_delight',
    label: '10% Surface Delight',
    percentage: 10,
    focusArea: 'Brand warmth & joy',
    priorities: [
      'Seasonal UI touches & local city flavor on arbio.com',
      'Owner milestone badges & "Year with Arbio" recap',
      'Subtle micro-interactions on direct booking confirmation',
    ],
  },
];

export class ProductDelightService {
  private activeSeason: DelightSeason = 'winter';
  private arrivalCards: ArrivalGuardianCard[] = buildInitialArrivalCards();
  private recoveryCases: MicroRecoveryCase[] = buildInitialRecoveryCases();
  private ownerDigests: OwnerYieldStoryDigest[] = buildInitialOwnerDigests();
  private empathySuppressionsCount = 3;
  private humanFallbacksCount = 1;

  public reset(): void {
    this.activeSeason = 'winter';
    this.arrivalCards = buildInitialArrivalCards();
    this.recoveryCases = buildInitialRecoveryCases();
    this.ownerDigests = buildInitialOwnerDigests();
    this.empathySuppressionsCount = 3;
    this.humanFallbacksCount = 1;
  }

  public setSeason(season: DelightSeason): DelightSeason {
    this.activeSeason = season;
    return this.activeSeason;
  }

  public getMetrics(): DelightMeasurementMetrics {
    const vouchers = this.recoveryCases.map((c) => c.voucher).filter(Boolean);
    const redeemed = vouchers.filter((v) => v!.redeemed).length;
    const baseIssued = 14 + vouchers.length;
    const baseRedeemed = 11 + redeemed;

    const recordedPulses = this.arrivalCards.map((c) => c.checkInPulse).filter(Boolean);
    const smoothRecorded = recordedPulses.filter((p) => p!.rating === 'effortless').length;
    const totalPulses = 48 + recordedPulses.length;
    const totalSmooth = 45 + smoothRecorded;

    const ownerPulses = this.ownerDigests.map((d) => d.ownerTrustPulse).filter(Boolean);
    const baseTrustSum = 4.7 * 22;
    const liveTrustSum = ownerPulses.reduce((acc, p) => acc + p!.score, 0);
    const totalTrustCount = 22 + ownerPulses.length;
    const trustAvg = Number(((baseTrustSum + liveTrustSum) / totalTrustCount).toFixed(2));

    return {
      guestBehavioral: {
        repeatDirectBookingRatePct: 31.4,
        checkInTicketRatePer100: 2.8,
        voucherRedemptionRatePct: Math.round((baseRedeemed / Math.max(1, baseIssued)) * 100),
        vouchersIssued: baseIssued,
        vouchersRedeemed: baseRedeemed,
      },
      guestEmotional: {
        smoothCheckInPulsePct: Math.round((totalSmooth / totalPulses) * 100),
        pulsesRecorded: totalPulses,
        positiveKeywordSentimentPct: 92,
        topKeywords: ['effortless', 'felt like home', 'warm', 'thoughtful'],
      },
      ownerBehavioral: {
        weeklyActiveDashboardPct: 78,
        pricingSupportTicketRatePer100: 1.9,
        ownerRetentionRatePct: 96.4,
      },
      ownerEmotional: {
        ownerNps: 74,
        trustHatsScoreOutOf5: trustAvg,
        trustRatingsCount: totalTrustCount,
      },
      guardrailHealth: {
        empathySuppressionsTriggered: this.empathySuppressionsCount,
        priorityHumanFallbacksTriggered: this.humanFallbacksCount,
        antiDistractionCompliant: true,
      },
    };
  }

  public getOverview(): DelightOverviewPayload {
    return {
      thesis: 'AI in the background, humans in the foreground.',
      activeSeason: this.activeSeason,
      arrivalCards: this.arrivalCards,
      recoveryCases: this.recoveryCases,
      ownerDigests: this.ownerDigests,
      delightGrid: DELIGHT_GRID,
      roadmapAllocation: ROADMAP_ALLOCATION,
      motivationalSegments: [
        {
          persona: 'guest',
          personaLabel: 'Guest (Traveler)',
          functionalMotivators: [
            'Book a clean, well-located apartment',
            'Get inside effortlessly via self-check-in',
            'Get quick answers or issue fixes during stay',
          ],
          emotionalMotivators: [
            'Relief & Security: "I’m arriving late in a foreign city — will the lock actually work?"',
            'Belonging: "I want to feel at home, not like a transaction."',
            'Pride & Discovery: "I got great value and found a hidden local gem."',
          ],
          hmwOpportunities: [
            {
              statement:
                'HMW remove late-night arrival anxiety so guests feel welcomed the moment their plane or train lands?',
              pillar: 'Removing Friction + Anticipating Needs',
              delighters: ['Humanization', 'Personalization'],
            },
            {
              statement:
                'HMW turn direct booking on arbio.com from a cold checkout flow into an insider local experience?',
              pillar: 'Exceeding Expectations',
              delighters: ['Surprise', 'Values', 'Community'],
            },
          ],
        },
        {
          persona: 'owner',
          personaLabel: 'Property Owner (Asset Partner)',
          functionalMotivators: [
            'Maximize occupancy and rental yield',
            'Automate cleaning, maintenance, and guest comms',
            'Receive accurate monthly payouts & statements',
          ],
          emotionalMotivators: [
            'Peace of Mind: "Is my property safe and cared for while I’m hands-off?"',
            'Trust & Clarity: "Do I understand why pricing changed without digging through spreadsheets?"',
            'Validation: "Partnering with Arbio was the smartest financial move I made."',
          ],
          hmwOpportunities: [
            {
              statement:
                'HMW translate raw AI dynamic pricing and occupancy data into an intuitive, reassuring narrative?',
              pillar: 'Anticipating Needs',
              delighters: ['Celebration', 'Humanization', 'Partnership'],
            },
            {
              statement:
                'HMW prove that Arbio cares about the physical apartment just as much as the owner does?',
              pillar: 'Removing Friction',
              delighters: ['Values', 'Surprise'],
            },
          ],
        },
      ],
      guardrailChecklist: [
        {
          id: 'gate-empathy',
          title: 'Anti-Exclusion & Empathy Guardrail',
          rule: 'Never apply Fun, Celebration, Surprise, or cheerful automated upsells when negative sentiment, safety risk, bereavement, medical issues, or an open complaint is detected. Shift immediately to calm, concise, empathetic human routing.',
          northStarAlignment: 'Review Rating ≥ 4.8+ & Trust Protection',
        },
        {
          id: 'gate-distraction',
          title: 'Anti-Distraction Guardrail',
          rule: 'Utility always wins under time pressure. Never place animations, loyalty prompts, or local café recommendations above the door access code or Wi-Fi password in the Guest Portal.',
          northStarAlignment: 'Check-In Support Ticket Deflection',
        },
        {
          id: 'gate-impact',
          title: 'Business Impact Alignment',
          rule: 'Every Deep Delight initiative maps directly to Direct Booking Share, Review Rating (≥ 4.8+), Ops Automation Rate, or Owner Retention & Expansion.',
          northStarAlignment: 'Direct Booking Share & Owner Retention',
        },
        {
          id: 'gate-habituation',
          title: 'Anti-Habituation Plan',
          rule: 'Refresh local guides seasonally (spring parks, winter markets) and evolve Owner milestone celebrations annually with a Year-with-Arbio financial & guest impact recap.',
          northStarAlignment: 'Long-Term Repeat Bookings & Owner NPS',
        },
      ],
      metrics: this.getMetrics(),
    };
  }

  public recordSmartLockFailedAttempt(cardId: string): ArrivalGuardianCard {
    const card = this.arrivalCards.find((c) => c.id === cardId);
    if (!card) throw new Error('Arrival Guardian card not found.');

    card.failedSmartLockAttempts += 1;
    if (card.failedSmartLockAttempts >= 2 && card.humanFallback.status !== 'active_priority_assist') {
      this.humanFallbacksCount += 1;
      card.humanFallback = {
        triggered: true,
        triggerReason: 'two_failed_smart_lock_attempts',
        triggeredAt: new Date().toISOString(),
        assignedSpecialist: 'Mia Lindemann (On-Duty Arrival Host)',
        channel: 'priority_human_call_and_photo_assist',
        bypassedAiQa: true,
        status: 'active_priority_assist',
        message:
          'Two unsuccessful smart-lock entries detected. Standard AI Q&A bypassed — Mia Lindemann is calling now with live courtyard photo assistance and remote backup unlock ready.',
      };
    }
    return card;
  }

  public triggerCantFindDoorFallback(cardId: string): ArrivalGuardianCard {
    const card = this.arrivalCards.find((c) => c.id === cardId);
    if (!card) throw new Error('Arrival Guardian card not found.');

    if (card.humanFallback.status !== 'active_priority_assist') {
      this.humanFallbacksCount += 1;
    }
    card.humanFallback = {
      triggered: true,
      triggerReason: 'guest_cant_find_door',
      triggeredAt: new Date().toISOString(),
      assignedSpecialist: 'Mia Lindemann (On-Duty Arrival Host)',
      channel: 'priority_human_call_and_photo_assist',
      bypassedAiQa: true,
      status: 'active_priority_assist',
      message:
        'Guest tapped "I can\'t find the door". Standard AI Q&A bypassed immediately — priority human live chat + annotated entrance photo assistance opened.',
    };
    return card;
  }

  public resolveHumanFallback(cardId: string): ArrivalGuardianCard {
    const card = this.arrivalCards.find((c) => c.id === cardId);
    if (!card) throw new Error('Arrival Guardian card not found.');

    card.failedSmartLockAttempts = 0;
    card.humanFallback = {
      ...card.humanFallback,
      status: 'resolved',
      message: 'Guest safely inside the apartment; arrival confirmed warm and settled.',
    };
    return card;
  }

  public recordCheckInPulse(
    cardId: string,
    rating: 'effortless' | 'okay' | 'stressful'
  ): ArrivalGuardianCard {
    const card = this.arrivalCards.find((c) => c.id === cardId);
    if (!card) throw new Error('Arrival Guardian card not found.');
    card.checkInPulse = {
      rating,
      recordedAt: new Date().toISOString(),
    };
    return card;
  }

  public evaluateMicroRecovery(params: {
    guestMessage: string;
    bookingId?: string;
    guestName?: string;
    apartmentName?: string;
    bookingValueEur?: number;
    requestedAmountEur?: number;
    hasActiveUnresolvedComplaint?: boolean;
  }): MicroRecoveryCase {
    const guestMessage = params.guestMessage.trim();
    if (!guestMessage) {
      throw new Error('guestMessage is required.');
    }

    const bookingValueEur = Math.max(100, Number(params.bookingValueEur) || 680);
    const microBudgetCapEur = computeMicroBudgetCapEur(bookingValueEur);
    const guardrail = evaluateEmpathyGuardrail({
      guestMessage,
      hasActiveUnresolvedComplaint: params.hasActiveUnresolvedComplaint,
    });

    const id = `rec-${crypto.randomBytes(4).toString('hex')}`;
    const bookingId = params.bookingId?.trim() || 'BK-2026-1089';
    const guestName = params.guestName?.trim() || 'Sophia Weber';
    const apartmentName = params.apartmentName?.trim() || 'Berlin Apartment 108 · Kreuzberg';
    const createdAt = new Date().toISOString();

    // Gate 1: Anti-Exclusion & Empathy Guardrail ALWAYS wins over delight/surprise
    if (!guardrail.allowSurpriseOrCelebration) {
      this.empathySuppressionsCount += 1;
      const caseRecord: MicroRecoveryCase = {
        id,
        bookingId,
        guestName,
        apartmentName,
        bookingValueEur,
        microBudgetCapEur,
        issueSummary:
          guardrail.sentimentClass === 'distress_or_crisis'
            ? 'High-stress / sensitive guest situation — Empathy Guardrail active'
            : 'Follow-up on active open complaint — Upsells & surprise copy suppressed',
        guestMessage,
        createdAt,
        guardrail,
        decision: 'calm_human_escalation',
        agentResponse:
          guardrail.sentimentClass === 'distress_or_crisis'
            ? "I'm so sorry you're dealing with this right now. I've connected you immediately to our on-duty Operations Specialist so a real person can take care of you right away — no automated menus or forms."
            : 'Thank you for letting us know. Your open case is with our Operations Specialist right now, and we will update you directly as soon as the fix is confirmed.',
        operationalAction:
          'Suppressed all celebratory/surprise copy and automated upsells; routed directly to senior human operator queue.',
      };
      this.recoveryCases.unshift(caseRecord);
      return caseRecord;
    }

    // Determine requested compensation vs micro-budget cap (€30-€50)
    const matchedFriction = MINOR_FRICTION_PATTERNS.find((p) => p.regex.test(guestMessage));
    const voucherAmountEur =
      typeof params.requestedAmountEur === 'number' && params.requestedAmountEur > 0
        ? params.requestedAmountEur
        : matchedFriction?.defaultVoucherEur ?? 15;

    if (voucherAmountEur > microBudgetCapEur) {
      const escalated: MicroRecoveryCase = {
        id,
        bookingId,
        guestName,
        apartmentName,
        bookingValueEur,
        microBudgetCapEur,
        issueSummary: `Requested recovery (€${voucherAmountEur}) exceeds autonomous micro-budget (€${microBudgetCapEur})`,
        guestMessage,
        createdAt,
        guardrail,
        decision: 'manager_budget_escalation',
        agentResponse: `Thank you for flagging this. Because a €${voucherAmountEur} credit exceeds our instant €${microBudgetCapEur} guest-care cap, I've queued your case directly with our Operations Manager for prompt review while our local team resolves the issue.`,
        operationalAction: `Blocked autonomous spend (€${voucherAmountEur} > €${microBudgetCapEur} micro-budget cap); escalated to Operations Manager.`,
      };
      this.recoveryCases.unshift(escalated);
      return escalated;
    }

    const partnerName = matchedFriction?.partnerName ?? 'Bäckerei Morgenrot';
    const partnerCategory = matchedFriction?.partnerCategory ?? 'Neighborhood Bakery & Coffee Roaster';
    const distanceMeters = matchedFriction?.distanceMeters ?? 150;
    const offerDescription =
      matchedFriction?.offerDescription ??
      'Complimentary local coffee & pastries on Arbio while our team fixes this promptly';
    const operationalAction =
      matchedFriction?.operationalAction ??
      'Logged verified minor-friction maintenance task for next-morning service window.';

    const voucherCode = `ARB-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${voucherAmountEur}`;

    const record: MicroRecoveryCase = {
      id,
      bookingId,
      guestName,
      apartmentName,
      bookingValueEur,
      microBudgetCapEur,
      issueSummary: matchedFriction
        ? `Verified minor friction (${matchedFriction.type.replace(/_/g, ' ')})`
        : 'Verified minor stay friction',
      guestMessage,
      createdAt,
      guardrail,
      decision: 'autonomous_micro_recovery',
      agentResponse: `${operationalAction} In the meantime, enjoy a warm local pause on us at ${partnerName} (${distanceMeters}m away) — here's a €${voucherAmountEur} voucher (${voucherCode}).`,
      operationalAction,
      voucher: {
        voucherCode,
        partnerName,
        partnerCategory,
        distanceMeters,
        amountEur: voucherAmountEur,
        offerDescription,
        redeemed: false,
        imageSlot: 'partner_bakery',
      },
    };

    this.recoveryCases.unshift(record);
    return record;
  }

  public redeemVoucher(offerId: string): MicroRecoveryCase {
    const found = this.recoveryCases.find((c) => c.id === offerId);
    if (!found || !found.voucher) {
      throw new Error('Local partner voucher not found.');
    }
    found.voucher.redeemed = true;
    found.voucher.redeemedAt = new Date().toISOString();
    return found;
  }

  public recordOwnerTrustPulse(digestId: string, score: number): OwnerYieldStoryDigest {
    const digest = this.ownerDigests.find((d) => d.id === digestId);
    if (!digest) throw new Error('Owner Yield Story digest not found.');
    const clamped = Math.min(5, Math.max(1, Math.round(score)));
    digest.ownerTrustPulse = {
      score: clamped,
      recordedAt: new Date().toISOString(),
    };
    return digest;
  }
}

export const productDelightService = new ProductDelightService();
