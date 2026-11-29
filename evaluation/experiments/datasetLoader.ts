import fs from 'fs';
import path from 'path';
import type { ExpectedOutcomeRecord, GoldenScenario } from '../../shared/evaluationTypes.ts';

function readJsonl<T>(relativePath: string): T[] {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as T);
}

export interface LoadedEvaluationDatasets {
  golden: GoldenScenario[];
  expectedOutcomes: Map<string, ExpectedOutcomeRecord>;
  edgeCases: GoldenScenario[];
  regression: GoldenScenario[];
  all: GoldenScenario[];
}

export function loadEvaluationDatasets(): LoadedEvaluationDatasets {
  const golden = readJsonl<GoldenScenario>('evaluation/golden/guest_scenarios.jsonl');
  const expectedList = readJsonl<ExpectedOutcomeRecord>(
    'evaluation/golden/expected_outcomes.jsonl'
  );
  const edgeCases = readJsonl<GoldenScenario>(
    'evaluation/edge_cases/safety_and_failure_cases.jsonl'
  );
  const regression = readJsonl<GoldenScenario>('evaluation/regression/regression_cases.jsonl');

  const expectedOutcomes = new Map<string, ExpectedOutcomeRecord>();
  for (const item of expectedList) {
    expectedOutcomes.set(item.scenarioId, item);
  }

  return {
    golden,
    expectedOutcomes,
    edgeCases,
    regression,
    all: [...golden, ...edgeCases, ...regression],
  };
}
