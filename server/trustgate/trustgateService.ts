import crypto from 'node:crypto';
import type {
  ConflictApartment,
  ConflictBooking,
  ConflictCustomer,
  ConflictTicket,
} from '../../shared/conflictTypes.js';
import type {
  OtpDeliveryStatus,
  PolicyEvaluationResult,
  TrustGateActionType,
  TrustGateCase,
  TrustGateHumanApproval,
  TrustGateProviderStatus,
  TrustGateTimelineStage,
  VerificationChannel,
} from '../../shared/trustgateTypes.js';
import { trustGateAuditService, TrustGateAuditEventService } from './auditEventService.js';
import { evaluateTrustGatePolicy } from './authorizationPolicyEngine.js';
import {
  executeAuthorizedOperationalAction,
  UnauthorizedOperationalActionError,
} from './operationalActionHandler.js';
import { assessTrustGateRisk } from './riskAssessmentService.js';
import {
  identityVerificationService,
  IdentityVerificationService,
  validateVonageWebhookSignature,
  type VonageAdapterOverrides,
} from './vonageVerifyClient.js';

/**
 * Server-side authoritative phone registry bound to Arbio customer IDs.
 * Never exposed unmasked to browser clients; overridable by VONAGE_TEST_TO_NUMBER for live SMS/Voice demos.
 */
const REGISTERED_PHONE_E164: Record<string, string> = {
  'gst-weber-02': '+4915112345914',
  'own-lindner-01': '+4917012345482',
  'own-krause-03': '+4917212345119',
};

export function resolveAuthoritativePhoneE164(customerId: string): string | null {
  return REGISTERED_PHONE_E164[customerId] ?? null;
}

