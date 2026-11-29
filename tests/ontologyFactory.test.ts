import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARBIO_DOMAIN_MODULES,
  createInitialCanonicalSnapshot,
  PRESET_BUSINESS_DOCUMENTS,
} from '../server/ontology/canonicalOntology.js';
import {
  computeSemanticDiff,
  evaluateGateG1,
  evaluateGateG4,
  evaluateGateG5,
  evaluateGateG6,
  evaluateGateG7,
  evaluateGateG8,
  evaluateGateG9,
} from '../server/ontology/formalizerAndValidators.js';
import { runGoldenOntologyEvaluationSuite } from '../server/ontology/goldenEval.js';
import {
  assertUpstreamStageValidated,
  OntologyFactoryOrchestrator,
  PIPELINE_STAGES,
  PipelineContractError,
  runStage1SourceIngestion,
  runStage2KnowledgeExtraction,
} from '../server/ontology/pipelineOrchestrator.js';
import { ONTOLOGY_PRINCIPLES_REPOSITORY } from '../server/ontology/principlesRepository.js';
import { createInitialRuntimeConsumers } from '../server/ontology/runtimeSync.js';

test('Canonical v1.0.0 covers all 13 Arbio domain modules, Role-Agent separation, and valid OWL/SHACL/SPARQL artifacts', () => {
  const snap = createInitialCanonicalSnapshot();
  assert.equal(snap.version, '1.0.0');
  assert.equal(snap.immutable, true);
  for (const mod of ARBIO_DOMAIN_MODULES) {
    assert.ok(snap.modules.includes(mod), `Missing domain module: ${mod}`);
    assert.ok(
      snap.tboxClasses.some((c) => c.uri === `arbio:${mod}`),
      `Missing canonical OWL class arbio:${mod}`
    );
  }
  // Role-Agent separation (Heuristic 2)
  assert.ok(snap.tboxClasses.some((c) => c.uri === 'arbio:Agent' && c.disjointWith.includes('arbio:Role')));
  assert.ok(snap.artifacts.owlTurtle.includes('@prefix arbio:'));
  assert.ok(snap.artifacts.owlTurtle.includes('owl:Ontology'));
  assert.ok(snap.artifacts.shaclTurtle.includes('sh:NodeShape'));
  assert.ok(snap.artifacts.sparqlSuite.includes('SELECT'));

  // Baseline passes G4, G5, G6, G7
  assert.equal(evaluateGateG4(snap).status, 'passed');
  assert.equal(evaluateGateG5(snap).status, 'passed');
  assert.equal(evaluateGateG6(snap).status, 'passed');
  const { gate: g7, cqResults } = evaluateGateG7(snap);
  assert.equal(g7.status, 'passed');
  assert.equal(cqResults.length, 10);
});

test('Book-derived Engineering Principles repository cites Jessica Talisman (2026) and distinguishes categories', () => {
  assert.ok(ONTOLOGY_PRINCIPLES_REPOSITORY.length >= 18);
  const categories = new Set(ONTOLOGY_PRINCIPLES_REPOSITORY.map((p) => p.principle_category));
  assert.ok(categories.has('academic_principle'));
  assert.ok(categories.has('formal_standard'));
  assert.ok(categories.has('arbio_design_decision'));
  for (const p of ONTOLOGY_PRINCIPLES_REPOSITORY) {
    assert.ok(p.principle_id.startsWith('OP-'));
    assert.ok(p.chapter.length > 0 && p.page.length > 0);
    assert.ok(p.applicable_pipeline_stage.length > 0);
    assert.ok(p.automated_validation_rule.length > 0);
    assert.ok(p.acceptance_criteria.length > 0);
    assert.ok(p.associated_test_cases.length > 0);
  }
});

test('Pipeline defines all 14 stages and blocks downstream stage from consuming unvalidated upstream output', () => {
  assert.equal(PIPELINE_STAGES.length, 14);
  const s1 = runStage1SourceIngestion({
    title: 'X',
    documentKind: 'sop',
    authority: '',
    rawContent: 'too short',
    baseVersion: '1.0.0',
  });
  assert.equal(s1.gateG1.status, 'failed');
  assert.equal(s1.stage.status, 'blocked');

  assert.throws(
    () =>
      runStage2KnowledgeExtraction({
        source: s1.source,
        upstreamStage: s1.stage,
        baseVersion: '1.0.0',
      }),
    (err: unknown) =>
      err instanceof PipelineContractError && err.code === 'UPSTREAM_UNVALIDATED_OUTPUT'
  );

  assert.throws(
    () => assertUpstreamStageValidated({ ...s1.stage, status: 'pending' }, 'semantic_normalization'),
    PipelineContractError
  );
});

