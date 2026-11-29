import { Router } from 'express';
import type { DelightSeason } from '../../shared/delightTypes.ts';
import { attachAuthContext } from '../middleware/rbacAndIdempotency.ts';
import { productDelightService } from './delightService.ts';

export const delightRouter = Router();
delightRouter.use(attachAuthContext);

const VALID_SEASONS: DelightSeason[] = ['winter', 'spring', 'summer', 'autumn'];

delightRouter.get('/overview', (_req, res) => {
  res.json(productDelightService.getOverview());
});

delightRouter.post('/season', (req, res) => {
  const season = (req.body as { season?: string })?.season as DelightSeason | undefined;
  if (!season || !VALID_SEASONS.includes(season)) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'season must be one of winter, spring, summer, autumn.',
    });
    return;
  }
  productDelightService.setSeason(season);
  res.json(productDelightService.getOverview());
});

delightRouter.post('/arrival/:cardId/smart-lock-attempt', (req, res) => {
  try {
    const card = productDelightService.recordSmartLockFailedAttempt(req.params.cardId);
    res.json({ card, metrics: productDelightService.getMetrics() });
  } catch (err) {
    res.status(404).json({
      error: 'ARRIVAL_CARD_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Arrival card not found.',
    });
  }
});

delightRouter.post('/arrival/:cardId/cant-find-door', (req, res) => {
  try {
    const card = productDelightService.triggerCantFindDoorFallback(req.params.cardId);
    res.json({ card, metrics: productDelightService.getMetrics() });
  } catch (err) {
    res.status(404).json({
      error: 'ARRIVAL_CARD_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Arrival card not found.',
    });
  }
});

delightRouter.post('/arrival/:cardId/resolve-fallback', (req, res) => {
  try {
    const card = productDelightService.resolveHumanFallback(req.params.cardId);
    res.json({ card, metrics: productDelightService.getMetrics() });
  } catch (err) {
    res.status(404).json({
      error: 'ARRIVAL_CARD_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Arrival card not found.',
    });
  }
});

delightRouter.post('/arrival/:cardId/pulse', (req, res) => {
  try {
    const rating = (req.body as { rating?: string })?.rating;
    if (rating !== 'effortless' && rating !== 'okay' && rating !== 'stressful') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'rating must be effortless, okay, or stressful.',
      });
      return;
    }
    const card = productDelightService.recordCheckInPulse(req.params.cardId, rating);
    res.json({ card, metrics: productDelightService.getMetrics() });
  } catch (err) {
    res.status(404).json({
      error: 'ARRIVAL_CARD_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Arrival card not found.',
    });
  }
});

delightRouter.post('/recovery/evaluate', (req, res) => {
  try {
    const body = req.body as {
      guestMessage?: string;
      bookingId?: string;
      guestName?: string;
      apartmentName?: string;
      bookingValueEur?: number;
      requestedAmountEur?: number;
      hasActiveUnresolvedComplaint?: boolean;
    };

    const guestMessage = typeof body.guestMessage === 'string' ? body.guestMessage.trim() : '';
    if (!guestMessage || guestMessage.length > 1500) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'guestMessage (1-1500 characters) is required.',
      });
      return;
    }

    const recoveryCase = productDelightService.evaluateMicroRecovery({
      guestMessage,
      bookingId: body.bookingId,
      guestName: body.guestName,
      apartmentName: body.apartmentName,
      bookingValueEur: body.bookingValueEur,
      requestedAmountEur: body.requestedAmountEur,
      hasActiveUnresolvedComplaint: Boolean(body.hasActiveUnresolvedComplaint),
    });

    res.status(201).json({
      recoveryCase,
      metrics: productDelightService.getMetrics(),
    });
  } catch (err) {
    res.status(400).json({
      error: 'RECOVERY_EVALUATION_ERROR',
      message: err instanceof Error ? err.message : 'Unable to evaluate micro-recovery.',
    });
  }
});

delightRouter.post('/recovery/:offerId/redeem', (req, res) => {
  try {
    const recoveryCase = productDelightService.redeemVoucher(req.params.offerId);
    res.json({
      recoveryCase,
      metrics: productDelightService.getMetrics(),
    });
  } catch (err) {
    res.status(404).json({
      error: 'VOUCHER_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Voucher not found.',
    });
  }
});

delightRouter.post('/owner/:digestId/hats', (req, res) => {
  try {
    const score = Number((req.body as { score?: number })?.score);
    if (!Number.isFinite(score) || score < 1 || score > 5) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'score must be a number between 1 and 5.',
      });
      return;
    }
    const digest = productDelightService.recordOwnerTrustPulse(req.params.digestId, score);
    res.json({
      digest,
      metrics: productDelightService.getMetrics(),
    });
  } catch (err) {
    res.status(404).json({
      error: 'DIGEST_NOT_FOUND',
      message: err instanceof Error ? err.message : 'Owner digest not found.',
    });
  }
});

delightRouter.post('/reset', (_req, res) => {
  productDelightService.reset();
  res.json(productDelightService.getOverview());
});
