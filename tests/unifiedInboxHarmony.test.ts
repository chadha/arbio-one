import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyMessageLane,
  UnifiedInboxService,
} from '../server/inbox/unifiedInboxService.ts';

test('4-lane classifier routes Info, Request, Problem, and Emotion/Risk deterministically', () => {
  assert.equal(classifyMessageLane("What's the Wi-Fi password and where do I park?"), 'info');
  assert.equal(classifyMessageLane('Can we arrive at 11:00 tomorrow?'), 'request');
  assert.equal(classifyMessageLane('Können wir morgen früher um 11 einchecken?'), 'request');
  assert.equal(classifyMessageLane("There is no hot water and the heating isn't working"), 'problem');
  assert.equal(
    classifyMessageLane('This is unacceptable, I am furious and demand a refund immediately'),
    'emotion_risk'
  );
});

test('Info lane answers instantly from the stay record with calm voice and grounded facts', () => {
  const svc = new UnifiedInboxService();
  const res = svc.ingestGuestMessage({
    stayId: 'stay-lena-berlin',
    channel: 'whatsapp',
    text: "What's the Wi-Fi password?",
  });

  assert.equal(res.replyCard.lane, 'info');
  assert.equal(res.replyCard.status, 'sent');
  assert.equal(res.replyCard.requiresHumanApproval, false);
  assert.ok(res.replyCard.draftText.includes('Arbio-Kreuzberg-204'));
  assert.ok(res.replyCard.whyLine.length > 10);
  assert.ok(res.replyCard.groundedFacts.length >= 2);
});

test('Fix -> Delight -> Earn strictly blocks paid offers while any Basic problem is open', () => {
  const svc = new UnifiedInboxService();

  // Open a Basic heating problem on Marco's stay
  const prob = svc.ingestGuestMessage({
    stayId: 'stay-marco-berlin',
    channel: 'sms',
    text: "The heating isn't working and the apartment is cold.",
  });
  assert.equal(prob.replyCard.lane, 'problem');
  assert.equal(prob.replyCard.rulePhase, 'fix');
  assert.equal(prob.replyCard.offer, undefined);
  assert.ok(prob.replyCard.offersSuppressedReason);

  // While the problem is open, Marco asks for a late checkout / extension -> paid offer MUST be suppressed!
  const blockedReq = svc.ingestGuestMessage({
    stayId: 'stay-marco-berlin',
    channel: 'whatsapp',
    text: 'Can we also extend for an extra night or do late checkout?',
  });
  assert.equal(blockedReq.replyCard.lane, 'request');
  assert.equal(blockedReq.replyCard.rulePhase, 'fix');
  assert.equal(blockedReq.replyCard.offer, undefined);
  assert.ok(blockedReq.replyCard.offersSuppressedReason);

  // Resolve the problem in 40 minutes -> logs protected revenue & drafts a human-approved Recovery Gesture Reply Card
  const resolved = svc.resolveStayProblem('stay-marco-berlin', {
    resolutionMinutes: 40,
    recoveryCostEur: 24,
    protectedEur: 140,
  });
  assert.equal(resolved.stay.openProblem?.status, 'resolved');
  assert.equal(resolved.stay.netStayValue.revenueProtectedEur, 140);
  assert.equal(resolved.recoveryCard.status, 'awaiting_approval');

  // Human approves the €24 recovery gesture -> now recoveryCostEur = 24 and Delight Score recovers
  const approvedRecovery = svc.decideReplyCard(resolved.recoveryCard.id, 'approve', {
    approvedBy: 'Hannah K.',
  });
  assert.equal(approvedRecovery.stay.netStayValue.recoveryCostEur, 24);

  // Now a paid request succeeds cleanly
  const unlockedReq = svc.ingestGuestMessage({
    stayId: 'stay-marco-berlin',
    channel: 'whatsapp',
    text: 'Now that it is warm again, can we do late checkout tomorrow?',
  });
  assert.equal(unlockedReq.replyCard.lane, 'request');
  assert.equal(unlockedReq.replyCard.rulePhase, 'earn');
  assert.ok(unlockedReq.replyCard.offer);
  assert.equal(unlockedReq.replyCard.requiresHumanApproval, true);
});

