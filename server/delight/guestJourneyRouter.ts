import { Router } from 'express';
import type { GuestActionKind, JourneyStageId, KanoExpectationType, LinkedStayIncident } from '../../shared/guestJourneyTypes.ts';
import { guestJourneyService } from './guestJourneyService.ts';

export const guestJourneyRouter = Router();

guestJourneyRouter.get('/overview', (_req, res) => {
  res.json(guestJourneyService.getOverview());
});

guestJourneyRouter.get('/stays/:stayId', (req, res) => {
  const stay = guestJourneyService.getStay(req.params.stayId);
  if (!stay) {
    res.status(404).json({ error: 'STAY_NOT_FOUND', message: `Stay "${req.params.stayId}" not found.` });
    return;
  }
  res.json({ stay });
});

guestJourneyRouter.patch('/stays/:stayId/consent', (req, res) => {
  try {
    const body = req.body as {
      personalizationConsent?: boolean;
      messagingConsent?: boolean;
      updatedBy?: string;
    };
    const stay = guestJourneyService.updateConsent(req.params.stayId, body);
    res.json({ stay, overview: guestJourneyService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'CONSENT_UPDATE_FAILED',
      message: err instanceof Error ? err.message : 'Unable to update GDPR consent.',
    });
  }
});

guestJourneyRouter.post('/stays/:stayId/incidents/open', (req, res) => {
  try {
    const body = req.body as {
      incidentId?: string;
      title?: string;
      category?: LinkedStayIncident['category'];
      severity?: LinkedStayIncident['severity'];
      nightNumber?: number;
      triageSummary?: string;
      basicExpectationImpacted?: string;
    };
    const stay = guestJourneyService.openStayIncident(req.params.stayId, body);
    res.status(201).json({ stay, overview: guestJourneyService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'OPEN_INCIDENT_FAILED',
      message: err instanceof Error ? err.message : 'Unable to open stay incident.',
    });
  }
});

guestJourneyRouter.post('/stays/:stayId/incidents/resolve', (req, res) => {
  try {
    const body = req.body as {
      resolutionMinutes?: number;
      evidenceSummary?: string;
      technicianName?: string;
    };
    const result = guestJourneyService.resolveStayIncident(req.params.stayId, body);
    res.json({ ...result, overview: guestJourneyService.getOverview() });
  } catch (err) {
    res.status(400).json({
      error: 'RESOLVE_INCIDENT_FAILED',
      message: err instanceof Error ? err.message : 'Unable to resolve stay incident.',
    });
  }
});

guestJourneyRouter.post('/stays/:stayId/actions/queue', (req, res) => {
  try {
    const body = req.body as {
      stageId?: JourneyStageId;
      kind?: GuestActionKind;
      kanoType?: KanoExpectationType;
      title?: string;
      costEur?: number;
    };
    if (!body.kind) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: '"kind" is required.' });
      return;
    }
    const result = guestJourneyService.queueGovernedAction({
      stayId: req.params.stayId,
      stageId: body.stageId,
      kind: body.kind,
      kanoType: body.kanoType,
      title: body.title,
      costEur: body.costEur,
    });
    res.status(201).json({ ...result, overview: guestJourneyService.getOverview() });
  } catch (err) {
    res.status(409).json({
      error: 'GUARDRAIL_BLOCKED',
      message: err instanceof Error ? err.message : 'Action blocked by Guest Delight guardrails.',
    });
  }
});

guestJourneyRouter.post('/approvals/:actionId/decide', (req, res) => {
  try {
    const body = req.body as {
      decision?: 'approve' | 'reject';
      decidedBy?: string;
      note?: string;
    };
    if (body.decision !== 'approve' && body.decision !== 'reject') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: '"decision" must be "approve" or "reject".',
      });
      return;
    }
    const result = guestJourneyService.decideAction(req.params.actionId, body.decision, {
      decidedBy: body.decidedBy,
      note: body.note,
    });
    res.json({ ...result, overview: guestJourneyService.getOverview() });
  } catch (err) {
    res.status(409).json({
      error: 'APPROVAL_DECISION_FAILED',
      message: err instanceof Error ? err.message : 'Unable to process approval decision.',
    });
  }
});

guestJourneyRouter.post('/demo/lena/reset', (req, res) => {
  const stage = req.body?.stage === 'booking' ? 'booking' : 'pre_incident';
  const stay = guestJourneyService.resetLenaToStage(stage);
  res.json({ stay, overview: guestJourneyService.getOverview() });
});

guestJourneyRouter.post('/demo/reset-all', (_req, res) => {
  guestJourneyService.resetToSeed();
  res.json({ overview: guestJourneyService.getOverview() });
});