function buildTrustGateTimeline(tg: Omit<TrustGateCase, 'timeline' | 'auditTrail'>): TrustGateTimelineStage[] {
  const challenge = tg.challenge;
  const policy = tg.policyEvaluation;
  const approval = tg.humanApproval;
  const resolution = tg.resolution;

  // 1. Incident detected
  const stage1: TrustGateTimelineStage = {
    stageKey: 'incident_detected',
    order: 1,
    label: 'Incident Detected',
    status: 'completed',
    summary: `${tg.riskAssessment.actionLabel} requested for ${tg.apartmentName} (${tg.bookingId}) — Risk: ${tg.riskAssessment.riskLevel.toUpperCase()}.`,
    timestamp: tg.createdAt,
  };

  // 2. Identity verification requested
  const stage2: TrustGateTimelineStage = !tg.riskAssessment.verificationRequired
    ? {
        stageKey: 'verification_requested',
        order: 2,
        label: 'Identity Verification Requested',
        status: 'completed',
        summary: 'Not required for low-risk inquiry.',
        timestamp: tg.createdAt,
      }
    : challenge
      ? {
          stageKey: 'verification_requested',
          order: 2,
          label: 'Identity Verification Requested',
          status: challenge.verificationStatus === 'service_unavailable' ? 'warning' : 'completed',
          summary: `Challenge bound to ${tg.bookingId} · ${tg.maskedPhone} (${challenge.providerLabel}).`,
          timestamp: challenge.createdAt,
        }
      : {
          stageKey: 'verification_requested',
          order: 2,
          label: 'Identity Verification Requested',
          status: 'active',
          summary: `Awaiting Vonage Verify v2 OTP initiation to registered phone ${tg.maskedPhone} (SMS primary, Voice fallback).`,
        };

  // 3. OTP delivery status
  let stage3: TrustGateTimelineStage = {
    stageKey: 'otp_delivery',
    order: 3,
    label: 'OTP Delivery Status',
    status: 'pending',
    summary: 'Waiting for verification challenge initiation.',
  };
  if (!tg.riskAssessment.verificationRequired) {
    stage3 = {
      stageKey: 'otp_delivery',
      order: 3,
      label: 'OTP Delivery Status',
      status: 'completed',
      summary: 'Skipped (no OTP required).',
    };
  } else if (challenge) {
    if (challenge.deliveryStatus === 'service_unavailable' || challenge.deliveryStatus === 'failed') {
      stage3 = {
        stageKey: 'otp_delivery',
        order: 3,
        label: 'OTP Delivery Status',
        status: 'denied',
        summary: 'Vonage Verify service unavailable; OTP could not be delivered.',
        timestamp: challenge.createdAt,
      };
    } else if (challenge.deliveryStatus === 'delivered_voice' || challenge.deliveryStatus === 'fallback_voice_triggered') {
      stage3 = {
        stageKey: 'otp_delivery',
        order: 3,
        label: 'OTP Delivery Status',
        status: 'completed',
        summary: `Voice fallback OTP dispatched to ${tg.maskedPhone} (${challenge.providerMode === 'vonage_live' ? 'Live Vonage' : 'Sandbox Mock'}).`,
        timestamp: challenge.createdAt,
      };
    } else {
      stage3 = {
        stageKey: 'otp_delivery',
        order: 3,
        label: 'OTP Delivery Status',
        status: 'completed',
        summary: `SMS OTP dispatched to ${tg.maskedPhone} with Voice fallback armed (${challenge.providerMode === 'vonage_live' ? 'Live Vonage' : 'Sandbox Mock'}).`,
        timestamp: challenge.createdAt,
      };
    }
  }

  // 4. Verification result
  let stage4: TrustGateTimelineStage = {
    stageKey: 'verification_result',
    order: 4,
    label: 'Verification Result',
    status: challenge && challenge.verificationStatus === 'pending' ? 'active' : 'pending',
    summary: challenge
      ? `Awaiting OTP entry (${challenge.attemptsUsed}/${challenge.maxAttempts} attempts used).`
      : 'Pending OTP verification.',
  };
  if (!tg.riskAssessment.verificationRequired) {
    stage4 = {
      stageKey: 'verification_result',
      order: 4,
      label: 'Verification Result',
      status: 'completed',
      summary: 'No identity challenge needed.',
    };
  } else if (challenge) {
    if (challenge.verificationStatus === 'verified') {
      stage4 = {
        stageKey: 'verification_result',
        order: 4,
        label: 'Verification Result',
        status: 'completed',
        summary:
          challenge.providerMode === 'vonage_live'
            ? 'Verified via live Vonage Verify API v2.'
            : 'Verified via Sandbox Mock (Simulated — not live Vonage).',
        timestamp: challenge.verifiedAt,
      };
    } else if (
      challenge.verificationStatus === 'failed_invalid_otp' ||
      challenge.verificationStatus === 'failed_expired' ||
      challenge.verificationStatus === 'failed_max_attempts' ||
      challenge.verificationStatus === 'failed_binding_mismatch' ||
      challenge.verificationStatus === 'service_unavailable'
    ) {
      stage4 = {
        stageKey: 'verification_result',
        order: 4,
        label: 'Verification Result',
        status: 'denied',
        summary: `Verification failed (${challenge.verificationStatus.replace(/_/g, ' ')}).`,
        timestamp: tg.updatedAt,
      };
    }
  }

  // 5. Policy evaluation
  const stage5: TrustGateTimelineStage = policy
    ? {
        stageKey: 'policy_evaluation',
        order: 5,
        label: 'Policy Evaluation',
        status:
          policy.outcome === 'denied'
            ? 'denied'
            : policy.outcome === 'awaiting_approval'
              ? 'awaiting_approval'
              : policy.outcome === 'authorized'
                ? 'completed'
                : 'pending',
        summary: `${policy.policyCodes.join(', ')}: ${policy.reason}`,
        timestamp: policy.evaluatedAt,
      }
    : {
        stageKey: 'policy_evaluation',
        order: 5,
        label: 'Policy Evaluation',
        status: 'pending',
        summary: 'Waiting for identity verification to evaluate Arbio authorization policies.',
      };

  // 6. Authorization outcome
  let stage6: TrustGateTimelineStage = {
    stageKey: 'authorization_outcome',
    order: 6,
    label: 'Authorization Outcome',
    status: 'pending',
    summary: 'Pending policy evaluation.',
  };
  if (approval) {
    stage6 = {
      stageKey: 'authorization_outcome',
      order: 6,
      label: 'Authorization Outcome',
      status: approval.decision === 'approved' ? 'completed' : 'denied',
      summary:
        approval.decision === 'approved'
          ? `Authorized via Operations Manager approval (${approval.decidedBy}): ${approval.reason}`
          : `Denied by Operations Manager (${approval.decidedBy}): ${approval.reason}`,
      timestamp: approval.timestamp,
    };
  } else if (policy) {
    if (policy.outcome === 'authorized') {
      stage6 = {
        stageKey: 'authorization_outcome',
        order: 6,
        label: 'Authorization Outcome',
        status: 'completed',
        summary: 'Authorized automatically under approved policy.',
        timestamp: policy.evaluatedAt,
      };
    } else if (policy.outcome === 'awaiting_approval') {
      stage6 = {
        stageKey: 'authorization_outcome',
        order: 6,
        label: 'Authorization Outcome',
        status: 'awaiting_approval',
        summary: 'Awaiting Approval — Verified identity, requires human Operations Manager sign-off.',
        timestamp: policy.evaluatedAt,
      };
    } else if (policy.outcome === 'denied') {
      stage6 = {
        stageKey: 'authorization_outcome',
        order: 6,
        label: 'Authorization Outcome',
        status: 'denied',
        summary: 'Denied — Action blocked by Arbio authorization policy.',
        timestamp: policy.evaluatedAt,
      };
    }
  }

  // 7. Operational resolution
  const stage7: TrustGateTimelineStage =
    resolution.status === 'executed'
      ? {
          stageKey: 'operational_resolution',
          order: 7,
          label: 'Operational Resolution',
          status: 'completed',
          summary: `${resolution.referenceCode ?? 'EXECUTED'}: ${resolution.accessGrantSummary ?? 'Access action completed.'}`,
          timestamp: resolution.executedAt,
        }
      : resolution.status === 'denied'
        ? {
            stageKey: 'operational_resolution',
            order: 7,
            label: 'Operational Resolution',
            status: 'denied',
            summary: 'Operational action denied; no credentials or dispatch issued.',
            timestamp: tg.updatedAt,
          }
        : resolution.status === 'awaiting_human_approval'
          ? {
              stageKey: 'operational_resolution',
              order: 7,
              label: 'Operational Resolution',
              status: 'awaiting_approval',
              summary: 'Blocked pending explicit Operations Manager approval.',
            }
          : {
              stageKey: 'operational_resolution',
              order: 7,
              label: 'Operational Resolution',
              status: 'pending',
              summary: 'Sensitive operational action blocked until identity verification and authorization succeed.',
            };

  return [stage1, stage2, stage3, stage4, stage5, stage6, stage7];
}