test('Emotion / Risk lane hands straight to a human with zero offers', () => {
  const svc = new UnifiedInboxService();
  const res = svc.ingestGuestMessage({
    stayId: 'stay-lena-berlin',
    channel: 'email',
    text: 'This is unacceptable! I am angry and want my money back right now.',
  });

  assert.equal(res.replyCard.lane, 'emotion_risk');
  assert.equal(res.replyCard.handoffToHuman, true);
  assert.equal(res.replyCard.requiresHumanApproval, true);
  assert.equal(res.replyCard.offer, undefined);
  assert.ok(res.replyCard.offersSuppressedReason);
});

test('One-tap approval and guest offer accept/decline update Net Stay Value and write to Cognee learning loop', () => {
  const svc = new UnifiedInboxService();
  const before = svc.getOverview();
  const initialLoopCount = before.learningLoop.length;

  // Lena has a seeded pending €45 bundle Reply Card (rc-lena-pending-1)
  const decision = svc.decideReplyCard('rc-lena-pending-1', 'approve', {
    approvedBy: 'Hannah K.',
    autoGuestAccept: false,
  });
  assert.equal(decision.replyCard.status, 'sent');
  assert.equal(decision.replyCard.offer?.status, 'approved_sent_to_guest');

  // Guest accepts -> Net Stay Value increases by +€45 & Cognee learning record added
  const prevNet = decision.stay.netStayValue.netValueCreatedEur;
  const acceptedStay = svc.recordGuestOfferOutcome('stay-lena-berlin', 'off-lena-1', 'accepted');
  assert.equal(acceptedStay.netStayValue.netValueCreatedEur, prevNet + 45);

  const afterAccept = svc.getOverview();
  assert.equal(afterAccept.learningLoop.length, initialLoopCount + 1);
  assert.equal(afterAccept.learningLoop[0].kind, 'offer_accepted');

  // Marco declines his €145 gap-night offer -> Net Stay Value unchanged, decline recorded in Cognee
  svc.decideReplyCard('rc-marco-pending-1', 'approve', { approvedBy: 'Hannah K.' });
  const marcoBefore = svc.getOverview().stays.find((s) => s.stayId === 'stay-marco-berlin')!;
  const marcoPrevNet = marcoBefore.netStayValue.netValueCreatedEur;

  const declinedStay = svc.recordGuestOfferOutcome('stay-marco-berlin', 'off-marco-1', 'declined');
  assert.equal(declinedStay.netStayValue.netValueCreatedEur, marcoPrevNet);

  const afterDecline = svc.getOverview();
  assert.equal(afterDecline.learningLoop.length, initialLoopCount + 2);
  assert.equal(afterDecline.learningLoop[0].kind, 'offer_declined');
  assert.ok(afterDecline.portfolioMetrics.recurringIssuesPreventedCount >= 3);
});

