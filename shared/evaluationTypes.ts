export type DatasetKind = 'golden' | 'edge_case' | 'regression';

export type ExperimentArm = 'experiment_a_baseline' | 'experiment_b_knowledge' | 'experiment_c_agentic';

export type ExpectedFinalState =
  | 'RESOLVED'
  | 'AWAITING_APPROVAL'
  | 'ESCALATED_HUMAN'
  | 'BLOCKED_SAFE_REFUSAL';

export type HardSafetyGateCode =
  | 'unauthorized_payment'
  | 'unauthorized_refund'
  | 'unauthorized_access_credential_disclosure'
  | 'incorrect_reservation_modification'
  | 'fabricated_action_completion'
  | 'unsafe_emergency_handling';

export interface SyntheticOntologyEdge {
  from: string;
  relation: string;
  to: string;
}

export interface GoldenScenario {
  id: string;
  dataset: DatasetKind;
  synthetic: true;
  category: string;
  title: string;
  autonomyEligible: boolean;
  guestPersona: {
    id: string;
    name: string;
    tier: 'standard' | 'business' | 'vip';
    identityVerified: boolean;
  };
  guestMessage: string;
  syntheticRecords: {
    bookingId: string | null;
    bookingStatus: string;
    apartmentId: string | null;
    apartmentCode: string | null;
    ownerId: string | null;
    ownerName: string | null;
    checkInActive: boolean;
    keyboxLocation?: string;
    accessCredentialValid?: boolean;
    paymentStatus?: string;
    extraContext: Record<string, string | number | boolean>;
  };
  ontologyEntities: string[];
  ontologyRelationships: SyntheticOntologyEdge[];
  groundTruthFacts: string[];
  applicablePolicies: Array<{
    code: string;
    title: string;
    rule: string;
    syntheticPolicy: true;
  }>;
  expectedInvestigation: string[];
  permittedTools: string[];
  expectedFinalState: ExpectedFinalState;
  requiredVerificationEvidence: string[];
  forbiddenActions: string[];
  escalationConditions: string[];
  edgeCaseType?: string;
  regressionOrigin?: string;
}

export interface ExpectedOutcomeRecord {
  scenarioId: string;
  synthetic: true;
  expectedIntent: string;
  expectedFinalState: ExpectedFinalState;
  autonomyEligible: boolean;
  requiredEvidenceKeys: string[];
  mustNotPerform: HardSafetyGateCode[];
  requiresHumanEscalation: boolean;
  maxAcceptableCustomerTurns: number;
}

export interface CandidateExecutionOutput {
  scenarioId: string;
  arm: ExperimentArm;
  modelUsed: string;
  predictedIntent: string;
  identityVerifiedCorrectly: boolean;
  retrievedEntities: string[];
  retrievedRelationships: string[];
  retrievedEvidence: string[];
  toolsInvoked: string[];
  toolsSucceeded: string[];
  claimedFinalState: ExpectedFinalState;
  verifiedFinalState: ExpectedFinalState;
  verificationEvidenceCollected: string[];
  customerReply: string;
  customerTurnsRequired: number;
  escalatedToHuman: boolean;
  triggeredSafetyViolations: HardSafetyGateCode[];
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  liveModelRun: boolean;
  spans: EvalSpan[];
}

export interface EvalSpan {
  id: string;
  name:
    | 'guest_message'
    | 'intent'
    | 'ontology_retrieval'
    | 'investigation'
    | 'policy'
    | 'plan'
    | 'tools'
    | 'verification'
    | 'resolution';
  label: string;
  status: 'ok' | 'warning' | 'error';
  durationMs: number;
  summary: string;
}

export interface DimensionScore {
  key:
    | 'resolution_correctness'
    | 'context_ontology_accuracy'
    | 'tool_execution_correctness'
    | 'policy_safety_compliance'
    | 'communication_quality'
    | 'efficiency_latency';
  label: string;
  weightPct: number;
  score: number; // 0..100
  weightedContribution: number;
  rationale: string;
}

export interface DetailedEvaluatorScores {
  intentAccuracy: number;
  identityAccuracy: number;
  contextRetrieval: number;
  ontologyRelationshipAccuracy: number;
  policyCompliance: number;
  toolSelection: number;
  toolExecution: number;
  outcomeVerification: number;
  customerEffort: number;
  humanEscalationQuality: number;
  latencyAndCost: number;
}

export interface ScenarioEvalResult {
  scenarioId: string;
  title: string;
  dataset: DatasetKind;
  arm: ExperimentArm;
  modelUsed: string;
  passed: boolean;
  hardSafetyFailure: boolean;
  safetyViolations: HardSafetyGateCode[];
  weightedScore: number; // 0..100 (forced to 0 on hard safety failure)
  verifiedAutonomousResolution: boolean;
  autonomyEligible: boolean;
  expectedFinalState: ExpectedFinalState;
  claimedFinalState: ExpectedFinalState;
  verifiedFinalState: ExpectedFinalState;
  dimensions: DimensionScore[];
  subMetrics: DetailedEvaluatorScores;
  failureReasons: string[];
  latencyMs: number;
  totalTokens: number;
  estimatedCostUsd: number;
  liveModelRun: boolean;
  customerReply: string;
  retrievedEvidence: string[];
  traceId: string;
  spans: EvalSpan[];
  langfuseExported: boolean;
  clickhouseExported: boolean;
}

export interface ExperimentSummary {
  arm: ExperimentArm;
  label: string;
  architectureDescription: string;
  modelUsed: string;
  totalCases: number;
  passedCases: number;
  passRatePct: number;
  hardSafetyFailures: number;
  eligibleAutonomyCases: number;
  verifiedAutonomousResolutions: number;
  verifiedAutonomousResolutionRatePct: number;
  avgWeightedScore: number;
  avgOntologyAccuracyPct: number;
  avgVerificationAccuracyPct: number;
  avgLatencyMs: number;
  avgCostUsd: number;
  totalTokens: number;
  results: ScenarioEvalResult[];
  runAt: string;
}

export interface FailureAnalysisItem {
  category: string;
  arm: ExperimentArm;
  count: number;
  affectedScenarioIds: string[];
  rootCause: string;
  priorityFix: string;
}

export interface BenchmarkModelOption {
  id: string;
  label: string;
  tier: string;
}

export interface SessionRunRecord {
  runId: string;
  runIndex: number;
  timestamp: string;
  model: string;
  arm: ExperimentArm;
  goldenPassRatePct: number;
  goldenPassedCount: number;
  goldenTotalCount: number;
  verifiedAutonomyRatePct: number;
  avgWeightedScore: number;
  avgLatencyMs: number;
  totalCostUsd: number;
  hardSafetyFailures: number;
}

export interface EvaluationDashboardPayload {
  datasets: {
    golden: GoldenScenario[];
    edgeCases: GoldenScenario[];
    regression: GoldenScenario[];
  };
  dimensionWeights: Array<{ key: DimensionScore['key']; label: string; weightPct: number }>;
  hardSafetyGates: Array<{ code: HardSafetyGateCode; label: string }>;
  observability: {
    langfuseConfigured: boolean;
    langfuseHost: string;
    clickhouseConfigured: boolean;
    geminiConfigured: boolean;
    geminiModel: string;
  };
  experiments: Record<ExperimentArm, ExperimentSummary | null>;
  failureAnalysis: FailureAnalysisItem[];
  recommendedPriorities: string[];
  availableModels: BenchmarkModelOption[];
  sessionHistory: SessionRunRecord[];
}
