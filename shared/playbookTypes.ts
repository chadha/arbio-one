export type AutonomyLevel = 'L1' | 'L2' | 'L3' | 'L4';

export type PlaybookEngine = 'guest' | 'owner';

export interface AutonomyLevelSpec {
  level: AutonomyLevel;
  title: string;
  authoritySummary: string;
  examples: string;
  humanInvolvement: string;
}

export interface PlaybookOntologyLink {
  from: string;
  relation: string;
  to: string;
}

export interface PlaybookScenario {
  id: string;
  code: string;
  engine: PlaybookEngine;
  category: string;
  title: string;
  customerPersona: string;
  apartmentCode: string;
  bookingId?: string;
  autonomyLevel: AutonomyLevel;
  autonomyRationale: string;
  initialMessage: string;
  hiddenBusinessContext: string[];
  ontologyRelationships: PlaybookOntologyLink[];
  resolutionPolicy: {
    code: string;
    title: string;
    authorityLimit: string;
  };
  permittedTools: string[];
  crossEntityCoordination: string[];
  expectedFinalOutcome: string;
  escalationConditions: string[];
  estimatedImpactEur?: number;
  safetyCritical?: boolean;
}

export interface SimulationStepTrace {
  step: number;
  stage:
    | 'Intent & Context Understanding'
    | 'Identity & Ontology Resolution'
    | 'Case Investigation'
    | 'Policy & Knowledge Retrieval'
    | 'Autonomy Gate (L1-L4)'
    | 'Action Execution / Exception Routing'
    | 'Outcome Verification'
    | 'Organizational Memory Update';
  status: 'completed' | 'escalated_human' | 'awaiting_approval';
  detail: string;
  durationMs: number;
}

export interface ScenarioSimulationResult {
  scenarioId: string;
  code: string;
  engine: PlaybookEngine;
  autonomyLevel: AutonomyLevel;
  passed: boolean;
  resolvedInOneConversation: boolean;
  resolvedAutonomously: boolean;
  eligibleForAutonomy: boolean;
  verifiedActionSuccess: boolean;
  repeatContactRisk: boolean;
  escalationRequired: boolean;
  escalationHandledCorrectly: boolean;
  finalDisposition:
    | 'Resolved Autonomously (Verified)'
    | 'Resolved with Bounded Authority (Verified)'
    | 'Queued for Manager Approval (L3)'
    | 'Immediate Human Emergency Escalation (L4)';
  customerReplyPreview: string;
  crossEntityActionsTriggered: string[];
  cogneeSynced: boolean;
  traces: SimulationStepTrace[];
  executedAt: string;
}

export interface ScorecardMetric {
  id: string;
  label: string;
  targetLabel: string;
  targetPct: number;
  comparator: 'gte' | 'lte';
  measuredPct: number | null;
  meetsTarget: boolean | null;
  numerator: number;
  denominator: number;
  definition: string;
}

export interface ArbioOneScorecard {
  totalScenarios: number;
  simulatedCount: number;
  passedCount: number;
  lastRunAt: string | null;
  isSimulationBenchmark: true;
  disclaimer: string;
  metrics: ScorecardMetric[];
}

export interface ArbioOnePlaybookPayload {
  promise: string;
  operatingPrinciple: string;
  autonomyLevels: AutonomyLevelSpec[];
  scenarios: PlaybookScenario[];
  scorecard: ArbioOneScorecard;
  latestResults: Record<string, ScenarioSimulationResult>;
}
