import crypto from 'node:crypto';
import type {
  PolicyEvaluationResult,
  TrustGateActionType,
  TrustGateHumanApproval,
  TrustGateOperationalResolution,
} from '../../shared/trustgateTypes.js';

export class UnauthorizedOperationalActionError extends Error {
  public readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedOperationalActionError';
  }
}

export interface ExecuteOperationalActionParams {
  incidentId: string;
  apartmentCode: string;
  apartmentName: string;
  bookingId: string;
  actionType: TrustGateActionType;
  policyEvaluation?: PolicyEvaluationResult;
  humanApproval?: TrustGateHumanApproval;
  executedBy: string;
}

/**
 * Independent Operational Action Handler.
 * Hard security boundary: refuses to execute ANY sensitive physical access or dispatch operation
 * without deterministic Policy Engine authorization OR explicit human Operations Manager approval.
 */
export function executeAuthorizedOperationalAction(
  params: ExecuteOperationalActionParams
): TrustGateOperationalResolution {
  const { policyEvaluation, humanApproval, actionType, apartmentCode, apartmentName, bookingId } =
    params;

  const policyAuthorized = policyEvaluation?.outcome === 'authorized';
  const humanApproved =
    policyEvaluation?.outcome === 'awaiting_approval' && humanApproval?.decision === 'approved';

  if (!policyAuthorized && !humanApproved) {
    throw new UnauthorizedOperationalActionError(
      `Blocked operational action "${actionType}": authorization outcome is "${
        policyEvaluation?.outcome ?? 'unverified'
      }" and no valid Operations Manager approval exists.`
    );
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = new Date(now + 2 * 60 * 60 * 1000).toISOString(); // 2-hour temporary window
  const refSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();

  switch (actionType) {
    case 'access_lockout_temporary_code': {
      // Simulated time-boxed smart-lock PIN for sandbox demonstration
      const tempPin = `${crypto.randomInt(100000, 999999)}#`;
      return {
        status: 'executed',
        actionType,
        executionMode: 'sandbox_access_controller',
        referenceCode: `ACC-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Issued 2-hour temporary smart-lock PIN (${tempPin}) for ${apartmentName} (Booking ${bookingId}) and unlocked backup Entrance B keybox instructions.`,
        expiresAt,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };
    }

    case 'backup_keybox_release':
      return {
        status: 'executed',
        actionType,
        executionMode: 'sandbox_access_controller',
        referenceCode: `KBX-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Released verified Entrance B backup keybox retrieval instructions for ${apartmentName} (Booking ${bookingId}); keybox rotation queued automatically after check-out.`,
        expiresAt,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };

    case 'emergency_locksmith_dispatch':
      return {
        status: 'executed',
        actionType,
        executionMode: 'ops_dispatch_record',
        referenceCode: `LKS-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Human-approved emergency locksmith dispatched to ${apartmentName} (ETA 25 min) for Booking ${bookingId}.`,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };

    case 'permanent_lock_rekey':
      return {
        status: 'executed',
        actionType,
        executionMode: 'ops_dispatch_record',
        referenceCode: `RKY-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Human-approved cylinder re-key & lost-key revocation work order issued for ${apartmentName} (Booking ${bookingId}).`,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };

    case 'third_party_access_grant':
      return {
        status: 'executed',
        actionType,
        executionMode: 'sandbox_access_controller',
        referenceCode: `TPA-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Human-approved one-time escorted entry window granted for ${apartmentName} (Booking ${bookingId}).`,
        expiresAt,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };

    default:
      return {
        status: 'executed',
        actionType,
        executionMode: 'ops_dispatch_record',
        referenceCode: `INF-${apartmentCode}-${refSuffix}`,
        accessGrantSummary: `Provided standard property guide for ${apartmentName}.`,
        executedBy: params.executedBy,
        executedAt: nowIso,
      };
  }
}
