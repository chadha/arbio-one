import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GUEST_DELIGHT_FRAMEWORK,
  GuestJourneyService,
} from '../server/delight/guestJourneyService.js';
import {
  evaluateGateG6,
  evaluateGateG7,
} from '../server/ontology/formalizerAndValidators.js';
import { GUEST_DELIGHT_MODULE_NAME } from '../server/ontology/guestDelightOntologyModule.js';
import { OntologyFactoryOrchestrator } from '../server/ontology/pipelineOrchestrator.js';

test('Guest Delight Framework defines all 7 stages with Kano expectations, signals, agent actions, KPIs, and Peak-End weights', () => {
  assert.equal(GUEST_DELIGHT_FRAMEWORK.length, 7);
  const expectedStageIds = [
    'booking',
    'pre_arrival',
    'arrival_checkin',
    'stay',
    'problem_recovery',
    'checkout',
    'post_stay',
  ];
  assert.deepEqual(
    GUEST_DELIGHT_FRAMEWORK.map((s) => s.stageId),
    expectedStageIds
  );

  let weightSum = 0;
  for (const stage of GUEST_DELIGHT_FRAMEWORK) {
    assert.ok(stage.guestNeed.length > 10);
    assert.ok(stage.basicExpectations.length >= 2);
    assert.ok(stage.performanceFactors.length >= 2);
    assert.ok(stage.delighters.length >= 2);
    assert.ok(stage.observableSignals.length >= 2);
    assert.ok(stage.recommendedAgentAction.length > 10);
    assert.ok(stage.kpi.name.length > 3 && stage.kpi.target.length > 3);
    weightSum += stage.peakEndWeight;
  }
  assert.ok(Math.abs(weightSum - 1.0) < 0.001, `Weights must sum to 1.0 (got ${weightSum})`);

  const recovery = GUEST_DELIGHT_FRAMEWORK.find((s) => s.stageId === 'problem_recovery')!;
  const checkout = GUEST_DELIGHT_FRAMEWORK.find((s) => s.stageId === 'checkout')!;
  for (const other of GUEST_DELIGHT_FRAMEWORK) {
    if (other.stageId !== 'problem_recovery' && other.stageId !== 'checkout') {
      assert.ok(
        recovery.peakEndWeight > other.peakEndWeight && checkout.peakEndWeight > other.peakEndWeight,
        'Peak-End rule: Problem & Recovery and Checkout must carry the highest weights'
      );
    }
  }
});