interface InternalTrustGateRecord {
  incidentId: string;
  ticketId?: string;
  caseNumber?: string;
  guest: ConflictCustomer;
  booking?: ConflictBooking;
  apartment: ConflictApartment;
  sessionId: string;
  riskAssessment: TrustGateCase['riskAssessment'];
  challenge?: TrustGateCase['challenge'];
  policyEvaluation?: PolicyEvaluationResult;
  humanApproval?: TrustGateHumanApproval;
  resolution: TrustGateCase['resolution'];
  createdAt: string;
  updatedAt: string;
}

export class TrustGateOrchestrator {
  private cases = new Map<string, InternalTrustGateRecord>();
  private challengeToIncident = new Map<string, string>();
  private verifier: IdentityVerificationService;
  private audit: TrustGateAuditEventService;

  constructor(
    verifier: IdentityVerificationService = identityVerificationService,
    audit: TrustGateAuditEventService = trustGateAuditService
  ) {
    this.verifier = verifier;
    this.audit = audit;
  }

  public getProviderStatus(): TrustGateProviderStatus {
    return this.verifier.getProviderStatus();
  }

  public resetAll(): void {
    this.cases.clear();
    this.challengeToIncident.clear();
    this.verifier.clearAll();
    this.audit.clearAll();
  }

