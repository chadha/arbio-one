import { Router } from 'express';
import type { InboxChannel } from '../../shared/inboxTypes.js';
import { FixDelightEarnViolationError } from './fixDelightEarnPolicy.js';
import { unifiedInboxService } from './unifiedInboxService.js';

export const unifiedInboxRouter = Router();

unifiedInboxRouter.get('/overview', (_req, res) => {
  res.json(unifiedInboxService.getOverview());
});

unifiedInboxRouter.post('/messages', (req, res) => {
  try {
    const body = req.body as {
      stayId?: string;
      channel?: InboxChannel;
      text?: string;
    };
    if (!body.stayId || !body.text?.trim()) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'stayId and text are required.' });
      return;
    }
    const channel: InboxChannel =
      body.channel && ['whatsapp', 'sms', 'voice', 'email'].includes(body.channel)
        ? body.channel
        : 'whatsapp';

    const result = unifiedInboxService.ingestGuestMessage({
      stayId: body.stayId,
      channel,
      text: body.text,
    });
    res.status(201).json({ ...result, overview: unifiedInboxService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'INGEST_MESSAGE_FAILED',
      message: err instanceof Error ? err.message : 'Unable to process message.',
    });
  }
});

unifiedInboxRouter.post('/reply-cards/:replyCardId/decide', (req, res) => {
  try {
    const body = req.body as {
      decision?: 'approve' | 'reject';
      approvedBy?: string;
      autoGuestAccept?: boolean;
    };
    if (body.decision !== 'approve' && body.decision !== 'reject') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: '"decision" must be "approve" or "reject".',
      });
      return;
    }
    const result = unifiedInboxService.decideReplyCard(req.params.replyCardId, body.decision, {
      approvedBy: body.approvedBy,
      autoGuestAccept: body.autoGuestAccept,
    });
    res.json({ ...result, overview: unifiedInboxService.getOverview() });
  } catch (err) {
    if (err instanceof FixDelightEarnViolationError) {
      res.status(409).json({
        error: err.code,
        activePhase: err.activePhase,
        openBasicIssues: err.openBasicIssues,
        message: err.message,
      });
      return;
    }
    res.status(409).json({
      error: 'REPLY_CARD_DECISION_FAILED',
      message: err instanceof Error ? err.message : 'Unable to process decision.',
    });
  }
});

unifiedInboxRouter.post('/stays/:stayId/offers/:offerId/outcome', (req, res) => {
  try {
    const outcome = req.body?.outcome;
    if (outcome !== 'accepted' && outcome !== 'declined') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: '"outcome" must be "accepted" or "declined".',
      });
      return;
    }
    const stay = unifiedInboxService.recordGuestOfferOutcome(
      req.params.stayId,
      req.params.offerId,
      outcome
    );
    res.json({ stay, overview: unifiedInboxService.getOverview() });
  } catch (err) {
    if (err instanceof FixDelightEarnViolationError) {
      res.status(409).json({
        error: err.code,
        activePhase: err.activePhase,
        openBasicIssues: err.openBasicIssues,
        message: err.message,
      });
      return;
    }
    res.status(400).json({
      error: 'OFFER_OUTCOME_FAILED',
      message: err instanceof Error ? err.message : 'Unable to record offer outcome.',
    });
  }
});

unifiedInboxRouter.post('/stays/:stayId/problem/resolve', (req, res) => {
  try {
    const body = req.body as {
      resolutionMinutes?: number;
      recoveryCostEur?: number;
      protectedEur?: number;
    };
    const result = unifiedInboxService.resolveStayProblem(req.params.stayId, body);
    res.json({ ...result, overview: unifiedInboxService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'PROBLEM_RESOLVE_FAILED',
      message: err instanceof Error ? err.message : 'Unable to resolve problem.',
    });
  }
});

unifiedInboxRouter.post('/demo/sophia/beat', (req, res) => {
  try {
    const beat = req.body?.beat;
    if (
      beat !== 'reset' &&
      beat !== 'beat1_early_checkin' &&
      beat !== 'beat2_heating_recovery' &&
      beat !== 'beat3_checkout_rebook'
    ) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid Sophia demo beat.' });
      return;
    }
    const stay = unifiedInboxService.runSophiaDemoBeat(beat);
    res.json({ stay, overview: unifiedInboxService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'DEMO_BEAT_FAILED',
      message: err instanceof Error ? err.message : 'Unable to execute demo beat.',
    });
  }
});

unifiedInboxRouter.post('/demo/reset', (_req, res) => {
  unifiedInboxService.resetToSeed();
  res.json({ overview: unifiedInboxService.getOverview() });
});
