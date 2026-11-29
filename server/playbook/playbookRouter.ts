import { Router } from 'express';
import type {
  ArbioOnePlaybookPayload,
  ScenarioSimulationResult,
} from '../../shared/playbookTypes.js';
import { memoryService } from '../../services/MemoryService.js';
import {
  ARBIO_ONE_OPERATING_PRINCIPLE,
  ARBIO_ONE_PROMISE,
  ARBIO_ONE_SCENARIOS,
  AUTONOMY_LEVEL_SPECS,
  computeArbioOneScorecard,
  simulatePlaybookScenario,
} from './arbioOnePlaybook.js';

export const playbookRouter = Router();

const simulationResults: Record<string, ScenarioSimulationResult> = {};
let lastSimulationRunAt: string | null = null;

function buildPayload(): ArbioOnePlaybookPayload {
  return {
    promise: ARBIO_ONE_PROMISE,
    operatingPrinciple: ARBIO_ONE_OPERATING_PRINCIPLE,
    autonomyLevels: AUTONOMY_LEVEL_SPECS,
    scenarios: ARBIO_ONE_SCENARIOS,
    scorecard: computeArbioOneScorecard(simulationResults, lastSimulationRunAt),
    latestResults: { ...simulationResults },
  };
}

playbookRouter.get('/playbook', (_req, res) => {
  res.json(buildPayload());
});

playbookRouter.post('/simulate', async (req, res) => {
  const body = (req.body ?? {}) as {
    scenarioId?: string;
    runAll?: boolean;
    skipExternalSync?: boolean;
  };

  const targets = body.runAll
    ? ARBIO_ONE_SCENARIOS
    : body.scenarioId
      ? ARBIO_ONE_SCENARIOS.filter((s) => s.id === body.scenarioId || s.code === body.scenarioId)
      : [];

  if (targets.length === 0) {
    res.status(400).json({
      error: 'INVALID_SCENARIO',
      message: 'Provide a valid scenarioId or set runAll: true.',
    });
    return;
  }

  const cogneeConfigured = !body.skipExternalSync && memoryService.isLiveConfigured();
  const executed: ScenarioSimulationResult[] = [];

  for (const scenario of targets) {
    const result = simulatePlaybookScenario(scenario, cogneeConfigured);
    simulationResults[scenario.id] = result;
    executed.push(result);
  }

  lastSimulationRunAt = new Date().toISOString();

  res.json({
    executed,
    ...buildPayload(),
  });
});

playbookRouter.post('/reset', (_req, res) => {
  for (const key of Object.keys(simulationResults)) {
    delete simulationResults[key];
  }
  lastSimulationRunAt = null;
  res.json(buildPayload());
});
