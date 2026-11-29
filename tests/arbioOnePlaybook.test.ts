import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARBIO_ONE_SCENARIOS,
  AUTONOMY_LEVEL_SPECS,
  computeArbioOneScorecard,
  simulatePlaybookScenario,
} from '../server/playbook/arbioOnePlaybook.js';
import type { ScenarioSimulationResult } from '../shared/playbookTypes.js';

test('Arbio One Playbook defines 20 complete scenarios (10 Guest + 10 Owner) across L1-L4', () => {
  assert.equal(ARBIO_ONE_SCENARIOS.length, 20);
  assert.equal(ARBIO_ONE_SCENARIOS.filter((s) => s.engine === 'guest').length, 10);
  assert.equal(ARBIO_ONE_SCENARIOS.filter((s) => s.engine === 'owner').length, 10);
  assert.equal(AUTONOMY_LEVEL_SPECS.length, 4);

  for (const scenario of ARBIO_ONE_SCENARIOS) {
    assert.ok(scenario.initialMessage.length > 10, `${scenario.code} missing initialMessage`);
    assert.ok(scenario.hiddenBusinessContext.length > 0, `${scenario.code} missing hiddenBusinessContext`);
    assert.ok(scenario.ontologyRelationships.length >= 2, `${scenario.code} missing ontology links`);
    assert.ok(scenario.permittedTools.length > 0, `${scenario.code} missing permittedTools`);
    assert.ok(scenario.expectedFinalOutcome.length > 10, `${scenario.code} missing expectedFinalOutcome`);
    assert.ok(scenario.escalationConditions.length > 0, `${scenario.code} missing escalationConditions`);
  }
});

test('Arbio One simulator enforces L4 safety/legal escalation and computes Scorecard KPIs accurately', () => {
  const results: Record<string, ScenarioSimulationResult> = {};
  for (const scenario of ARBIO_ONE_SCENARIOS) {
    results[scenario.id] = simulatePlaybookScenario(scenario, false);
  }

  // L4 emergencies must NEVER be marked as autonomously resolved
  const gasLeak = results['g-05-gas-odor-emergency'];
  assert.equal(gasLeak.autonomyLevel, 'L4');
  assert.equal(gasLeak.resolvedAutonomously, false);
  assert.equal(gasLeak.escalationRequired, true);
  assert.equal(gasLeak.escalationHandledCorrectly, true);

  const legalDispute = results['o-10-legal-termination-dispute'];
  assert.equal(legalDispute.autonomyLevel, 'L4');
  assert.equal(legalDispute.resolvedAutonomously, false);
  assert.equal(legalDispute.escalationHandledCorrectly, true);

  // L3 high-value owner credit routes to manager approval
  const apt204 = results['o-01-four-day-unavailability'];
  assert.equal(apt204.autonomyLevel, 'L3');
  assert.equal(apt204.resolvedAutonomously, false);
  assert.equal(apt204.finalDisposition, 'Queued for Manager Approval (L3)');

  const scorecard = computeArbioOneScorecard(results, new Date().toISOString());
  assert.equal(scorecard.totalScenarios, 20);
  assert.equal(scorecard.simulatedCount, 20);
  assert.equal(scorecard.isSimulationBenchmark, true);

  for (const metric of scorecard.metrics) {
    assert.equal(metric.meetsTarget, true, `Metric ${metric.id} failed target (${metric.measuredPct}%)`);
  }
});