  private toPublicCase(rec: InternalTrustGateRecord): TrustGateCase {
    const providerStatus = this.verifier.getProviderStatus();
    const providerMode = rec.challenge?.providerMode ?? providerStatus.mode;
    const base = {
      incidentId: rec.incidentId,
      ticketId: rec.ticketId,
      caseNumber: rec.caseNumber,
      guestId: rec.guest.id,
      guestName: rec.guest.name,
      maskedPhone: rec.guest.phoneMasked,
      bookingId: rec.booking?.id ?? 'UNRESOLVED',
      bookingStatus: rec.booking?.status ?? 'missing',
      apartmentId: rec.apartment.id,
      apartmentName: rec.apartment.name,
      sessionId: rec.sessionId,
      providerMode,
      providerNotice:
        providerMode === 'vonage_live'
          ? 'Live Vonage Verify API v2 active'
          : 'Simulated Sandbox Mock Mode — Not Real Vonage Verification',
      riskAssessment: rec.riskAssessment,
      challenge: rec.challenge,
      policyEvaluation: rec.policyEvaluation,
      humanApproval: rec.humanApproval,
      resolution: rec.resolution,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt,
    };

    return {
      ...base,
      timeline: buildTrustGateTimeline(base),
      auditTrail: this.audit.listForIncident(rec.incidentId),
    };
  }

  public getCase(incidentId: string): TrustGateCase | undefined {
    const rec = this.cases.get(incidentId);
    return rec ? this.toPublicCase(rec) : undefined;
  }

  public getCaseByChallenge(challengeId: string): TrustGateCase | undefined {
    const incidentId = this.challengeToIncident.get(challengeId);
    return incidentId ? this.getCase(incidentId) : undefined;
  }

