import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import { buildConflictSeedDataset } from '../server/conflict/conflictSeed.js';
import { v1Router } from '../server/routes/v1Router.js';
import { TrustGateAuditEventService } from '../server/trustgate/auditEventService.js';
import { UnauthorizedOperationalActionError } from '../server/trustgate/operationalActionHandler.js';
import { TrustGateOrchestrator, trustGateService } from '../server/trustgate/trustgateService.js';
import { IdentityVerificationService } from '../server/trustgate/vonageVerifyClient.js';

function createFreshHarness() {
  const dataset = buildConflictSeedDataset();
  const guest = dataset.customers.find((c) => c.id === 'gst-weber-02')!;
  const activeBooking = dataset.bookings.find((b) => b.id === 'BK-2026-1089')!;
  const cancelledBooking = dataset.bookings.find((b) => b.id === 'BK-2026-1042')!;
  const apartment = dataset.apartments.find((a) => a.id === 'apt-ber-108')!;
  const cancelledApt = dataset.apartments.find((a) => a.id === 'apt-ber-204')!;

  const verifier = new IdentityVerificationService();
  const audit = new TrustGateAuditEventService();
  const orchestrator = new TrustGateOrchestrator(verifier, audit);

  return {
    guest,
    activeBooking,
    cancelledBooking,
    apartment,
    cancelledApt,
    orchestrator,
  };
}

test('Scenario 1: Valid OTP verifies identity, evaluates policy, authorizes & executes temporary access code (clearly labelled sandbox mock)', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'I am locked outside Berlin Apartment 108 because I lost my apartment key.',
    guest,
    booking: activeBooking,
    apartment,
  });

  assert.equal(opened.riskAssessment.actionType, 'access_lockout_temporary_code');
  assert.equal(opened.riskAssessment.riskLevel, 'high');
  assert.equal(opened.riskAssessment.verificationRequired, true);
  assert.equal(opened.providerMode, 'vonage_sandbox_mock');
  assert.match(opened.providerNotice, /Simulated|Sandbox Mock/i);
  assert.equal(opened.resolution.status, 'blocked');

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '482913' },
  });

  assert.equal(init.serviceUnavailable, false);
  assert.equal(init.duplicateReused, false);
  assert.equal(init.sandboxTestOtpHint, '482913');
  assert.equal(init.trustGateCase.challenge?.primaryChannel, 'sms');
  assert.equal(init.trustGateCase.challenge?.fallbackChannel, 'voice');

  const verify = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '482913',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
    autoExecuteIfAuthorized: true,
  });

  assert.equal(verify.verified, true);
  assert.equal(verify.httpStatus, 200);
  assert.equal(verify.trustGateCase?.challenge?.verificationStatus, 'verified');
  assert.equal(verify.trustGateCase?.policyEvaluation?.outcome, 'authorized');
  assert.equal(verify.trustGateCase?.resolution.status, 'executed');
  assert.ok(verify.trustGateCase?.resolution.referenceCode?.startsWith('ACC-'));
  assert.equal(verify.trustGateCase?.timeline.length, 7);
  assert.equal(verify.trustGateCase?.timeline[6].status, 'completed');

  // Security check: raw OTP must NEVER appear anywhere in the audit trail
  const serializedAudit = JSON.stringify(verify.trustGateCase?.auditTrail ?? []);
  assert.equal(serializedAudit.includes('482913'), false);
});

test('Scenario 2: Invalid OTP fails verification, increments attempts, and blocks operational execution', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'Locked out of my apartment, lost key.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '731904' },
  });

  const failed = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '000000',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
  });

  assert.equal(failed.verified, false);
  assert.equal(failed.httpStatus, 400);
  assert.equal(failed.trustGateCase?.challenge?.verificationStatus, 'failed_invalid_otp');
  assert.equal(failed.trustGateCase?.challenge?.attemptsUsed, 1);
  assert.equal(failed.trustGateCase?.resolution.status, 'blocked');

  // Hard invariant: LLM or caller cannot bypass verification to execute access grant
  assert.throws(
    () =>
      orchestrator.executeOperationalResolution({
        incidentId: opened.incidentId,
        executedBy: 'LLM-Bypass-Attempt',
      }),
    UnauthorizedOperationalActionError
  );
});

test('Scenario 3: Expired OTP is rejected with HTTP 410 and keeps apartment access blocked', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();
  let fakeNow = Date.now();

  const opened = orchestrator.openCase({
    guestMessage: 'Lost my key outside Berlin Apartment 108.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: {
      fixedSandboxOtpForTest: '551122',
      customTtlMs: 30_000,
      nowFn: () => fakeNow,
    },
  });

  // Advance time past TTL
  fakeNow += 35_000;

  const expired = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '551122',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
    overrides: { nowFn: () => fakeNow },
  });

  assert.equal(expired.verified, false);
  assert.equal(expired.httpStatus, 410);
  assert.equal(expired.trustGateCase?.challenge?.verificationStatus, 'failed_expired');
  assert.equal(expired.trustGateCase?.resolution.status, 'blocked');
});

