import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';

process.env.ARBIO_DISABLE_FILE_PERSISTENCE = 'true';

import { conflictRouter } from '../server/conflict/conflictRouter.js';
import { REFERENCE_DEMO_PROMPT } from '../server/conflict/conflictSeed.js';
import {
  ALLOWED_TICKET_TRANSITIONS,
  assertValidTicketTransition,
  CONFLICT_TICKET_STATES,
  TicketStateTransitionError,
} from '../server/conflict/ticketStateMachine.js';

let server: http.Server;
let baseUrl = '';

async function reqJson(
  path: string,
  options: RequestInit & { headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, headers: res.headers, body };
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api/v1', conflictRouter);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Unit: Conflict Ticket State Machine', () => {
  it('defines all 12 lifecycle states and enforces valid edges', () => {
    assert.equal(CONFLICT_TICKET_STATES.length, 12);
    assert.deepEqual(ALLOWED_TICKET_TRANSITIONS.Closed, []);
    assert.throws(
      () => assertValidTicketTransition('Submitted', 'Closed'),
      TicketStateTransitionError
    );
    assert.throws(
      () => assertValidTicketTransition('AwaitingApproval', 'Executing'),
      TicketStateTransitionError
    );
    assert.throws(
      () =>
        assertValidTicketTransition('Approved', 'Executing', {
          hasManagerApproval: false,
        }),
      TicketStateTransitionError
    );
  });
});

