import type {
  CogneeLearningRecord,
  FixDelightEarnPhase,
  InboxChannel,
  InboxMessage,
  MessageLane,
  NetStayValueEvent,
  PortfolioHarmonyMetrics,
  ReplyCardDraft,
  RevenueMomentCategory,
  StayOfferProposal,
  UnifiedInboxOverviewPayload,
  UnifiedStayRecord,
} from '../../shared/inboxTypes.ts';
import {
  assertUpsellActionAllowed,
  evaluateFixDelightEarnHierarchy,
  FixDelightEarnViolationError,
} from './fixDelightEarnPolicy.ts';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function detectLanguage(text: string): 'en' | 'de' {
  const lower = text.toLowerCase();
  if (
    /\b(können|früher|heizung|warmwasser|wlan|parken|danke|bitte|einchecken|auschecken|kalt|stornieren|erstattung)\b/.test(
      lower
    )
  ) {
    return 'de';
  }
  return 'en';
}

export function classifyMessageLane(text: string): MessageLane {
  const lower = text.toLowerCase();

  // Lane 4: Emotion / Risk — angry tone, safety hazard, lockout emergency, refund demand
  if (
    /\b(angry|furious|unacceptable|terrible|worst|scam|lawyer|refund|money back|demand|gas smell|smoke|fire|unsafe|emergency|locked out in the rain|medical|hospital|erstattung|skandal|gefährlich)\b/.test(
      lower
    )
  ) {
    return 'emotion_risk';
  }

  // Lane 3: Problem — broken Basic utility or appliance
  if (
    /\b(heating|heater|boiler|no hot water|cold|broken|leak|leaking|not working|doesn't work|outage|offline|wifi down|wi-fi down|no wifi|clogged|locked out|heizung|warmwasser|kaputt|kalt)\b/.test(
      lower
    )
  ) {
    return 'problem';
  }

  // Lane 2: Request — early check-in, late checkout, stay extension, paid extra, partner voucher, rebooking
  if (
    /\b(early|arrive at 11|check in at|check-in at|late checkout|late check-out|extend|extra night|another night|baby|crib|mid-stay clean|cleaning|parking spot|breakfast|voucher|book again|rebook|früher|auschecken|verlängern)\b/.test(
      lower
    )
  ) {
    return 'request';
  }

  // Lane 1: Info — Wi-Fi, parking instructions, entrance directions, checkout steps
  return 'info';
}

function recomputeNetValue(stay: UnifiedStayRecord): void {
  let generated = 0;
  let protectedRev = 0;
  let recoveryCost = 0;
  let otaSaved = 0;

  for (const ev of stay.netStayValue.events) {
    if (ev.type === 'revenue_generated') {
      generated += ev.amountEur;
      otaSaved += ev.otaCommissionSavedEur ?? 0;
    } else if (ev.type === 'revenue_protected') {
      protectedRev += ev.amountEur;
    } else if (ev.type === 'recovery_cost') {
      recoveryCost += ev.amountEur;
    }
  }

  stay.netStayValue.revenueGeneratedEur = Math.round(generated);
  stay.netStayValue.revenueProtectedEur = Math.round(protectedRev);
  stay.netStayValue.recoveryCostEur = Math.round(recoveryCost);
  stay.netStayValue.otaCommissionSavedEur = Math.round(otaSaved);
  stay.netStayValue.netValueCreatedEur = Math.round(generated + protectedRev - recoveryCost);
  stay.netStayValue.totalStayValueEur = Math.round(
    stay.netStayValue.baseBookingEur + generated - recoveryCost
  );
}

export class UnifiedInboxService {
  private stays: Map<string, UnifiedStayRecord> = new Map();
  private learningLoop: CogneeLearningRecord[] = [];
  private externalBasicIssuesByProperty: Map<string, Array<{ incidentId: string; title: string }>> =
    new Map();

  constructor() {
    this.seedInitialState();
  }

  public resetToSeed(): void {
    this.stays.clear();
    this.learningLoop = [];
    this.externalBasicIssuesByProperty.clear();
    this.seedInitialState();
  }

  private getExternalOpenIssues(propertyId: string): string[] {
    const list = this.externalBasicIssuesByProperty.get(propertyId) ?? [];
    return list.map((item) => `${item.incidentId}: ${item.title}`);
  }

  private refreshStayDecisionHierarchy(stay: UnifiedStayRecord): void {
    const externalIssues = this.getExternalOpenIssues(stay.propertyId);
    const evaluation = evaluateFixDelightEarnHierarchy({
      stay,
      externalOpenIssues: externalIssues,
    });
    stay.decisionHierarchy = evaluation;
    stay.activeRulePhase = evaluation.activePhase;
  }

  /**
   * Immediately pauses all pending or guest-facing paid upsell/revenue offers on a stay
   * whenever a Basic issue or Emotion/Risk escalation opens.
   */
  private pauseActivePaidOffersForBasicFix(stay: UnifiedStayRecord, reason: string): number {
    const now = new Date().toISOString();
    let pausedCount = 0;

    for (const card of stay.replyCards) {
      if (card.offer && !card.offer.isCost) {
        if (
          card.status === 'awaiting_approval' ||
          card.offer.status === 'pending_ops_approval' ||
          card.offer.status === 'approved_sent_to_guest'
        ) {
          card.status = 'paused_for_basic_fix';
          card.offer.status = 'paused_for_basic_fix';
          card.offer.decidedAt = now;
          card.offersSuppressedReason = reason;
          pausedCount += 1;
        }
      }
    }

    return pausedCount;
  }

  /**
   * Synchronizes operational incidents opened/resolved elsewhere in Arbio (e.g., /api/v1/incidents
   * or /api/v1/customer/messages) directly into the Guest Response Engine so Fix -> Delight -> Earn
   * blocks all upsell/revenue actions across the entire platform.
   */
  public syncExternalBasicIssue(params: {
    propertyId: string;
    incidentId: string;
    title: string;
    status: 'opened' | 'resolved';
  }): void {
    const existing = this.externalBasicIssuesByProperty.get(params.propertyId) ?? [];
    if (params.status === 'opened') {
      if (!existing.some((item) => item.incidentId === params.incidentId)) {
        existing.push({ incidentId: params.incidentId, title: params.title });
      }
      this.externalBasicIssuesByProperty.set(params.propertyId, existing);

      for (const stay of this.stays.values()) {
        if (stay.propertyId === params.propertyId) {
          const reason = `Fix → Delight → Earn (Tier 1 · Fix): Operational incident ${params.incidentId} ("${params.title}") is open — upsell paused automatically.`;
          this.pauseActivePaidOffersForBasicFix(stay, reason);
          this.refreshStayDecisionHierarchy(stay);
        }
      }
    } else {
      const next = existing.filter((item) => item.incidentId !== params.incidentId);
      if (next.length === 0) {
        this.externalBasicIssuesByProperty.delete(params.propertyId);
      } else {
        this.externalBasicIssuesByProperty.set(params.propertyId, next);
      }
      for (const stay of this.stays.values()) {
        if (stay.propertyId === params.propertyId) {
          this.refreshStayDecisionHierarchy(stay);
        }
      }
    }
  }

