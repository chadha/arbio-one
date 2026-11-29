import { Router } from 'express';
import type { TrustGateActionType, VerificationChannel } from '../../shared/trustgateTypes.js';
import {
  attachAuthContext,
  requireRoles,
} from '../middleware/rbacAndIdempotency.js';
import { conflictStore } from '../conflict/conflictStore.js';
import { conflictRealtimeHub } from '../conflict/realtimeHub.js';
import { UnauthorizedOperationalActionError } from './operationalActionHandler.js';
import { trustGateService } from './trustgateService.js';

export const trustGateRouter = Router();
trustGateRouter.use(attachAuthContext);

function syncTicketAndBroadcast(incidentId: string, tgCase: ReturnType<typeof trustGateService.getCase>) {
  if (!tgCase) return;
  const ticket = conflictStore.getTicket(tgCase.ticketId ?? incidentId);
  if (!ticket) return;

  trustGateService.syncOntoTicket(ticket, tgCase);

  // Reflect TrustGate execution outcome in the conversational thread & ticket state cleanly
  if (
    tgCase.resolution.status === 'executed' &&
    ticket.state !== 'Resolved' &&
    ticket.state !== 'Closed'
  ) {
    try {
      if (ticket.state === 'Investigating') {
        conflictStore.transitionTicketState({
          ticket,
          toState: 'RecommendationReady',
          agent: 'TrustGatePolicyEngine',
          stage: 'Identity Verified & Access Policy Authorized',
          actor: 'AuthorizationPolicyEngine',
          summary: tgCase.policyEvaluation?.reason ?? 'Authorized by TrustGate policy.',
        });
        conflictStore.transitionTicketState({
          ticket,
          toState: 'AwaitingApproval',
          agent: 'TrustGatePolicyEngine',
          stage: 'Automated Policy Gate Passed',
          actor: 'TrustGate',
          summary: 'Verified against POL-TRUST-01.',
        });
        conflictStore.transitionTicketState({
          ticket,
          toState: 'Approved',
          agent: 'TrustGatePolicyEngine',
          stage: 'Access Release Authorized',
          actor: tgCase.humanApproval?.decidedBy ?? 'POL-TRUST-01',
          summary: 'Authorized for immediate operational execution.',
        });
      } else if (ticket.state === 'AwaitingApproval') {
        conflictStore.transitionTicketState({
          ticket,
          toState: 'Approved',
          agent: 'TrustGateApproval',
          stage: 'Operations Manager Approved TrustGate Action',
          actor: tgCase.humanApproval?.decidedBy ?? 'Operations Manager',
          summary: tgCase.humanApproval?.reason ?? 'Approved by Operations Manager.',
        });
      }

      if (ticket.state === 'Approved') {
        conflictStore.transitionTicketState({
          ticket,
          toState: 'Executing',
          agent: 'OperationalActionHandler',
          stage: 'Executing Authorized Access Resolution',
          actor: tgCase.resolution.executedBy ?? 'OperationalActionHandler',
          summary: tgCase.resolution.accessGrantSummary ?? 'Executing access resolution.',
          guard: { hasManagerApproval: true },
        });
        conflictStore.transitionTicketState({
          ticket,
          toState: 'Resolved',
          agent: 'OperationalActionHandler',
          stage: 'Guest Access Restored',
          actor: tgCase.resolution.executedBy ?? 'OperationalActionHandler',
          summary: `${tgCase.resolution.referenceCode ?? 'ACC'}: ${tgCase.resolution.accessGrantSummary ?? 'Access restored.'}`,
          guard: { allRequiredActionsExecuted: true },
        });
      }
    } catch {
      // Keep ticket resilient if already transitioned
    }

    ticket.messages.push({
      id: `cmsg-${Date.now()}-tgexec`,
      sender: 'agent',
      senderName: 'Arbio TrustGate',
      text: `Identity verified & authorized (${tgCase.resolution.referenceCode}). ${tgCase.resolution.accessGrantSummary}`,
      channel: 'chat',
      timestamp: new Date().toISOString(),
    });
  } else if (
    tgCase.policyEvaluation?.outcome === 'denied' &&
    ticket.state !== 'Rejected' &&
    ticket.state !== 'Closed'
  ) {
    ticket.messages.push({
      id: `cmsg-${Date.now()}-tgdeny`,
      sender: 'agent',
      senderName: 'Arbio TrustGate',
      text: `Authorization Denied: ${tgCase.policyEvaluation.reason} No apartment access credentials were released.`,
      channel: 'chat',
      timestamp: new Date().toISOString(),
    });
  } else if (tgCase.policyEvaluation?.outcome === 'awaiting_approval' && !tgCase.humanApproval) {
    ticket.messages.push({
      id: `cmsg-${Date.now()}-tgwait`,
      sender: 'agent',
      senderName: 'Arbio TrustGate',
      text: `Identity verified, but this sensitive action requires explicit Operations Manager approval before execution (${tgCase.policyEvaluation.policyCodes.join(', ')}). Your case is prioritized in the Operations Cockpit.`,
      channel: 'chat',
      timestamp: new Date().toISOString(),
    });
  }

  conflictStore.persist();
  conflictRealtimeHub.broadcast({
    type: 'ticket:updated',
    ticketId: ticket.id,
    ticket,
    analytics: conflictStore.getAnalytics(),
    timestamp: new Date().toISOString(),
  });
}