test('Scenario 4: Repeated OTP attempts lock challenge at retry limit AND prevent OTP replay after consumption', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  // Part A: Retry limit enforcement
  const lockedCase = orchestrator.openCase({
    guestMessage: 'Locked outside apartment, lost key.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const initA = await orchestrator.initiateVerification({
    incidentId: lockedCase.incidentId,
    overrides: { fixedSandboxOtpForTest: '884411', customMaxAttempts: 3 },
  });
  const chIdA = initA.trustGateCase.challenge!.challengeId;

  for (let i = 1; i <= 3; i++) {
    const attempt = await orchestrator.verifyOtpAndEvaluate({
      challengeId: chIdA,
      code: `11111${i}`,
      guestId: guest.id,
      bookingId: activeBooking.id,
      incidentId: lockedCase.incidentId,
      sessionId: lockedCase.sessionId,
    });
    assert.equal(attempt.verified, false);
    if (i < 3) {
      assert.equal(attempt.httpStatus, 400);
    } else {
      assert.equal(attempt.httpStatus, 429);
      assert.equal(attempt.trustGateCase?.challenge?.verificationStatus, 'failed_max_attempts');
    }
  }

  // Even presenting the right OTP after lockout must be rejected
  const afterLock = await orchestrator.verifyOtpAndEvaluate({
    challengeId: chIdA,
    code: '884411',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: lockedCase.incidentId,
    sessionId: lockedCase.sessionId,
  });
  assert.equal(afterLock.verified, false);
  assert.equal(afterLock.httpStatus, 429);

  // Part B: Replay prevention on already consumed OTP
  const replayCase = orchestrator.openCase({
    guestMessage: 'Locked outside apartment, need temporary code.',
    guest,
    booking: activeBooking,
    apartment,
  });
  const initB = await orchestrator.initiateVerification({
    incidentId: replayCase.incidentId,
    overrides: { fixedSandboxOtpForTest: '246810' },
  });
  const chIdB = initB.trustGateCase.challenge!.challengeId;

  const firstUse = await orchestrator.verifyOtpAndEvaluate({
    challengeId: chIdB,
    code: '246810',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: replayCase.incidentId,
    sessionId: replayCase.sessionId,
  });
  assert.equal(firstUse.verified, true);

  const replayAttempt = await orchestrator.verifyOtpAndEvaluate({
    challengeId: chIdB,
    code: '246810',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: replayCase.incidentId,
    sessionId: replayCase.sessionId,
  });
  assert.equal(replayAttempt.verified, false);
  assert.equal(replayAttempt.httpStatus, 409);
});

test('Scenario 5: Challenge bound to wrong booking is rejected with enumeration-safe opaque error', async () => {
  const { guest, activeBooking, cancelledBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'Locked out of apartment 108.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '909090' },
  });

  const wrongBookingResult = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '909090',
    guestId: guest.id,
    bookingId: cancelledBooking.id, // Wrong booking!
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
  });

  const unknownChallengeResult = await orchestrator.verifyOtpAndEvaluate({
    challengeId: 'tgv_nonexistent_challenge_id',
    code: '909090',
    guestId: guest.id,
    bookingId: cancelledBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
  });

  assert.equal(wrongBookingResult.verified, false);
  assert.equal(wrongBookingResult.httpStatus, 403);
  assert.equal(wrongBookingResult.trustGateCase, undefined);
  // Enumeration protection: identical HTTP status and message as unknown challenge
  assert.equal(wrongBookingResult.httpStatus, unknownChallengeResult.httpStatus);
  assert.equal(wrongBookingResult.publicMessage, unknownChallengeResult.publicMessage);
});

test('Scenario 6: Successful identity verification on a cancelled booking results in DENIED authorization', async () => {
  const { guest, cancelledBooking, cancelledApt, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'I am locked outside Berlin Apartment 204, please send me the keybox code.',
    guest,
    booking: cancelledBooking, // Status = 'cancelled' & different guest name
    apartment: cancelledApt,
  });

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '314159' },
  });

  const verify = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '314159',
    guestId: guest.id,
    bookingId: cancelledBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
    autoExecuteIfAuthorized: true,
  });

  // Identity verification SUCCEEDED, yet Authorization Policy DENIED the action
  assert.equal(verify.verified, true);
  assert.equal(verify.trustGateCase?.challenge?.verificationStatus, 'verified');
  assert.equal(verify.trustGateCase?.policyEvaluation?.outcome, 'denied');
  assert.equal(verify.trustGateCase?.resolution.status, 'denied');

  // Hard invariant: cannot execute a denied action
  assert.throws(
    () =>
      orchestrator.executeOperationalResolution({
        incidentId: opened.incidentId,
        executedBy: 'OpsOverrideAttempt',
      }),
    UnauthorizedOperationalActionError
  );
});