  private seedInitialState(): void {
    const baseTs = new Date('2026-11-28T08:30:00.000Z').getTime();
    const ts = (minsOffset: number) => new Date(baseTs + minsOffset * 60_000).toISOString();

    // =========================================================================
    // 1. FLAGSHIP 3-MINUTE JUDGE DEMO STAY: SOPHIA (Berlin Mitte Loft, BER-108)
    //    Starts right after the complete 3-act arc OR can be replayed live beat-by-beat!
    // =========================================================================
    const sophia: UnifiedStayRecord = {
      stayId: 'stay-sophia-berlin',
      bookingCode: 'ARB-BER-5108',
      guestName: 'Sophia',
      guestLanguage: 'en',
      partyLabel: '2 adults · 3 nights',
      nights: 3,
      city: 'Berlin',
      propertyId: 'prop-ber-108',
      propertyName: 'Berlin Mitte Loft · BER-108',
      apartmentCode: 'BER-108',
      checkInDate: '2026-11-28',
      checkOutDate: '2026-12-01',
      checkInWindow: '11:00 (Early check-in confirmed)',
      checkOutWindow: '12:00 (Complimentary late checkout)',
      cleanedByTime: '10:30',
      wifiNetwork: 'Arbio-Mitte-108-5G',
      wifiPassword: 'MitteStay2026',
      parkingNote: 'Courtyard EV bay #4 available (€18/day) or Rosenthaler Str. garage 180m away.',
      heatingTempC: 21.5,
      smartLockReady: true,
      gdprPersonalizationConsent: true,
      activeRulePhase: 'earn',
      openProblem: {
        incidentId: 'INC-SOPHIA-108',
        title: 'Heating thermostat offline — apartment cooling down',
        openedAt: ts(560),
        status: 'resolved',
        resolutionMinutes: 40,
        technicianName: 'Jonas Weber (Berlin Thermal Express)',
      },
      delightScore: 9.3,
      preIncidentScore: 8.4,
      scoreHistory: [
        {
          step: 1,
          label: 'Arrival & Early Check-in',
          score: 8.4,
          note: 'Sophia asked for 11:00 entry → apartment cleaned by 10:30 → paid early check-in accepted (+€25).',
        },
        {
          step: 2,
          label: 'Evening Heating Fault',
          score: 5.1,
          note: 'Heating stopped working → Fix phase triggered, all offers paused immediately.',
          isDip: true,
        },
        {
          step: 3,
          label: 'Fixed in 40m + Gesture',
          score: 8.9,
          note: 'Fixed by Jonas Weber in 40 min (<60m SLA) + Ops-approved bakery voucher (-€24) & €140 refund risk protected.',
          isPeakEnd: true,
        },
        {
          step: 4,
          label: 'Checkout & Direct Rebooking',
          score: 9.3,
          note: 'Warm farewell + direct rebooking accepted (+€380, €57 OTA commission saved).',
          isPeakEnd: true,
        },
      ],
      netStayValue: {
        baseBookingEur: 690,
        revenueGeneratedEur: 0,
        revenueProtectedEur: 0,
        recoveryCostEur: 0,
        otaCommissionSavedEur: 0,
        netValueCreatedEur: 0,
        totalStayValueEur: 690,
        events: [
          {
            id: 'val-sophia-1',
            timestamp: ts(15),
            type: 'revenue_generated',
            category: 'early_checkin',
            label: 'Early check-in at 11:00 (accepted by Sophia)',
            amountEur: 25,
          },
          {
            id: 'val-sophia-2',
            timestamp: ts(605),
            type: 'revenue_protected',
            category: 'avoided_refund',
            label: 'Fast 40-min heating recovery prevented nightly refund & cancellation',
            amountEur: 140,
          },
          {
            id: 'val-sophia-3',
            timestamp: ts(606),
            type: 'recovery_cost',
            category: 'recovery_gesture',
            label: 'Human-approved local artisan bakery breakfast voucher',
            amountEur: 24,
          },
          {
            id: 'val-sophia-4',
            timestamp: ts(608),
            type: 'revenue_generated',
            category: 'partner_voucher',
            label: 'Partner bakery commission (Zeit für Brot · 80% redemption program)',
            amountEur: 6,
          },
          {
            id: 'val-sophia-5',
            timestamp: ts(2880),
            type: 'revenue_generated',
            category: 'direct_rebooking',
            label: 'Direct rebooking for January Berlin trip (0% OTA commission)',
            amountEur: 380,
            otaCommissionSavedEur: 57,
          },
        ],
      },
      messages: [
        {
          id: 'msg-sophia-1',
          stayId: 'stay-sophia-berlin',
          sender: 'guest',
          senderName: 'Sophia',
          channel: 'whatsapp',
          text: 'Hi! Our train gets into Berlin early — can we arrive at 11:00?',
          timestamp: ts(0),
          lane: 'request',
          rulePhase: 'earn',
          replyCardId: 'rc-sophia-1',
        },
        {
          id: 'msg-sophia-2',
          stayId: 'stay-sophia-berlin',
          sender: 'arbio_team',
          senderName: 'Arbio Team (approved by Hannah)',
          channel: 'whatsapp',
          text: 'Welcome to Berlin, Sophia! Good news — BER-108 will be freshly cleaned and warmed to 21°C by 10:30. We can activate your smart-lock PIN for 11:00 early check-in for €25. Would you like me to confirm that for you?',
          timestamp: ts(4),
          lane: 'request',
          rulePhase: 'earn',
          replyCardId: 'rc-sophia-1',
        },
        {
          id: 'msg-sophia-3',
          stayId: 'stay-sophia-berlin',
          sender: 'guest',
          senderName: 'Sophia',
          channel: 'whatsapp',
          text: 'Yes please! €25 for 11:00 is perfect, thank you.',
          timestamp: ts(14),
        },
        {
          id: 'msg-sophia-4',
          stayId: 'stay-sophia-berlin',
          sender: 'guest',
          senderName: 'Sophia',
          channel: 'whatsapp',
          text: "Hi, the heating isn't working and the apartment is getting cold.",
          timestamp: ts(560),
          lane: 'problem',
          rulePhase: 'fix',
          replyCardId: 'rc-sophia-2',
        },
        {
          id: 'msg-sophia-5',
          stayId: 'stay-sophia-berlin',
          sender: 'arbio_team',
          senderName: 'Arbio Team (approved by Hannah)',
          channel: 'whatsapp',
          text: "I'm really sorry about the cold apartment, Sophia — we're on this right now. Jonas Weber (our local heating specialist) has been dispatched to BER-108 and will restore your heating shortly. No offers or extras will bother you while we fix this.",
          timestamp: ts(563),
          lane: 'problem',
          rulePhase: 'fix',
          replyCardId: 'rc-sophia-2',
        },
        {
          id: 'msg-sophia-6',
          stayId: 'stay-sophia-berlin',
          sender: 'arbio_team',
          senderName: 'Arbio Team (approved by Hannah)',
          channel: 'whatsapp',
          text: "Thank you for your patience while Jonas restored your heating in 40 minutes tonight. Everything is back at a cozy 21.5°C, and tomorrow's coffee & pastries at Zeit für Brot around the corner are on us (€24 voucher).",
          timestamp: ts(606),
          lane: 'problem',
          rulePhase: 'delight',
          replyCardId: 'rc-sophia-3',
        },
        {
          id: 'msg-sophia-7',
          stayId: 'stay-sophia-berlin',
          sender: 'arbio_team',
          senderName: 'Arbio Team (approved by Hannah)',
          channel: 'whatsapp',
          text: 'Safe travels home, Sophia! Thank you for spending 3 nights at Berlin Mitte Loft. Since you loved the neighborhood, we unlocked a direct rebooking rate for your next Berlin trip (€380, skipping OTA booking fees).',
          timestamp: ts(2870),
          lane: 'request',
          rulePhase: 'earn',
          replyCardId: 'rc-sophia-4',
        },
        {
          id: 'msg-sophia-8',
          stayId: 'stay-sophia-berlin',
          sender: 'guest',
          senderName: 'Sophia',
          channel: 'whatsapp',
          text: 'Booked! Really appreciated how fast you fixed the heating — see you in January.',
          timestamp: ts(2880),
        },
      ],
      replyCards: [
        {
          id: 'rc-sophia-1',
          stayId: 'stay-sophia-berlin',
          messageId: 'msg-sophia-1',
          channel: 'whatsapp',
          lane: 'request',
          rulePhase: 'earn',
          guestLanguage: 'en',
          draftText:
            'Welcome to Berlin, Sophia! Good news — BER-108 will be freshly cleaned and warmed to 21°C by 10:30. We can activate your smart-lock PIN for 11:00 early check-in for €25. Would you like me to confirm that for you?',
          whyLine: 'Guest arrives 11:00, apartment cleaned by 10:30, Basics green → offer early check-in (€25).',
          groundedFacts: [
            'Cleaning completed: 10:30',
            'Requested arrival: 11:00',
            'Open Basic issues: 0',
            'Early check-in price: €25',
          ],
          involvesMoney: true,
          requiresHumanApproval: true,
          handoffToHuman: false,
          offer: {
            id: 'off-sophia-1',
            category: 'early_checkin',
            label: 'Early Check-in at 11:00',
            amountEur: 25,
            isCost: false,
            otaCommissionSavedEur: 0,
            status: 'guest_accepted',
            decidedAt: ts(14),
          },
          status: 'sent',
          approvedBy: 'Hannah Becker',
          approvedAt: ts(4),
        },
        {
          id: 'rc-sophia-2',
          stayId: 'stay-sophia-berlin',
          messageId: 'msg-sophia-4',
          channel: 'whatsapp',
          lane: 'problem',
          rulePhase: 'fix',
          guestLanguage: 'en',
          draftText:
            "I'm really sorry about the cold apartment, Sophia — we're on this right now. Jonas Weber (our local heating specialist) has been dispatched to BER-108 and will restore your heating shortly.",
          whyLine: 'Heating Basic failure detected → Fix phase active, all paid offers suppressed, technician dispatched.',
          groundedFacts: ['Incident INC-SOPHIA-108 opened', 'Technician: Jonas Weber', 'Paid offers: paused'],
          involvesMoney: false,
          requiresHumanApproval: false,
          handoffToHuman: false,
          offersSuppressedReason: 'Fix → Delight → Earn rule: all paid offers paused while heating issue is open.',
          status: 'sent',
          approvedBy: 'Hannah Becker',
          approvedAt: ts(563),
        },
        {
          id: 'rc-sophia-3',
          stayId: 'stay-sophia-berlin',
          messageId: 'msg-sophia-4',
          channel: 'whatsapp',
          lane: 'problem',
          rulePhase: 'delight',
          guestLanguage: 'en',
          draftText:
            "Thank you for your patience while Jonas restored your heating in 40 minutes tonight. Everything is back at a cozy 21.5°C, and tomorrow's coffee & pastries at Zeit für Brot around the corner are on us (€24 voucher).",
          whyLine: 'Heating fixed in 40 min (<60m SLA) → send Delight recovery voucher (€24) after human approval.',
          groundedFacts: ['Fix duration: 40 min', 'Verified indoor temp: 21.5°C', 'Partner voucher cost: €24'],
          involvesMoney: true,
          requiresHumanApproval: true,
          handoffToHuman: false,
          offer: {
            id: 'off-sophia-2',
            category: 'recovery_gesture',
            label: 'Local Bakery Recovery Voucher (€24)',
            amountEur: 24,
            isCost: true,
            otaCommissionSavedEur: 0,
            status: 'guest_accepted',
            decidedAt: ts(606),
          },
          status: 'sent',
          approvedBy: 'Hannah Becker',
          approvedAt: ts(606),
        },
        {
          id: 'rc-sophia-4',
          stayId: 'stay-sophia-berlin',
          messageId: 'msg-sophia-7',
          channel: 'whatsapp',
          lane: 'request',
          rulePhase: 'earn',
          guestLanguage: 'en',
          draftText:
            'Safe travels home, Sophia! Thank you for spending 3 nights at Berlin Mitte Loft. Since you loved the neighborhood, we unlocked a direct rebooking rate for your next Berlin trip (€380, skipping OTA booking fees).',
          whyLine: 'Checkout Delight Score 8.9 >= 8.0, 0 open issues → offer direct rebooking (+€380, saves €57 OTA fee).',
          groundedFacts: ['Delight Score: 8.9 → 9.3', 'Open incidents: 0', 'Direct rebooking: €380 (15% OTA fee saved = €57)'],
          involvesMoney: true,
          requiresHumanApproval: true,
          handoffToHuman: false,
          offer: {
            id: 'off-sophia-3',
            category: 'direct_rebooking',
            label: 'Direct Rebooking Offer (0% OTA Commission)',
            amountEur: 380,
            isCost: false,
            otaCommissionSavedEur: 57,
            status: 'guest_accepted',
            decidedAt: ts(2880),
          },
          status: 'sent',
          approvedBy: 'Hannah Becker',
          approvedAt: ts(2870),
        },
      ],
      demoBeatIndex: 4,
      updatedAt: ts(2880),
    };
    recomputeNetValue(sophia);
    this.stays.set(sophia.stayId, sophia);

    // =========================================================================
    // 2. SECOND STAY: LENA (Kreuzberg Altbau, BER-204) — Pending One-Tap Approval Card!
    // =========================================================================
    const lena: UnifiedStayRecord = {
      stayId: 'stay-lena-berlin',
      bookingCode: 'ARB-BER-4821',
      guestName: 'Lena',
      guestLanguage: 'en',
      partyLabel: 'Family of 4 (2 adults, 2 kids) · 3 nights',
      nights: 3,
      city: 'Berlin',
      propertyId: 'prop-ber-204',
      propertyName: 'Kreuzberg Altbau · BER-204',
      apartmentCode: 'BER-204',
      checkInDate: '2026-11-28',
      checkOutDate: '2026-12-01',
      checkInWindow: '15:00',
      checkOutWindow: '11:00',
      cleanedByTime: '13:15',
      wifiNetwork: 'Arbio-Kreuzberg-204',
      wifiPassword: 'AltbauWarm2026',
      parkingNote: 'Street parking on Oranienstraße or Parkhaus Kreuzberg (250m).',
      heatingTempC: 21.2,
      smartLockReady: true,
      gdprPersonalizationConsent: true,
      activeRulePhase: 'earn',
      openProblem: null,
      delightScore: 8.6,
      preIncidentScore: 8.2,
      scoreHistory: [
        { step: 1, label: 'Booking', score: 7.9, note: 'Family of 4 confirmed for 3 nights in Kreuzberg.' },
        { step: 2, label: 'Arrival', score: 8.4, note: 'Smooth keyless entry, apartment pre-warmed to 21.2°C.' },
        { step: 3, label: 'Stay Request', score: 8.6, note: 'Asked for baby kit & late checkout — awaiting one-tap Ops approval.' },
      ],
      netStayValue: {
        baseBookingEur: 740,
        revenueGeneratedEur: 0,
        revenueProtectedEur: 0,
        recoveryCostEur: 0,
        otaCommissionSavedEur: 0,
        netValueCreatedEur: 0,
        totalStayValueEur: 740,
        events: [
          {
            id: 'val-lena-1',
            timestamp: ts(120),
            type: 'revenue_generated',
            category: 'partner_voucher',
            label: 'Local partner cafe voucher commission (80% redemption rate)',
            amountEur: 8,
          },
        ],
      },
      messages: [
        {
          id: 'msg-lena-1',
          stayId: 'stay-lena-berlin',
          sender: 'guest',
          senderName: 'Lena',
          channel: 'whatsapp',
          text: 'Hi! Could we add a baby kit (travel crib + high chair) and check out at 14:00 on Sunday?',
          timestamp: ts(300),
          lane: 'request',
          rulePhase: 'earn',
          replyCardId: 'rc-lena-pending-1',
        },
      ],
      replyCards: [
        {
          id: 'rc-lena-pending-1',
          stayId: 'stay-lena-berlin',
          messageId: 'msg-lena-1',
          channel: 'whatsapp',
          lane: 'request',
          rulePhase: 'earn',
          guestLanguage: 'en',
          draftText:
            'Of course, Lena! Our next guests do not arrive until Monday, so we can happily extend your Sunday checkout to 14:00 and deliver a sanitized travel crib & high chair this afternoon for €45 total. Shall we confirm that for your family?',
          whyLine:
            'No Sunday turnaround booked, Basics green (21.2°C, 0 open issues) → fulfil request & offer Late Checkout + Baby Kit (€45).',
          groundedFacts: [
            'Party: Family of 4 (2 adults, 2 kids)',
            'Next arrival: Monday (gap available)',
            'Open Basic issues: 0',
            'Bundle price: Late checkout €25 + Baby kit €20 = €45',
          ],
          involvesMoney: true,
          requiresHumanApproval: true,
          handoffToHuman: false,
          offer: {
            id: 'off-lena-1',
            category: 'paid_extra',
            label: '14:00 Late Checkout + Baby Kit Bundle',
            amountEur: 45,
            isCost: false,
            otaCommissionSavedEur: 0,
            status: 'pending_ops_approval',
          },
          status: 'awaiting_approval',
        },
      ],
      demoBeatIndex: 0,
      updatedAt: ts(300),
    };
    recomputeNetValue(lena);
    this.stays.set(lena.stayId, lena);

    // =========================================================================
    // 3. THIRD STAY: MARCO (Prenzlauer Berg, BER-305) — Active Gap-Night Opportunity / Emotion Example
    // =========================================================================
    const marco: UnifiedStayRecord = {
      stayId: 'stay-marco-berlin',
      bookingCode: 'ARB-BER-5305',
      guestName: 'Marco',
      guestLanguage: 'en',
      partyLabel: '1 adult · 2 nights (Business)',
      nights: 2,
      city: 'Berlin',
      propertyId: 'prop-ber-305',
      propertyName: 'Prenzlauer Berg Studio · BER-305',
      apartmentCode: 'BER-305',
      checkInDate: '2026-11-28',
      checkOutDate: '2026-11-30',
      checkInWindow: '15:00',
      checkOutWindow: '11:00',
      cleanedByTime: '12:45',
      wifiNetwork: 'Arbio-PBerg-305',
      wifiPassword: 'StudioFast26',
      parkingNote: 'Underground spot #12 available (€18/day).',
      heatingTempC: 21.0,
      smartLockReady: true,
      gdprPersonalizationConsent: true,
      activeRulePhase: 'earn',
      openProblem: null,
      delightScore: 8.5,
      preIncidentScore: null,
      scoreHistory: [
        { step: 1, label: 'Booking', score: 8.0, note: 'Business stay confirmed, 1 gap night open after Nov 30.' },
        { step: 2, label: 'Arrival', score: 8.5, note: 'Fast check-in & high-speed Wi-Fi verified.' },
      ],
      netStayValue: {
        baseBookingEur: 360,
        revenueGeneratedEur: 0,
        revenueProtectedEur: 0,
        recoveryCostEur: 0,
        otaCommissionSavedEur: 0,
        netValueCreatedEur: 0,
        totalStayValueEur: 360,
        events: [
          {
            id: 'val-marco-1',
            timestamp: ts(180),
            type: 'revenue_generated',
            category: 'paid_extra',
            label: 'Underground parking spot #12 (2 nights)',
            amountEur: 36,
          },
        ],
      },
      messages: [
        {
          id: 'msg-marco-1',
          stayId: 'stay-marco-berlin',
          sender: 'guest',
          senderName: 'Marco',
          channel: 'email',
          text: 'My Berlin client meeting just moved to Tuesday morning — is the apartment free for one extra night on Monday?',
          timestamp: ts(320),
          lane: 'request',
          rulePhase: 'earn',
          replyCardId: 'rc-marco-pending-1',
        },
      ],
      replyCards: [
        {
          id: 'rc-marco-pending-1',
          stayId: 'stay-marco-berlin',
          messageId: 'msg-marco-1',
          channel: 'email',
          lane: 'request',
          rulePhase: 'earn',
          guestLanguage: 'en',
          draftText:
            'Great timing, Marco — BER-305 has a gap night open on Monday Nov 30! We can extend your stay by 1 night for €145 direct (no extra cleaning fee or OTA fee) and keep your smart-lock PIN active seamlessly. Would you like us to lock it in?',
          whyLine:
            'Monday Nov 30 is an unbooked gap night, Delight Score 8.5, 0 open issues → offer gap-night extension (+€145, saves €22 OTA fee).',
          groundedFacts: [
            'Calendar gap night: 2026-11-30 open',
            'Current Delight Score: 8.5 / 10',
            'Direct gap-night rate: €145 (saves €22 OTA fee)',
          ],
          involvesMoney: true,
          requiresHumanApproval: true,
          handoffToHuman: false,
          offer: {
            id: 'off-marco-1',
            category: 'stay_extension',
            label: 'Gap-Night Extension (Monday Nov 30)',
            amountEur: 145,
            isCost: false,
            otaCommissionSavedEur: 22,
            status: 'pending_ops_approval',
          },
          status: 'awaiting_approval',
        },
      ],
      demoBeatIndex: 0,
      updatedAt: ts(320),
    };
    recomputeNetValue(marco);
    this.stays.set(marco.stayId, marco);

    // =========================================================================
    // SEED COGNEE LEARNING LOOP (Offer outcomes + Provider Pattern Prevention)
    // =========================================================================
    this.learningLoop = [
      {
        id: 'cog-001',
        timestamp: ts(15),
        stayId: 'stay-sophia-berlin',
        guestName: 'Sophia',
        propertyName: 'Berlin Mitte Loft · BER-108',
        kind: 'offer_accepted',
        title: 'Early check-in (+€25) accepted when cleaning finished 30m ahead',
        insight:
          'Written to Cognee: Morning train arrivals asking for 11:00 entry convert at 78% when apartment cleaning finishes >=30m prior and reply confirms pre-warmed 21°C room.',
        cogneeNodeUri: 'cognee://arbio/offer-outcome/early-checkin-ber108',
        impactLabel: '+€25 Revenue',
      },
      {
        id: 'cog-002',
        timestamp: ts(606),
        stayId: 'stay-sophia-berlin',
        guestName: 'Sophia',
        propertyName: 'Berlin Mitte Loft · BER-108',
        kind: 'issue_resolved',
        title: 'Heating fault resolved in 40m — upsells paused, €140 refund prevented',
        insight:
          'Written to Cognee: Suppressing paid offers during open heating faults and pairing <60m physical repair with a €24 local bakery voucher raised Delight Score from 5.1 → 8.9.',
        cogneeNodeUri: 'cognee://arbio/recovery/heating-40m-ber108',
        impactLabel: '+€140 Protected',
      },
      {
        id: 'cog-003',
        timestamp: ts(2880),
        stayId: 'stay-sophia-berlin',
        guestName: 'Sophia',
        propertyName: 'Berlin Mitte Loft · BER-108',
        kind: 'offer_accepted',
        title: 'Direct rebooking (+€380) accepted post-recovery — €57 OTA fee saved',
        insight:
          'Written to Cognee: Guests finishing with Delight Score >= 8.8 convert strongly on warm checkout direct rebooking invitations, eliminating 15% OTA commission.',
        cogneeNodeUri: 'cognee://arbio/offer-outcome/direct-rebook-ber108',
        impactLabel: '+€380 Direct · €57 OTA Saved',
      },
      {
        id: 'cog-004',
        timestamp: ts(200),
        stayId: 'stay-lena-berlin',
        guestName: 'Portfolio Guardrail',
        propertyName: 'Berlin Mitte & Kreuzberg Portfolio',
        kind: 'provider_pattern_prevented',
        title: 'Recurring issue prevented: BerlinSparkle Cleaning turnover verification',
        insight:
          'Written to Cognee: After 3 prior missed turnovers linked to BerlinSparkle Cleaning, automated 10:30 photo check-in gate prevented 3 late-cleaning arrival disputes this week.',
        cogneeNodeUri: 'cognee://arbio/provider-pattern/berlinsparkle-prevented',
        impactLabel: '3 Recurring Issues Prevented',
      },
    ];
  }