test('Gates G4, G5, G6, G8, and G9 catch structural, OWL inferential, SHACL, breaking-change, and human-gate violations', () => {
  const base = createInitialCanonicalSnapshot();
  const consumers = createInitialRuntimeConsumers(base.version);

  // G4: Meronymy Is-a failure (Apartment subClassOf Property) + circular definition
  const badG4 = JSON.parse(JSON.stringify(base)) as typeof base;
  const apt = badG4.tboxClasses.find((c) => c.uri === 'arbio:Apartment')!;
  apt.subClassOf.push('arbio:Property');
  apt.comment = 'Apartment';
  const g4Res = evaluateGateG4(badG4);
  assert.equal(g4Res.status, 'failed');
  assert.ok(g4Res.issues.some((i) => i.ruleId === 'G4-ISA-TEST'));
  assert.ok(g4Res.issues.some((i) => i.ruleId === 'G4-GENUS-DIFFERENTIA'));

  // G5: Functional property violation + disjointness contradiction
  const badG5 = JSON.parse(JSON.stringify(base)) as typeof base;
  const aptInd = badG5.aboxIndividuals.find((i) => i.uri === 'arbio-data:apt-a204')!;
  aptInd.properties['arbio:apartmentCode'] = ['CODE-1', 'CODE-2'];
  aptInd.types.push('arbio:Guest'); // disjoint with Apartment
  const g5Res = evaluateGateG5(badG5);
  assert.equal(g5Res.status, 'failed');
  assert.ok(g5Res.issues.some((i) => i.ruleId === 'G5-FUNCTIONAL-PROPERTY'));
  assert.ok(g5Res.issues.some((i) => i.ruleId === 'G5-DISJOINT-CLASS-VIOLATION'));

  // G6: SHACL closed-world violation (negative amountEur)
  const badG6 = JSON.parse(JSON.stringify(base)) as typeof base;
  const payInd = badG6.aboxIndividuals.find((i) => i.uri === 'arbio-data:pay-94821')!;
  payInd.properties['arbio:amountEur'] = -50;
  const g6Res = evaluateGateG6(badG6);
  assert.equal(g6Res.status, 'failed');
  assert.ok(g6Res.issues.some((i) => i.ruleId === 'G6-SHACL-DATATYPE-CLASS'));

  // G8: Hard deletion under MINOR bump fails
  const badG8 = JSON.parse(JSON.stringify(base)) as typeof base;
  badG8.version = '1.1.0';
  badG8.tboxClasses = badG8.tboxClasses.filter((c) => c.uri !== 'arbio:Payment');
  const diff = computeSemanticDiff(base, badG8, consumers);
  assert.equal(diff.hasBreakingChanges, true);
  assert.equal(diff.recommendedBump, 'MAJOR');
  assert.equal(evaluateGateG8(base, badG8, diff).status, 'failed');

  // G9: Pending when unapproved
  assert.equal(evaluateGateG9(undefined).status, 'pending');
  assert.equal(evaluateGateG1({ ...base.aboxIndividuals[0] } as never).status, 'failed');
});

