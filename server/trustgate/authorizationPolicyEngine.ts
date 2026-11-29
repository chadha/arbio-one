import type { ConflictBooking, ConflictCustomer } from '../../shared/conflictTypes.js';
import type {
  PolicyEvaluationResult,
  TrustGateRiskAssessment,
  VerificationChallengeView,
} from '../../shared/trustgateTypes.js';

export interface AuthorizationPolicyInput {
  guest: ConflictCustomer;
  booking?: ConflictBooking;
  riskAssessment: TrustGateRiskAssessment;
  challenge?: VerificationChallengeView;
}

/**
 * Independent Deterministic Authorization Policy Engine.
 * Strictly separates Identity Verification ("who you are") from Authorization ("what you are allowed to do").
 * Never invokes an LLM and cannot be bypassed by conversational prompts.
 */
export function evaluateTrustGatePolicy(input: AuthorizationPolicyInput): PolicyEvaluationResult {
  const nowIso = new Date().toISOString();
  const { guest, booking, riskAssessment, challenge } = input;

  // Low-risk non-sensitive inquiries require no OTP or special policy elevation
  if (!riskAssessment.verificationRequired) {
    return {
      evaluated: true,
      policyCodes: ['POL-TRUST-00'],
      outcome: 'authorized',
      verifiedIdentity: false,
      bookingActive: booking?.status === 'confirmed',
      guestMatchesBooking: true,
      automatedPolicyApplies: true,
      requiresHumanApproval: false,
      reason: 'Low-risk informational request allowed under standard guest service policy (POL-TRUST-00).',
      evaluatedAt: nowIso,
    };
  }

  const verifiedIdentity = challenge?.verificationStatus === 'verified';
  const bookingActive = booking?.status === 'confirmed';
  const guestMatchesBooking = Boolean(
    booking &&
      (booking.guestName.toLowerCase().includes(guest.name.toLowerCase()) ||
        guest.type === 'owner')
  );

  // Rule 1: Cannot authorize sensitive action before identity verification succeeds
  if (!verifiedIdentity) {
    return {
      evaluated: true,
      policyCodes: ['POL-TRUST-01'],
      outcome: 'pending_verification',
      verifiedIdentity: false,
      bookingActive,
      guestMatchesBooking,
      automatedPolicyApplies: riskAssessment.hasApprovedAutomatedPolicy,
      requiresHumanApproval: riskAssessment.requiresHumanApproval,
      reason:
        'Identity verification has not succeeded yet. Sensitive access remains strictly blocked until Vonage Verify completes.',
      evaluatedAt: nowIso,
    };
  }

  // Rule 2: Identity is verified, BUT booking is missing, cancelled, completed, or belongs to a different guest -> DENY
  if (!booking || !bookingActive || !guestMatchesBooking) {
    const detail = !booking
      ? 'No matching booking record exists for this request.'
      : !bookingActive
        ? `Booking ${booking.id} is "${booking.status}" rather than an active confirmed stay.`
        : `Verified guest "${guest.name}" does not match the registered booking guest "${booking.guestName}".`;

    return {
      evaluated: true,
      policyCodes: ['POL-TRUST-04'],
      outcome: 'denied',
      verifiedIdentity: true,
      bookingActive,
      guestMatchesBooking,
      automatedPolicyApplies: false,
      requiresHumanApproval: false,
      reason: `Identity verified, but action DENIED under POL-TRUST-04: ${detail}`,
      evaluatedAt: nowIso,
    };
  }

  // Rule 3: Sensitive operation lacks an approved automated policy -> require Human Operations Manager approval
  if (!riskAssessment.hasApprovedAutomatedPolicy || riskAssessment.requiresHumanApproval) {
    return {
      evaluated: true,
      policyCodes: ['POL-TRUST-03'],
      outcome: 'awaiting_approval',
      verifiedIdentity: true,
      bookingActive: true,
      guestMatchesBooking: true,
      automatedPolicyApplies: false,
      requiresHumanApproval: true,
      reason: `Guest identity and active booking ${booking.id} are verified, but "${riskAssessment.actionLabel}" lacks an approved automated policy. Routed to Operations Manager for explicit human approval (POL-TRUST-03).`,
      evaluatedAt: nowIso,
    };
  }

  // Rule 4: Verified identity + Active matching booking + Approved automated policy -> AUTHORIZED
  return {
    evaluated: true,
    policyCodes: ['POL-TRUST-01', 'POL-TRUST-02'],
    outcome: 'authorized',
    verifiedIdentity: true,
    bookingActive: true,
    guestMatchesBooking: true,
    automatedPolicyApplies: true,
    requiresHumanApproval: false,
    reason: `Identity verified and booking ${booking.id} confirmed active for ${guest.name}. Authorized under automated temporary access policy POL-TRUST-01.`,
    evaluatedAt: nowIso,
  };
}