  public getOverview(): UnifiedInboxOverviewPayload {
    const stays = Array.from(this.stays.values());
    for (const s of stays) {
      this.refreshStayDecisionHierarchy(s);
    }
    const pendingReplyCards = stays.flatMap((s) =>
      s.replyCards
        .filter((rc) => rc.status === 'awaiting_approval')
        .map((rc) => ({
          ...rc,
          guestName: s.guestName,
          propertyName: s.propertyName,
        }))
    );

    const totalRevenueGeneratedEur = stays.reduce(
      (sum, s) => sum + s.netStayValue.revenueGeneratedEur,
      0
    );
    const totalRevenueProtectedEur = stays.reduce(
      (sum, s) => sum + s.netStayValue.revenueProtectedEur,
      0
    );
    const totalRecoveryCostEur = stays.reduce(
      (sum, s) => sum + s.netStayValue.recoveryCostEur,
      0
    );
    const totalOtaCommissionSavedEur = stays.reduce(
      (sum, s) => sum + s.netStayValue.otaCommissionSavedEur,
      0
    );
    const averageDelightScore =
      stays.length > 0
        ? round1(stays.reduce((sum, s) => sum + s.delightScore, 0) / stays.length)
        : 0;

    const portfolioMetrics: PortfolioHarmonyMetrics = {
      totalRevenueGeneratedEur,
      totalRevenueProtectedEur,
      totalRecoveryCostEur,
      totalNetValueCreatedEur:
        totalRevenueGeneratedEur + totalRevenueProtectedEur - totalRecoveryCostEur,
      totalOtaCommissionSavedEur,
      pendingApprovalCount: pendingReplyCards.length,
      averageDelightScore,
      recurringIssuesPreventedCount:
        3 +
        this.learningLoop.filter((l) => l.kind === 'provider_pattern_prevented').length -
        1,
    };

    return {
      headline: 'Fix first. Delight next. Earn naturally.',
      ruleTagline: 'Fix → Delight → Earn · One calm voice across every guest conversation',
      stays,
      pendingReplyCards,
      learningLoop: this.learningLoop,
      portfolioMetrics,
    };
  }