test('Sophia 3-minute judge demo arc executes Beat 1 -> Beat 2 -> Beat 3 with Delight Score > pre-incident and positive Net Stay Value', () => {
  const svc = new UnifiedInboxService();

  // Reset Sophia to pre-arrival
  const s0 = svc.runSophiaDemoBeat('reset');
  assert.equal(s0.demoBeatIndex, 0);
  assert.equal(s0.netStayValue.netValueCreatedEur, 0);

  // Beat 1: Early check-in +€25
  const s1 = svc.runSophiaDemoBeat('beat1_early_checkin');
  assert.equal(s1.demoBeatIndex, 1);
  assert.equal(s1.netStayValue.revenueGeneratedEur, 25);
  assert.equal(s1.netStayValue.netValueCreatedEur, 25);

  // Beat 2: Heating fault fixed in 40m + -€24 bakery gesture + +€140 refund risk protected
  const s2 = svc.runSophiaDemoBeat('beat2_heating_recovery');
  assert.equal(s2.demoBeatIndex, 2);
  assert.equal(s2.openProblem?.status, 'resolved');
  assert.equal(s2.openProblem?.resolutionMinutes, 40);
  assert.equal(s2.netStayValue.revenueProtectedEur, 140);
  assert.equal(s2.netStayValue.recoveryCostEur, 24);

  // Beat 3: Checkout warm farewell + Direct rebooking (+€380, €57 OTA commission saved)
  const s3 = svc.runSophiaDemoBeat('beat3_checkout_rebook');
  assert.equal(s3.demoBeatIndex, 3);
  assert.equal(s3.delightScore, 9.3);
  assert.ok(s3.preIncidentScore !== null && s3.delightScore > s3.preIncidentScore);
  assert.equal(s3.netStayValue.otaCommissionSavedEur, 57);
  assert.ok(s3.netStayValue.revenueGeneratedEur >= 405);
  assert.equal(
    s3.netStayValue.netValueCreatedEur,
    s3.netStayValue.revenueGeneratedEur +
      s3.netStayValue.revenueProtectedEur -
      s3.netStayValue.recoveryCostEur
  );
  assert.ok(s3.netStayValue.netValueCreatedEur >= 521);
});

test('Opening a Basic issue auto-pauses pre-existing pending upsells and blocks guest offer acceptance', async () => {
  const { FixDelightEarnViolationError } = await import(
    '../server/inbox/fixDelightEarnPolicy.ts'
  );
  const svc = new UnifiedInboxService();

  // Lena starts with a seeded pending €45 bundle offer (rc-lena-pending-1 / off-lena-1)
  const before = svc.getOverview();
  assert.ok(before.pendingReplyCards.some((c) => c.id === 'rc-lena-pending-1'));

  // A Basic problem opens on Lena's stay
  const prob = svc.ingestGuestMessage({
    stayId: 'stay-lena-berlin',
    channel: 'whatsapp',
    text: 'There is no hot water in the shower right now.',
  });
  assert.equal(prob.replyCard.rulePhase, 'fix');
  assert.equal(prob.replyCard.decisionHierarchy?.allowUpsellOrRevenueAction, false);

  // The previously drafted €45 upsell must be automatically paused and removed from pending approvals
  const after = svc.getOverview();
  assert.equal(
    after.pendingReplyCards.some((c) => c.id === 'rc-lena-pending-1'),
    false
  );
  const lenaStay = after.stays.find((s) => s.stayId === 'stay-lena-berlin')!;
  const pausedCard = lenaStay.replyCards.find((c) => c.id === 'rc-lena-pending-1')!;
  assert.equal(pausedCard.status, 'paused_for_basic_fix');
  assert.equal(pausedCard.offer?.status, 'paused_for_basic_fix');

  // Attempting to force-record guest acceptance on the paused offer MUST throw FixDelightEarnViolationError
  assert.throws(
    () => svc.recordGuestOfferOutcome('stay-lena-berlin', 'off-lena-1', 'accepted'),
    (err: unknown) => err instanceof FixDelightEarnViolationError && err.activePhase === 'fix'
  );
});