// 1. Provider status (Vonage Verify API v2 Live vs Sandbox Mock)
trustGateRouter.get('/status', (_req, res) => {
  res.json(trustGateService.getProviderStatus());
});

// 2. List & inspect TrustGate cases
trustGateRouter.get('/cases', (_req, res) => {
  res.json({
    provider: trustGateService.getProviderStatus(),
    items: trustGateService.listCases(),
  });
});

trustGateRouter.get('/cases/:incidentId', (req, res) => {
  const tgCase = trustGateService.getCase(req.params.incidentId);
  if (!tgCase) {
    res.status(404).json({ error: 'TRUSTGATE_CASE_NOT_FOUND', message: 'TrustGate case not found.' });
    return;
  }
  res.json({ trustGateCase: tgCase });
});

// 3. Open standalone or ticket-bound TrustGate case
trustGateRouter.post('/cases', (req, res) => {
  try {
    const body = req.body as {
      incidentId?: string;
      ticketId?: string;
      guestId?: string;
      bookingId?: string;
      apartmentId?: string;
      guestMessage?: string;
      explicitActionType?: TrustGateActionType;
      sessionId?: string;
    };

    const guestMessage = (body.guestMessage ?? '').trim();
    if (!guestMessage) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'guestMessage is required.' });
      return;
    }

    const guest =
      conflictStore.dataset.customers.find((c) => c.id === body.guestId) ??
      conflictStore.dataset.customers.find((c) => c.type === 'guest');
    if (!guest) {
      res.status(404).json({ error: 'GUEST_NOT_FOUND', message: 'Guest profile not found.' });
      return;
    }

    const booking =
      (body.bookingId
        ? conflictStore.dataset.bookings.find((b) => b.id === body.bookingId)
        : undefined) ??
      conflictStore.dataset.bookings.find((b) =>
        b.guestName.toLowerCase().includes(guest.name.toLowerCase())
      );

    const apartment =
      (body.apartmentId
        ? conflictStore.dataset.apartments.find((a) => a.id === body.apartmentId)
        : undefined) ??
      (booking
        ? conflictStore.dataset.apartments.find((a) => a.id === booking.apartmentId)
        : undefined) ??
      conflictStore.dataset.apartments[0];

    const tgCase = trustGateService.openCase({
      incidentId: body.incidentId,
      ticketId: body.ticketId,
      guestMessage,
      explicitActionType: body.explicitActionType,
      guest,
      booking,
      apartment,
      sessionId: body.sessionId,
    });

    res.status(201).json({ trustGateCase: tgCase });
  } catch (err) {
    res.status(400).json({
      error: 'TRUSTGATE_CASE_ERROR',
      message: err instanceof Error ? err.message : 'Could not open TrustGate case.',
    });
  }
});

// 4. Initiate Vonage Verify v2 OTP challenge
trustGateRouter.post('/verifications', async (req, res) => {
  try {
    const body = req.body as {
      incidentId?: string;
      primaryChannel?: VerificationChannel;
      fallbackChannel?: VerificationChannel;
      simulateServiceUnavailable?: boolean;
    };

    const incidentId = (body.incidentId ?? '').trim();
    if (!incidentId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'incidentId is required.' });
      return;
    }

    const result = await trustGateService.initiateVerification({
      incidentId,
      primaryChannel: body.primaryChannel,
      fallbackChannel: body.fallbackChannel,
      overrides: body.simulateServiceUnavailable ? { forceServiceUnavailable: true } : undefined,
    });

    syncTicketAndBroadcast(incidentId, result.trustGateCase);

    const status = result.serviceUnavailable ? 503 : result.duplicateReused ? 200 : 201;
    res.status(status).json({
      trustGateCase: result.trustGateCase,
      duplicateReused: result.duplicateReused,
      serviceUnavailable: result.serviceUnavailable,
      errorMessage: result.errorMessage,
      // Explicitly named sandbox-only demo hint (never set in live Vonage mode, never logged)
      sandboxTestOtpHint: result.sandboxTestOtpHint,
    });
  } catch (err) {
    res.status(400).json({
      error: 'VERIFICATION_INIT_FAILED',
      message: err instanceof Error ? err.message : 'Failed to initiate verification.',
    });
  }
});