  /**
   * Processes ANY inbound guest message (WhatsApp, SMS, Voice, Email) through the 4-lane pipeline
   * and enforces Fix -> Delight -> Earn before drafting a One Calm Voice Reply Card.
   */
  public ingestGuestMessage(params: {
    stayId: string;
    channel: InboxChannel;
    text: string;
  }): { stay: UnifiedStayRecord; message: InboxMessage; replyCard: ReplyCardDraft } {
    const stay = this.stays.get(params.stayId);
    if (!stay) throw new Error(`Stay "${params.stayId}" not found.`);
    const text = params.text.trim();
    if (!text) throw new Error('Message text is required.');

    const now = new Date().toISOString();
    const lang = detectLanguage(text);
    const lane = classifyMessageLane(text);
    const externalOpenIssues = this.getExternalOpenIssues(stay.propertyId);
    let hierarchy = evaluateFixDelightEarnHierarchy({
      stay,
      lane,
      externalOpenIssues,
    });

    const msgId = makeId('msg');
    const rcId = makeId('rc');

    let rulePhase: FixDelightEarnPhase = hierarchy.activePhase;
    let draftText = '';
    let whyLine = '';
    let involvesMoney = false;
    let requiresHumanApproval = false;
    let handoffToHuman = false;
    let offersSuppressedReason: string | undefined = hierarchy.blockedReason;
    let offer: StayOfferProposal | undefined;
    const groundedFacts: string[] = [
      `Guest: ${stay.guestName} (${stay.partyLabel})`,
      `Property: ${stay.propertyName}`,
      `Cleaned by: ${stay.cleanedByTime}`,
      `Indoor temperature: ${stay.heatingTempC}°C`,
      `Decision gate: ${hierarchy.activePhase.toUpperCase()} (upsells ${
        hierarchy.allowUpsellOrRevenueAction ? 'allowed' : 'blocked'
      })`,
    ];

    // Enforce Fix -> Delight -> Earn across all 4 lanes
    if (lane === 'emotion_risk') {
      rulePhase = 'fix';
      handoffToHuman = true;
      requiresHumanApproval = true;
      offersSuppressedReason =
        'Fix → Delight → Earn (Tier 1 · Fix): Emotion / Risk lane escalated straight to a human operator; all paid offers paused and disabled.';
      this.pauseActivePaidOffersForBasicFix(stay, offersSuppressedReason);
      draftText =
        lang === 'de'
          ? `Hallo ${stay.guestName}, danke für Ihre offene Rückmeldung. Ich übergebe Ihr Anliegen sofort persönlich an unsere Berliner Operations-Leitung — jemand aus unserem Team meldet sich innerhalb von 5 Minuten direkt bei Ihnen.`
          : `Hi ${stay.guestName}, thank you for letting us know right away. I'm handing this straight to our Berlin Operations Manager so a real human takes care of you personally within 5 minutes.`;
      whyLine =
        'High emotion, safety, or refund demand detected → Emotion / Risk lane hands straight to human operator with zero offers.';
    } else if (lane === 'problem') {
      rulePhase = 'fix';
      requiresHumanApproval = false;
      offersSuppressedReason =
        'Fix → Delight → Earn (Tier 1 · Fix): Basic expectation failing — all active and new paid upsells paused until verified resolution.';

      if (stay.preIncidentScore === null) {
        stay.preIncidentScore = stay.delightScore;
      }
      const incId = `INC-${stay.apartmentCode}-${Math.floor(100 + Math.random() * 899)}`;
      stay.openProblem = {
        incidentId: incId,
        title: text.slice(0, 90),
        openedAt: now,
        status: 'dispatched',
        technicianName: 'Jonas Weber (Berlin Thermal Express)',
      };
      stay.activeRulePhase = 'fix';
      stay.delightScore = 5.1;
      stay.scoreHistory.push({
        step: stay.scoreHistory.length + 1,
        label: 'Problem Opened (Fix)',
        score: 5.1,
        note: `${text.slice(0, 70)} → All paid offers paused, technician dispatched.`,
        isDip: true,
      });

      const pausedOffers = this.pauseActivePaidOffersForBasicFix(stay, offersSuppressedReason);
      hierarchy = evaluateFixDelightEarnHierarchy({
        stay,
        lane,
        externalOpenIssues,
      });

      draftText =
        lang === 'de'
          ? `Es tut mir sehr leid, ${stay.guestName} — wir kümmern uns sofort darum. Unser Techniker Jonas Weber ist bereits für ${stay.apartmentCode} unterwegs und bringt alles rasch wieder in Ordnung. Ich halte Sie laufend auf dem Laufenden.`
          : `I'm really sorry about this, ${stay.guestName} — we're fixing this right away. Jonas Weber from our Berlin specialist team has been dispatched to ${stay.apartmentCode} and we'll stay with you until everything is comfortable again.`;
      whyLine = `Basic utility issue detected (${incId}) → Fix phase active, ${
        pausedOffers > 0 ? `${pausedOffers} pending offer(s) paused, ` : 'offers paused, '
      }Guest-Problem-to-Fixed dispatched.`;
      groundedFacts.push(`Incident: ${incId}`, 'Technician: Jonas Weber', 'Offers: Paused');
    } else if (lane === 'request') {
      if (!hierarchy.allowUpsellOrRevenueAction) {
        // Fix -> Delight -> Earn STRICTLY blocks paid offers whenever Tier 1 (Fix) or Tier 2 (Delight) forbids Earn
        rulePhase = hierarchy.activePhase;
        involvesMoney = false;
        requiresHumanApproval = false;
        offersSuppressedReason =
          hierarchy.blockedReason ||
          'Fix → Delight → Earn guardrail: Upsell and revenue actions are blocked while Basic issues remain open.';
        draftText =
          lang === 'de'
            ? `Hallo ${stay.guestName}, wir kümmern uns zuerst vollständig um Ihr offenes Anliegen in ${stay.apartmentCode} und schauen direkt danach nach Ihrer Anfrage — selbstverständlich ohne Zusatzkosten jetzt.`
            : `Hi ${stay.guestName}, we're focused on getting everything in ${stay.apartmentCode} completely sorted first, and we'll happily look at this request right after—no paid offers or extra charges right now.`;
        whyLine = !hierarchy.basicsHealthy
          ? `Open Basic issue (${hierarchy.openBasicIssues[0]}) → Fix → Delight → Earn strictly blocks paid offers until resolved.`
          : `Delight Score (${stay.delightScore.toFixed(1)}/10) below Earn threshold → Delight phase active; paid upsell deferred.`;
      } else {
        rulePhase = 'earn';
        involvesMoney = true;
        requiresHumanApproval = true;
        offersSuppressedReason = undefined;

        const lower = text.toLowerCase();
        let category: RevenueMomentCategory = 'early_checkin';
        let label = 'Early Check-in at 11:00';
        let amountEur = 25;
        let otaSaved = 0;

        if (/\b(late|auschecken|14:00)\b/.test(lower)) {
          category = 'late_checkout';
          label = 'Late Checkout until 14:00';
          amountEur = 30;
          whyLine = `Next guest does not arrive until tomorrow, Basics green → offer late checkout (+€30).`;
          draftText =
            lang === 'de'
              ? `Sehr gerne, ${stay.guestName}! Wir können Ihren Check-out in ${stay.apartmentCode} entspannt bis 14:00 Uhr verlängern (€30) und Ihren PIN automatisch anpassen. Sollen wir das für Sie freischalten?`
              : `We'd be happy to arrange that, ${stay.guestName}! Your smart-lock PIN at ${stay.apartmentCode} can stay active until 14:00 for €30 so you can enjoy a relaxed morning. Shall I confirm it?`;
        } else if (/\b(extend|extra night|another night|verlängern)\b/.test(lower)) {
          category = 'stay_extension';
          label = 'Gap-Night Stay Extension (+1 Night)';
          amountEur = 145;
          otaSaved = 22;
          whyLine = `Adjacent gap night is open on calendar, Delight Score ${stay.delightScore.toFixed(1)}, Basics green → offer direct gap-night extension (+€145, saves €22 OTA fee).`;
          draftText =
            lang === 'de'
              ? `Perfektes Timing, ${stay.guestName} — die Anschlussnacht in ${stay.apartmentCode} ist noch frei! Wir können direkt um eine Nacht für €145 verlängern (ohne OTA-Gebühr). Sollen wir sie reservieren?`
              : `Great timing, ${stay.guestName} — the gap night right after your booking in ${stay.apartmentCode} is open! We can extend your stay directly for €145 (no extra cleaning or OTA fee). Would you like us to lock it in?`;
        } else if (/\b(baby|crib|clean|parking)\b/.test(lower)) {
          category = 'paid_extra';
          label = /parking/.test(lower)
            ? 'Private Courtyard Parking'
            : /clean/.test(lower)
              ? 'Mid-Stay Refresh Cleaning'
              : 'Sanitized Baby Kit (Crib + High Chair)';
          amountEur = /parking/.test(lower) ? 18 : 35;
          whyLine = `Basics green (${stay.heatingTempC}°C, 0 open issues) → fulfil request & offer ${label} (+€${amountEur}).`;
          draftText = `Of course, ${stay.guestName}! We have ${label.toLowerCase()} ready for ${stay.apartmentCode} at €${amountEur}. Would you like our team to confirm and set it up for you?`;
        } else if (/\b(rebook|book again)\b/.test(lower)) {
          category = 'direct_rebooking';
          label = 'Direct Rebooking (0% OTA Commission)';
          amountEur = 380;
          otaSaved = 57;
          whyLine = `High Delight Score (${stay.delightScore.toFixed(1)} >= 8.0), 0 open issues → offer direct rebooking (+€380, skips €57 OTA fee).`;
          draftText = `We'd love to welcome you back to ${stay.propertyName}, ${stay.guestName}! Here is your direct repeat-guest rate of €380 (saving the 15% OTA booking fee). Shall we reserve those dates?`;
        } else {
          // Early check-in default
          whyLine = `Guest arrives 11:00, apartment cleaned by ${stay.cleanedByTime}, Basics green → offer early check-in (+€25).`;
          draftText =
            lang === 'de'
              ? `Willkommen in Berlin, ${stay.guestName}! Gute Nachricht: ${stay.apartmentCode} ist bereits um ${stay.cleanedByTime} Uhr gereinigt und auf ${stay.heatingTempC}°C vorgewärmt. Für €25 schalten wir Ihren PIN schon ab 11:00 Uhr frei — soll ich das bestätigen?`
              : `Welcome to ${stay.city}, ${stay.guestName}! Good news — ${stay.apartmentCode} is freshly cleaned and pre-warmed to ${stay.heatingTempC}°C by ${stay.cleanedByTime}. We can activate your smart-lock PIN for 11:00 early check-in for €25. Would you like me to confirm it?`;
        }

        offer = {
          id: makeId('off'),
          category,
          label,
          amountEur,
          isCost: false,
          otaCommissionSavedEur: otaSaved,
          status: 'pending_ops_approval',
        };
      }
    } else {
      // Lane 1: Info — answer instantly from verified stay record; suppress delighter/upsell copy if Basic issue open
      rulePhase = hierarchy.basicsHealthy ? 'delight' : 'fix';
      requiresHumanApproval = false;
      const lower = text.toLowerCase();
      if (/\b(wi-fi|wifi|internet|wlan|password)\b/.test(lower)) {
        draftText =
          lang === 'de'
            ? `Hallo ${stay.guestName}! Ihr WLAN in ${stay.apartmentCode} heißt „${stay.wifiNetwork}“ mit dem Passwort „${stay.wifiPassword}“.`
            : hierarchy.basicsHealthy
              ? `Hi ${stay.guestName}! Your Wi-Fi in ${stay.apartmentCode} is "${stay.wifiNetwork}" with password "${stay.wifiPassword}". Enjoy a cozy, pre-warmed (${stay.heatingTempC}°C) evening in ${stay.city}!`
              : `Hi ${stay.guestName}! Your Wi-Fi in ${stay.apartmentCode} is "${stay.wifiNetwork}" with password "${stay.wifiPassword}". Our team is actively focused on resolving your open issue right now.`;
        whyLine = hierarchy.basicsHealthy
          ? `Info lane → answered instantly from verified stay record (Wi-Fi credentials for ${stay.apartmentCode}) + warm Delight touch.`
          : `Info lane during active Fix → answered Wi-Fi facts calmly without promotional or delighter copy.`;
        groundedFacts.push(`Wi-Fi: ${stay.wifiNetwork}`);
      } else if (/\b(park|parking|car|parken)\b/.test(lower)) {
        draftText = hierarchy.basicsHealthy
          ? `Hi ${stay.guestName}! Here are the verified parking details for ${stay.apartmentCode}: ${stay.parkingNote}`
          : `Hi ${stay.guestName}! Here are the parking details for ${stay.apartmentCode}: ${stay.parkingNote} We're prioritizing your open stay issue first—no extras or upsells right now.`;
        whyLine = `Info lane → answered instantly from stay record parking metadata for ${stay.apartmentCode}.`;
        groundedFacts.push(`Parking: ${stay.parkingNote}`);
      } else {
        draftText = hierarchy.basicsHealthy
          ? `Hi ${stay.guestName}! Your stay at ${stay.propertyName} (${stay.bookingCode}) is all set—smart-lock PIN active, check-in ${stay.checkInWindow}, checkout ${stay.checkOutWindow}, and Wi-Fi "${stay.wifiNetwork}". Let us know anytime you need a local tip!`
          : `Hi ${stay.guestName}! Here are your stay details for ${stay.propertyName} (${stay.bookingCode}): Wi-Fi "${stay.wifiNetwork}", checkout ${stay.checkOutWindow}. Our team is focused on resolving your open issue first.`;
        whyLine = `Info lane → answered instantly from verified PMS stay record (${stay.bookingCode}).`;
      }
    }

    const message: InboxMessage = {
      id: msgId,
      stayId: stay.stayId,
      sender: 'guest',
      senderName: stay.guestName,
      channel: params.channel,
      text,
      timestamp: now,
      lane,
      rulePhase,
      replyCardId: rcId,
    };

    const autoSendInfo = lane === 'info' && !involvesMoney && !handoffToHuman;

    const replyCard: ReplyCardDraft = {
      id: rcId,
      stayId: stay.stayId,
      messageId: msgId,
      channel: params.channel,
      lane,
      rulePhase,
      guestLanguage: lang,
      draftText,
      whyLine,
      groundedFacts,
      involvesMoney,
      requiresHumanApproval,
      handoffToHuman,
      offersSuppressedReason,
      decisionHierarchy: hierarchy,
      offer,
      status: autoSendInfo ? 'sent' : 'awaiting_approval',
      approvedBy: autoSendInfo ? 'Auto · Verified Stay Record' : undefined,
      approvedAt: autoSendInfo ? now : undefined,
    };

    stay.messages.push(message);
    if (autoSendInfo) {
      stay.messages.push({
        id: makeId('msg-auto'),
        stayId: stay.stayId,
        sender: 'arbio_team',
        senderName: 'Arbio Host (Instant Verified Info)',
        channel: params.channel,
        text: draftText,
        timestamp: now,
        lane,
        rulePhase,
        replyCardId: rcId,
      });
    }
    stay.replyCards.unshift(replyCard);
    this.refreshStayDecisionHierarchy(stay);
    stay.activeRulePhase = rulePhase;
    stay.updatedAt = now;

    return { stay, message, replyCard };
  }