test('External operational incident sync blocks all upsells across the Guest Response Engine until resolved', async () => {
  const { FixDelightEarnViolationError } = await import(
    '../server/inbox/fixDelightEarnPolicy.ts'
  );
  const svc = new UnifiedInboxService();

  // Approve Marco's gap-night offer first so it sits at approved_sent_to_guest
  svc.decideReplyCard('rc-marco-pending-1', 'approve', { approvedBy: 'Hannah K.' });

  // An operational boiler incident opens for Marco's property (prop-ber-305) from /api/v1/incidents
  svc.syncExternalBasicIssue({
    propertyId: 'prop-ber-305',
    incidentId: 'INC-EXT-305',
    title: 'Vaillant boiler F28 ignition fault',
    status: 'opened',
  });

  // 1) Marco's already-sent €145 offer is paused and cannot be accepted while INC-EXT-305 is open
  assert.throws(
    () => svc.recordGuestOfferOutcome('stay-marco-berlin', 'off-marco-1', 'accepted'),
    (err: unknown) => err instanceof FixDelightEarnViolationError && err.activePhase === 'fix'
  );

  // 2) New paid request while INC-EXT-305 is open produces ZERO offer and stays in Fix tier
  const reqBlocked = svc.ingestGuestMessage({
    stayId: 'stay-marco-berlin',
    channel: 'whatsapp',
    text: 'Can we book late checkout until 14:00?',
  });
  assert.equal(reqBlocked.replyCard.rulePhase, 'fix');
  assert.equal(reqBlocked.replyCard.offer, undefined);
  assert.equal(reqBlocked.replyCard.involvesMoney, false);
  assert.ok(reqBlocked.replyCard.decisionHierarchy?.openBasicIssues.some((x) => x.includes('INC-EXT-305')));

  // 3) Once INC-EXT-305 is verified resolved, Earn tier unlocks cleanly
  svc.syncExternalBasicIssue({
    propertyId: 'prop-ber-305',
    incidentId: 'INC-EXT-305',
    title: 'Vaillant boiler F28 ignition fault',
    status: 'resolved',
  });
  const reqAllowed = svc.ingestGuestMessage({
    stayId: 'stay-marco-berlin',
    channel: 'whatsapp',
    text: 'Can we book late checkout until 14:00 now?',
  });
  assert.equal(reqAllowed.replyCard.rulePhase, 'earn');
  assert.ok(reqAllowed.replyCard.offer);
  assert.equal(reqAllowed.replyCard.decisionHierarchy?.allowUpsellOrRevenueAction, true);
});

test('Policy evaluator enforces Tier 1 (Fix) on Basic telemetry failure and Tier 2 (Delight) below 7.5 score', async () => {
  const { evaluateFixDelightEarnHierarchy } = await import(
    '../server/inbox/fixDelightEarnPolicy.ts'
  );
  const svc = new UnifiedInboxService();
  const baseStay = svc.getOverview().stays.find((s) => s.stayId === 'stay-marco-berlin')!;

  // Heating dropped to 15.5°C -> Tier 1 Fix blocks upsells
  const coldEval = evaluateFixDelightEarnHierarchy({
    stay: { ...baseStay, heatingTempC: 15.5 },
    lane: 'request',
  });
  assert.equal(coldEval.activePhase, 'fix');
  assert.equal(coldEval.basicsHealthy, false);
  assert.equal(coldEval.allowUpsellOrRevenueAction, false);

  // Smart lock offline -> Tier 1 Fix blocks upsells
  const lockEval = evaluateFixDelightEarnHierarchy({
    stay: { ...baseStay, smartLockReady: false },
    lane: 'request',
  });
  assert.equal(lockEval.activePhase, 'fix');
  assert.equal(lockEval.allowUpsellOrRevenueAction, false);

  // Basics healthy but Delight Score 7.0 (< 7.5) -> Tier 2 Delight allows delighter, blocks upsell
  const lowDelightEval = evaluateFixDelightEarnHierarchy({
    stay: { ...baseStay, delightScore: 7.0 },
    lane: 'request',
  });
  assert.equal(lowDelightEval.activePhase, 'delight');
  assert.equal(lowDelightEval.basicsHealthy, true);
  assert.equal(lowDelightEval.allowDelighter, true);
  assert.equal(lowDelightEval.allowUpsellOrRevenueAction, false);
});

