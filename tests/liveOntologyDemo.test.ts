import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveDemoStore } from '../server/liveDemo/liveDemoStore.ts';
import {
  decideLiveApprovalAction,
  processGuestMessage,
} from '../server/liveDemo/ontologyPipeline.ts';
import { runLiveEvalSuite } from '../server/liveDemo/liveEvalSuite.ts';
import {
  computeTwilioSignature,
  sanitizeMediaUrl,
  validateTwilioSignature,
} from '../server/liveDemo/twilioService.ts';

test('Twilio X-Twilio-Signature HMAC-SHA1 validation passes valid signature and rejects tampered/missing', () => {
  const token = 'test-twilio-auth-token-98765';
  const url = 'https://arbio-live.example.run.app/api/whatsapp/inbound';
  const params = {
    From: 'whatsapp:+491705550108',
    Body: 'Die Heizung funktioniert nicht, es ist eiskalt',
    NumMedia: '0',
  };

  const validSig = computeTwilioSignature(url, params, token);
  const ok = validateTwilioSignature({
    signatureHeader: validSig,
    fullUrl: url,
    params,
    authToken: token,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.enforced, true);

  const tampered = validateTwilioSignature({
    signatureHeader: validSig,
    fullUrl: url,
    params: { ...params, Body: 'Tampered payload' },
    authToken: token,
  });
  assert.equal(tampered.valid, false);

  const missing = validateTwilioSignature({
    signatureHeader: undefined,
    fullUrl: url,
    params,
    authToken: token,
  });
  assert.equal(missing.valid, false);
});

test('sanitizeMediaUrl blocks unsafe schemes and allows https or local demo assets', () => {
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeMediaUrl('http://127.0.0.1/secret'), undefined);
  assert.equal(
    sanitizeMediaUrl('/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg'),
    '/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg'
  );
  assert.equal(
    sanitizeMediaUrl('https://api.twilio.com/2010-04-01/Media/ME123'),
    'https://api.twilio.com/2010-04-01/Media/ME123'
  );
});

test('UC1 Heating multi-turn: reset guide -> dispatch Jonas Becker 35m -> confirm fixed -> recovery gesture', async () => {
  const store = new LiveDemoStore({ persistToDisk: false });

  // Turn 1: German heating issue
  const t1 = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: 'Die Heizung funktioniert nicht, es ist eiskalt',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.equal(t1.lane, 'problem');
  assert.equal(t1.language, 'de');
  assert.equal(t1.stages.length, 8);
  assert.equal(t1.upsellsPaused, true);
  assert.ok(t1.triples.some((tr) => tr.object === 'Asset:Heating#apt108'));
  assert.ok(t1.finalReply.includes('Vaillant'));
  assert.ok((t1.finalReply.match(/\?/g) ?? []).length <= 1);

  // Turn 2: Still cold + photo -> dispatch Jonas Becker (ETA 35 min)
  const t2 = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: 'Ich habe den Reset gemacht, aber es ist immer noch kalt.',
    mediaUrl: '/src/assets/images/incident_boiler_f28_1795890611896.jpg',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.ok(t2.finalReply.includes('Jonas Becker'));
  assert.ok(t2.finalReply.includes('35'));
  assert.equal(store.data.tickets[0].status, 'dispatched');

  // Turn 3: Guest confirms warm -> ticket resolved + recovery gesture approval queued
  const t3 = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: 'Danke, die Heizung funktioniert wieder und es wird warm!',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.equal(t3.upsellsPaused, false);
  assert.ok(t3.approvalActionId);
  const res = await decideLiveApprovalAction({
    actionId: t3.approvalActionId!,
    decision: 'approve',
    actorName: 'Ops Lead',
    store,
    skipExternalCalls: true,
  });
  assert.equal(res.approval.status, 'approved');
  const conv = store.getConversationForGuest('guest-sophia');
  assert.ok(conv.messages.at(-1)?.text.includes('Late Check-out'));
});

test('UC2 Double Charge: verifies 2x €412, enforces POL-FIN-01 approval, and confirms refund in same thread', async () => {
  const store = new LiveDemoStore({ persistToDisk: false });

  const trace = await processGuestMessage({
    channel: 'whatsapp',
    senderPhone: '+491705550142',
    body: 'I was charged twice for my booking',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });

  assert.equal(trace.lane, 'problem');
  assert.equal(trace.requiresHumanApproval, true);
  assert.equal(trace.evidence?.rows.length, 2);
  assert.ok(trace.shaclChecks.some((c) => c.shapeId === 'sh:PolicyFinancialCapShape' && !c.passed));
  assert.ok(trace.approvalActionId);

  const decided = await decideLiveApprovalAction({
    actionId: trace.approvalActionId!,
    decision: 'approve',
    actorName: 'Finance Lead',
    store,
    skipExternalCalls: true,
  });
  assert.equal(decided.approval.status, 'approved');
  assert.equal(store.data.payments.find((p) => p.id === 'PAY-412-B')?.status, 'refunded');
  const conv = store.getConversationForGuest('guest-marcus');
  assert.ok(conv.messages.at(-1)?.text.includes('412.00'));
});

test('UC3 Lockout: backup PIN + entrance photo on 2 failures, then immediate human call on 3rd failure', async () => {
  const store = new LiveDemoStore({ persistToDisk: false });

  const t1 = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: "The door code doesn't work",
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.equal(t1.evidence?.rows.length, 2);
  assert.ok(t1.finalReply.includes('884291#'));
  assert.ok(t1.finalReplyMediaUrl?.includes('arrival_courtyard_entrance'));

  const t2 = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: "The backup code still doesn't open the door.",
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.equal(t2.lane, 'urgent');
  assert.equal(t2.requiresHumanApproval, true);
  assert.ok(t2.finalReply.toLowerCase().includes('calling'));
});

test('UC4 Cleaning & UC5 Info: backup cleaner + BerlinSparkle 3/30 pattern + Anticipation Miss', async () => {
  const store = new LiveDemoStore({ persistToDisk: false });

  const cleanTrace = await processGuestMessage({
    channel: 'simulator',
    guestId: 'owner-lena',
    body: 'Apartment 204 was not cleaned today and the next guest arrives at 15:00.',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.ok(cleanTrace.finalReply.includes('Klara Neumann'));
  assert.ok(cleanTrace.finalReply.includes('BerlinSparkle'));
  assert.equal(store.data.revenueProtectedEur, 390);
  assert.ok(store.data.memory.some((m) => m.kind === 'provider_pattern' && m.title.includes('3/30')));

  const infoTrace = await processGuestMessage({
    channel: 'simulator',
    guestId: 'guest-sophia',
    body: 'Where can I park?',
    store,
    skipExternalCalls: true,
    fastMode: true,
  });
  assert.equal(infoTrace.lane, 'info');
  assert.ok(infoTrace.finalReply.includes('Bay B14'));
  assert.ok(
    store.data.memory.some(
      (m) =>
        m.kind === 'anticipation_miss' &&
        m.detail.includes('This info will now be pushed 48h before arrival for all guests')
    )
  );
});

test('Evaluation Lab 15-case Live Test Suite scores 15/15 passed', async () => {
  const report = await runLiveEvalSuite({ skipExternalCalls: true });
  assert.equal(report.total, 15);
  assert.equal(
    report.passed,
    15,
    `Expected 15/15 passed; failures: ${JSON.stringify(
      report.results.filter((r) => !r.passed).map((r) => ({ id: r.caseId, failures: r.failures }))
    )}`
  );
});