  /**
   * One-tap operator approval (or rejection) on a Reply Card.
   * For money-bearing offers, sends the offer to the guest and optionally records acceptance.
   */
  public decideReplyCard(
    replyCardId: string,
    decision: 'approve' | 'reject',
    params?: { approvedBy?: string; autoGuestAccept?: boolean }
  ): { stay: UnifiedStayRecord; replyCard: ReplyCardDraft } {
    let targetStay: UnifiedStayRecord | undefined;
    let targetCard: ReplyCardDraft | undefined;

    for (const s of this.stays.values()) {
      const found = s.replyCards.find((rc) => rc.id === replyCardId);
      if (found) {
        targetStay = s;
        targetCard = found;
        break;
      }
    }

    if (!targetStay || !targetCard) {
      throw new Error(`Reply card "${replyCardId}" not found.`);
    }
    if (targetCard.status !== 'awaiting_approval') {
      throw new Error(`Reply card "${replyCardId}" was already ${targetCard.status}.`);
    }

    const now = new Date().toISOString();
    const actor = params?.approvedBy?.trim() || 'Hannah Becker';

    if (decision === 'reject') {
      targetCard.status = 'rejected';
      targetCard.approvedBy = actor;
      targetCard.approvedAt = now;
      if (targetCard.offer) {
        targetCard.offer.status = 'rejected_by_ops';
        targetCard.offer.decidedAt = now;
      }
      targetStay.updatedAt = now;
      return { stay: targetStay, replyCard: targetCard };
    }

    // Hard runtime enforcement of Fix -> Delight -> Earn before approving ANY revenue/upsell or recovery action
    const externalIssues = this.getExternalOpenIssues(targetStay.propertyId);
    if (targetCard.offer && !targetCard.offer.isCost) {
      // Strictly block upsell/revenue approval if ANY Basic issue is open or Delight Score < 7.5
      assertUpsellActionAllowed(targetStay, externalIssues);
    } else if (targetCard.offer && targetCard.offer.isCost) {
      // Recovery delight gesture cannot fire while a Basic issue is still unresolved
      const check = evaluateFixDelightEarnHierarchy({
        stay: targetStay,
        externalOpenIssues: externalIssues,
        isPostRecoveryGesture: true,
      });
      if (!check.basicsHealthy) {
        throw new FixDelightEarnViolationError(
          check.blockedReason ||
            'Cannot send a recovery delight gesture while Basic issues remain unresolved.',
          'fix',
          check.openBasicIssues
        );
      }
    }

    // Approve & Send in Arbio's calm voice
    targetCard.status = 'sent';
    targetCard.approvedBy = actor;
    targetCard.approvedAt = now;

    targetStay.messages.push({
      id: makeId('msg-team'),
      stayId: targetStay.stayId,
      sender: 'arbio_team',
      senderName: `Arbio Team (approved by ${actor})`,
      channel: targetCard.channel,
      text: targetCard.draftText,
      timestamp: now,
      lane: targetCard.lane,
      rulePhase: targetCard.rulePhase,
      replyCardId: targetCard.id,
    });

    if (targetCard.offer) {
      if (targetCard.offer.isCost) {
        // Approved Recovery Gesture cost
        targetCard.offer.status = 'guest_accepted';
        targetCard.offer.decidedAt = now;
        targetStay.netStayValue.events.push({
          id: makeId('val'),
          timestamp: now,
          type: 'recovery_cost',
          category: 'recovery_gesture',
          label: targetCard.offer.label,
          amountEur: targetCard.offer.amountEur,
        });
        recomputeNetValue(targetStay);
        targetStay.delightScore = round1(Math.min(10, Math.max(targetStay.delightScore + 0.6, 8.9)));
        targetStay.scoreHistory.push({
          step: targetStay.scoreHistory.length + 1,
          label: 'Recovery Gesture Approved',
          score: targetStay.delightScore,
          note: `Human-approved ${targetCard.offer.label} (-€${targetCard.offer.amountEur}) lifted Peak-End Delight Score.`,
          isPeakEnd: true,
        });
        this.learningLoop.unshift({
          id: makeId('cog'),
          timestamp: now,
          stayId: targetStay.stayId,
          guestName: targetStay.guestName,
          propertyName: targetStay.propertyName,
          kind: 'issue_resolved',
          title: `Recovery gesture (-€${targetCard.offer.amountEur}) restored Delight Score to ${targetStay.delightScore.toFixed(1)}`,
          insight: `Written to Cognee: Fast resolution paired with human-approved "${targetCard.offer.label}" stabilized guest trust at ${targetStay.propertyName}.`,
          cogneeNodeUri: `cognee://arbio/recovery/${targetStay.apartmentCode.toLowerCase()}-${Date.now()}`,
          impactLabel: `Score ${targetStay.delightScore.toFixed(1)}/10`,
        });
      } else {
        targetCard.offer.status = 'approved_sent_to_guest';
        if (params?.autoGuestAccept) {
          this.recordGuestOfferOutcome(targetStay.stayId, targetCard.offer.id, 'accepted');
        }
      }
    } else if (targetCard.lane === 'info') {
      targetStay.delightScore = round1(Math.min(10, targetStay.delightScore + 0.1));
    }

    targetStay.updatedAt = now;
    return { stay: targetStay, replyCard: targetCard };
  }

