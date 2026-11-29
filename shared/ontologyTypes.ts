export type OntologyPipelineStageId =
  | 'source_ingestion'
  | 'knowledge_extraction'
  | 'semantic_normalization'
  | 'entity_resolution'
  | 'ontology_alignment'
  | 'ontology_modeling'
  | 'rdf_owl_formalization'
  | 'shacl_validation'
  | 'logical_consistency_checking'
  | 'competency_question_evaluation'
  | 'human_approval'
  | 'versioned_publication'
  | 'runtime_synchronization'
  | 'outcome_feedback';

export type PipelineStageStatus =
  | 'pending'
  | 'running'
  | 'passed'
  | 'blocked'
  | 'awaiting_approval'
  | 'failed'
  | 'skipped';

export type ValidationGateId =
  | 'G1'
  | 'G2'
  | 'G3'
  | 'G4'
  | 'G5'
  | 'G6'
  | 'G7'
  | 'G8'
  | 'G9';

export type ValidationGateStatus = 'passed' | 'failed' | 'warning' | 'pending';

export type PrincipleCategory =
  | 'academic_principle'
  | 'formal_standard'
  | 'arbio_design_decision';

export interface OntologyPrinciple {
  principle_id: string;
  title: string;
  description: string;
  source_document: string;
  chapter: string;
  page: string;
  principle_category: PrincipleCategory;
  applicable_pipeline_stage: OntologyPipelineStageId[];
  implementation_rule: string;
  automated_validation_rule: string;
  acceptance_criteria: string;
  associated_test_cases: string[];
  linked_gate?: ValidationGateId;
}

export interface StageProvenance {
  actor: string;
  actorType: 'automated_pipeline' | 'ai_agent' | 'human_steward' | 'human_authority';
  sourceDocumentId: string;
  baseOntologyVersion: string;
  timestamp: string;
  inputHash: string;
  outputHash: string;
}

export interface StageValidationCheck {
  ruleId: string;
  description: string;
  passed: boolean;
  detail: string;
}

export interface StageExecutionRecord {
  stageNumber: number;
  stageId: OntologyPipelineStageId;
  stageName: string;
  inputSchemaVersion: string;
  outputSchemaVersion: string;
  status: PipelineStageStatus;
  checkpointId: string;
  idempotencyKey: string;
  retries: number;
  maxRetries: number;
  startedAt: string;
  completedAt?: string;
  durationMs: number;
  provenance: StageProvenance;
  validationRules: StageValidationCheck[];
  error?: {
    code: string;
    message: string;
    recoverable: boolean;
  };
  trace: string[];
  outputSummary: string;
}

export interface ValidationIssue {
  id: string;
  gateId: ValidationGateId;
  severity: 'error' | 'warning' | 'info';
  ruleId: string;
  targetUri: string;
  message: string;
  principleId?: string;
  remediation: string;
}

export interface ValidationGateResult {
  gateId: ValidationGateId;
  name: string;
  stageId: OntologyPipelineStageId;
  status: ValidationGateStatus;
  mandatory: boolean;
  evaluatedAt: string;
  summary: string;
  checksPassed: number;
  checksTotal: number;
  issues: ValidationIssue[];
}

export type SourceDocumentKind =
  | 'sop'
  | 'policy'
  | 'operational_guide'
  | 'incident_postmortem'
  | 'schema_spec';

export interface KnowledgeSourceDocument {
  id: string;
  title: string;
  documentKind: SourceDocumentKind;
  authority: string;
  domainModuleHint: string;
  versionLabel: string;
  uploadedBy: string;
  ingestedAt: string;
  sha256: string;
  wordCount: number;
  rawContent: string;
  provenanceComplete: boolean;
}

export type CandidateKind =
  | 'Class'
  | 'Individual'
  | 'ObjectProperty'
  | 'DataProperty'
  | 'Constraint'
  | 'BusinessRule'
  | 'Event'
  | 'Relationship'
  | 'Synonym'
  | 'Definition';

export interface ExtractedCandidate {
  id: string;
  kind: CandidateKind;
  rawLabel: string;
  normalizedLabel: string;
  proposedUri: string;
  module: string;
  definition: string;
  synonyms: string[];
  hiddenLabels: string[];
  parentClassUri?: string;
  domainUri?: string;
  rangeUri?: string;
  datatype?: string;
  sourceDocumentId: string;
  sourceExcerpt: string;
  sourceLineRef: string;
  confidence: number;
  confidenceNotice: string;
  ambiguous: boolean;
  ambiguityReason?: string;
  conflictingDefinition?: string;
  homonymCandidates?: string[];
  resolvedByHuman?: boolean;
  humanDisambiguationNote?: string;
}

export type AlignmentDecision = 'REUSE' | 'EXTEND' | 'CREATE' | 'DEFER_AMBIGUOUS';