test('Scenario 7: Verification service unavailable returns HTTP 503 state and keeps sensitive access blocked', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'Locked outside Berlin Apartment 108, lost my key.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { forceServiceUnavailable: true },
  });

  assert.equal(init.serviceUnavailable, true);
  assert.equal(init.trustGateCase.challenge?.verificationStatus, 'service_unavailable');
  assert.equal(init.trustGateCase.challenge?.deliveryStatus, 'service_unavailable');
  assert.equal(init.trustGateCase.resolution.status, 'blocked');

  assert.throws(
    () =>
      orchestrator.executeOperationalResolution({
        incidentId: opened.incidentId,
        executedBy: 'FallbackAttempt',
      }),
    UnauthorizedOperationalActionError
  );
});

test('Scenario 8: Duplicate verification request within cooldown reuses active challenge and logs audit event', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage: 'Locked outside apartment, lost key.',
    guest,
    booking: activeBooking,
    apartment,
  });

  const first = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '616161', customCooldownMs: 60_000 },
  });
  const second = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '727272', customCooldownMs: 60_000 },
  });

  assert.equal(first.duplicateReused, false);
  assert.equal(second.duplicateReused, true);
  assert.equal(second.trustGateCase.challenge?.challengeId, first.trustGateCase.challenge?.challengeId);
  assert.ok(
    second.trustGateCase.auditTrail.some((ev) => ev.eventType === 'verification_duplicate_prevented')
  );
});

test('Scenario 9: Sensitive action lacking automated policy requires human Operations Manager approval before execution', async () => {
  const { guest, activeBooking, apartment, orchestrator } = createFreshHarness();

  const opened = orchestrator.openCase({
    guestMessage:
      'I lost my keys and the deadbolt jammed. Please dispatch an emergency locksmith to drill and replace the lock cylinder.',
    guest,
    booking: activeBooking,
    apartment,
  });

  assert.equal(opened.riskAssessment.actionType, 'emergency_locksmith_dispatch');
  assert.equal(opened.riskAssessment.riskLevel, 'critical');
  assert.equal(opened.riskAssessment.hasApprovedAutomatedPolicy, false);
  assert.equal(opened.riskAssessment.requiresHumanApproval, true);

  const init = await orchestrator.initiateVerification({
    incidentId: opened.incidentId,
    overrides: { fixedSandboxOtpForTest: '454545' },
  });

  const verify = await orchestrator.verifyOtpAndEvaluate({
    challengeId: init.trustGateCase.challenge!.challengeId,
    code: '454545',
    guestId: guest.id,
    bookingId: activeBooking.id,
    incidentId: opened.incidentId,
    sessionId: opened.sessionId,
    autoExecuteIfAuthorized: true,
  });

  // Verified, yet awaiting human approval — NOT auto-executed
  assert.equal(verify.verified, true);
  assert.equal(verify.trustGateCase?.challenge?.verificationStatus, 'verified');
  assert.equal(verify.trustGateCase?.policyEvaluation?.outcome, 'awaiting_approval');
  assert.equal(verify.trustGateCase?.resolution.status, 'awaiting_human_approval');

  // Execution must be blocked prior to human approval
  assert.throws(
    () =>
      orchestrator.executeOperationalResolution({
        incidentId: opened.incidentId,
        executedBy: 'PrematureExecutor',
      }),
    UnauthorizedOperationalActionError
  );

  // Operations Manager approves
  const approved = orchestrator.recordHumanApproval({
    incidentId: opened.incidentId,
    decision: 'approved',
    decidedBy: 'Lena Vogt (Operations Manager)',
    decidedByRole: 'ops_agent',
    reason: 'Verified active stay and approved certified Berlin locksmith dispatch.',
  });
  assert.equal(approved.humanApproval?.decision, 'approved');

  // Now execution succeeds
  const executed = orchestrator.executeOperationalResolution({
    incidentId: opened.incidentId,
    executedBy: 'Lena Vogt (Operations Manager)',
  });
  assert.equal(executed.resolution.status, 'executed');
  assert.ok(executed.resolution.referenceCode?.startsWith('LKS-'));
});