// 4b. Trigger Voice fallback delivery on an active challenge
trustGateRouter.post('/verifications/:challengeId/fallback-voice', (req, res) => {
  try {
    const tgCase = trustGateService.triggerVoiceFallback(req.params.challengeId);
    syncTicketAndBroadcast(tgCase.incidentId, tgCase);
    res.json({ trustGateCase: tgCase });
  } catch (err) {
    res.status(400).json({
      error: 'VOICE_FALLBACK_FAILED',
      message: err instanceof Error ? err.message : 'Unable to activate voice fallback.',
    });
  }
});

// 5. Verify OTP & run deterministic Policy Engine
trustGateRouter.post('/verifications/:challengeId/check', async (req, res) => {
  try {
    const body = req.body as {
      code?: string;
      guestId?: string;
      bookingId?: string;
      incidentId?: string;
      sessionId?: string;
      autoExecuteIfAuthorized?: boolean;
    };

    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!code) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'OTP code is required.' });
      return;
    }

    const result = await trustGateService.verifyOtpAndEvaluate({
      challengeId: req.params.challengeId,
      code,
      guestId: body.guestId,
      bookingId: body.bookingId,
      incidentId: body.incidentId,
      sessionId: body.sessionId,
      autoExecuteIfAuthorized: body.autoExecuteIfAuthorized,
    });

    if (result.trustGateCase) {
      syncTicketAndBroadcast(result.trustGateCase.incidentId, result.trustGateCase);
    }

    res.status(result.httpStatus).json({
      verified: result.verified,
      message: result.publicMessage,
      trustGateCase: result.trustGateCase,
    });
  } catch (err) {
    res.status(400).json({
      error: 'VERIFICATION_CHECK_ERROR',
      message: err instanceof Error ? err.message : 'Verification check failed.',
    });
  }
});

// 6. Human Operations Manager approval/denial for sensitive operations
trustGateRouter.post(
  '/cases/:incidentId/approve',
  requireRoles('ops_agent', 'admin'),
  (req, res) => {
    try {
      const body = req.body as {
        decision?: 'approved' | 'denied';
        reason?: string;
        approverName?: string;
      };
      const decision = body.decision === 'denied' ? 'denied' : 'approved';
      const decidedBy =
        body.approverName?.trim() || req.authContext?.actorName || 'Operations Manager';
      const decidedByRole = req.authContext?.role === 'admin' ? 'admin' : 'ops_agent';

      const tgCase = trustGateService.recordHumanApproval({
        incidentId: req.params.incidentId,
        decision,
        decidedBy,
        decidedByRole,
        reason:
          body.reason?.trim() ||
          (decision === 'approved'
            ? 'Operations Manager verified guest identity and authorized sensitive intervention.'
            : 'Operations Manager denied sensitive intervention pending on-site inspection.'),
      });

      syncTicketAndBroadcast(tgCase.incidentId, tgCase);
      res.json({ trustGateCase: tgCase });
    } catch (err) {
      res.status(400).json({
        error: 'HUMAN_APPROVAL_ERROR',
        message: err instanceof Error ? err.message : 'Unable to record approval.',
      });
    }
  }
);

// 7. Execute authorized operational action (hard-blocked without policy authorization or manager approval)
trustGateRouter.post('/cases/:incidentId/execute', (req, res) => {
  try {
    const actor = req.authContext?.actorName || 'Arbio Operational Action Handler';
    const tgCase = trustGateService.executeOperationalResolution({
      incidentId: req.params.incidentId,
      executedBy: actor,
    });

    syncTicketAndBroadcast(tgCase.incidentId, tgCase);
    res.json({ trustGateCase: tgCase });
  } catch (err) {
    if (err instanceof UnauthorizedOperationalActionError) {
      res.status(403).json({
        error: 'UNAUTHORIZED_OPERATIONAL_ACTION',
        message: err.message,
      });
      return;
    }
    res.status(400).json({
      error: 'EXECUTION_ERROR',
      message: err instanceof Error ? err.message : 'Operational execution failed.',
    });
  }
});

// 8. Vonage Verify v2 signed status webhook
trustGateRouter.post('/webhooks/vonage', (req, res) => {
  const rawBody =
    typeof (req as { rawBody?: string }).rawBody === 'string'
      ? (req as { rawBody?: string }).rawBody!
      : JSON.stringify(req.body ?? {});

  const result = trustGateService.handleVonageWebhook({
    rawBody,
    payload: (req.body ?? {}) as { request_id?: string; status?: string; channel?: string },
    signatureHeader:
      req.header('x-vonage-signature') || req.header('x-hub-signature-256') || undefined,
    authorizationHeader: req.header('authorization') || undefined,
  });

  if (result.trustGateCase) {
    syncTicketAndBroadcast(result.trustGateCase.incidentId, result.trustGateCase);
  }

  res.status(result.httpStatus).json({
    accepted: result.accepted,
    reason: result.reason,
  });
});