describe('E2E: Berlin Apartment 204 Reference Conflict & Resolution Workflow', () => {
  it('executes full end-to-end owner conflict workflow across all 12 API contracts without external API dependencies', async () => {
    // Clean seed reset
    const reset = await reqJson('/api/v1/conflicts/reset', {
      method: 'POST',
      headers: { 'x-arbio-role': 'admin' },
    });
    assert.equal(reset.status, 200);

    // 1. Submit owner complaint with Idempotency-Key
    const idemKey = `berlin-204-${Date.now()}`;
    const createRes = await reqJson('/api/v1/tickets', {
      method: 'POST',
      headers: {
        'x-arbio-role': 'owner',
        'x-arbio-tenant-id': 'tenant-lindner-ber',
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({
        customerId: 'own-lindner-01',
        apartmentId: 'apt-ber-204',
        bookingId: 'BK-2026-1042',
        complaint: REFERENCE_DEMO_PROMPT,
        skipExternalAi: true,
        skipExternalKnowledge: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const ticket = createRes.body.ticket;
    assert.equal(ticket.state, 'AwaitingApproval');
    assert.equal(ticket.apartment.name, 'Berlin Apartment 204');
    assert.equal(ticket.booking.id, 'BK-2026-1042');
    assert.equal(ticket.provider.name, 'BerlinSparkle Cleaning GmbH');

    // Verify Idempotency-Key prevents duplicate creation
    const dupRes = await reqJson('/api/v1/tickets', {
      method: 'POST',
      headers: {
        'x-arbio-role': 'owner',
        'x-arbio-tenant-id': 'tenant-lindner-ber',
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({
        customerId: 'own-lindner-01',
        complaint: REFERENCE_DEMO_PROMPT,
        skipExternalAi: true,
        skipExternalKnowledge: true,
      }),
    });
    assert.equal(dupRes.status, 201);
    assert.equal(dupRes.headers.get('x-idempotent-replay'), 'true');
    assert.equal(dupRes.body.ticket.id, ticket.id);

    // 2. Verify GET list, detail, evidence, analysis, resolution, timeline
    const listRes = await reqJson('/api/v1/tickets', { headers: { 'x-arbio-role': 'ops_agent' } });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.total, 1);

    const detailRes = await reqJson(`/api/v1/tickets/${ticket.id}`, {
      headers: { 'x-arbio-role': 'owner', 'x-arbio-tenant-id': 'tenant-lindner-ber' },
    });
    assert.equal(detailRes.status, 200);

    // Tenant isolation check: another owner tenant gets 403
    const crossTenantRes = await reqJson(`/api/v1/tickets/${ticket.id}`, {
      headers: { 'x-arbio-role': 'owner', 'x-arbio-tenant-id': 'tenant-krause-ber' },
    });
    assert.equal(crossTenantRes.status, 403);
    assert.equal(crossTenantRes.body.error, 'TENANT_ISOLATION_VIOLATION');

    const evRes = await reqJson(`/api/v1/tickets/${ticket.id}/evidence`);
    assert.equal(evRes.status, 200);
    assert.ok(evRes.body.evidence.length >= 6);
    assert.ok(evRes.body.entityGraph.some((e: any) => e.relation === 'OWNS'));
    assert.ok(evRes.body.entityGraph.some((e: any) => e.relation === 'ASSIGNED_TO'));

    const analysisRes = await reqJson(`/api/v1/tickets/${ticket.id}/analysis`);
    assert.equal(analysisRes.status, 200);
    assert.equal(analysisRes.body.financialImpact.affectedNights, 4);
    assert.equal(analysisRes.body.financialImpact.grossBookingRevenueEur, 860);
    assert.equal(analysisRes.body.financialImpact.estimatedLostRevenueEur, 688);
    assert.equal(analysisRes.body.financialImpact.isApprovedCompensation, false);
    assert.ok(analysisRes.body.rootCause.confirmedFacts.length >= 3);
    assert.ok(analysisRes.body.rootCause.hypothesesAndGaps.length >= 1);

    const resSub = await reqJson(`/api/v1/tickets/${ticket.id}/resolution`);
    assert.equal(resSub.status, 200);
    assert.equal(resSub.body.proposal.requiresManagerApproval, true);
    assert.ok(resSub.body.proposal.referencedPolicyCodes.includes('POL-FIN-01'));

    // 3. Governance Guard: Executing BEFORE manager approval MUST fail with 403
    const prematureExec = await reqJson(`/api/v1/tickets/${ticket.id}/execute`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({}),
    });
    assert.equal(prematureExec.status, 403);
    assert.equal(prematureExec.body.error, 'APPROVAL_REQUIRED_BEFORE_EXECUTION');

    // 4. Manager requests more evidence -> EvidencePending -> Owner replies -> AwaitingApproval
    const reqEv = await reqJson(`/api/v1/tickets/${ticket.id}/reject`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        requestMoreEvidence: true,
        reason: 'Confirm payout destination preference.',
      }),
    });
    assert.equal(reqEv.status, 200);
    assert.equal(reqEv.body.ticket.state, 'EvidencePending');

    const ownerReply = await reqJson(`/api/v1/tickets/${ticket.id}/messages`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'owner', 'x-arbio-tenant-id': 'tenant-lindner-ber' },
      body: JSON.stringify({
        message: 'Apply approved compensation to my next monthly owner payout statement.',
      }),
    });
    assert.equal(ownerReply.status, 200);
    assert.equal(ownerReply.body.ticket.state, 'AwaitingApproval');

    // 5. Manager approves (with modification from €688 -> €700)
    const approveRes = await reqJson(`/api/v1/tickets/${ticket.id}/approve`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent', 'x-arbio-actor-name': 'Lena Vogt' },
      body: JSON.stringify({
        modifiedCompensationEur: 700,
        notes: 'Approved €700 net credit + backup cleaning & vendor SLA escalation.',
      }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.ticket.state, 'Approved');
    assert.equal(approveRes.body.ticket.proposal.recommendedCompensationEur, 700);

    // 6. Test ExecutionFailed retry path, then complete authorized execution -> Closed
    const failExec = await reqJson(`/api/v1/tickets/${ticket.id}/execute`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({ simulateExecutionFailure: true, skipExternalSync: true }),
    });
    assert.equal(failExec.status, 502);
    assert.equal(failExec.body.ticket.state, 'ExecutionFailed');

    const execRes = await reqJson(`/api/v1/tickets/${ticket.id}/execute`, {
      method: 'POST',
      headers: {
        'x-arbio-role': 'ops_agent',
        'Idempotency-Key': `exec-retry-${Date.now()}`,
      },
      body: JSON.stringify({ skipExternalSync: true }),
    });
    assert.equal(execRes.status, 200);
    assert.equal(execRes.body.ticket.state, 'Closed');
    assert.ok(execRes.body.correctiveTask.id.startsWith('CLN-CORR-'));
    assert.ok(
      execRes.body.receipts.some(
        (r: any) =>
          r.executionMode === 'sandbox_simulation' && r.detail.includes('[SANDBOX SIMULATION]')
      )
    );
    assert.ok(execRes.body.notification.title.includes('€700'));
    assert.match(execRes.body.learningRecord.patternSummary, /BerlinSparkle Cleaning GmbH/);
    assert.ok(execRes.body.learningRecord.recurringIncidentCount30d >= 3);

    // 7. Verify timeline, operations analytics, and related incidents endpoints
    const timelineRes = await reqJson(`/api/v1/tickets/${ticket.id}/timeline`);
    assert.equal(timelineRes.status, 200);
    assert.ok(timelineRes.body.timeline.length >= 10);

    const analyticsRes = await reqJson('/api/v1/operations/analytics');
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.resolvedOrClosedCount, 1);
    assert.equal(analyticsRes.body.totalApprovedCompensationEur, 700);

    const relatedRes = await reqJson('/api/v1/knowledge/related-incidents');
    assert.equal(relatedRes.status, 200);
    assert.ok(
      relatedRes.body.providerPatterns.some(
        (p: any) =>
          p.provider.id === 'prov-berlinsparkle' && p.slaBreachThresholdReached === true
      )
    );
  });
});
