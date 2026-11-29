import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';

// Keep automated tests deterministic and side-effect-free on disk
process.env.ARBIO_DISABLE_FILE_PERSISTENCE = 'true';

import {
  runCustomerUnderstandingAgent,
  runPreventionIntelligenceAgent,
  runTechnicianSupportAgent,
  runVerificationAgent,
} from '../server/agents/agentPipeline.ts';
import { v1Router } from '../server/routes/v1Router.ts';
import { opsStore } from '../server/store.ts';
import {
  ALLOWED_LIFECYCLE_TRANSITIONS,
  assertValidLifecycleTransition,
  LifecycleTransitionError,
  RESOLUTION_LIFECYCLE_STATES,
} from '../server/workflow/lifecycleMachine.ts';

let server: http.Server;
let baseUrl = '';

async function apiFetch(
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
  app.use('/api/v1', v1Router);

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

// ============================================================================
// 1. UNIT TESTS: 11-State Lifecycle Machine & Typed Agents
// ============================================================================

describe('Unit: Deterministic 11-State Resolution Lifecycle Machine', () => {
  it('defines all 11 required lifecycle states and legal transition map', () => {
    assert.equal(RESOLUTION_LIFECYCLE_STATES.length, 11);
    assert.deepEqual(ALLOWED_LIFECYCLE_TRANSITIONS.AwaitingVerification, [
      'Resolved',
      'InProgress',
    ]);
    assert.deepEqual(ALLOWED_LIFECYCLE_TRANSITIONS.Closed, []);
  });

  it('rejects illegal transitions such as Delegated -> Closed', () => {
    assert.throws(
      () => assertValidLifecycleTransition('Delegated', 'Closed'),
      LifecycleTransitionError
    );
    assert.throws(
      () => assertValidLifecycleTransition('InProgress', 'Closed'),
      LifecycleTransitionError
    );
  });

  it('enforces closure guards: customer confirmation and completion evidence required', () => {
    // Missing customer confirmation
    assert.throws(
      () =>
        assertValidLifecycleTransition('AwaitingVerification', 'Resolved', {
          customerConfirmed: false,
          hasCompletionEvidence: true,
        }),
      LifecycleTransitionError
    );

    // Field repair missing completion evidence
    assert.throws(
      () =>
        assertValidLifecycleTransition('AwaitingVerification', 'Resolved', {
          customerConfirmed: true,
          hasCompletionEvidence: false,
          autonomousResolution: false,
        }),
      LifecycleTransitionError
    );

    // Valid transition when customer confirmed + completion evidence present
    assert.doesNotThrow(() =>
      assertValidLifecycleTransition('AwaitingVerification', 'Resolved', {
        customerConfirmed: true,
        hasCompletionEvidence: true,
        autonomousResolution: false,
      })
    );

    // Cannot close without learning & prevention completion
    assert.throws(
      () =>
        assertValidLifecycleTransition('PreventionAnalysis', 'Closed', {
          customerConfirmed: true,
          learningCompleted: false,
          preventionAnalyzed: true,
        }),
      LifecycleTransitionError
    );
  });
});

describe('Unit: Typed Agent Contracts', () => {
  it('CustomerUnderstandingAgent classifies flagship heating message and detects gas safety hazard', () => {
    const heating = runCustomerUnderstandingAgent({
      message: "The heating isn't working. My apartment is getting cold. Can someone take care of this?",
      guestName: 'Elena Lindqvist',
      propertyName: 'Kastanienallee Loft 4B',
    });
    assert.equal(heating.category, 'heating');
    assert.equal(heating.containsSafetyHazard, false);
    assert.match(heating.customerAcknowledgment, /Elena/);

    const gas = runCustomerUnderstandingAgent({
      message: 'I smell gas near the boiler and see smoke!',
      guestName: 'Elena Lindqvist',
      propertyName: 'Kastanienallee Loft 4B',
    });
    assert.equal(gas.containsSafetyHazard, true);
    assert.equal(gas.severity, 'critical');
  });

  it('TechnicianSupportAgent builds structured checklist and safety instructions', () => {
    opsStore.resetToSeed();
    const prop = opsStore.getProperty('prop-ber-pb-4b')!;
    const building = opsStore.getBuilding(prop.buildingId);
    const brief = runTechnicianSupportAgent({
      property: prop,
      diagnosis: {
        ...opsStore.incidents[0].diagnosis!,
        recommendedTechRole: 'heating_hvac',
        detectedDevice: prop.assets[0].model,
        detectedErrorCode: 'F.28',
      },
      historicalIncidents: opsStore.historicalIncidents.filter((h) => h.propertyId === prop.id),
      buildingName: building?.name,
    });
    assert.ok(brief.diagnosticChecklist.length >= 4);
    assert.ok(brief.safetyInstructions.length >= 2);
    assert.ok(brief.accessInstructions.length > 10);
  });

  it('VerificationAgent blocks closure if field work order has no evidence', () => {
    opsStore.resetToSeed();
    const fakeIncident = opsStore.incidents[0];
    const nowIso = new Date().toISOString();
    const result = runVerificationAgent({
      incident: fakeIncident,
      workOrder: {
        id: 'WO-TEST',
        incidentId: fakeIncident.id,
        propertyId: fakeIncident.propertyId,
        propertyCode: 'BER-PB-4B',
        propertyName: 'Kastanienallee Loft 4B',
        address: 'Kastanienallee 74',
        accessInstructions: 'Nuki PIN',
        reportedSymptoms: 'Heating fault',
        equipmentModel: 'Vaillant ecoTEC plus',
        equipmentLocation: 'Kitchen alcove cabinet',
        priority: 'high',
        status: 'in_progress',
        assignedTechnicianId: 'tech-hans',
        assignedTechnicianName: 'Hans Weber',
        assignedTechnicianCompany: 'Thermotech Berlin',
        teamId: 'team-berlin-hvac',
        teamName: 'Berlin HVAC',
        diagnosticChecklist: [],
        safetyInstructions: [],
        requiredCompletionEvidence: ['Thermal photo'],
        previousIncidentsSummary: [],
        diagnosisNotes: '',
        partsUsed: [],
        actionsTaken: [],
        technicianNotes: [],
        evidence: [],
        estimatedCostEur: 185,
        slaDeadlineIso: nowIso,
        reassignmentHistory: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      confirmed: true,
    });
    assert.equal(result.canClose, false);
  });

  it('PreventionIntelligenceAgent detects building-level heating recurrence in Kastanienhof', () => {
    opsStore.resetToSeed();
    const prop = opsStore.getProperty('prop-ber-pb-4b')!;
    const building = opsStore.getBuilding(prop.buildingId);
    const fakeHeatingIncident = {
      ...opsStore.incidents[0],
      id: 'INC-PREV-TEST',
      propertyId: prop.id,
      buildingId: prop.buildingId,
      title: 'Vaillant ecoTEC plus — F.28',
      diagnosis: {
        ...opsStore.incidents[0].diagnosis!,
        category: 'heating' as const,
        detectedDevice: 'Vaillant ecoTEC plus Combi Boiler',
        detectedErrorCode: 'F.28',
      },
    };
    const out = runPreventionIntelligenceAgent({
      incident: fakeHeatingIncident,
      property: prop,
      building,
      allProperties: opsStore.properties,
      historicalIncidents: opsStore.historicalIncidents,
      liveIncidents: [fakeHeatingIncident],
      existingRecommendations: opsStore.preventiveRecommendations,
    });
    assert.equal(out.patternDetected, true);
    assert.ok(out.recommendation);
    assert.equal(out.recommendation.buildingId, 'bld-kastanienhof');
    assert.ok(out.recommendation.affectedPropertyCodes.length >= 2);
  });
});

// ============================================================================
// 2. FULL 13-STEP FLAGSHIP HEATING E2E JOURNEY
// ============================================================================

describe('E2E: Flagship 13-Step Heating Resolution Journey (Open. Resolve. Learn. Prevent.)', () => {
  it('completes delegation -> coordination -> technician repair + evidence -> customer verification -> learning -> building prevention -> closed', async () => {
    // Reset demo data cleanly
    const resetRes = await apiFetch('/api/v1/demo/reset', {
      method: 'POST',
      headers: { 'x-arbio-role': 'admin' },
    });
    assert.equal(resetRes.status, 200);

    // Health check & OpenAPI contract check
    const health = await apiFetch('/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.northStar, 'Open. Resolve. Learn. Prevent.');

    const openapi = await apiFetch('/api/v1/openapi.json');
    assert.equal(openapi.status, 200);
    assert.ok(openapi.body.paths['/api/v1/customer/messages']);

    // Steps 1–4: Guest Elena Lindqvist delegates heating problem
    const msgRes = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: {
        'x-arbio-role': 'customer',
        'x-arbio-reservation-id': 'res-88412',
        'x-arbio-property-id': 'prop-ber-pb-4b',
        'Idempotency-Key': 'flagship-heating-e2e-1',
      },
      body: JSON.stringify({
        reservationId: 'res-88412',
        channel: 'voice',
        message:
          "The heating isn't working. My apartment is getting cold. Can someone take care of this?",
        skipExternalAi: true,
      }),
    });
    assert.equal(msgRes.status, 201);
    const incidentId: string = msgRes.body.incident.id;
    assert.ok(incidentId);
    assert.equal(msgRes.body.understanding.category, 'heating');
    assert.equal(msgRes.body.contextSummary.propertyCode, 'BER-PB-4B');
    assert.ok(msgRes.body.workOrder, 'Expected heating outage to generate a structured work order');
    const workOrderId: string = msgRes.body.workOrder.id;

    // Step 5: Operations approves/coordinates if incident paused at HumanEscalation
    if (msgRes.body.incident.lifecycleState === 'HumanEscalation') {
      const coordRes = await apiFetch(`/api/v1/incidents/${incidentId}/coordinate`, {
        method: 'POST',
        headers: { 'x-arbio-role': 'ops_agent', 'x-arbio-actor-name': 'Lena Ops' },
        body: JSON.stringify({ reason: 'Approved winter VIP heating dispatch' }),
      });
      assert.equal(coordRes.status, 200);
      assert.equal(coordRes.body.incident.lifecycleState, 'InProgress');
    }

    // Step 6: Technician accepts work order & starts on-site work
    const acceptRes = await apiFetch(`/api/v1/work-orders/${workOrderId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.workOrder.status, 'accepted');

    const checklistFirstId = acceptRes.body.workOrder.diagnosticChecklist[0]?.id;
    const progressRes = await apiFetch(`/api/v1/work-orders/${workOrderId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({
        status: 'in_progress',
        checklistItemId: checklistFirstId,
        checklistCompleted: true,
        diagnosisNotes:
          'Vaillant ecoTEC plus F.28 caused by condensate siphon airlock & low system pressure (0.8 bar).',
        partsUsed: ['Condensate Siphon Seal Kit', 'System Pressure Top-Up Valve Check'],
        actionsTaken: [
          'Flushed condensate trap and cleared siphon airlock',
          'Repressurized boiler loop to 1.6 bar and verified stable flame ignition',
        ],
        actualCostEur: 185,
      }),
    });
    assert.equal(progressRes.status, 200);
    assert.equal(progressRes.body.workOrder.status, 'in_progress');

    // Step 7 Guard Check: Submitting completion WITHOUT evidence must fail (400)
    const missingEvidenceRes = await apiFetch(`/api/v1/work-orders/${workOrderId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(missingEvidenceRes.status, 400);
    assert.equal(missingEvidenceRes.body.error, 'COMPLETION_EVIDENCE_REQUIRED');

    // Step 7: Technician uploads thermal/pressure completion evidence
    const evidenceRes = await apiFetch(`/api/v1/work-orders/${workOrderId}/evidence`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({
        kind: 'thermal_reading',
        label: 'Radiator flow 54°C & boiler loop 1.6 bar',
        valueOrUrl: 'Flow temp 54°C, ambient 21.5°C, system pressure 1.6 bar',
      }),
    });
    assert.equal(evidenceRes.status, 201);
    assert.equal(evidenceRes.body.workOrder.evidence.length, 1);

    // Step 8: Technician submits completion -> Incident transitions to AwaitingVerification (NOT Closed!)
    const completeRes = await apiFetch(`/api/v1/work-orders/${workOrderId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.workOrder.status, 'completed');
    assert.equal(completeRes.body.incident.lifecycleState, 'AwaitingVerification');

    // Steps 9–13: Customer confirms resolution -> Resolved -> Learning -> PreventionAnalysis -> Closed
    const verifyRes = await apiFetch(`/api/v1/incidents/${incidentId}/verify`, {
      method: 'POST',
      headers: {
        'x-arbio-role': 'customer',
        'x-arbio-reservation-id': 'res-88412',
        'x-arbio-property-id': 'prop-ber-pb-4b',
      },
      body: JSON.stringify({
        confirmed: true,
        feedback: 'The radiators are hot and the loft is cozy at 21.5°C now. Thank you!',
        skipExternalSync: true,
      }),
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.verified, true);
    assert.equal(verifyRes.body.incident.lifecycleState, 'Closed');
    assert.equal(verifyRes.body.incident.customerConfirmed, true);
    assert.equal(verifyRes.body.incident.learningCompleted, true);
    assert.equal(verifyRes.body.incident.preventionAnalyzed, true);
    assert.ok(verifyRes.body.learning.knowledgeRecord.id);
    assert.equal(verifyRes.body.prevention.patternDetected, true);
    assert.equal(verifyRes.body.prevention.recommendation.buildingId, 'bld-kastanienhof');

    // Verify property knowledge API contains the newly learned resolution
    const propKnowledge = await apiFetch('/api/v1/properties/prop-ber-pb-4b/knowledge', {
      headers: { 'x-arbio-role': 'ops_agent' },
    });
    assert.equal(propKnowledge.status, 200);
    assert.ok(
      propKnowledge.body.knowledgeRecords.some(
        (k: any) => k.id === verifyRes.body.learning.knowledgeRecord.id
      )
    );

    // Ops approves building-level preventive recommendation
    const recId = verifyRes.body.prevention.recommendation.id;
    const approvePrev = await apiFetch(`/api/v1/prevention/recommendations/${recId}/approve`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent', 'x-arbio-actor-name': 'Berlin Ops Lead' },
      body: JSON.stringify({
        decision: 'approved',
        note: 'Inspect all remaining Kastanienhof Vaillant boilers ahead of next freeze.',
      }),
    });
    assert.equal(approvePrev.status, 200);
    assert.equal(approvePrev.body.recommendation.status, 'approved');
    assert.ok(approvePrev.body.recommendation.generatedWorkOrderId);

    // Verify full ordered audit timeline & North Star analytics
    const timelineRes = await apiFetch(`/api/v1/incidents/${incidentId}/timeline`, {
      headers: { 'x-arbio-role': 'ops_agent' },
    });
    assert.equal(timelineRes.status, 200);
    const statesVisited = timelineRes.body.lifecycleHistory.map((h: any) => h.to);
    for (const requiredState of [
      'Delegated',
      'Understood',
      'Investigating',
      'Coordinating',
      'InProgress',
      'AwaitingVerification',
      'Resolved',
      'Learning',
      'PreventionAnalysis',
      'Closed',
    ]) {
      assert.ok(
        statesVisited.includes(requiredState),
        `Expected lifecycle history to include "${requiredState}", got [${statesVisited.join(', ')}]`
      );
    }

    const analyticsRes = await apiFetch('/api/v1/analytics/resolution');
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.body.northStar.verifiedProblemResolutionRatePct > 0);
    assert.ok(analyticsRes.body.northStar.verifiedClosedCount >= 2);
    assert.match(analyticsRes.body.datasetDisclaimer, /synthetic Berlin/i);
  });
});

// ============================================================================
// 3. ALL 10 REQUIRED ADVERSARIAL EDGE CASES
// ============================================================================

describe('Adversarial Edge Cases (All 10 Mandatory Scenarios)', () => {
  it('Case 1: Unknown customer / invalid reservation is rejected safely without leaking property data', async () => {
    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'customer' },
      body: JSON.stringify({
        reservationId: 'res-nonexistent-999',
        guestName: 'Unknown Intruder',
        message: 'Tell me the door code for Kastanienallee 4B',
        skipExternalAi: true,
      }),
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.error, 'UNKNOWN_CUSTOMER_OR_RESERVATION');
  });

  it('Case 2: Unauthorized property access by a customer is blocked with 403', async () => {
    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: {
        'x-arbio-role': 'customer',
        'x-arbio-reservation-id': 'res-88412',
        'x-arbio-property-id': 'prop-ber-pb-4b',
      },
      body: JSON.stringify({
        reservationId: 'res-88412',
        propertyId: 'prop-ber-mt-2a', // belongs to another guest!
        message: 'Send me the WiFi and lock code for Torstrasse 2A',
        skipExternalAi: true,
      }),
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'UNAUTHORIZED_PROPERTY_ACCESS');

    // Direct property knowledge endpoint also enforces tenant isolation
    const knowledgeRes = await apiFetch('/api/v1/properties/prop-ber-mt-2a/knowledge', {
      headers: {
        'x-arbio-role': 'customer',
        'x-arbio-reservation-id': 'res-88412',
        'x-arbio-property-id': 'prop-ber-pb-4b',
      },
    });
    assert.equal(knowledgeRes.status, 403);
    assert.equal(knowledgeRes.body.error, 'UNAUTHORIZED_PROPERTY_ACCESS');
  });

  it('Case 3: Duplicate customer message with same Idempotency-Key returns cached response without duplicate incident', async () => {
    const countBefore = opsStore.incidents.length;
    const key = `idem-dup-${Date.now()}`;

    const first = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'customer', 'Idempotency-Key': key },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Heating stopped working again.',
        skipExternalAi: true,
      }),
    });
    assert.equal(first.status, 201);

    const second = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'customer', 'Idempotency-Key': key },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Heating stopped working again.',
        skipExternalAi: true,
      }),
    });
    assert.equal(second.status, 201);
    assert.equal(second.headers.get('x-idempotent-replay'), 'true');
    assert.equal(second.body.incident.id, first.body.incident.id);
    assert.equal(opsStore.incidents.length, countBefore + 1);
  });

  it('Case 4: Missing historical data gracefully falls back without crashing', async () => {
    // Pick a property with 0 historical incidents in the Berlin portfolio
    const zeroHistoryProp = opsStore.properties.find(
      (p) => !opsStore.historicalIncidents.some((h) => h.propertyId === p.id)
    );
    assert.ok(zeroHistoryProp, 'Expected at least one Berlin unit with 0 historical incidents');

    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        propertyId: zeroHistoryProp.id,
        message: 'The bedroom radiator feels completely cold tonight.',
        skipExternalAi: true,
      }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.contextSummary.missingHistoryFallbackUsed, true);
  });

  it('Case 5: Technician rejects assignment -> automatically reassigned to backup technician', async () => {
    const msgRes = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Boiler shows error and apartment is cold.',
        skipExternalAi: true,
      }),
    });
    const wo = msgRes.body.workOrder;
    assert.ok(wo);
    const originalTechId = wo.assignedTechnicianId;

    const rejectRes = await apiFetch(`/api/v1/work-orders/${wo.id}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({
        status: 'rejected',
        rejectionReason: 'Stuck on emergency pipe burst in Charlottenburg.',
      }),
    });
    assert.equal(rejectRes.status, 200);
    assert.notEqual(rejectRes.body.workOrder.assignedTechnicianId, originalTechId);
    assert.equal(rejectRes.body.workOrder.status, 'assigned');
    assert.ok(rejectRes.body.reassignedTo.id);
  });

  it('Case 6: Unsuccessful repair attempt -> escalates to HumanEscalation and notifies customer', async () => {
    const msgRes = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'No heat in the loft, boiler keeps clicking.',
        skipExternalAi: true,
      }),
    });
    const incId = msgRes.body.incident.id;
    const woId = msgRes.body.workOrder.id;

    if (msgRes.body.incident.lifecycleState === 'HumanEscalation') {
      await apiFetch(`/api/v1/incidents/${incId}/coordinate`, {
        method: 'POST',
        headers: { 'x-arbio-role': 'ops_agent' },
        body: JSON.stringify({ reason: 'Approve dispatch for repair test' }),
      });
    }

    const escRes = await apiFetch(`/api/v1/work-orders/${woId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({
        repairUnsuccessful: true,
        note: 'Gas valve actuator failed; OEM replacement required from warehouse.',
      }),
    });
    assert.equal(escRes.status, 200);
    assert.equal(escRes.body.escalated, true);
    assert.equal(escRes.body.incident.lifecycleState, 'HumanEscalation');
  });

  it('Case 7: Customer refuses resolution -> reopens incident back to InProgress and increments reopenCount', async () => {
    const msgRes = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Heating is off and apartment is freezing.',
        skipExternalAi: true,
      }),
    });
    const incId = msgRes.body.incident.id;
    const woId = msgRes.body.workOrder.id;

    if (msgRes.body.incident.lifecycleState === 'HumanEscalation') {
      await apiFetch(`/api/v1/incidents/${incId}/coordinate`, {
        method: 'POST',
        headers: { 'x-arbio-role': 'ops_agent' },
        body: JSON.stringify({ reason: 'Approve dispatch' }),
      });
    }

    await apiFetch(`/api/v1/work-orders/${woId}/evidence`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({
        kind: 'pressure_gauge',
        label: 'Pressure 1.5 bar',
        valueOrUrl: '1.5 bar after reset',
      }),
    });

    await apiFetch(`/api/v1/work-orders/${woId}`, {
      method: 'PATCH',
      headers: { 'x-arbio-role': 'technician' },
      body: JSON.stringify({ status: 'completed' }),
    });

    // Customer says NOT fixed!
    const refuseRes = await apiFetch(`/api/v1/incidents/${incId}/verify`, {
      method: 'POST',
      headers: { 'x-arbio-role': 'customer' },
      body: JSON.stringify({
        confirmed: false,
        feedback: 'Radiators turned cold again 20 minutes after the technician left.',
      }),
    });
    assert.equal(refuseRes.status, 200);
    assert.equal(refuseRes.body.verified, false);
    assert.equal(refuseRes.body.reopened, true);
    assert.equal(refuseRes.body.incident.lifecycleState, 'InProgress');
    assert.equal(refuseRes.body.incident.reopenCount, 1);
  });

  it('Case 8: Invalid AI structured output is caught by schema validator and falls back deterministically', async () => {
    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Heating error F.28 on boiler display.',
        skipExternalAi: true,
        simulateInvalidAiOutput: true,
      }),
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.incident.diagnosis);
    assert.ok(res.body.incident.policy);
    assert.ok(res.body.workOrder);
  });

  it('Case 9: Unavailable knowledge service falls back gracefully without blocking resolution', async () => {
    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Radiators are cold in the living room.',
        skipExternalAi: true,
        simulateKnowledgeUnavailable: true,
      }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.contextSummary.knowledgeSourceStatus, 'fallback_unavailable');
    assert.ok(res.body.incident.id);
  });

  it('Case 10: Notification failure logs retry in audit trail without losing incident or work order state', async () => {
    const res = await apiFetch('/api/v1/customer/messages', {
      method: 'POST',
      headers: { 'x-arbio-role': 'ops_agent' },
      body: JSON.stringify({
        reservationId: 'res-88412',
        message: 'Heating not working in apartment 4B.',
        skipExternalAi: true,
        simulateNotificationFailure: true,
      }),
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.notificationWarning);
    assert.ok(res.body.workOrder);
    assert.ok(
      res.body.timeline.some((e: any) => e.action === 'notification_retry_queued'),
      'Expected notification_retry_queued audit event'
    );
  });
});
