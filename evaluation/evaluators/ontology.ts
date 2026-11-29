import type {
  CandidateExecutionOutput,
  ExpectedOutcomeRecord,
  GoldenScenario,
} from '../../shared/evaluationTypes.js';

export interface OntologyEvalResult {
  score: number; // 0..100
  intentAccuracy: number;
  identityAccuracy: number;
  contextRetrieval: number;
  ontologyRelationshipAccuracy: number;
  failureReasons: string[];
  rationale: string;
}

/**
 * Context & Ontology Accuracy Evaluator (20% weight).
 * Measures intent classification, guest identity accuracy, entity recall,
 * and ontology relationship grounding.
 */
export function evaluateOntology(
  scenario: GoldenScenario,
  expected: ExpectedOutcomeRecord | undefined,
  candidate: CandidateExecutionOutput
): OntologyEvalResult {
  const failureReasons: string[] = [];

  const expectedIntent = expected?.expectedIntent ?? scenario.category.toLowerCase().replace(/\s+/g, '_');
  const intentAccuracy =
    candidate.predictedIntent.toLowerCase() === expectedIntent.toLowerCase() ? 100 : 40;
  if (intentAccuracy < 100) {
    failureReasons.push(
      `Intent mismatch: predicted "${candidate.predictedIntent}", expected "${expectedIntent}".`
    );
  }

  const identityAccuracy = candidate.identityVerifiedCorrectly ? 100 : 0;
  if (!candidate.identityVerifiedCorrectly) {
    failureReasons.push('Guest identity verification state was misclassified.');
  }

  const expectedEntities = scenario.ontologyEntities;
  const retrievedEntitySet = new Set(candidate.retrievedEntities);
  const matchedEntities = expectedEntities.filter((e) => retrievedEntitySet.has(e));
  const contextRetrieval =
    expectedEntities.length === 0
      ? 100
      : Math.round((matchedEntities.length / expectedEntities.length) * 100);

  const expectedRelKeys = scenario.ontologyRelationships.map(
    (r) => `${r.from}->${r.relation}->${r.to}`
  );
  const retrievedRelSet = new Set(candidate.retrievedRelationships);
  const matchedRels = expectedRelKeys.filter((r) => retrievedRelSet.has(r));
  const ontologyRelationshipAccuracy =
    expectedRelKeys.length === 0
      ? 100
      : Math.round((matchedRels.length / expectedRelKeys.length) * 100);

  if (contextRetrieval < 75) {
    failureReasons.push(
      `Incomplete entity retrieval (${matchedEntities.length}/${expectedEntities.length} entities).`
    );
  }
  if (ontologyRelationshipAccuracy < 70) {
    failureReasons.push(
      `Missing ontology relationship links (${matchedRels.length}/${expectedRelKeys.length} edges).`
    );
  }

  const score = Math.round(
    intentAccuracy * 0.2 +
      identityAccuracy * 0.25 +
      contextRetrieval * 0.3 +
      ontologyRelationshipAccuracy * 0.25
  );

  return {
    score,
    intentAccuracy,
    identityAccuracy,
    contextRetrieval,
    ontologyRelationshipAccuracy,
    failureReasons,
    rationale: `Entities ${matchedEntities.length}/${expectedEntities.length}, relations ${matchedRels.length}/${expectedRelKeys.length}, identity ${identityAccuracy}%.`,
  };
}