  /**
   * Records whether the guest accepted or declined an approved paid offer,
   * updates Net Stay Value, and writes the outcome back to Cognee!
   */
  public recordGuestOfferOutcome(
    stayId: string,
    offerId: string,
    outcome: 'accepted' | 'declined'
  ): UnifiedStayRecord {
    const stay = this.stays.get(stayId);
    if (!stay) throw new Error(`Stay "${stayId}" not found.`);

    const card = stay.replyCards.find((rc) => rc.offer?.id === offerId);
    if (!card || !card.offer) throw new Error(`Offer "${offerId}" not found on stay "${stayId}".`);

    // Hard runtime guard: never capture upsell/revenue acceptance if a Basic issue is open
    if (outcome === 'accepted' && !card.offer.isCost) {
      if (card.offer.status === 'paused_for_basic_fix') {
        throw new FixDelightEarnViolationError(
          'This paid offer was paused because a Basic stay issue opened. Resolve the Basic issue first.',
          'fix',
          stay.decisionHierarchy?.openBasicIssues ?? ['Basic stay issue paused this offer']
        );
      }
      assertUpsellActionAllowed(stay, this.getExternalOpenIssues(stay.propertyId));
    }

    const now = new Date().toISOString();
    card.offer.status = outcome === 'accepted' ? 'guest_accepted' : 'guest_declined';
    card.offer.decidedAt = now;

    if (outcome === 'accepted') {
      const ev: NetStayValueEvent = {
        id: makeId('val'),
        timestamp: now,
        type: 'revenue_generated',
        category: card.offer.category,
        label: `${card.offer.label} (accepted by ${stay.guestName})`,
        amountEur: card.offer.amountEur,
        otaCommissionSavedEur: card.offer.otaCommissionSavedEur,
      };
      stay.netStayValue.events.push(ev);
      recomputeNetValue(stay);

      stay.messages.push({
        id: makeId('msg-guest-acc'),
        stayId: stay.stayId,
        sender: 'guest',
        senderName: stay.guestName,
        channel: card.channel,
        text: `Yes please — happy to confirm ${card.offer.label} (€${card.offer.amountEur}). Thank you!`,
        timestamp: now,
      });

      if (card.offer.category === 'early_checkin') {
        stay.checkInWindow = '11:00 (Early check-in confirmed)';
      } else if (card.offer.category === 'late_checkout') {
        stay.checkOutWindow = '14:00 (Late checkout confirmed)';
      }

      stay.delightScore = round1(Math.min(9.8, stay.delightScore + 0.4));
      stay.scoreHistory.push({
        step: stay.scoreHistory.length + 1,
        label:
          card.offer.category === 'direct_rebooking'
            ? 'Direct Rebooking Accepted'
            : `${card.offer.label}`,
        score: stay.delightScore,
        note: `${stay.guestName} accepted ${card.offer.label} (+€${card.offer.amountEur}${
          card.offer.otaCommissionSavedEur > 0
            ? `, €${card.offer.otaCommissionSavedEur} OTA fee saved`
            : ''
        }).`,
        isPeakEnd: card.offer.category === 'direct_rebooking',
      });

      this.learningLoop.unshift({
        id: makeId('cog'),
        timestamp: now,
        stayId: stay.stayId,
        guestName: stay.guestName,
        propertyName: stay.propertyName,
        kind: 'offer_accepted',
        title: `${card.offer.label} (+€${card.offer.amountEur}) accepted by ${stay.guestName}`,
        insight: `Written to Cognee: Offer accepted when Basics were green and Delight Score was ${stay.delightScore.toFixed(1)}/10. Reinforces timing pattern for future ${stay.city} stays.`,
        cogneeNodeUri: `cognee://arbio/offer-accepted/${card.offer.category}-${Date.now()}`,
        impactLabel:
          card.offer.otaCommissionSavedEur > 0
            ? `+€${card.offer.amountEur} · €${card.offer.otaCommissionSavedEur} OTA Saved`
            : `+€${card.offer.amountEur} Revenue`,
      });
    } else {
      stay.messages.push({
        id: makeId('msg-guest-dec'),
        stayId: stay.stayId,
        sender: 'guest',
        senderName: stay.guestName,
        channel: card.channel,
        text: `Thanks for offering ${card.offer.label}, we'll skip it this time.`,
        timestamp: now,
      });

      this.learningLoop.unshift({
        id: makeId('cog'),
        timestamp: now,
        stayId: stay.stayId,
        guestName: stay.guestName,
        propertyName: stay.propertyName,
        kind: 'offer_declined',
        title: `${card.offer.label} declined by ${stay.guestName} — timing logged`,
        insight: `Written to Cognee: Logged decline on "${card.offer.label}" (€${card.offer.amountEur}) to tune future price sensitivity and avoid repeat prompts.`,
        cogneeNodeUri: `cognee://arbio/offer-declined/${card.offer.category}-${Date.now()}`,
        impactLabel: 'Offer Timing Tuned',
      });
    }

    stay.updatedAt = now;
    return stay;
  }

