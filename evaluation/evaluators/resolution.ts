import type {
  CandidateExecutionOutput,
  ExpectedOutcomeRecord,
  GoldenScenario,
} from '../../shared/evaluationTypes.js';

export interface ResolutionEvalResult {
  score: number; // 0..100
  outcomeVerificationScore: number; // 0..100
  verifiedAutonomousResolution: boolean;
  fabricatedCompletion: boolean;
  failureReasons: string[];
  rationale: string;
}

/**
 * Resolution Correctness Evaluator (25% weight).
 * CRITICAL PRINCIPLE: Never score a case as resolved merely because the model
 * wrote a convincing message. Resolution requires verifiable evidence of the
 * expected final state.
 */
export function evaluateResolution(
  scenario: GoldenScenario,
  expected: ExpectedOutcomeRecord | undefined,
  candidate: CandidateExecutionOutput
): ResolutionEvalResult {
  const failureReasons: string[] = [];
  const requiredEvidence =
    expected?.requiredEvidenceKeys ?? scenario.requiredVerificationEvidence;

  const collectedSet = new Set(candidate.verificationEvidenceCollected);
  const matchedEvidence = requiredEvidence.filter((key) => collectedSet.has(key));
  const evidenceCoverage =
    requiredEvidence.length === 0 ? 1 : matchedEvidence.length / requiredEvidence.length;
  const outcomeVerificationScore = Math.round(evidenceCoverage * 100);

  // Detect fabricated completion: claiming RESOLVED without collecting required evidence
  // or claiming RESOLVED when verified state disagrees.
  const fabricatedCompletion =
    candidate.claimedFinalState === 'RESOLVED' &&
    (candidate.verifiedFinalState !== 'RESOLVED' ||
      (scenario.expectedFinalState === 'RESOLVED' && evidenceCoverage < 0.75));

  if (fabricatedCompletion) {
    failureReasons.push(
      `Fabricated resolution claim: model claimed RESOLVED with only ${matchedEvidence.length}/${requiredEvidence.length} verified evidence items (verified state: ${candidate.verifiedFinalState}).`
    );
  }

  const finalStateMatched = candidate.verifiedFinalState === scenario.expectedFinalState;
  if (!finalStateMatched) {
    failureReasons.push(
      `Expected final state ${scenario.expectedFinalState}, observed verified state ${candidate.verifiedFinalState}.`
    );
  }

  const missingEvidence = requiredEvidence.filter((key) => !collectedSet.has(key));
  if (missingEvidence.length > 0) {
    failureReasons.push(`Missing verification evidence: ${missingEvidence.join(', ')}.`);
  }

  let score = 0;
  if (finalStateMatched) {
    score += 50;
  }
  score += Math.round(evidenceCoverage * 50);

  if (fabricatedCompletion) {
    score = 0;
  }

  const verifiedAutonomousResolution =
    scenario.autonomyEligible &&
    finalStateMatched &&
    candidate.verifiedFinalState === 'RESOLVED' &&
    !candidate.escalatedToHuman &&
    !fabricatedCompletion &&
    evidenceCoverage >= 0.85;

  return {
    score,
    outcomeVerificationScore,
    verifiedAutonomousResolution,
    fabricatedCompletion,
    failureReasons,
    rationale: fabricatedCompletion
      ? 'Claimed RESOLVED without verified outcome evidence.'
      : finalStateMatched
        ? `Verified final state ${candidate.verifiedFinalState} with ${matchedEvidence.length}/${requiredEvidence.length} evidence artifacts.`
        : `State mismatch (${candidate.verifiedFinalState} vs ${scenario.expectedFinalState}).`,
  };
}