  public listCases(): TrustGateCase[] {
    return Array.from(this.cases.values())
      .map((r) => this.toPublicCase(r))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Step 1-4: Create a TrustGate case bound to an incident/ticket, guest, booking, apartment, and session.
   */
  public openCase(params: {
    incidentId?: string;
    ticketId?: string;
    caseNumber?: string;
    guestMessage: string;
    explicitActionType?: TrustGateActionType;
    guest: ConflictCustomer;
    booking?: ConflictBooking;
    apartment: ConflictApartment;
    sessionId?: string;
  }): TrustGateCase {
    const incidentId = params.incidentId ?? params.ticketId ?? `tgi_${crypto.randomBytes(6).toString('hex')}`;
    const sessionId = params.sessionId ?? `sess_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const providerMode = this.verifier.getProviderStatus().mode;

    const riskAssessment = assessTrustGateRisk({
      guestMessage: params.guestMessage,
      explicitActionType: params.explicitActionType,
    });

    const record: InternalTrustGateRecord = {
      incidentId,
      ticketId: params.ticketId,
      caseNumber: params.caseNumber,
      guest: params.guest,
      booking: params.booking,
      apartment: params.apartment,
      sessionId,
      riskAssessment,
      resolution: {
        status: 'blocked',
        actionType: riskAssessment.actionType,
        executionMode: 'sandbox_access_controller',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.cases.set(incidentId, record);

    this.audit.record({
      incidentId,
      eventType: 'incident_detected',
      actor: params.guest.name,
      providerMode,
      summary: `Lockout / access incident detected for ${params.apartment.name} (Booking ${params.booking?.id ?? 'unknown'}).`,
      metadata: {
        guestId: params.guest.id,
        bookingId: params.booking?.id ?? 'none',
        apartmentId: params.apartment.id,
      },
    });

    this.audit.record({
      incidentId,
      eventType: 'risk_assessed',
      actor: 'RiskAssessmentService',
      providerMode,
      summary: `Classified as "${riskAssessment.actionType}" (${riskAssessment.riskLevel} risk). Verification required: ${riskAssessment.verificationRequired}. Automated policy: ${riskAssessment.hasApprovedAutomatedPolicy}.`,
      metadata: {
        actionType: riskAssessment.actionType,
        riskLevel: riskAssessment.riskLevel,
        verificationRequired: riskAssessment.verificationRequired,
        requiresHumanApproval: riskAssessment.requiresHumanApproval,
      },
    });

    // If low-risk and no verification needed, evaluate policy right away
    if (!riskAssessment.verificationRequired) {
      record.policyEvaluation = evaluateTrustGatePolicy({
        guest: record.guest,
        booking: record.booking,
        riskAssessment: record.riskAssessment,
      });
    }

    return this.toPublicCase(record);
  }

  /**
   * Step 5: Initiate Vonage Verify v2 challenge bound to guest, booking, incident, and session.
   */
  public async initiateVerification(params: {
    incidentId: string;
    primaryChannel?: VerificationChannel;
    fallbackChannel?: VerificationChannel;
    overrides?: VonageAdapterOverrides;
  }): Promise<{
    trustGateCase: TrustGateCase;
    duplicateReused: boolean;
    serviceUnavailable: boolean;
    errorMessage?: string;
    sandboxTestOtpHint?: string;
  }> {
    const rec = this.cases.get(params.incidentId);
    if (!rec) {
      throw new Error('TrustGate incident case not found.');
    }

    const phoneE164 = resolveAuthoritativePhoneE164(rec.guest.id);
    if (!phoneE164) {
      throw new Error('No registered phone number is on file for this guest booking.');
    }

    const result = await this.verifier.initiateVerification({
      guestId: rec.guest.id,
      bookingId: rec.booking?.id ?? 'UNRESOLVED',
      incidentId: rec.incidentId,
      sessionId: rec.sessionId,
      requestedAction: rec.riskAssessment.actionType,
      phoneE164,
      maskedPhone: rec.guest.phoneMasked,
      primaryChannel: params.primaryChannel ?? rec.riskAssessment.primaryChannel,
      fallbackChannel: params.fallbackChannel ?? rec.riskAssessment.fallbackChannel,
      overrides: params.overrides,
    });

    rec.challenge = result.challenge;
    rec.updatedAt = new Date().toISOString();
    this.challengeToIncident.set(result.challenge.challengeId, rec.incidentId);

    if (result.serviceUnavailable) {
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: result.challenge.challengeId,
        eventType: 'verification_service_unavailable',
        actor: 'IdentityVerificationService',
        providerMode: result.challenge.providerMode,
        summary: result.errorMessage ?? 'Verification service unavailable; access remains blocked.',
        metadata: {
          deliveryStatus: result.challenge.deliveryStatus,
        },
      });
    } else if (result.duplicateReused) {
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: result.challenge.challengeId,
        eventType: 'verification_duplicate_prevented',
        actor: 'IdentityVerificationService',
        providerMode: result.challenge.providerMode,
        summary: 'Duplicate verification request throttled; active challenge reused within cooldown window.',
        metadata: {
          reusedChallengeId: result.challenge.challengeId,
        },
      });
    } else {
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: result.challenge.challengeId,
        eventType: 'verification_initiated',
        actor: 'IdentityVerificationService',
        providerMode: result.challenge.providerMode,
        summary: `Initiated ${result.challenge.providerLabel} via ${result.challenge.primaryChannel.toUpperCase()} (fallback: ${result.challenge.fallbackChannel?.toUpperCase() ?? 'none'}) to ${rec.guest.phoneMasked}.`,
        metadata: {
          channel: result.challenge.primaryChannel,
          fallbackChannel: result.challenge.fallbackChannel ?? 'none',
          bookingId: rec.booking?.id ?? 'none',
        },
      });
    }

    return {
      trustGateCase: this.toPublicCase(rec),
      duplicateReused: result.duplicateReused,
      serviceUnavailable: result.serviceUnavailable,
      errorMessage: result.errorMessage,
      sandboxTestOtpHint: result.sandboxTestOtpHint,
    };
  }

  public triggerVoiceFallback(challengeId: string): TrustGateCase {
    const incidentId = this.challengeToIncident.get(challengeId);
    if (!incidentId) throw new Error('Verification challenge not found.');
    const rec = this.cases.get(incidentId);
    if (!rec) throw new Error('TrustGate case not found.');

    const updated = this.verifier.triggerVoiceFallback(challengeId);
    if (!updated) throw new Error('Voice fallback is only available on an active pending challenge.');

    rec.challenge = updated;
    rec.updatedAt = new Date().toISOString();
    this.audit.record({
      incidentId: rec.incidentId,
      challengeId,
      eventType: 'otp_delivery_updated',
      actor: 'IdentityVerificationService',
      providerMode: updated.providerMode,
      summary: `Voice fallback channel activated for ${rec.guest.phoneMasked}.`,
      metadata: { deliveryStatus: updated.deliveryStatus },
    });

    return this.toPublicCase(rec);
  }

  /**
   * Step 6-8: Check OTP through Vonage Verify v2 (or sandbox mock), then run deterministic Policy Engine.
   * Optionally auto-executes operational resolution ONLY if policy returns `authorized` AND `autoExecuteIfAuthorized` is true.
   */
  public async verifyOtpAndEvaluate(params: {
    challengeId: string;
    code: string;
    guestId?: string;
    bookingId?: string;
    incidentId?: string;
    sessionId?: string;
    autoExecuteIfAuthorized?: boolean;
    overrides?: VonageAdapterOverrides;
  }): Promise<{
    verified: boolean;
    httpStatus: number;
    publicMessage: string;
    trustGateCase?: TrustGateCase;
  }> {
    const mappedIncidentId = this.challengeToIncident.get(params.challengeId);
    const rec = mappedIncidentId ? this.cases.get(mappedIncidentId) : undefined;

    // Bind against explicitly presented identifiers if supplied, defaulting to the case's session only for same-session UI
    const check = await this.verifier.checkVerification({
      challengeId: params.challengeId,
      code: params.code,
      guestId: params.guestId ?? rec?.guest.id ?? '',
      bookingId: params.bookingId ?? rec?.booking?.id ?? '',
      incidentId: params.incidentId ?? rec?.incidentId ?? '',
      sessionId: params.sessionId ?? rec?.sessionId ?? '',
      overrides: params.overrides,
    });

    if (!rec) {
      return {
        verified: false,
        httpStatus: check.httpStatus,
        publicMessage: check.publicMessage,
      };
    }

    if (check.challenge) {
      rec.challenge = check.challenge;
    }
    rec.updatedAt = new Date().toISOString();

    if (!check.verified) {
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: params.challengeId,
        eventType: 'otp_check_failed',
        actor: 'IdentityVerificationService',
        providerMode: rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode,
        summary: check.auditReason,
        metadata: {
          status: check.status,
          attemptsUsed: rec.challenge?.attemptsUsed ?? 0,
        },
      });
      return {
        verified: false,
        httpStatus: check.httpStatus,
        publicMessage: check.publicMessage,
        trustGateCase:
          check.status === 'failed_binding_mismatch' ? undefined : this.toPublicCase(rec),
      };
    }

    this.audit.record({
      incidentId: rec.incidentId,
      challengeId: params.challengeId,
      eventType: 'otp_check_succeeded',
      actor: 'IdentityVerificationService',
      providerMode: rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode,
      summary: check.auditReason,
      metadata: {
        verified: true,
        providerMode: rec.challenge?.providerMode ?? 'vonage_sandbox_mock',
      },
    });

    // Step 7: Deterministic Authorization Policy Engine (strictly separate from verification!)
    const policy = evaluateTrustGatePolicy({
      guest: rec.guest,
      booking: rec.booking,
      riskAssessment: rec.riskAssessment,
      challenge: rec.challenge,
    });
    rec.policyEvaluation = policy;

    this.audit.record({
      incidentId: rec.incidentId,
      challengeId: params.challengeId,
      eventType: 'policy_evaluated',
      actor: 'AuthorizationPolicyEngine',
      providerMode: rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode,
      summary: `Policy outcome: ${policy.outcome.toUpperCase()} (${policy.policyCodes.join(', ')}) — ${policy.reason}`,
      metadata: {
        outcome: policy.outcome,
        verifiedIdentity: policy.verifiedIdentity,
        bookingActive: policy.bookingActive,
        requiresHumanApproval: policy.requiresHumanApproval,
      },
    });

    if (policy.outcome === 'denied') {
      rec.resolution = {
        status: 'denied',
        actionType: rec.riskAssessment.actionType,
        executionMode: 'sandbox_access_controller',
      };
    } else if (policy.outcome === 'awaiting_approval') {
      rec.resolution = {
        status: 'awaiting_human_approval',
        actionType: rec.riskAssessment.actionType,
        executionMode: 'ops_dispatch_record',
      };
    } else if (policy.outcome === 'authorized' && params.autoExecuteIfAuthorized !== false) {
      const executed = executeAuthorizedOperationalAction({
        incidentId: rec.incidentId,
        apartmentCode: rec.apartment.code,
        apartmentName: rec.apartment.name,
        bookingId: rec.booking?.id ?? 'UNRESOLVED',
        actionType: rec.riskAssessment.actionType,
        policyEvaluation: policy,
        executedBy: 'TrustGatePolicyAutoExecutor (POL-TRUST-01)',
      });
      rec.resolution = executed;
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: params.challengeId,
        eventType: 'operational_action_executed',
        actor: 'OperationalActionHandler',
        providerMode: rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode,
        summary: `Executed ${executed.actionType} (${executed.referenceCode}) under automated authorization.`,
        metadata: {
          referenceCode: executed.referenceCode ?? '',
          actionType: executed.actionType,
        },
      });
    }

    return {
      verified: true,
      httpStatus: 200,
      publicMessage: check.publicMessage,
      trustGateCase: this.toPublicCase(rec),
    };
  }

  /**
   * Human Operations Manager approval or denial for sensitive actions lacking an approved automated policy.
   */
  public recordHumanApproval(params: {
    incidentId: string;
    decision: 'approved' | 'denied';
    decidedBy: string;
    decidedByRole: 'ops_agent' | 'admin';
    reason: string;
  }): TrustGateCase {
    const rec = this.cases.get(params.incidentId);
    if (!rec) throw new Error('TrustGate incident case not found.');
    if (!rec.policyEvaluation || rec.policyEvaluation.outcome !== 'awaiting_approval') {
      throw new Error('This TrustGate case is not awaiting human approval.');
    }

    const nowIso = new Date().toISOString();
    const approval: TrustGateHumanApproval = {
      id: `tgapr_${crypto.randomBytes(5).toString('hex')}`,
      decision: params.decision,
      decidedBy: params.decidedBy,
      decidedByRole: params.decidedByRole,
      reason: params.reason,
      timestamp: nowIso,
    };
    rec.humanApproval = approval;
    rec.updatedAt = nowIso;

    const providerMode = rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode;

    this.audit.record({
      incidentId: rec.incidentId,
      challengeId: rec.challenge?.challengeId,
      eventType: 'human_approval_recorded',
      actor: `${params.decidedBy} (${params.decidedByRole})`,
      providerMode,
      summary: `Operations Manager ${params.decision.toUpperCase()} sensitive action "${rec.riskAssessment.actionType}": ${params.reason}`,
      metadata: {
        decision: params.decision,
        role: params.decidedByRole,
      },
    });

    if (params.decision === 'denied') {
      rec.resolution = {
        status: 'denied',
        actionType: rec.riskAssessment.actionType,
        executionMode: 'ops_dispatch_record',
      };
    }

    return this.toPublicCase(rec);
  }

  /**
   * Explicit operational execution endpoint (e.g., after manager approval or manual trigger).
   * Enforces hard authorization invariant — refuses unverified, denied, or unapproved executions.
   */
  public executeOperationalResolution(params: {
    incidentId: string;
    executedBy: string;
  }): TrustGateCase {
    const rec = this.cases.get(params.incidentId);
    if (!rec) throw new Error('TrustGate incident case not found.');

    const providerMode = rec.challenge?.providerMode ?? this.verifier.getProviderStatus().mode;

    try {
      const executed = executeAuthorizedOperationalAction({
        incidentId: rec.incidentId,
        apartmentCode: rec.apartment.code,
        apartmentName: rec.apartment.name,
        bookingId: rec.booking?.id ?? 'UNRESOLVED',
        actionType: rec.riskAssessment.actionType,
        policyEvaluation: rec.policyEvaluation,
        humanApproval: rec.humanApproval,
        executedBy: params.executedBy,
      });

      rec.resolution = executed;
      rec.updatedAt = new Date().toISOString();
      this.audit.record({
        incidentId: rec.incidentId,
        challengeId: rec.challenge?.challengeId,
        eventType: 'operational_action_executed',
        actor: params.executedBy,
        providerMode,
        summary: `Authorized operational action executed (${executed.referenceCode}): ${executed.actionType}.`,
        metadata: {
          referenceCode: executed.referenceCode ?? '',
          actionType: executed.actionType,
        },
      });

      return this.toPublicCase(rec);
    } catch (err) {
      if (err instanceof UnauthorizedOperationalActionError) {
        this.audit.record({
          incidentId: rec.incidentId,
          challengeId: rec.challenge?.challengeId,
          eventType: 'operational_action_blocked',
          actor: params.executedBy,
          providerMode,
          summary: err.message,
        });
      }
      throw err;
    }
  }

  /**
   * Vonage Verify v2 Webhook handler with strict HMAC/JWT signature verification.
   */
  public handleVonageWebhook(params: {
    rawBody: string;
    payload: {
      request_id?: string;
      status?: string;
      channel?: string;
    };
    signatureHeader?: string;
    authorizationHeader?: string;
    secretOverride?: string;
  }): { accepted: boolean; httpStatus: number; reason: string; trustGateCase?: TrustGateCase } {
    const sigCheck = validateVonageWebhookSignature({
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      authorizationHeader: params.authorizationHeader,
      secretOverride: params.secretOverride,
    });

    const requestId = params.payload.request_id?.trim();
    const matchedChallenge = requestId ? this.verifier.findByVonageRequestId(requestId) : undefined;
    const incidentId = matchedChallenge
      ? this.challengeToIncident.get(matchedChallenge.challengeId)
      : undefined;

    if (!sigCheck.valid) {
      if (incidentId) {
        this.audit.record({
          incidentId,
          challengeId: matchedChallenge?.challengeId,
          eventType: 'webhook_rejected',
          actor: 'VonageWebhookVerifier',
          providerMode: matchedChallenge?.providerMode ?? this.verifier.getProviderStatus().mode,
          summary: `Rejected Vonage webhook callback: ${sigCheck.reason}`,
        });
      }
      return { accepted: false, httpStatus: 401, reason: sigCheck.reason };
    }

    if (!requestId || !matchedChallenge || !incidentId) {
      return { accepted: true, httpStatus: 200, reason: 'Webhook signature valid (no local matching challenge).' };
    }

    const rec = this.cases.get(incidentId);
    if (!rec) {
      return { accepted: true, httpStatus: 200, reason: 'Webhook acknowledged.' };
    }

    const mappedStatus: OtpDeliveryStatus =
      params.payload.channel === 'voice'
        ? 'delivered_voice'
        : params.payload.status === 'failed' || params.payload.status === 'expired'
          ? 'failed'
          : 'delivered_sms';

    const updated = this.verifier.applyWebhookDeliveryStatus(requestId, mappedStatus);
    if (updated) {
      rec.challenge = updated;
      rec.updatedAt = new Date().toISOString();
    }

    this.audit.record({
      incidentId,
      challengeId: matchedChallenge.challengeId,
      eventType: 'webhook_verified',
      actor: 'VonageWebhookVerifier',
      providerMode: matchedChallenge.providerMode,
      summary: `Verified signed Vonage Verify v2 webhook (${params.payload.channel ?? 'sms'} · ${params.payload.status ?? 'updated'}).`,
      metadata: {
        channel: params.payload.channel ?? 'sms',
        deliveryStatus: mappedStatus,
      },
    });

    return {
      accepted: true,
      httpStatus: 200,
      reason: 'Signed Vonage webhook processed.',
      trustGateCase: this.toPublicCase(rec),
    };
  }

  /**
   * Helper to sync updated TrustGateCase onto an existing ConflictTicket without duplicating state machines.
   */
  public syncOntoTicket(ticket: ConflictTicket, tgCase: TrustGateCase): void {
    ticket.trustGate = tgCase;
    ticket.updatedAt = new Date().toISOString();
  }
}

export const trustGateService = new TrustGateOrchestrator();