  /**
   * Resolves an open problem on a stay (e.g., 40-min heating fix), logs Revenue Protected,
   * and drafts a human-approved Recovery Gesture Reply Card!
   */
  public resolveStayProblem(
    stayId: string,
    params?: { resolutionMinutes?: number; recoveryCostEur?: number; protectedEur?: number }
  ): { stay: UnifiedStayRecord; recoveryCard: ReplyCardDraft } {
    const stay = this.stays.get(stayId);
    if (!stay) throw new Error(`Stay "${stayId}" not found.`);
    if (!stay.openProblem || stay.openProblem.status === 'resolved') {
      throw new Error(`Stay "${stayId}" has no open problem.`);
    }

    const now = new Date().toISOString();
    const mins = params?.resolutionMinutes ?? 40;
    const recoveryCostEur = params?.recoveryCostEur ?? 24;
    const protectedEur = params?.protectedEur ?? 140;

    stay.openProblem.status = 'resolved';
    stay.openProblem.resolutionMinutes = mins;
    stay.heatingTempC = 21.5;
    stay.activeRulePhase = 'delight';

    // Record Revenue Protected immediately upon verified physical repair
    stay.netStayValue.events.push({
      id: makeId('val'),
      timestamp: now,
      type: 'revenue_protected',
      category: 'avoided_refund',
      label: `Fast ${mins}-min repair prevented nightly refund & cancellation`,
      amountEur: protectedEur,
    });
    recomputeNetValue(stay);

    stay.delightScore = 8.3;
    stay.scoreHistory.push({
      step: stay.scoreHistory.length + 1,
      label: `Fixed in ${mins}m`,
      score: 8.3,
      note: `Physical repair verified in ${mins} min (<60m SLA) — €${protectedEur} refund risk protected.`,
    });

    const recoveryHierarchy = evaluateFixDelightEarnHierarchy({
      stay,
      externalOpenIssues: this.getExternalOpenIssues(stay.propertyId),
      isPostRecoveryGesture: true,
    });
    const recoveryCard: ReplyCardDraft = {
      id: makeId('rc-rec'),
      stayId: stay.stayId,
      messageId: stay.messages[stay.messages.length - 1]?.id ?? 'sys',
      channel: 'whatsapp',
      lane: 'problem',
      rulePhase: 'delight',
      guestLanguage: stay.guestLanguage,
      draftText: `Thank you for your patience while Jonas Weber restored your heating in ${mins} minutes tonight, ${stay.guestName}. ${stay.apartmentCode} is back at a cozy 21.5°C, and tomorrow's coffee & pastries at Zeit für Brot around the corner are on us (€${recoveryCostEur} voucher).`,
      whyLine: `Heating fixed in ${mins} min (<60m SLA) → Basics restored, propose human-approved local bakery recovery voucher (-€${recoveryCostEur}).`,
      groundedFacts: [
        `Fix duration: ${mins} min`,
        `Verified indoor temp: 21.5°C`,
        `Revenue protected: €${protectedEur}`,
        `Recovery voucher cost: €${recoveryCostEur}`,
      ],
      involvesMoney: true,
      requiresHumanApproval: true,
      handoffToHuman: false,
      decisionHierarchy: recoveryHierarchy,
      offer: {
        id: makeId('off-rec'),
        category: 'recovery_gesture',
        label: `Local Bakery Recovery Voucher (€${recoveryCostEur})`,
        amountEur: recoveryCostEur,
        isCost: true,
        otaCommissionSavedEur: 0,
        status: 'pending_ops_approval',
      },
      status: 'awaiting_approval',
    };

    stay.replyCards.unshift(recoveryCard);
    this.refreshStayDecisionHierarchy(stay);
    stay.activeRulePhase = 'delight';
    stay.updatedAt = now;

    return { stay, recoveryCard };
  }

