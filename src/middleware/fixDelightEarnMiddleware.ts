import type {
  FixDelightEarnPhase,
  ReplyCardDraft,
  UnifiedStayRecord,
} from '../../shared/inboxTypes';
import type { Incident } from '../../shared/types';

export const BASIC_MIN_TEMP_C = 18.0;
export const EARN_MIN_DELIGHT_SCORE = 7.5;

const UPSELL_OR_REVENUE_PATTERN =
  /\b(early check-?in|late check-?out|upgrade|upsell|paid extra|extra night|gap night|extend your stay|direct rebook|rebooking|€\s?\d+|eur\s?\d+|add-?on|parking spot for €|special rate)\b/i;

const BASIC_FAILURE_TEXT_PATTERN =
  /\b(no hot water|heating isn'?t working|boiler|f28|cold|locked out|lock jammed|smart-?lock failed|wifi down|wi-fi down|leak|leaking|outage|gas smell|unsafe|unacceptable|refund)\b/i;

export interface FixDelightEarnMiddlewareResult {
  phase: FixDelightEarnPhase;
  hasBasicExpectationFailure: boolean;
  basicFailures: string[];
  allowDelighter: boolean;
  canRenderRevenueActionCards: boolean;
  suppressionReason: string | null;
}

export interface DraftResponseGuardResult {
  allowedToSend: boolean;
  phase: FixDelightEarnPhase;
  containsBlockedUpsellCopy: boolean;
  warningMessage: string | null;
  suggestedFixFirstDraft: string | null;
}

/**
 * Evaluates 'Basic' expectation failures across a Stay record and any matching operational incidents.
 * Used by both `useUnifiedInbox` and `GuestChannelPanel` before allowing any revenue or upsell
 * action cards to be rendered in the UI.
 */
export function evaluateStayBasicExpectations(params: {
  stay?: UnifiedStayRecord | null;
  activeIncident?: Incident | null;
  incidents?: Incident[];
  propertyId?: string;
  reservationId?: string;
  draftText?: string;
}): FixDelightEarnMiddlewareResult {
  const { stay, activeIncident, incidents = [], propertyId, reservationId, draftText } = params;
  const basicFailures: string[] = [];

  // 1. Check Stay record Basic expectations
  if (stay) {
    if (stay.openProblem && stay.openProblem.status !== 'resolved') {
      basicFailures.push(
        `Open Basic problem (${stay.openProblem.incidentId}): ${stay.openProblem.title}`
      );
    }
    if (!stay.smartLockReady) {
      basicFailures.push(`Smart-lock access unverified for ${stay.apartmentCode}`);
    }
    if (stay.heatingTempC < BASIC_MIN_TEMP_C) {
      basicFailures.push(
        `Heating below Basic comfort (${stay.heatingTempC.toFixed(1)}°C < ${BASIC_MIN_TEMP_C}°C)`
      );
    }
    if (stay.decisionHierarchy && !stay.decisionHierarchy.basicsHealthy) {
      for (const issue of stay.decisionHierarchy.openBasicIssues) {
        if (!basicFailures.includes(issue)) {
          basicFailures.push(issue);
        }
      }
    }
  }

  // 2. Check active operational incident & matching property/reservation incidents
  const targetPropertyId = propertyId ?? stay?.propertyId ?? activeIncident?.propertyId;
  const targetReservationId = reservationId ?? activeIncident?.reservationId;

  const isIncidentOpen = (inc: Incident): boolean =>
    inc.status !== 'resolved' &&
    inc.lifecycleState !== 'Closed' &&
    inc.lifecycleState !== 'Resolved';

  if (activeIncident && isIncidentOpen(activeIncident)) {
    basicFailures.push(
      `Active incident ${activeIncident.id} (${activeIncident.lifecycleState ?? activeIncident.status}): ${activeIncident.title}`
    );
  }

  for (const inc of incidents) {
    if (activeIncident && inc.id === activeIncident.id) continue;
    if (!isIncidentOpen(inc)) continue;
    const sameProperty = Boolean(targetPropertyId && inc.propertyId === targetPropertyId);
    const sameReservation = Boolean(
      targetReservationId && inc.reservationId === targetReservationId
    );
    if (sameProperty || sameReservation) {
      const label = `Open property incident ${inc.id}: ${inc.title}`;
      if (!basicFailures.includes(label)) {
        basicFailures.push(label);
      }
    }
  }

  // 3. Check incoming/draft text for newly reported Basic failure signals
  if (draftText && BASIC_FAILURE_TEXT_PATTERN.test(draftText)) {
    const label = 'Draft describes an active Basic utility, access, or distress failure';
    if (!basicFailures.includes(label)) {
      basicFailures.push(label);
    }
  }

  // Tier 1: FIX — Any Basic expectation failure strictly forbids revenue/upsell action cards
  if (basicFailures.length > 0) {
    return {
      phase: 'fix',
      hasBasicExpectationFailure: true,
      basicFailures,
      allowDelighter: false,
      canRenderRevenueActionCards: false,
      suppressionReason: `Fix → Delight → Earn blocked revenue & upsell cards: ${basicFailures[0]}.`,
    };
  }

  // Tier 2: DELIGHT — Basics hold, but Delight Score is below the healthy Earn threshold
  if (stay && stay.delightScore < EARN_MIN_DELIGHT_SCORE) {
    return {
      phase: 'delight',
      hasBasicExpectationFailure: false,
      basicFailures: [],
      allowDelighter: true,
      canRenderRevenueActionCards: false,
      suppressionReason: `Delight Score (${stay.delightScore.toFixed(
        1
      )}/10) is below ${EARN_MIN_DELIGHT_SCORE.toFixed(
        1
      )} — focus on calm delight before rendering paid offers.`,
    };
  }

  // Tier 3: EARN — All Basic expectations verified healthy and guest delight is high
  return {
    phase: 'earn',
    hasBasicExpectationFailure: false,
    basicFailures: [],
    allowDelighter: true,
    canRenderRevenueActionCards: true,
    suppressionReason: null,
  };
}

/**
 * Checks whether a specific ReplyCardDraft is a revenue/upsell action card (non-cost offer).
 */
export function isRevenueOrUpsellCard(card: ReplyCardDraft): boolean {
  return Boolean(card.offer && !card.offer.isCost);
}

/**
 * Middleware gate for UI card lists: strips revenue/upsell cards whenever a stay has
 * any Basic expectation failure or fails the Fix -> Delight -> Earn gate.
 */
export function filterRenderableRevenueCards<T extends ReplyCardDraft>(params: {
  cards: T[];
  staysById: Map<string, UnifiedStayRecord>;
  incidents?: Incident[];
}): {
  allowedCards: T[];
  suppressedCards: Array<{ card: T; reason: string }>;
} {
  const allowedCards: T[] = [];
  const suppressedCards: Array<{ card: T; reason: string }> = [];

  for (const card of params.cards) {
    if (!isRevenueOrUpsellCard(card)) {
      allowedCards.push(card);
      continue;
    }

    const stay = params.staysById.get(card.stayId) ?? null;
    const gate = evaluateStayBasicExpectations({
      stay,
      incidents: params.incidents,
    });

    if (
      !gate.canRenderRevenueActionCards ||
      card.status === 'paused_for_basic_fix' ||
      card.offer?.status === 'paused_for_basic_fix'
    ) {
      suppressedCards.push({
        card,
        reason:
          gate.suppressionReason ||
          card.offersSuppressedReason ||
          'Revenue/upsell card suppressed while Basic expectation issue is open.',
      });
    } else {
      allowedCards.push(card);
    }
  }

  return { allowedCards, suppressedCards };
}

/**
 * Response-drafting middleware for GuestChannelPanel: prevents upsell/revenue copy from being
 * sent while a Basic expectation failure is open, and offers a calm Fix-first rewrite.
 */
export function guardDraftResponse(params: {
  draftText: string;
  guestName?: string;
  apartmentCode?: string;
  gate: FixDelightEarnMiddlewareResult;
}): DraftResponseGuardResult {
  const text = params.draftText.trim();
  const containsUpsell = text.length > 0 && UPSELL_OR_REVENUE_PATTERN.test(text);

  if (!params.gate.canRenderRevenueActionCards && containsUpsell) {
    const guest = params.guestName || 'there';
    const unit = params.apartmentCode ? ` in ${params.apartmentCode}` : '';
    return {
      allowedToSend: false,
      phase: params.gate.phase,
      containsBlockedUpsellCopy: true,
      warningMessage:
        params.gate.suppressionReason ||
        'Fix → Delight → Earn blocked upsell/revenue language while a Basic issue is open.',
      suggestedFixFirstDraft: `Hi ${guest}, we are prioritizing your open issue${unit} right now so everything is comfortable again first. Once you confirm it's resolved, we'll be glad to help with any extras.`,
    };
  }

  return {
    allowedToSend: true,
    phase: params.gate.phase,
    containsBlockedUpsellCopy: false,
    warningMessage: null,
    suggestedFixFirstDraft: null,
  };
}