test('FINAL ACCEPTANCE CRITERION E2E: Ingest SOP -> Review Alignment -> Validate G1-G8 -> Human Approve G9 -> Publish v1.1.0 -> Operational Agent Uses New Ontology Knowledge', () => {
  const factory = new OntologyFactoryOrchestrator();
  const keyboxSop = PRESET_BUSINESS_DOCUMENTS[0];
  const lockoutQuestion =
    'Verified guest is locked out of Apartment A-204 at Entrance A. Check if Apartment hasBackupKeybox Smart Keybox at Entrance B and issue a Temporary Access Pin.';

  // Step 0: Before publishing the SOP, operational agent on v1.0.0 detects missing concepts and safely escalates
  const beforeQuery = factory.runOperationalAgentQuery({
    agentId: 'agent-guest-access',
    question: lockoutQuestion,
  });
  assert.equal(beforeQuery.ontologyVersionUsed, '1.0.0');
  assert.equal(beforeQuery.grounded, false);
  assert.ok(beforeQuery.missingConceptsDetected.includes('SmartKeybox'));
  assert.ok(beforeQuery.missingConceptsDetected.includes('TemporaryAccessPin'));

  // Step 1: Ingest Smart Keybox SOP -> executes Stages 1-10 and pauses at Gate G9
  const run = factory.ingestSourceAndRunPipeline({
    title: keyboxSop.title,
    documentKind: keyboxSop.documentKind,
    authority: keyboxSop.authority,
    domainModuleHint: keyboxSop.domainModuleHint,
    rawContent: keyboxSop.content,
  });

  assert.equal(run.status, 'awaiting_human_approval');
  assert.equal(run.currentStageNumber, 11);
  assert.ok(run.extractedCandidates.length >= 8);

  // Verify synonym "Unit" -> REUSE canonical Apartment, and homonym "Key" -> DEFER_AMBIGUOUS (never auto-merged!)
  const unitProposal = run.alignmentProposals.find((p) => p.candidateLabel.toLowerCase() === 'unit');
  assert.equal(unitProposal?.selectedAction, 'REUSE');

  const keyProposal = run.alignmentProposals.find((p) => p.candidateLabel.toLowerCase() === 'key');
  assert.equal(keyProposal?.selectedAction, 'DEFER_AMBIGUOUS');
  assert.equal(keyProposal?.requiresHumanReview, true);

  // Verify Gates G1-G8 passed (G3 warning for quarantined homonym is allowed) and G9 is pending
  for (const gid of ['G1', 'G2', 'G4', 'G5', 'G6', 'G7', 'G8'] as const) {
    const g = run.gates.find((x) => x.gateId === gid);
    assert.equal(g?.status, 'passed', `Expected gate ${gid} to pass`);
  }
  assert.equal(run.gates.find((x) => x.gateId === 'G9')?.status, 'pending');

  // Verify cannot publish without Steward & Authority names
  assert.throws(
    () =>
      factory.approveAndPublishRun({
        runId: run.runId,
        stewardName: '',
        authorityName: '',
        rationale: 'missing names',
      }),
    PipelineContractError
  );

  // Capture immutable v1.0.0 Turtle snapshot before publishing v1.1.0
  const v100TurtleBefore = factory.getVersion('1.0.0')!.artifacts.owlTurtle;

  // Step 2: Steward disambiguates "Key" into scoped Physical Brass Key (optional review action)
  const keyCand = run.extractedCandidates.find((c) => c.normalizedLabel.toLowerCase() === 'key')!;
  const updatedRun = factory.updateAlignmentDecision({
    runId: run.runId,
    candidateId: keyCand.id,
    selectedAction: 'EXTEND',
    disambiguatedLabel: 'Physical Brass Key',
    humanDisambiguationNote: 'Scoped exclusively to mechanical apartment door keys.',
  });
  assert.equal(updatedRun.status, 'awaiting_human_approval');

  // Step 3: Human Steward & Governance Authority Approve Gate G9 -> Publishes immutable v1.1.0 & syncs Cognee/Qontext
  const publishedRun = factory.approveAndPublishRun({
    runId: run.runId,
    stewardName: 'Hannah Becker',
    authorityName: 'Dr. Lukas Meyer',
    rationale: 'Approved Smart Keybox SOP ontology release v1.1.0 after verifying G1-G8.',
  });

  assert.equal(publishedRun.status, 'published');
  assert.equal(publishedRun.publishedVersion, '1.1.0');
  assert.equal(publishedRun.stages.every((s) => s.status === 'passed'), true);

  const state = factory.getStatePayload();
  assert.equal(state.activeVersion, '1.1.0');
  assert.equal(state.versions.length, 2);
  // Immutable v1.0.0 was NEVER modified
  assert.equal(factory.getVersion('1.0.0')!.artifacts.owlTurtle, v100TurtleBefore);

  // Verify Cognee & Qontext runtime sync contracts synced to v1.1.0
  assert.ok(state.runtimeSyncContracts.every((s) => s.syncedOntologyVersion === '1.1.0' && s.connected));

  // Step 4: Re-run the exact same operational agent query -> NOW resolves using newly published v1.1.0 ontology!
  const afterQuery = factory.runOperationalAgentQuery({
    agentId: 'agent-guest-access',
    question: lockoutQuestion,
  });
  assert.equal(afterQuery.ontologyVersionUsed, '1.1.0');
  assert.equal(afterQuery.grounded, true);
  assert.equal(afterQuery.usesNewlyPublishedKnowledge, true);
  assert.equal(afterQuery.missingConceptsDetected.length, 0);
  assert.ok(afterQuery.matchedConcepts.some((c) => c.uri === 'arbio:SmartKeybox' && c.introducedInVersion === '1.1.0'));
  assert.ok(afterQuery.matchedConcepts.some((c) => c.uri === 'arbio:TemporaryAccessPin' && c.introducedInVersion === '1.1.0'));
  assert.ok(afterQuery.appliedBusinessRules.length >= 1);

  // Step 5: Verify non-destructive rollback preserves v1.1.0 while activating v1.0.0
  const rolledBack = factory.rollbackToVersion('1.0.0', 'Dr. Lukas Meyer');
  assert.equal(rolledBack.version, '1.0.0');
  assert.equal(factory.getStatePayload().activeVersion, '1.0.0');
  assert.ok(factory.getVersion('1.1.0'));
});

test('Golden Ontology Evaluation Suite passes all 9 adversarial & quality categories with 100% precision/recall', () => {
  const report = runGoldenOntologyEvaluationSuite();
  assert.equal(report.totalCases, 9);
  assert.equal(report.passedCases, 9);
  assert.equal(report.metrics.extractionPrecision, 100);
  assert.equal(report.metrics.extractionRecall, 100);
  assert.equal(report.metrics.entityResolutionAccuracy, 100);
  assert.equal(report.metrics.duplicateDetectionAccuracy, 100);
  assert.equal(report.metrics.ontologyConsistencyRate, 100);
  assert.equal(report.metrics.shaclConformanceRate, 100);
  assert.equal(report.metrics.competencyQuestionCoverage, 100);
  assert.equal(report.metrics.regressionPassRate, 100);
});