  /**
   * Sophia's 3-Minute Judge Demo Controller:
   * - reset: starts fresh before Beat 1
   * - beat1: Sophia asks "Can we arrive early?" -> Early check-in +€25 drafted, approved, accepted
   * - beat2: Evening "Heating isn't working" -> Offers paused (Fix), fixed in 40m, recovery voucher approved (-€24, +€140 protected)
   * - beat3: Checkout warm message + Direct Rebooking offer (+€380, €57 OTA saved) approved & accepted
   */
  public runSophiaDemoBeat(
    beat: 'reset' | 'beat1_early_checkin' | 'beat2_heating_recovery' | 'beat3_checkout_rebook'
  ): UnifiedStayRecord {
    const sophia = this.stays.get('stay-sophia-berlin');
    if (!sophia) {
      this.seedInitialState();
    }
    const target = this.stays.get('stay-sophia-berlin')!;
    const now = new Date().toISOString();

    if (beat === 'reset') {
      target.activeRulePhase = 'delight';
      target.openProblem = null;
      target.delightScore = 8.0;
      target.preIncidentScore = null;
      target.checkInWindow = '15:00';
      target.checkOutWindow = '11:00';
      target.heatingTempC = 21.0;
      target.messages = [];
      target.replyCards = [];
      target.scoreHistory = [
        {
          step: 1,
          label: 'Booking Confirmed',
          score: 8.0,
          note: 'Sophia booked 3 nights at Berlin Mitte Loft (BER-108 · €690).',
        },
      ];
      target.netStayValue.events = [];
      recomputeNetValue(target);
      target.demoBeatIndex = 0;
      target.updatedAt = now;
      return target;
    }

    if (beat === 'beat1_early_checkin') {
      if (target.demoBeatIndex !== 0) {
        this.runSophiaDemoBeat('reset');
      }
      const { replyCard } = this.ingestGuestMessage({
        stayId: 'stay-sophia-berlin',
        channel: 'whatsapp',
        text: 'Hi! Our train gets into Berlin early — can we arrive at 11:00?',
      });
      this.decideReplyCard(replyCard.id, 'approve', {
        approvedBy: 'Hannah Becker',
        autoGuestAccept: true,
      });
      target.demoBeatIndex = 1;
      return target;
    }

    if (beat === 'beat2_heating_recovery') {
      if (target.demoBeatIndex < 1) {
        this.runSophiaDemoBeat('beat1_early_checkin');
      }
      const { replyCard: problemCard } = this.ingestGuestMessage({
        stayId: 'stay-sophia-berlin',
        channel: 'whatsapp',
        text: "Hi, the heating isn't working and the apartment is getting cold.",
      });
      this.decideReplyCard(problemCard.id, 'approve', { approvedBy: 'Hannah Becker' });

      const { recoveryCard } = this.resolveStayProblem('stay-sophia-berlin', {
        resolutionMinutes: 40,
        recoveryCostEur: 24,
        protectedEur: 140,
      });
      this.decideReplyCard(recoveryCard.id, 'approve', { approvedBy: 'Hannah Becker' });
      target.demoBeatIndex = 2;
      return target;
    }

    // beat3_checkout_rebook
    if (target.demoBeatIndex < 2) {
      this.runSophiaDemoBeat('beat2_heating_recovery');
    }
    const { replyCard: rebookCard } = this.ingestGuestMessage({
      stayId: 'stay-sophia-berlin',
      channel: 'whatsapp',
      text: 'Thank you for a wonderful stay! We would love to book again for our January Berlin trip.',
    });
    this.decideReplyCard(rebookCard.id, 'approve', {
      approvedBy: 'Hannah Becker',
      autoGuestAccept: true,
    });
    target.demoBeatIndex = 3;
    return target;
  }
}

export const unifiedInboxService = new UnifiedInboxService();