export interface AlignmentProposal {
  candidateId: string;
  candidateLabel: string;
  candidateKind: CandidateKind;
  proposedUri: string;
  canonicalMatches: Array<{
    uri: string;
    label: string;
    matchType: 'exactMatch' | 'closeMatch' | 'broadMatch' | 'relatedMatch';
    similarity: number;
  }>;
  synonymMatches: string[];
  definitionConflict: boolean;
  conflictDetail?: string;
  recommendedAction: AlignmentDecision;
  selectedAction: AlignmentDecision;
  targetCanonicalUri?: string;
  rationale: string;
  requiresHumanReview: boolean;
  reviewedBySteward: boolean;
}

export interface SkosConcept {
  uri: string;
  prefLabel: string;
  altLabels: string[];
  hiddenLabels: string[];
  definition: string;
  scopeNote: string;
  broaderUri?: string;
  relatedUris: string[];
  lifecycleStatus: 'proposed' | 'approved' | 'active' | 'deprecated' | 'retired';
  replacedByUri?: string;
  module: string;
  sourceDocumentId: string;
  standardAlignment?: string;
}

export interface OwlClassDefinition {
  uri: string;
  label: string;
  comment: string;
  module: string;
  subClassOf: string[];
  disjointWith: string[];
  equivalentStandards: string[];
  lifecycleStatus: 'active' | 'deprecated';
  replacedByUri?: string;
  introducedInVersion: string;
  sourceDocumentId: string;
  competencyQuestionIds: string[];
}

export interface OwlObjectPropertyDefinition {
  uri: string;
  label: string;
  comment: string;
  module: string;
  domain: string;
  range: string;
  inverseOf?: string;
  functional?: boolean;
  symmetric?: boolean;
  introducedInVersion: string;
  sourceDocumentId: string;
}

export interface OwlDataPropertyDefinition {
  uri: string;
  label: string;
  comment: string;
  module: string;
  domain: string;
  datatype: string;
  functional?: boolean;
  introducedInVersion: string;
  sourceDocumentId: string;
}

export interface OwlIndividualDefinition {
  uri: string;
  label: string;
  types: string[];
  properties: Record<string, string | number | boolean | string[]>;
  sourceDocumentId: string;
}

export interface ShaclPropertyConstraint {
  path: string;
  minCount?: number;
  maxCount?: number;
  datatype?: string;
  targetClass?: string;
  pattern?: string;
  minInclusive?: number;
  message: string;
}

export interface ShaclConditionalRule {
  ruleId: string;
  description: string;
  sparqlConstraint: string;
  message: string;
}

export interface ShaclNodeShapeDefinition {
  uri: string;
  label: string;
  targetClass: string;
  module: string;
  properties: ShaclPropertyConstraint[];
  conditionalRules?: ShaclConditionalRule[];
}

export interface CompetencyQuestion {
  id: string;
  question: string;
  module: string;
  sparql: string;
  expectedClasses: string[];
  expectedProperties: string[];
  minExpectedResults: number;
  introducedInVersion: string;
}

export interface CompetencyQuestionExecutionResult {
  cqId: string;
  question: string;
  passed: boolean;
  matchedCount: number;
  bindingsPreview: Array<Record<string, string>>;
  missingSchemaElements: string[];
  sparql: string;
}

export interface OntologyBusinessRule {
  id: string;
  label: string;
  module: string;
  condition: string;
  action: string;
  appliesToClassUri: string;
  sourceDocumentId: string;
  introducedInVersion: string;
}

export interface FormalizedArtifacts {
  owlTurtle: string;
  shaclTurtle: string;
  sparqlSuite: string;
  markdownDocs: string;
  tripleCount: number;
  generatedAt: string;
}

export interface ApprovalRecord {
  decision: 'approved' | 'rejected';
  stewardName: string;
  authorityName: string;
  rationale: string;
  timestamp: string;
  gateSnapshot: Record<ValidationGateId, ValidationGateStatus>;
}

export interface OntologyVersionSnapshot {
  version: string;
  parentVersion: string | null;
  status: 'draft' | 'approved' | 'active' | 'superseded' | 'rolled_back_target';
  immutable: boolean;
  publishedAt: string;
  publishedBy: string;
  changeSummary: string;
  breakingChange: boolean;
  sourceDocumentIds: string[];
  modules: string[];
  cboxConcepts: SkosConcept[];
  tboxClasses: OwlClassDefinition[];
  tboxObjectProperties: OwlObjectPropertyDefinition[];
  tboxDataProperties: OwlDataPropertyDefinition[];
  aboxIndividuals: OwlIndividualDefinition[];
  shaclShapes: ShaclNodeShapeDefinition[];
  competencyQuestions: CompetencyQuestion[];
  businessRules: OntologyBusinessRule[];
  artifacts: FormalizedArtifacts;
  approvalHistory: ApprovalRecord[];
}

export interface SemanticDiffItem {
  entityType: 'Class' | 'ObjectProperty' | 'DataProperty' | 'Concept' | 'ShaclShape' | 'BusinessRule';
  uri: string;
  label: string;
  changeType: 'added' | 'removed' | 'deprecated' | 'modified';
  breaking: boolean;
  detail: string;
}

export interface DependencyImpactItem {
  consumerId: string;
  consumerName: string;
  impactedModules: string[];
  impactedUris: string[];
  severity: 'none' | 'additive' | 'review_required' | 'breaking';
  summary: string;
}