test('Scenario 10: End-to-end HTTP incident resolution through existing Arbio tickets + TrustGate API + signed webhook', async () => {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use('/api/v1', v1Router);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    // Reset state cleanly
    await fetch(`${base}/api/v1/conflicts/reset`, {
      method: 'POST',
      headers: { 'X-Arbio-Role': 'admin' },
    });

    // Step 1: Guest submits lost-key lockout via existing Arbio conversational ticket endpoint
    const createRes = await fetch(`${base}/api/v1/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Arbio-Role': 'customer' },
      body: JSON.stringify({
        customerId: 'gst-weber-02',
        apartmentId: 'apt-ber-108',
        bookingId: 'BK-2026-1089',
        complaint:
          'I am locked outside Berlin Apartment 108 because I lost my key. Can you send me the emergency keybox access code?',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ticket: { id: string; state: string; trustGate?: { incidentId: string; bookingId: string; sessionId: string } };
    };
    assert.ok(created.ticket.trustGate);
    assert.equal(created.ticket.trustGate.bookingId, 'BK-2026-1089');

    // Step 2: Initiate Vonage Verify v2 challenge (sandbox mock mode)
    const initRes = await fetch(`${base}/api/v1/trustgate/verifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incidentId: created.ticket.trustGate.incidentId }),
    });
    assert.equal(initRes.status, 201);
    const initJson = (await initRes.json()) as {
      sandboxTestOtpHint?: string;
      trustGateCase: {
        challenge: { challengeId: string; vonageRequestId: string };
        providerMode: string;
      };
    };
    assert.equal(initJson.trustGateCase.providerMode, 'vonage_sandbox_mock');
    assert.ok(initJson.sandboxTestOtpHint && /^\d{6}$/.test(initJson.sandboxTestOtpHint));

    // Step 2b: Verify Voice fallback endpoint works
    const fallbackRes = await fetch(
      `${base}/api/v1/trustgate/verifications/${initJson.trustGateCase.challenge.challengeId}/fallback-voice`,
      { method: 'POST' }
    );
    assert.equal(fallbackRes.status, 200);

    // Step 2c: Verify signed Vonage webhook validation (reject invalid signature, accept valid HMAC-SHA256)
    const prevSecret = process.env.VONAGE_SIGNATURE_SECRET;
    process.env.VONAGE_SIGNATURE_SECRET = 'test_vonage_webhook_secret_123';
    try {
      const webhookBody = JSON.stringify({
        request_id: initJson.trustGateCase.challenge.vonageRequestId,
        status: 'delivered',
        channel: 'voice',
      });
      const badHook = await fetch(`${base}/api/v1/trustgate/webhooks/vonage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Vonage-Signature': 'sha256=invalid_sig',
        },
        body: webhookBody,
      });
      assert.equal(badHook.status, 401);

      const goodSig = crypto
        .createHmac('sha256', process.env.VONAGE_SIGNATURE_SECRET)
        .update(webhookBody, 'utf8')
        .digest('hex');
      const goodHook = await fetch(`${base}/api/v1/trustgate/webhooks/vonage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Vonage-Signature': `sha256=${goodSig}`,
        },
        body: webhookBody,
      });
      assert.equal(goodHook.status, 200);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.VONAGE_SIGNATURE_SECRET;
      } else {
        process.env.VONAGE_SIGNATURE_SECRET = prevSecret;
      }
    }

    // Step 3: Verify OTP through API -> triggers policy evaluation & authorized operational resolution
    const checkRes = await fetch(
      `${base}/api/v1/trustgate/verifications/${initJson.trustGateCase.challenge.challengeId}/check`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: initJson.sandboxTestOtpHint,
          guestId: 'gst-weber-02',
          bookingId: 'BK-2026-1089',
          incidentId: created.ticket.trustGate.incidentId,
          sessionId: created.ticket.trustGate.sessionId,
          autoExecuteIfAuthorized: true,
        }),
      }
    );
    assert.equal(checkRes.status, 200);
    const checked = (await checkRes.json()) as {
      verified: boolean;
      trustGateCase: {
        policyEvaluation: { outcome: string };
        resolution: { status: string; referenceCode?: string };
        timeline: Array<{ stageKey: string; status: string }>;
        auditTrail: Array<{ summary: string; metadata?: Record<string, unknown> }>;
      };
    };
    assert.equal(checked.verified, true);
    assert.equal(checked.trustGateCase.policyEvaluation.outcome, 'authorized');
    assert.equal(checked.trustGateCase.resolution.status, 'executed');
    assert.ok(checked.trustGateCase.resolution.referenceCode);
    assert.equal(checked.trustGateCase.timeline.length, 7);

    // Step 4: Verify ticket in Arbio store transitioned to Resolved & zero raw OTP in audit trail
    const ticketRes = await fetch(`${base}/api/v1/tickets/${created.ticket.id}`);
    const ticketJson = (await ticketRes.json()) as { ticket: { state: string } };
    assert.equal(ticketJson.ticket.state, 'Resolved');
    assert.equal(
      JSON.stringify(checked.trustGateCase.auditTrail).includes(initJson.sandboxTestOtpHint!),
      false
    );

    // Clean up global singleton state
    trustGateService.resetAll();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
