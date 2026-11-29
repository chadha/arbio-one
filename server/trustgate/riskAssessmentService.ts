import type {
  TrustGateActionType,
  TrustGateRiskAssessment,
} from '../../shared/trustgateTypes.js';

export interface RiskAssessmentInput {
  guestMessage: string;
  explicitActionType?: TrustGateActionType;
}

/**
 * Detects whether a guest conversational message represents an access / lockout / credential request.
 */
export function isAccessOrLockoutMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('locked out') ||
    lower.includes('locked outside') ||
    lower.includes('lost my key') ||
    lower.includes('lost the key') ||
    lower.includes('missing key') ||
    lower.includes('keybox') ||
    lower.includes('lockbox') ||
    lower.includes('smart lock') ||
    lower.includes('access code') ||
    lower.includes('door code') ||
    lower.includes('rekey') ||
    lower.includes('locksmith') ||
    lower.includes('cannot get in') ||
    lower.includes("can't get in") ||
    lower.includes("can't get back in")
  );
}

/**
 * Independent Risk Assessment Service.
 * Classifies requested operational action and determines verification + human-approval posture.
 * Strictly deterministic so an LLM cannot downgrade risk classification.
 */
export function assessTrustGateRisk(input: RiskAssessmentInput): TrustGateRiskAssessment {
  const lower = input.guestMessage.toLowerCase();
  const nowIso = new Date().toISOString();

  const resolvedAction: TrustGateActionType =
    input.explicitActionType ??
    (lower.includes('rekey') || lower.includes('change the lock') || lower.includes('replace lock')
      ? 'permanent_lock_rekey'
      : lower.includes('friend') ||
          lower.includes('colleague') ||
          lower.includes('someone else') ||
          lower.includes('courier') ||
          lower.includes('third party')
        ? 'third_party_access_grant'
        : lower.includes('locksmith') || lower.includes('break in') || lower.includes('physical door')
          ? 'emergency_locksmith_dispatch'
          : lower.includes('keybox') || lower.includes('lockbox') || lower.includes('backup key')
            ? 'backup_keybox_release'
            : isAccessOrLockoutMessage(lower)
              ? 'access_lockout_temporary_code'
              : 'general_property_inquiry');

  switch (resolvedAction) {
    case 'access_lockout_temporary_code':
      return {
        actionType: resolvedAction,
        actionLabel: 'Issue Time-Boxed Smart-Lock Access Code & Backup Entry',
        riskLevel: 'high',
        verificationRequired: true,
        primaryChannel: 'sms',
        fallbackChannel: 'voice',
        hasApprovedAutomatedPolicy: true,
        requiresHumanApproval: false,
        rationale:
          'Physical apartment entry credential release is high-risk. Mandatory Vonage Verify v2 OTP (SMS primary, Voice fallback) against the booking-registered phone is required before automated temporary access policy POL-TRUST-01 can execute.',
        evaluatedAt: nowIso,
      };

    case 'backup_keybox_release':
      return {
        actionType: resolvedAction,
        actionLabel: 'Release Entrance B Emergency Keybox Code',
        riskLevel: 'high',
        verificationRequired: true,
        primaryChannel: 'sms',
        fallbackChannel: 'voice',
        hasApprovedAutomatedPolicy: true,
        requiresHumanApproval: false,
        rationale:
          'Physical keybox credential disclosure requires strong guest identity verification via Vonage Verify v2 (SMS with Voice fallback) bound to an active confirmed booking.',
        evaluatedAt: nowIso,
      };

    case 'emergency_locksmith_dispatch':
      return {
        actionType: resolvedAction,
        actionLabel: 'Authorize Emergency Field Locksmith Dispatch',
        riskLevel: 'critical',
        verificationRequired: true,
        primaryChannel: 'sms',
        fallbackChannel: 'voice',
        hasApprovedAutomatedPolicy: false,
        requiresHumanApproval: true,
        rationale:
          'Physical locksmith intervention incurs out-of-hours vendor cost and destructive-entry liability. Requires verified guest identity PLUS explicit Operations Manager approval (POL-TRUST-03).',
        evaluatedAt: nowIso,
      };

    case 'permanent_lock_rekey':
      return {
        actionType: resolvedAction,
        actionLabel: 'Permanent Cylinder Re-Key & Master Credential Revocation',
        riskLevel: 'critical',
        verificationRequired: true,
        primaryChannel: 'sms',
        fallbackChannel: 'voice',
        hasApprovedAutomatedPolicy: false,
        requiresHumanApproval: true,
        rationale:
          'Permanent lock hardware modification lacks an automated guest execution policy and always requires human Operations Manager approval after identity verification (POL-TRUST-03).',
        evaluatedAt: nowIso,
      };

    case 'third_party_access_grant':
      return {
        actionType: resolvedAction,
        actionLabel: 'Grant Access Credential to Unregistered Third Party',
        riskLevel: 'critical',
        verificationRequired: true,
        primaryChannel: 'sms',
        fallbackChannel: 'voice',
        hasApprovedAutomatedPolicy: false,
        requiresHumanApproval: true,
        rationale:
          'Issuing apartment entry to a non-booking guest poses high security liability and cannot be auto-approved; requires primary guest verification and Operations Manager review.',
        evaluatedAt: nowIso,
      };

    default:
      return {
        actionType: 'general_property_inquiry',
        actionLabel: 'General Non-Sensitive Stay Information',
        riskLevel: 'low',
        verificationRequired: false,
        primaryChannel: 'sms',
        hasApprovedAutomatedPolicy: true,
        requiresHumanApproval: false,
        rationale: 'Non-sensitive informational request does not unlock physical access or financial actions.',
        evaluatedAt: nowIso,
      };
  }
}
