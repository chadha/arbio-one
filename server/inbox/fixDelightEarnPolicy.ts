import type {
  FixDelightEarnEvaluation,
  FixDelightEarnPhase,
  MessageLane,
  UnifiedStayRecord,
} from '../../shared/inboxTypes.js';

export const MIN_DELIGHT_SCORE_FOR_EARN = 7.5;
export const MIN_BASIC_HEATING_TEMP_C = 18.0;

export class FixDelightEarnViolationError extends Error {
  public readonly code = 'FIX_DELIGHT_EARN_VIOLATION';
  public readonly activePhase: FixDelightEarnPhase;
  public readonly openBasicIssues: string[];

  constructor(message: string, activePhase: FixDelightEarnPhase, openBasicIssues: string[]) {
    super(message);
    this.name = 'FixDelightEarnViolationError';
    this.activePhase = activePhase;
    this.openBasicIssues = openBasicIssues;
  }
}

export interface FixDelightEarnContext {
  stay: UnifiedStayRecord;
  lane?: MessageLane;
  externalOpenIssues?: string[];
  isPostRecoveryGesture?: boolean;
}

/**
 * Deterministic Fix -> Delight -> Earn Decision Hierarchy Evaluator.
 *
 * Hierarchy (strictly ordered):
 *   1. FIX     — Active whenever ANY Basic issue is open (stay problem, external operational incident,
 *                smart-lock offline, heating below 18°C, or inbound problem / emotion_risk lane).
 *                Strictly forbids ALL upsell / revenue actions and suppresses delighters.
 *   2. DELIGHT — Active when all Basics hold, for informational replies, calm warmth, post-fix recovery
 *                gestures, or when guest Delight Score is below the 7.5 Earn threshold.
 *                Upsell / revenue actions remain blocked.
 *   3. EARN    — Reachable ONLY when zero Basic issues are open, lane is not problem/emotion_risk,
 *                and guest Delight Score >= 7.5. Permits relevant, grounded paid offers.
 */
export function evaluateFixDelightEarnHierarchy(
  ctx: FixDelightEarnContext
): FixDelightEarnEvaluation {
  const { stay, lane, externalOpenIssues = [], isPostRecoveryGesture = false } = ctx;
  const openBasicIssues: string[] = [];

  if (stay.openProblem && stay.openProblem.status !== 'resolved') {
    openBasicIssues.push(
      `${stay.openProblem.incidentId}: ${stay.openProblem.title} (${stay.openProblem.status})`
    );
  }

  for (const ext of externalOpenIssues) {
    if (ext && !openBasicIssues.includes(ext)) {
      openBasicIssues.push(ext);
    }
  }

  if (!stay.smartLockReady) {
    openBasicIssues.push(`Smart-lock access not verified ready for ${stay.apartmentCode}`);
  }

  if (stay.heatingTempC < MIN_BASIC_HEATING_TEMP_C) {
    openBasicIssues.push(
      `Indoor heating below Basic comfort threshold (${stay.heatingTempC.toFixed(1)}°C < ${MIN_BASIC_HEATING_TEMP_C}°C)`
    );
  }

  // TIER 1: FIX — Any open Basic issue or incoming problem / emotion_risk immediately locks down Earn & Delighters
  if (lane === 'emotion_risk') {
    const reasons = [
      ...openBasicIssues,
      'Inbound message flagged as Emotion / Risk (distress, safety concern, or refund demand)',
    ];
    return {
      activePhase: 'fix',
      basicsHealthy: openBasicIssues.length === 0,
      openBasicIssues: reasons,
      allowDelighter: false,
      allowUpsellOrRevenueAction: false,
      blockedReason:
        'Fix → Delight → Earn (Tier 1 · Fix): Emotion / Risk requires immediate human handoff — all upsells and revenue actions are blocked.',
    };
  }

  if (lane === 'problem' || openBasicIssues.length > 0) {
    const reasons =
      openBasicIssues.length > 0
        ? openBasicIssues
        : ['Inbound message reports an open Basic stay issue'];
    return {
      activePhase: 'fix',
      basicsHealthy: false,
      openBasicIssues: reasons,
      allowDelighter: false,
      allowUpsellOrRevenueAction: false,
      blockedReason: `Fix → Delight → Earn (Tier 1 · Fix): Basic issue open (${reasons[0]}) — all upsell and revenue actions are strictly blocked until verified resolution.`,
    };
  }

  // TIER 2: DELIGHT — Basics are healthy, but we do not jump to Earn on recovery gestures, Info messages,
  // or when the guest's Delight Score hasn't met the healthy threshold (>= 7.5)
  if (isPostRecoveryGesture) {
    return {
      activePhase: 'delight',
      basicsHealthy: true,
      openBasicIssues: [],
      allowDelighter: true,
      allowUpsellOrRevenueAction: false,
      blockedReason:
        'Fix → Delight → Earn (Tier 2 · Delight): Basics were just restored — deliver calm recovery delight before introducing any paid offer.',
    };
  }

  if (stay.delightScore < MIN_DELIGHT_SCORE_FOR_EARN) {
    return {
      activePhase: 'delight',
      basicsHealthy: true,
      openBasicIssues: [],
      allowDelighter: true,
      allowUpsellOrRevenueAction: false,
      blockedReason: `Fix → Delight → Earn (Tier 2 · Delight): Delight Score (${stay.delightScore.toFixed(
        1
      )}/10) is below the ${MIN_DELIGHT_SCORE_FOR_EARN.toFixed(
        1
      )} Earn threshold — focus on delight before any paid offer.`,
    };
  }

  if (lane === 'info') {
    return {
      activePhase: 'delight',
      basicsHealthy: true,
      openBasicIssues: [],
      allowDelighter: true,
      allowUpsellOrRevenueAction: false,
    };
  }

  // TIER 3: EARN — Zero open Basic issues, healthy Delight Score >= 7.5, and relevant request/offer moment
  return {
    activePhase: 'earn',
    basicsHealthy: true,
    openBasicIssues: [],
    allowDelighter: true,
    allowUpsellOrRevenueAction: true,
  };
}

/**
 * Guard helper invoked before approving or executing any revenue/upsell action.
 * Throws FixDelightEarnViolationError if Tier 1 (Fix) or Tier 2 (Delight) forbids revenue actions.
 */
export function assertUpsellActionAllowed(
  stay: UnifiedStayRecord,
  externalOpenIssues: string[] = []
): FixDelightEarnEvaluation {
  const evaluation = evaluateFixDelightEarnHierarchy({
    stay,
    lane: 'request',
    externalOpenIssues,
  });

  if (!evaluation.allowUpsellOrRevenueAction) {
    throw new FixDelightEarnViolationError(
      evaluation.blockedReason ||
        'Upsell and revenue actions are blocked by the Fix → Delight → Earn decision hierarchy.',
      evaluation.activePhase,
      evaluation.openBasicIssues
    );
  }

  return evaluation;
}