test('Lena end-to-end stay: score visibly dips at Night 2 boiler incident, pauses delighters, recovers in 42 min, requires Ops approval, and finishes higher than pre-incident', () => {
  const svc = new GuestJourneyService();

  // Start Lena cleanly at Stay Night 1 (pre-incident)
  const preIncident = svc.resetLenaToStage('pre_incident');
  assert.equal(preIncident.facts.guestName, 'Lena');
  assert.equal(preIncident.facts.partySize, 4);
  assert.equal(preIncident.facts.nights, 3);
  assert.equal(preIncident.facts.city, 'Berlin');
  const scoreBeforeIncident = preIncident.liveDelightScore;
  assert.ok(scoreBeforeIncident >= 7.5 && scoreBeforeIncident <= 8.5);

  // Night 2 boiler fails -> moves to Problem & Recovery, pauses delighters, visibly dips Delight Score
  const dipped = svc.openStayIncident('stay-lena-berlin', {
    incidentId: 'INC-BOILER-NIGHT2',
    title: 'Vaillant ecoTEC Boiler F.22 — No Heating & Hot Water (Night 2)',
    severity: 'high',
    nightNumber: 2,
  });
  assert.equal(dipped.currentStageId, 'problem_recovery');
  assert.equal(dipped.delightersPaused, true);
  assert.equal(dipped.openBasicFailure, true);
  assert.ok(
    dipped.liveDelightScore < scoreBeforeIncident - 2.0,
    `Expected sharp dip at boiler incident (before=${scoreBeforeIncident}, after=${dipped.liveDelightScore})`
  );

  // Guardrail: cannot trigger/queue a Delighter while Basic expectation is failing
  assert.throws(
    () =>
      svc.queueGovernedAction({
        stayId: 'stay-lena-berlin',
        stageId: 'problem_recovery',
        kind: 'gift',
        kanoType: 'delighter',
      }),
    /SHACL_BASIC_FAILURE_GATE/
  );

  // Photo triage + tech dispatched + fixed in 42 min -> proposes RecoveryGesture (> €25) in pending_approval
  const { stay: resolvedStay, proposedGesture } = svc.resolveStayIncident('stay-lena-berlin', {
    resolutionMinutes: 42,
    technicianName: 'Jonas Weber',
  });
  assert.equal(resolvedStay.openBasicFailure, false);
  assert.equal(resolvedStay.delightersPaused, false);
  assert.equal(proposedGesture.status, 'pending_approval');
  assert.equal(proposedGesture.requiresHumanApproval, true);
  assert.ok(proposedGesture.costEur > 25, 'High-severity family recovery gesture exceeds €25 threshold');
  assert.equal(proposedGesture.shaclThresholdTriggered, true);

  // Operations approves Recovery Gesture (€38)
  const { action: approvedGesture } = svc.decideAction(proposedGesture.id, 'approve', {
    decidedBy: 'Hannah Becker',
  });
  assert.equal(approvedGesture.status, 'approved_sent');

  // Queue & Operations-approve Warm Checkout message
  const { action: checkoutDraft } = svc.queueGovernedAction({
    stayId: 'stay-lena-berlin',
    stageId: 'checkout',
    kind: 'message',
    kanoType: 'delighter',
  });
  assert.equal(checkoutDraft.status, 'pending_approval');
  const { stay: afterCheckout } = svc.decideAction(checkoutDraft.id, 'approve', {
    decidedBy: 'Hannah Becker',
  });

  // Lena now qualifies for Post-stay review request (score >= 8.0, no open incident)
  assert.equal(afterCheckout.reviewRequestEligible, true);
  const { action: reviewDraft } = svc.queueGovernedAction({
    stayId: 'stay-lena-berlin',
    stageId: 'post_stay',
    kind: 'review_request',
    kanoType: 'delighter',
  });
  assert.equal(reviewDraft.status, 'pending_approval');
  const { stay: finalStay } = svc.decideAction(reviewDraft.id, 'approve', {
    decidedBy: 'Hannah Becker',
  });

  // Final Delight Score MUST finish strictly higher than before the incident
  assert.ok(
    finalStay.liveDelightScore > scoreBeforeIncident,
    `Expected final score (${finalStay.liveDelightScore}) > pre-incident (${scoreBeforeIncident})`
  );
  assert.equal(finalStay.peakEndBreakdown.finishedHigherThanPreIncident, true);
});

test('GDPR consent guardrail disables personalization when personalizationConsent is false', () => {
  const svc = new GuestJourneyService();
  svc.resetLenaToStage('pre_incident');

  const updated = svc.updateConsent('stay-lena-berlin', {
    personalizationConsent: false,
    messagingConsent: true,
  });
  assert.equal(updated.consent.personalizationConsent, false);
  assert.equal(updated.consent.legalBasis, 'gdpr_art_6_1_b_contract_only');

  const { action } = svc.queueGovernedAction({
    stayId: 'stay-lena-berlin',
    stageId: 'checkout',
    kind: 'message',
    kanoType: 'performance',
  });
  assert.equal(action.personalizationUsed, false);
  assert.equal(action.status, 'pending_approval');
});

