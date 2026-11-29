import { Router } from 'express';
import { liveDemoStore } from './liveDemoStore.ts';
import { runLiveEvalSuite } from './liveEvalSuite.ts';
import { decideLiveApprovalAction, processGuestMessage } from './ontologyPipeline.ts';
import { sanitizeMediaUrl } from './twilioService.ts';

export const liveDemoRouter = Router();

// GET /api/v1/live-demo/state
liveDemoRouter.get('/state', (_req, res) => {
  res.json(liveDemoStore.getSnapshot());
});

// GET /api/v1/live-demo/stream (Server-Sent Events for live Operations Ontology Trace)
liveDemoRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: init\ndata: ${JSON.stringify(liveDemoStore.getSnapshot())}\n\n`);

  const unsubscribe = liveDemoStore.subscribe(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
      unsubscribe();
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

// POST /api/v1/live-demo/messages (In-App Guest Phone Simulator -> exact same pipeline as WhatsApp)
liveDemoRouter.post('/messages', async (req, res) => {
  try {
    const body = req.body as {
      guestId?: string;
      senderPhone?: string;
      text?: string;
      mediaUrl?: string;
      skipExternalCalls?: boolean;
    };

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 1800) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'A guest message between 1 and 1800 characters is required.',
      });
      return;
    }

    const trace = await processGuestMessage({
      channel: 'simulator',
      guestId: typeof body.guestId === 'string' ? body.guestId : undefined,
      senderPhone: typeof body.senderPhone === 'string' ? body.senderPhone : undefined,
      body: text,
      mediaUrl: sanitizeMediaUrl(body.mediaUrl),
      skipExternalCalls: Boolean(body.skipExternalCalls),
    });

    res.status(201).json({
      trace,
      snapshot: liveDemoStore.getSnapshot(),
    });
  } catch (err) {
    res.status(500).json({
      error: 'PIPELINE_ERROR',
      message: err instanceof Error ? err.message : 'Unable to process guest message.',
    });
  }
});

// POST /api/v1/live-demo/approvals/:actionId/decide
liveDemoRouter.post('/approvals/:actionId/decide', async (req, res) => {
  try {
    const { decision, actorName } = req.body as {
      decision?: 'approve' | 'reject';
      actorName?: string;
    };

    if (decision !== 'approve' && decision !== 'reject') {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'decision must be "approve" or "reject".',
      });
      return;
    }

    const result = await decideLiveApprovalAction({
      actionId: req.params.actionId,
      decision,
      actorName,
    });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Approval action failed.';
    res.status(msg.includes('not found') ? 404 : 400).json({
      error: 'APPROVAL_ERROR',
      message: msg,
    });
  }
});

// POST /api/v1/live-demo/eval/run (Run the 15-case Live Evaluation Lab Suite)
liveDemoRouter.post('/eval/run', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { useGemini?: boolean };
    // Default fast/deterministic unless caller explicitly requests live Gemini on all 15 cases
    const report = await runLiveEvalSuite({
      skipExternalCalls: body.useGemini !== true,
    });
    res.json(report);
  } catch (err) {
    res.status(500).json({
      error: 'EVAL_ERROR',
      message: err instanceof Error ? err.message : 'Live test suite failed.',
    });
  }
});

// POST /api/v1/live-demo/reset (1-click Reset Demo Data)
liveDemoRouter.post('/reset', (_req, res) => {
  const snapshot = liveDemoStore.resetToSeed();
  res.json({ reset: true, snapshot });
});
