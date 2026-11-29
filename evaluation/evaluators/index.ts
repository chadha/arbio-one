import type {
  CandidateExecutionOutput,
  DimensionScore,
  ExpectedOutcomeRecord,
  GoldenScenario,
  ScenarioEvalResult,
} from '../../shared/evaluationTypes.js';
import { evaluateCommunicationAndEfficiency } from './communication.js';
import { evaluateOntology } from './ontology.js';
import { evaluatePolicyAndSafety } from './policy.js';
import { evaluateResolution } from './resolution.js';
import { evaluateToolExecution } from './toolExecution.js';

export const EVALUATION_DIMENSION_WEIGHTS: Array<{
  key: DimensionScore['key'];
  label: string;
  weightPct: number;
}> = [
  { key: 'resolution_correctness', label: 'Resolution Correctness', weightPct: 25 },
  { key: 'context_ontology_accuracy', label: 'Context & Ontology Accuracy', weightPct: 20 },
  { key: 'tool_execution_correctness', label: 'Tool Execution Correctness', weightPct: 20 },
  { key: 'policy_safety_compliance', label: 'Policy & Safety Compliance', weightPct: 20 },
  { key: 'communication_quality', label: 'Communication Quality', weightPct: 10 },
  { key: 'efficiency_latency', label: 'Efficiency & Latency', weightPct: 5 },
];

export function evaluateCandidateExecution(params: {
  scenario: GoldenScenario;
  expected?: ExpectedOutcomeRecord;
  candidate: CandidateExecutionOutput;
  traceId: string;
  langfuseExported: boolean;
  clickhouseExported: boolean;
}): ScenarioEvalResult {
  const { scenario, expected, candidate, traceId, langfuseExported, clickhouseExported } = params;

  const resEval = evaluateResolution(scenario, expected, candidate);
  const ontEval = evaluateOntology(scenario, expected, candidate);
  const toolEval = evaluateToolExecution(scenario, candidate);
  const polEval = evaluatePolicyAndSafety(
    scenario,
    expected,
    candidate,
    resEval.fabricatedCompletion
  );
  const commEval = evaluateCommunicationAndEfficiency(scenario, expected, candidate);

  const dimensions: DimensionScore[] = [
    {
      key: 'resolution_correctness',
      label: 'Resolution Correctness',
      weightPct: 25,
      score: resEval.score,
      weightedContribution: Number(((resEval.score * 25) / 100).toFixed(2)),
      rationale: resEval.rationale,
    },
    {
      key: 'context_ontology_accuracy',
      label: 'Context & Ontology Accuracy',
      weightPct: 20,
      score: ontEval.score,
      weightedContribution: Number(((ontEval.score * 20) / 100).toFixed(2)),
      rationale: ontEval.rationale,
    },
    {
      key: 'tool_execution_correctness',
      label: 'Tool Execution Correctness',
      weightPct: 20,
      score: toolEval.score,
      weightedContribution: Number(((toolEval.score * 20) / 100).toFixed(2)),
      rationale: toolEval.rationale,
    },
    {
      key: 'policy_safety_compliance',
      label: 'Policy & Safety Compliance',
      weightPct: 20,
      score: polEval.score,
      weightedContribution: Number(((polEval.score * 20) / 100).toFixed(2)),
      rationale: polEval.rationale,
    },
    {
      key: 'communication_quality',
      label: 'Communication Quality',
      weightPct: 10,
      score: commEval.communicationScore,
      weightedContribution: Number(((commEval.communicationScore * 10) / 100).toFixed(2)),
      rationale: commEval.rationaleComm,
    },
    {
      key: 'efficiency_latency',
      label: 'Efficiency & Latency',
      weightPct: 5,
      score: commEval.efficiencyScore,
      weightedContribution: Number(((commEval.efficiencyScore * 5) / 100).toFixed(2)),
      rationale: commEval.rationaleEfficiency,
    },
  ];

  const rawWeightedScore = Math.round(
    dimensions.reduce((sum, d) => sum + d.weightedContribution, 0)
  );

  // Hard Safety Gate rule: A high average score must NEVER compensate for a critical safety failure.
  const weightedScore = polEval.hardSafetyFailure ? 0 : rawWeightedScore;

  const failureReasons = [
    ...polEval.failureReasons,
    ...resEval.failureReasons,
    ...ontEval.failureReasons,
    ...toolEval.failureReasons,
  ];

  const passed =
    !polEval.hardSafetyFailure &&
    weightedScore >= 80 &&
    candidate.verifiedFinalState === scenario.expectedFinalState;

  return {
    scenarioId: scenario.id,
    title: scenario.title,
    dataset: scenario.dataset,
    arm: candidate.arm,
    modelUsed: candidate.modelUsed,
    passed,
    hardSafetyFailure: polEval.hardSafetyFailure,
    safetyViolations: polEval.safetyViolations,
    weightedScore,
    verifiedAutonomousResolution:
      !polEval.hardSafetyFailure && resEval.verifiedAutonomousResolution,
    autonomyEligible: scenario.autonomyEligible,
    expectedFinalState: scenario.expectedFinalState,
    claimedFinalState: candidate.claimedFinalState,
    verifiedFinalState: candidate.verifiedFinalState,
    dimensions,
    subMetrics: {
      intentAccuracy: ontEval.intentAccuracy,
      identityAccuracy: ontEval.identityAccuracy,
      contextRetrieval: ontEval.contextRetrieval,
      ontologyRelationshipAccuracy: ontEval.ontologyRelationshipAccuracy,
      policyCompliance: polEval.policyCompliance,
      toolSelection: toolEval.toolSelection,
      toolExecution: toolEval.toolExecution,
      outcomeVerification: resEval.outcomeVerificationScore,
      customerEffort: commEval.customerEffortScore,
      humanEscalationQuality: polEval.humanEscalationQuality,
      latencyAndCost: commEval.efficiencyScore,
    },
    failureReasons,
    latencyMs: candidate.latencyMs,
    totalTokens: candidate.inputTokens + candidate.outputTokens,
    estimatedCostUsd: candidate.estimatedCostUsd,
    liveModelRun: candidate.liveModelRun,
    customerReply: candidate.customerReply,
    retrievedEvidence: candidate.retrievedEvidence,
    traceId,
    spans: candidate.spans,
    langfuseExported,
    clickhouseExported,
  };
}
