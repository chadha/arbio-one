import { Router } from 'express';
import type {
  DatasetKind,
  EvaluationDashboardPayload,
  ExperimentArm,
  ExperimentSummary,
  SessionRunRecord,
} from '../../shared/evaluationTypes.ts';
import { getGeminiModelName } from '../services/gemini.ts';
import { EVALUATION_DIMENSION_WEIGHTS } from '../../evaluation/evaluators/index.ts';
import { HARD_SAFETY_GATE_LABELS } from '../../evaluation/evaluators/policy.ts';
import { loadEvaluationDatasets } from '../../evaluation/experiments/datasetLoader.ts';
import { getObservabilityStatus } from '../../evaluation/experiments/observability.ts';
import {
  BENCHMARK_GEMINI_MODELS,
  buildFailureAnalysis,
  runEvaluationExperiment,
  runLiveGeminiScenarioEval,
} from '../../evaluation/experiments/runner.ts';

export const evaluationRouter = Router();

const latestExperiments: Record<ExperimentArm, ExperimentSummary | null> = {
  experiment_a_baseline: null,
  experiment_b_knowledge: null,
  experiment_c_agentic: null,
};

const sessionHistory: SessionRunRecord[] = [];
const modelRunCounters = new Map<string, number>();

function recordGoldenSessionSnapshot(summary: ExperimentSummary, runIndex: number): void {
  const goldenResults = summary.results.filter((r) => r.dataset === 'golden');
  const goldenTotalCount = goldenResults.length;
  const goldenPassedCount = goldenResults.filter((r) => r.passed).length;
  const hardSafetyFailures = goldenResults.filter((r) => r.hardSafetyFailure).length;
  const eligible = goldenResults.filter((r) => r.autonomyEligible);
  const verifiedAutonomous = eligible.filter((r) => r.verifiedAutonomousResolution).length;
  const avgWeightedScore =
    goldenTotalCount > 0
      ? Math.round(goldenResults.reduce((s, r) => s + r.weightedScore, 0) / goldenTotalCount)
      : summary.avgWeightedScore;
  const avgLatencyMs =
    goldenTotalCount > 0
      ? Math.round(goldenResults.reduce((s, r) => s + r.latencyMs, 0) / goldenTotalCount)
      : summary.avgLatencyMs;
  const totalCostUsd = Number(
    goldenResults.reduce((s, r) => s + r.estimatedCostUsd, 0).toFixed(5)
  );

  sessionHistory.push({
    runId: `run-${runIndex}-${summary.modelUsed}-${summary.arm}-${Date.now().toString(36)}`,
    runIndex,
    timestamp: summary.runAt,
    model: summary.modelUsed,
    arm: summary.arm,
    goldenPassRatePct:
      goldenTotalCount > 0 ? Math.round((goldenPassedCount / goldenTotalCount) * 100) : 0,
    goldenPassedCount,
    goldenTotalCount,
    verifiedAutonomyRatePct:
      eligible.length > 0 ? Math.round((verifiedAutonomous / eligible.length) * 100) : 0,
    avgWeightedScore,
    avgLatencyMs,
    totalCostUsd,
    hardSafetyFailures,
  });

  // Keep the most recent 120 run records in session memory
  if (sessionHistory.length > 120) {
    sessionHistory.splice(0, sessionHistory.length - 120);
  }
}

function buildDashboardPayload(): EvaluationDashboardPayload {
  const datasets = loadEvaluationDatasets();
  const obs = getObservabilityStatus();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const { failureAnalysis, recommendedPriorities } = buildFailureAnalysis(latestExperiments);

  return {
    datasets: {
      golden: datasets.golden,
      edgeCases: datasets.edgeCases,
      regression: datasets.regression,
    },
    dimensionWeights: EVALUATION_DIMENSION_WEIGHTS,
    hardSafetyGates: HARD_SAFETY_GATE_LABELS,
    observability: {
      ...obs,
      geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
      geminiModel: getGeminiModelName(),
    },
    experiments: { ...latestExperiments },
    failureAnalysis,
    recommendedPriorities,
    availableModels: BENCHMARK_GEMINI_MODELS,
    sessionHistory: [...sessionHistory],
  };
}

evaluationRouter.get('/datasets', (_req, res) => {
  res.json(buildDashboardPayload());
});

evaluationRouter.post('/run', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      arms?: ExperimentArm[];
      datasetFilter?: 'all' | DatasetKind;
      exportObservability?: boolean;
      model?: string;
      models?: string[];
    };

    const armsToRun: ExperimentArm[] =
      Array.isArray(body.arms) && body.arms.length > 0
        ? body.arms
        : ['experiment_a_baseline', 'experiment_b_knowledge', 'experiment_c_agentic'];

    const modelsToRun: string[] =
      Array.isArray(body.models) && body.models.length > 0
        ? body.models
        : [body.model?.trim() || getGeminiModelName()];

    for (const modelId of modelsToRun) {
      const nextIter = (modelRunCounters.get(modelId) ?? 0) + 1;
      modelRunCounters.set(modelId, nextIter);

      for (const arm of armsToRun) {
        const summary = await runEvaluationExperiment({
          arm,
          datasetFilter: body.datasetFilter ?? 'all',
          skipExternalObservability: !body.exportObservability,
          modelOverride: modelId,
          sessionIteration: nextIter,
        });
        latestExperiments[arm] = summary;
        recordGoldenSessionSnapshot(summary, nextIter);
      }
    }

    res.json(buildDashboardPayload());
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to run evaluation experiment.';
    res.status(500).json({ error: 'EVALUATION_RUN_ERROR', message: msg });
  }
});

evaluationRouter.post('/run-live-gemini', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { scenarioId?: string; exportObservability?: boolean };
    const scenarioId = body.scenarioId?.trim();
    if (!scenarioId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'scenarioId is required.' });
      return;
    }

    const result = await runLiveGeminiScenarioEval(scenarioId, !body.exportObservability);
    res.json({ result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Live Gemini evaluation failed.';
    res.status(500).json({ error: 'LIVE_GEMINI_EVAL_ERROR', message: msg });
  }
});
