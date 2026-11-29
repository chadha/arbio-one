import { Router } from 'express';
import type { AlignmentDecision, SourceDocumentKind } from '../../shared/ontologyTypes.ts';
import { runGoldenOntologyEvaluationSuite } from './goldenEval.ts';
import { ontologyFactory, PipelineContractError } from './pipelineOrchestrator.ts';

export const ontologyRouter = Router();

const VALID_DOC_KINDS: SourceDocumentKind[] = [
  'sop',
  'policy',
  'operational_guide',
  'incident_postmortem',
  'schema_spec',
];

const VALID_ALIGNMENT_ACTIONS: AlignmentDecision[] = [
  'REUSE',
  'EXTEND',
  'CREATE',
  'DEFER_AMBIGUOUS',
];

ontologyRouter.get('/state', (_req, res) => {
  res.json(ontologyFactory.getStatePayload());
});

ontologyRouter.post('/sources', (req, res) => {
  try {
    const body = req.body as {
      title?: string;
      documentKind?: SourceDocumentKind;
      authority?: string;
      domainModuleHint?: string;
      uploadedBy?: string;
      rawContent?: string;
    };

    const rawContent = typeof body.rawContent === 'string' ? body.rawContent.slice(0, 40000) : '';
    const title = typeof body.title === 'string' ? body.title.slice(0, 200) : '';
    const authority = typeof body.authority === 'string' ? body.authority.slice(0, 200) : '';
    const documentKind: SourceDocumentKind =
      body.documentKind && VALID_DOC_KINDS.includes(body.documentKind)
        ? body.documentKind
        : 'sop';

    const run = ontologyFactory.ingestSourceAndRunPipeline({
      title,
      documentKind,
      authority,
      domainModuleHint: typeof body.domainModuleHint === 'string' ? body.domainModuleHint.slice(0, 80) : 'Asset',
      uploadedBy: typeof body.uploadedBy === 'string' ? body.uploadedBy.slice(0, 120) : 'Ontology Steward',
      rawContent,
    });

    res.status(201).json({
      run,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to ingest knowledge source.';
    res.status(400).json({ error: 'INGESTION_ERROR', message: msg });
  }
});

ontologyRouter.post('/runs/:runId/alignment', (req, res) => {
  try {
    const body = req.body as {
      candidateId?: string;
      selectedAction?: AlignmentDecision;
      humanDisambiguationNote?: string;
      disambiguatedLabel?: string;
      disambiguatedParentUri?: string;
    };

    if (!body.candidateId || !body.selectedAction || !VALID_ALIGNMENT_ACTIONS.includes(body.selectedAction)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'candidateId and a valid selectedAction (REUSE, EXTEND, CREATE, DEFER_AMBIGUOUS) are required.',
      });
      return;
    }

    const run = ontologyFactory.updateAlignmentDecision({
      runId: req.params.runId,
      candidateId: body.candidateId,
      selectedAction: body.selectedAction,
      humanDisambiguationNote: typeof body.humanDisambiguationNote === 'string' ? body.humanDisambiguationNote.slice(0, 500) : undefined,
      disambiguatedLabel: typeof body.disambiguatedLabel === 'string' ? body.disambiguatedLabel.slice(0, 120) : undefined,
      disambiguatedParentUri: typeof body.disambiguatedParentUri === 'string' ? body.disambiguatedParentUri.slice(0, 120) : undefined,
    });

    res.json({
      run,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to update alignment proposal.';
    res.status(400).json({ error: 'ALIGNMENT_ERROR', message: msg });
  }
});

ontologyRouter.post('/runs/:runId/approve', (req, res) => {
  try {
    const body = req.body as {
      stewardName?: string;
      authorityName?: string;
      rationale?: string;
    };

    const run = ontologyFactory.approveAndPublishRun({
      runId: req.params.runId,
      stewardName: typeof body.stewardName === 'string' ? body.stewardName.slice(0, 120) : '',
      authorityName: typeof body.authorityName === 'string' ? body.authorityName.slice(0, 120) : '',
      rationale: typeof body.rationale === 'string' ? body.rationale.slice(0, 1000) : '',
    });

    res.json({
      run,
      publishedVersion: run.publishedVersion,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    if (err instanceof PipelineContractError) {
      res.status(409).json({ error: err.code, stageId: err.stageId, message: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Approval failed.';
    res.status(400).json({ error: 'APPROVAL_ERROR', message: msg });
  }
});

ontologyRouter.post('/runs/:runId/reject', (req, res) => {
  try {
    const body = req.body as {
      stewardName?: string;
      authorityName?: string;
      rationale?: string;
    };

    const run = ontologyFactory.rejectRun({
      runId: req.params.runId,
      stewardName: typeof body.stewardName === 'string' ? body.stewardName.slice(0, 120) : 'Ontology Steward',
      authorityName: typeof body.authorityName === 'string' ? body.authorityName.slice(0, 120) : 'Governance Authority',
      rationale: typeof body.rationale === 'string' ? body.rationale.slice(0, 1000) : 'Rejected during Gate G9 review.',
    });

    res.json({
      run,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Rejection failed.';
    res.status(400).json({ error: 'REJECTION_ERROR', message: msg });
  }
});

ontologyRouter.get('/versions/:version/artifacts', (req, res) => {
  const snap = ontologyFactory.getVersion(req.params.version);
  if (!snap) {
    res.status(404).json({ error: 'VERSION_NOT_FOUND', message: `Ontology version v${req.params.version} not found.` });
    return;
  }
  res.json({
    version: snap.version,
    artifacts: snap.artifacts,
  });
});

ontologyRouter.get('/diff', (req, res) => {
  try {
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    if (!from || !to) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Query parameters "from" and "to" are required.' });
      return;
    }
    const diff = ontologyFactory.computeDiffBetweenVersions(from, to);
    res.json({ diff });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Diff computation failed.';
    res.status(404).json({ error: 'DIFF_ERROR', message: msg });
  }
});

ontologyRouter.post('/versions/:version/rollback', (req, res) => {
  try {
    const body = req.body as { actorName?: string };
    const active = ontologyFactory.rollbackToVersion(
      req.params.version,
      typeof body.actorName === 'string' && body.actorName.trim() ? body.actorName.trim().slice(0, 120) : 'Governance Authority'
    );
    res.json({
      activeVersion: active.version,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Rollback failed.';
    res.status(404).json({ error: 'ROLLBACK_ERROR', message: msg });
  }
});

ontologyRouter.post('/runtime/agent-query', (req, res) => {
  try {
    const body = req.body as { agentId?: string; question?: string };
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
    if (!question) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A non-empty operational query is required.' });
      return;
    }
    const queryResult = ontologyFactory.runOperationalAgentQuery({
      agentId: typeof body.agentId === 'string' ? body.agentId : 'agent-guest-access',
      question,
    });
    res.json({
      queryResult,
      state: ontologyFactory.getStatePayload(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Runtime agent query failed.';
    res.status(400).json({ error: 'RUNTIME_QUERY_ERROR', message: msg });
  }
});

ontologyRouter.post('/evaluate', (_req, res) => {
  const report = runGoldenOntologyEvaluationSuite(ontologyFactory.getActiveSnapshot());
  ontologyFactory.setLatestGoldenEval(report);
  res.json({
    report,
    state: ontologyFactory.getStatePayload(),
  });
});

ontologyRouter.post('/reset', (_req, res) => {
  ontologyFactory.resetToInitialState();
  res.json({
    reset: true,
    state: ontologyFactory.getStatePayload(),
  });
});
