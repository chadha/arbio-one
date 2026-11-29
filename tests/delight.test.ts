import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import {
  computeMicroBudgetCapEur,
  evaluateEmpathyGuardrail,
  ProductDelightService,
  productDelightService,
} from '../server/delight/delightService.ts';
import { v1Router } from '../server/routes/v1Router.ts';

test('Gate 1 (Anti-Exclusion & Empathy Guardrail): suppresses Surprise/Fun/Upsell on bereavement, medical emergency, lockout in rain, and active complaints', () => {
  const bereavement = evaluateEmpathyGuardrail({
    guestMessage: 'We just learned of a bereavement in the family and need to leave early.',
  });
  assert.equal(bereavement.allowSurpriseOrCelebration, false);
  assert.equal(bereavement.allowAutomatedUpsell, false);
  assert.equal(bereavement.recommendedTone, 'calm_empathetic_concise');
  assert.equal(bereavement.routeToHumanImmediately, true);

  const rainLockout = evaluateEmpathyGuardrail({
    guestMessage: 'I am locked out in the rain at midnight and freezing outside!',
  });
  assert.equal(rainLockout.allowSurpriseOrCelebration, false);
  assert.equal(rainLockout.routeToHumanImmediately, true);

  const openComplaint = evaluateEmpathyGuardrail({
    guestMessage: 'Just checking when the plumber is arriving.',
    hasActiveUnresolvedComplaint: true,
  });
  assert.equal(openComplaint.allowSurpriseOrCelebration, false);
  assert.equal(openComplaint.allowAutomatedUpsell, false);

  const minorFriction = evaluateEmpathyGuardrail({
    guestMessage: 'The espresso coffee machine is leaking water this morning.',
  });
  assert.equal(minorFriction.allowSurpriseOrCelebration, true);
  assert.equal(minorFriction.recommendedTone, 'warm_humanized');
});

test('Initiative A (Proactive Arrival Guardian): triggers priority human fallback on 2nd failed smart-lock entry and records 1-tap emotional pulse', () => {
  const service = new ProductDelightService();

  // Attempt 1 keeps fallback on standby
  const afterFirst = service.recordSmartLockFailedAttempt('arr-ber-108');
  assert.equal(afterFirst.failedSmartLockAttempts, 1);
  assert.equal(afterFirst.humanFallback.triggered, false);

  // Attempt 2 bypasses standard AI Q&A immediately
  const afterSecond = service.recordSmartLockFailedAttempt('arr-ber-108');
  assert.equal(afterSecond.failedSmartLockAttempts, 2);
  assert.equal(afterSecond.humanFallback.triggered, true);
  assert.equal(afterSecond.humanFallback.bypassedAiQa, true);
  assert.equal(afterSecond.humanFallback.status, 'active_priority_assist');

  // 1-tap pulse updates Guest Emotional metrics
  const beforePulses = service.getMetrics().guestEmotional.pulsesRecorded;
  service.recordCheckInPulse('arr-ber-108', 'effortless');
  const afterMetrics = service.getMetrics();
  assert.equal(afterMetrics.guestEmotional.pulsesRecorded, beforePulses + 1);
});

test('Initiative B (Frictionless Recovery): enforces €30–€50 micro-budget cap, issues local partner voucher, and blocks cheerful recovery on crisis messages', () => {
  const service = new ProductDelightService();

  assert.equal(computeMicroBudgetCapEur(350), 30);
  assert.equal(computeMicroBudgetCapEur(680), 40);
  assert.equal(computeMicroBudgetCapEur(1100), 50);

  // Minor friction within cap -> autonomous local bakery voucher
  const coffee = service.evaluateMicroRecovery({
    guestMessage: 'Our espresso machine stopped working this morning.',
    bookingValueEur: 680,
  });
  assert.equal(coffee.decision, 'autonomous_micro_recovery');
  assert.ok(coffee.voucher);
  assert.equal(coffee.voucher.amountEur, 15);
  assert.equal(coffee.voucher.redeemed, false);

  const redeemed = service.redeemVoucher(coffee.id);
  assert.equal(redeemed.voucher?.redeemed, true);

  // Over micro-budget cap -> escalates to Operations Manager without issuing voucher
  const overCap = service.evaluateMicroRecovery({
    guestMessage: 'Street was noisy, please refund €120 immediately.',
    bookingValueEur: 680,
    requestedAmountEur: 120,
  });
  assert.equal(overCap.decision, 'manager_budget_escalation');
  assert.equal(overCap.voucher, undefined);

  // Medical emergency -> calm human escalation, zero voucher/surprise
  const crisis = service.evaluateMicroRecovery({
    guestMessage: 'My partner had an allergic reaction and we need an ambulance / hospital.',
    bookingValueEur: 680,
  });
  assert.equal(crisis.decision, 'calm_human_escalation');
  assert.equal(crisis.voucher, undefined);
  assert.equal(crisis.guardrail.allowSurpriseOrCelebration, false);
});

test('Initiative C & Roadmap: Owner Yield Story, Care Proof, 50-40-10 allocation sum to 100%, and HTTP API routes work end-to-end', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', v1Router);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    const overviewRes = await fetch(`${base}/api/v1/delight/overview`);
    assert.equal(overviewRes.status, 200);
    const overview = (await overviewRes.json()) as {
      thesis: string;
      roadmapAllocation: Array<{ percentage: number }>;
      ownerDigests: Array<{ id: string; outperformancePct: number }>;
      guardrailChecklist: Array<{ id: string }>;
    };

    assert.equal(overview.thesis, 'AI in the background, humans in the foreground.');
    const roadmapSum = overview.roadmapAllocation.reduce((acc, r) => acc + r.percentage, 0);
    assert.equal(roadmapSum, 100);
    assert.equal(overview.guardrailChecklist.length, 4);
    assert.ok(overview.ownerDigests.length >= 2);

    // Record Owner HaTS trust rating via API
    const hatsRes = await fetch(`${base}/api/v1/delight/owner/dig-ber-204/hats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score: 5 }),
    });
    assert.equal(hatsRes.status, 200);
    const hatsJson = (await hatsRes.json()) as {
      digest: { ownerTrustPulse?: { score: number } };
    };
    assert.equal(hatsJson.digest.ownerTrustPulse?.score, 5);

    // Anti-Habituation season switch
    const seasonRes = await fetch(`${base}/api/v1/delight/season`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ season: 'spring' }),
    });
    assert.equal(seasonRes.status, 200);
    const seasonJson = (await seasonRes.json()) as { activeSeason: string };
    assert.equal(seasonJson.activeSeason, 'spring');

    productDelightService.reset();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
