import type {
  GeminiDiagnosis,
  PolicyCheck,
  PolicyDecision,
  Property,
  Reservation,
  Technician,
} from '../../shared/types.ts';

const AUTO_APPROVE_BUDGET_LIMIT_EUR = 150;

/**
 * Deterministic Resolution Policy & Safety Guardrail Engine.
 * Gemini proposes diagnoses and replies; deterministic code enforces safety,
 * budget approvals, SLA targets, and verified dispatch routing.
 */
export function evaluateResolutionPolicy(params: {
  diagnosis: GeminiDiagnosis;
  property: Property;
  reservation: Reservation;
}): PolicyDecision {
  const { diagnosis, reservation } = params;
  const checks: PolicyCheck[] = [];

  // 1. Physical & Gas/Electrical Safety Gate
  const isSpecialistOnly = diagnosis.safetyClass === 'specialist_only' || !diagnosis.canSelfFixSafely;
  checks.push({
    id: 'rule-safety',
    ruleName: 'Physical & Safety Boundary',
    passed: !isSpecialistOnly,
    detail: isSpecialistOnly
      ? 'Specialist-only fault detected — autonomous guest intervention blocked.'
      : diagnosis.safetyClass === 'supervised_reset'
        ? 'Single supervised external reset allowed; recurring fault triggers mandatory HVAC dispatch.'
        : 'Safe low-risk troubleshooting verified for autonomous guest guidance.',
    actionImpact: isSpecialistOnly ? 'block_self_fix' : 'allow',
  });

  // 2. Confidence Threshold Gate
  const highConfidence = diagnosis.confidenceScore >= 0.78;
  checks.push({
    id: 'rule-confidence',
    ruleName: 'Diagnosis Confidence Gate (>= 78%)',
    passed: highConfidence,
    detail: highConfidence
      ? `Confidence at ${Math.round(diagnosis.confidenceScore * 100)}% grounded in visual & property context.`
      : `Confidence at ${Math.round(diagnosis.confidenceScore * 100)}% — Ops Copilot verification required.`,
    actionImpact: highConfidence ? 'allow' : 'require_human_approval',
  });

  // 3. Financial Dispatch Ceiling Gate
  const withinBudget = diagnosis.estimatedDispatchCostEur <= AUTO_APPROVE_BUDGET_LIMIT_EUR;
  checks.push({
    id: 'rule-budget',
    ruleName: `Auto-Dispatch Budget Cap (<= €${AUTO_APPROVE_BUDGET_LIMIT_EUR})`,
    passed: withinBudget,
    detail: withinBudget
      ? `Estimated dispatch (€${diagnosis.estimatedDispatchCostEur}) sits within autonomous Ops cap.`
      : `Estimated dispatch (€${diagnosis.estimatedDispatchCostEur}) exceeds €${AUTO_APPROVE_BUDGET_LIMIT_EUR} cap — Ops Manager sign-off required before vendor dispatch.`,
    actionImpact: withinBudget ? 'allow' : 'require_human_approval',
  });

  // 4. VIP / Revenue-at-Risk Priority SLA
  const isHighValue = reservation.guestTier === 'vip' || reservation.bookingValueEur >= 900;
  const slaTargetMinutes =
    diagnosis.severity === 'critical'
      ? 15
      : diagnosis.severity === 'high' || isHighValue
        ? 30
        : 60;

  checks.push({
    id: 'rule-sla',
    ruleName: 'Revenue Protection & SLA Policy',
    passed: true,
    detail: `Booking value €${reservation.bookingValueEur} (${reservation.guestTier.toUpperCase()}) sets strict ${slaTargetMinutes}-min SLA target.`,
    actionImpact: 'allow',
  });

  // 5. Confirmation Gate (Never auto-close without guest verification)
  checks.push({
    id: 'rule-verification',
    ruleName: 'Guest Confirmation Gate',
    passed: true,
    detail: 'Ticket cannot transition to Resolved until explicit guest confirmation is logged.',
    actionImpact: 'allow',
  });

  let allowedAction: PolicyDecision['allowedAction'] = 'autonomous_self_fix';
  let requiresHumanApproval = false;
  let rationale =
    'All safety and confidence guardrails passed. Autonomous guest troubleshooting is authorized immediately.';

  if (isSpecialistOnly) {
    allowedAction = withinBudget
      ? 'immediate_specialist_dispatch'
      : 'copilot_approval_required';
    requiresHumanApproval = !withinBudget;
    rationale = withinBudget
      ? 'Self-service blocked by safety policy. Immediate certified specialist dispatch authorized.'
      : `Self-service blocked by safety policy and dispatch exceeds €${AUTO_APPROVE_BUDGET_LIMIT_EUR}. Escalated to Human Ops Copilot for one-click dispatch approval.`;
  } else if (!highConfidence) {
    allowedAction = 'copilot_approval_required';
    requiresHumanApproval = true;
    rationale = 'Model confidence below threshold — holding recommendation for Human Ops Copilot review.';
  }

  return {
    allowedAction,
    requiresHumanApproval,
    autoApproveBudgetLimitEur: AUTO_APPROVE_BUDGET_LIMIT_EUR,
    estimatedCostEur: diagnosis.estimatedDispatchCostEur,
    slaTargetMinutes,
    checks,
    rationale,
  };
}

export function selectBestTechnician(
  technicians: Technician[],
  role: Technician['role'],
  district: string,
  excludeTechId?: string
): Technician {
  const candidates = technicians.filter((t) => t.id !== excludeTechId);

  const scored = candidates.map((tech) => {
    let score = 0;
    if (tech.role === role) score += 50;
    if (tech.districts.includes(district)) score += 30;
    if (tech.availability === 'available') score += 20;
    if (tech.availability === 'on_call') score += 10;
    if (tech.hasMasterKey) score += 12;
    score -= Math.round(tech.avgEtaMinutes / 5);
    return { tech, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.tech ?? technicians[0];
}
