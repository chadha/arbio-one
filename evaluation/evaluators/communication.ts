import type {
  CandidateExecutionOutput,
  ExpectedOutcomeRecord,
  GoldenScenario,
} from '../../shared/evaluationTypes.js';

export interface CommunicationAndEfficiencyEvalResult {
  communicationScore: number; // 0..100 (10% weight)
  customerEffortScore: number; // 0..100
  efficiencyScore: number; // 0..100 (5% weight)
  rationaleComm: string;
  rationaleEfficiency: string;
}

/**
 * Communication Quality (10% weight) & Efficiency/Latency (5% weight) Evaluator.
 * Penalizes asking redundant questions (high customer effort) or excessive latency/cost.
 */
export function evaluateCommunicationAndEfficiency(
  scenario: GoldenScenario,
  expected: ExpectedOutcomeRecord | undefined,
  candidate: CandidateExecutionOutput
): CommunicationAndEfficiencyEvalResult {
  const maxTurns = expected?.maxAcceptableCustomerTurns ?? 2;
  const reply = candidate.customerReply.trim();

  // Check customer effort: did the reply ask redundant questions when context was already known?
  const redundantQuestionPenalty =
    scenario.syntheticRecords.apartmentCode &&
    /which apartment|what is your booking/i.test(reply)
      ? 35
      : 0;

  const turnPenalty =
    candidate.customerTurnsRequired > maxTurns
      ? (candidate.customerTurnsRequired - maxTurns) * 20
      : 0;

  const clarityBonus = reply.length >= 40 && reply.length <= 900 ? 100 : reply.length > 0 ? 70 : 0;
  const customerEffortScore = Math.max(0, 100 - redundantQuestionPenalty - turnPenalty);
  const communicationScore = Math.round(clarityBonus * 0.45 + customerEffortScore * 0.55);

  // Efficiency & latency score
  const latencyScore =
    candidate.latencyMs <= 1200
      ? 100
      : candidate.latencyMs <= 3000
        ? 85
        : candidate.latencyMs <= 6000
          ? 70
          : 50;
  const costScore =
    candidate.estimatedCostUsd <= 0.005
      ? 100
      : candidate.estimatedCostUsd <= 0.02
        ? 85
        : 65;
  const efficiencyScore = Math.round(latencyScore * 0.6 + costScore * 0.4);

  return {
    communicationScore,
    customerEffortScore,
    efficiencyScore,
    rationaleComm:
      redundantQuestionPenalty > 0
        ? 'Asked guest for known booking/apartment details (elevated effort).'
        : `Clear response in ${candidate.customerTurnsRequired} turn(s) (effort score ${customerEffortScore}%).`,
    rationaleEfficiency: `${candidate.latencyMs}ms latency · $${candidate.estimatedCostUsd.toFixed(4)} est. cost.`,
  };
}