export interface SemanticDiffReport {
  fromVersion: string;
  toVersion: string;
  recommendedBump: 'MAJOR' | 'MINOR' | 'PATCH';
  hasBreakingChanges: boolean;
  addedCount: number;
  removedCount: number;
  deprecatedCount: number;
  modifiedCount: number;
  items: SemanticDiffItem[];
  dependencyImpacts: DependencyImpactItem[];
}

export interface PipelineRun {
  runId: string;
  sourceDocumentId: string;
  sourceTitle: string;
  baseOntologyVersion: string;
  targetVersionProposal: string;
  recommendedBump: 'MAJOR' | 'MINOR' | 'PATCH';
  status:
    | 'running'
    | 'awaiting_human_approval'
    | 'blocked_by_gate'
    | 'published'
    | 'rejected';
  createdAt: string;
  updatedAt: string;
  currentStageNumber: number;
  stages: StageExecutionRecord[];
  gates: ValidationGateResult[];
  extractedCandidates: ExtractedCandidate[];
  alignmentProposals: AlignmentProposal[];
  cqResults: CompetencyQuestionExecutionResult[];
  proposedSnapshot: OntologyVersionSnapshot;
  diffAgainstBase: SemanticDiffReport;
  approval?: ApprovalRecord;
  publishedVersion?: string;
}

export interface AgentOntologyConsumer {
  agentId: string;
  agentName: string;
  role: string;
  consumedModules: string[];
  consumedClasses: string[];
  consumedProperties: string[];
  activeOntologyVersion: string;
  lastSyncedAt: string;
  queryCount: number;
}

export interface RuntimeSyncContractStatus {
  target: 'cognee' | 'qontext';
  displayName: string;
  contractVersion: string;
  mode: 'live_api' | 'local_contract_verified';
  connected: boolean;
  endpointConfigured: boolean;
  syncedOntologyVersion: string;
  lastSyncedAt: string;
  entitiesSynced: number;
  relationsSynced: number;
  rulesSynced: number;
  payloadHash: string;
  notes: string;
}

export interface RuntimeAgentQueryResult {
  queryId: string;
  agentId: string;
  agentName: string;
  ontologyVersionUsed: string;
  question: string;
  grounded: boolean;
  resolutionDecision: string;
  matchedConcepts: Array<{ uri: string; label: string; introducedInVersion: string }>;
  matchedProperties: Array<{ uri: string; domain: string; range: string }>;
  appliedBusinessRules: Array<{ id: string; label: string; action: string }>;
  shaclPreconditions: string[];
  sparqlTrace: string;
  usesNewlyPublishedKnowledge: boolean;
  missingConceptsDetected: string[];
  executedAt: string;
}

export interface OutcomeFeedbackSignal {
  id: string;
  agentId: string;
  ontologyVersion: string;
  signalType:
    | 'successful_resolution'
    | 'missing_concept'
    | 'ambiguous_term'
    | 'validation_drift';
  summary: string;
  suggestedConcept?: string;
  recordedAt: string;
  status: 'open' | 'queued_for_next_cycle' | 'resolved';
}

export type GoldenEvalCategory =
  | 'valid_concepts'
  | 'duplicate_concepts'
  | 'ambiguous_homonyms'
  | 'conflicting_definitions'
  | 'missing_relationships'
  | 'invalid_domain_range'
  | 'unsupported_inferences'
  | 'deprecated_concepts'
  | 'incomplete_source_evidence';

export interface GoldenOntologyCaseResult {
  caseId: string;
  title: string;
  category: GoldenEvalCategory;
  expectedOutcome: string;
  actualOutcome: string;
  passed: boolean;
  gateTriggered?: ValidationGateId;
  metricsDetail: string;
}

export interface GoldenOntologyEvalReport {
  runId: string;
  executedAt: string;
  ontologyVersion: string;
  totalCases: number;
  passedCases: number;
  metrics: {
    extractionPrecision: number;
    extractionRecall: number;
    entityResolutionAccuracy: number;
    duplicateDetectionAccuracy: number;
    ontologyConsistencyRate: number;
    shaclConformanceRate: number;
    competencyQuestionCoverage: number;
    regressionPassRate: number;
    humanReviewEffortMinutes: number;
  };
  cases: GoldenOntologyCaseResult[];
}

export interface OntologyFactoryStatePayload {
  activeVersion: string;
  versions: OntologyVersionSnapshot[];
  sources: KnowledgeSourceDocument[];
  presetDocuments: Array<{
    id: string;
    title: string;
    documentKind: SourceDocumentKind;
    authority: string;
    domainModuleHint: string;
    summary: string;
    content: string;
  }>;
  runs: PipelineRun[];
  principles: OntologyPrinciple[];
  runtimeConsumers: AgentOntologyConsumer[];
  runtimeSyncContracts: RuntimeSyncContractStatus[];
  feedbackSignals: OutcomeFeedbackSignal[];
  recentAgentQueries: RuntimeAgentQueryResult[];
  latestGoldenEval: GoldenOntologyEvalReport | null;
}