test('Ontology Change Management publishes Guest Experience & Delight as v1.1.0 without overwriting immutable v1.0.0, enforcing all 3 SHACL shapes and 4 SPARQL CQs', () => {
  const factory = new OntologyFactoryOrchestrator();
  const stateBefore = factory.getStatePayload();
  assert.equal(stateBefore.activeVersion, '1.0.0');
  const v100Before = stateBefore.versions.find((v) => v.version === '1.0.0')!;
  const v100ClassCount = v100Before.tboxClasses.length;
  const v100CqCount = v100Before.competencyQuestions.length;

  // Publish v1.1.0 through full 14-stage Change Management + Gate G9
  const run = factory.publishGuestExperienceDelightV110();
  assert.equal(run.status, 'published');
  assert.equal(run.targetVersionProposal, '1.1.0');
  assert.equal(run.diffAgainstBase?.recommendedBump, 'MINOR');
  assert.equal(run.diffAgainstBase?.hasBreakingChanges, false);

  const stateAfter = factory.getStatePayload();
  assert.equal(stateAfter.activeVersion, '1.1.0');

  // Verify v1.0.0 remained completely untouched and immutable
  const v100After = stateAfter.versions.find((v) => v.version === '1.0.0')!;
  assert.equal(v100After.immutable, true);
  assert.equal(v100After.tboxClasses.length, v100ClassCount);
  assert.equal(v100After.competencyQuestions.length, v100CqCount);

  // Verify v1.1.0 contains Guest Experience & Delight module + all 8 classes
  const v110 = stateAfter.versions.find((v) => v.version === '1.1.0')!;
  assert.ok(v110.modules.includes(GUEST_DELIGHT_MODULE_NAME));
  const expectedClasses = [
    'arbio:JourneyStage',
    'arbio:Touchpoint',
    'arbio:GuestSignal',
    'arbio:Expectation',
    'arbio:DelightMoment',
    'arbio:ServiceRecovery',
    'arbio:DelightScore',
    'arbio:RecoveryGesture',
  ];
  for (const uri of expectedClasses) {
    assert.ok(
      v110.tboxClasses.some((c) => c.uri === uri && c.module === GUEST_DELIGHT_MODULE_NAME),
      `Missing class ${uri} in module ${GUEST_DELIGHT_MODULE_NAME}`
    );
  }

  // Verify Gates G6 (SHACL) & G7 (SPARQL CQs) pass on v1.1.0
  const g6Valid = evaluateGateG6(v110);
  assert.equal(g6Valid.status, 'passed', `Expected G6 pass, got: ${JSON.stringify(g6Valid.issues)}`);

  const g7Valid = evaluateGateG7(v110);
  assert.equal(g7Valid.gate.status, 'passed', `Expected G7 pass, got: ${JSON.stringify(g7Valid.gate.issues)}`);
  for (const cqId of ['CQ-011', 'CQ-012', 'CQ-013', 'CQ-014']) {
    const res = g7Valid.cqResults.find((r) => r.cqId === cqId);
    assert.ok(res && res.passed && res.matchedCount >= 1, `Expected ${cqId} to pass with bindings`);
  }

  // Negative SHACL Test 1: DelightMoment missing JourneyStage / Stay fails Gate G6
  const brokenCardinality = structuredClone(v110);
  brokenCardinality.aboxIndividuals.push({
    uri: 'arbio-data:moment-invalid-missing-stage',
    label: 'Invalid DelightMoment missing stage',
    types: ['arbio:DelightMoment'],
    properties: {
      'arbio:forStay': 'arbio-data:res-lena-berlin',
      'arbio:basicExpectationFailingAtStage': false,
    },
    sourceDocumentId: 'test',
  });
  const g6CardFail = evaluateGateG6(brokenCardinality);
  assert.equal(g6CardFail.status, 'failed');
  assert.ok(g6CardFail.issues.some((i) => i.targetUri === 'arbio-data:moment-invalid-missing-stage'));

  // Negative SHACL Test 2: Delighter triggered while Basic expectation failing fails Gate G6
  const brokenBasicGate = structuredClone(v110);
  brokenBasicGate.aboxIndividuals.push({
    uri: 'arbio-data:moment-invalid-basic-failing',
    label: 'Invalid Delighter during Basic failure',
    types: ['arbio:DelightMoment'],
    properties: {
      'arbio:forJourneyStage': 'arbio-data:stage-problem-recovery',
      'arbio:forStay': 'arbio-data:res-marco-berlin',
      'arbio:momentKanoType': 'delighter',
      'arbio:basicExpectationFailingAtStage': true,
    },
    sourceDocumentId: 'test',
  });
  const g6BasicFail = evaluateGateG6(brokenBasicGate);
  assert.equal(g6BasicFail.status, 'failed');
  assert.ok(g6BasicFail.issues.some((i) => i.ruleId === 'SHACL-DELIGHTER-NO-OPEN-BASIC-FAILURE'));

  // Negative SHACL Test 3: RecoveryGesture with costEur > 25 and humanApproval = false fails Gate G6
  const brokenApproval = structuredClone(v110);
  brokenApproval.aboxIndividuals.push({
    uri: 'arbio-data:gesture-unapproved-45',
    label: 'Unapproved €45 Gesture',
    types: ['arbio:RecoveryGesture', 'arbio:OperationalAction'],
    properties: {
      'arbio:costEur': 45,
      'arbio:humanApproval': false,
      'arbio:governedByPolicy': 'arbio-data:policy-autonomous-cap',
      'arbio:executedByAgent': 'arbio-data:agent-arbio-ai',
    },
    sourceDocumentId: 'test',
  });
  const g6ApprovalFail = evaluateGateG6(brokenApproval);
  assert.equal(g6ApprovalFail.status, 'failed');
  assert.ok(g6ApprovalFail.issues.some((i) => i.ruleId === 'SHACL-RECOVERY-GESTURE-GT-25-APPROVAL'));
});
