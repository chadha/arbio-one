import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryService } from '../services/MemoryService.ts';
import type {
  Incident,
  OperationalGraphSnapshot,
  Property,
  TribalMemoryCard,
} from '../shared/types.ts';

const sampleProperty: Property = {
  id: 'prop-mitte-204',
  code: 'BER-MIT-204',
  name: 'Mitte Torstrasse Loft 204',
  district: 'Mitte',
  address: 'Torstrasse 112, 10119 Berlin',
  acquiredPortfolio: 'Berlin Heritage Portfolio',
  acquisitionDate: '2025-04-01',
  pmsPlatform: 'Apaleo',
  wifiSsid: 'Arbio-204',
  accessType: 'Nuki Smart Lock 4 Pro',
  nightlyRateEur: 185,
  assets: [
    {
      id: 'asset-boiler-204',
      name: 'Combi Boiler',
      category: 'heating',
      model: 'Vaillant ecoTEC plus VCW 206',
      locationInUnit: 'Hallway utility closet',
      knownQuirk: 'Condensate trap triggers F.28 after cold snaps; single front reset permitted.',
    },
  ],
};

const sampleIncident: Incident = {
  id: 'INC-TEST-204',
  title: 'Boiler showing F.28 fault and no heating',
  propertyId: sampleProperty.id,
  reservationId: 'RES-204',
  status: 'resolved',
  severity: 'high',
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:12:00.000Z',
  resolvedAt: '2026-11-28T10:12:00.000Z',
  resolutionMinutes: 12,
  deflectedAutonomously: true,
  messages: [],
  evidence: [],
  diagnosis: {
    summary: 'Vaillant ecoTEC plus ignition lockout F.28',
    detectedDevice: 'Vaillant ecoTEC plus VCW 206',
    detectedErrorCode: 'F.28',
    rootCause: 'Transient ignition lockout after overnight pressure drop',
    severity: 'high',
    safetyClass: 'supervised_reset',
    canSelfFixSafely: true,
    confidenceScore: 0.94,
    estimatedDispatchCostEur: 240,
    recommendedLayer: 'autonomous',
    guestReply: 'Please press Reset [X] once.',
    selfFixSteps: ['Press Reset [X] once and wait 60 seconds.'],
    internalOpsNote: 'First reset safe per Vaillant policy.',
    recommendedTechRole: 'heating_hvac',
    modelUsed: 'gemini-2.5-flash',
  },
};

const samplePlaybook: TribalMemoryCard = {
  id: 'mem-f28-204',
  propertyId: sampleProperty.id,
  propertyCode: sampleProperty.code,
  district: sampleProperty.district,
  category: 'heating',
  title: 'Vaillant F.28 Supervised Single Reset Playbook',
  symptom: 'Boiler displays F.28 and radiators are cold',
  rootCause: 'Transient ignition fault after winter pressure fluctuation',
  verifiedResolution: 'Guide guest through one front-panel Reset [X] press; dispatch HVAC if F.28 recurs.',
  safetyNote: 'Maximum 1 reset attempt; never open boiler casing.',
  source: 'learned_from_incident',
  syncedToCognee: false,
  createdAt: '2026-11-28T10:15:00.000Z',
};

const sampleGraph: OperationalGraphSnapshot = {
  nodes: [
    {
      id: 'node-prop',
      type: 'property',
      label: sampleProperty.code,
      sublabel: sampleProperty.district,
      epistemicStatus: 'verified',
    },
    {
      id: 'node-asset',
      type: 'equipment',
      label: 'Vaillant ecoTEC plus VCW 206',
      sublabel: 'heating',
      epistemicStatus: 'verified',
    },
  ],
  edges: [],
  stats: {
    properties: 1,
    equipmentModels: 1,
    historicalIncidents: 4,
    liveIncidents: 1,
    verifiedResolutions: 1,
    suppliers: 1,
  },
};

test('MemoryService.mapResolutionToMemory persists verified outcomes and playbooks to Cognee Cloud', async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, method: init?.method });
    if (url.endsWith('/add')) {
      return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
    }
    if (url.endsWith('/cognify')) {
      return new Response(JSON.stringify({ status: 'cognifying' }), { status: 200 });
    }
    if (url.endsWith('/search')) {
      return new Response(
        JSON.stringify([{ text: 'Cognee verified: Vaillant F.28 single reset resolves 78% of lockouts.' }]),
        { status: 200 }
      );
    }
    return new Response('Not found', { status: 404 });
  };

  const svc = new MemoryService({
    apiUrl: 'https://cognee.arbio.example',
    apiKey: 'test-cognee-key',
    datasetName: 'arbio_test_ops',
    fetchImpl: mockFetch,
  });

  const incidentCopy: Incident = { ...sampleIncident };
  const outcomeResult = await svc.mapResolutionToMemory({
    property: sampleProperty,
    incident: incidentCopy,
    verificationNote: 'Guest confirmed heating restored to 21C.',
    savingsEur: 240,
  });

  assert.equal(outcomeResult.synced, true);
  assert.equal(outcomeResult.datasetName, 'arbio_test_ops');
  assert.ok(outcomeResult.mappedEntities.includes('Incident:INC-TEST-204'));
  assert.ok(outcomeResult.graphRelations.some((r) => r.includes('VERIFIED_OUTCOME')));
  assert.equal(incidentCopy.outcomeMappedToMemory, true);
  assert.equal(incidentCopy.outcomeMemorySyncedLive, true);

  const cardCopy: TribalMemoryCard = { ...samplePlaybook };
  const playbookResult = await svc.mapResolutionToMemory({
    property: sampleProperty,
    incident: incidentCopy,
    playbookCard: cardCopy,
  });

  assert.equal(playbookResult.synced, true);
  assert.equal(cardCopy.syncedToCognee, true);
  assert.equal(cardCopy.linkedIncidentId, incidentCopy.id);
  assert.ok(calls.some((c) => c.url === 'https://cognee.arbio.example/api/v1/add'));
  assert.ok(calls.some((c) => c.url === 'https://cognee.arbio.example/api/v1/cognify'));

  const fetched = await svc.fetchOrganizationalPlaybook({
    query: 'boiler showing F.28 cold apartment',
    property: sampleProperty,
    localPlaybooks: [cardCopy],
  });

  assert.equal(fetched.cogneeLiveHits, 1);
  assert.equal(fetched.matchedPlaybooks.length, 1);
  assert.ok(fetched.evidence.some((e) => e.source === 'Cognee' && e.liveApi));
  assert.ok(fetched.evidence.some((e) => e.source === 'ResolutionGraph'));
  assert.ok(fetched.evidence.some((e) => e.source === 'PropertyOntology'));

  const status = svc.getStatus({
    tribalMemory: [cardCopy],
    incidents: [incidentCopy],
    graph: sampleGraph,
  });

  assert.equal(status.connected, true);
  assert.equal(status.engine, 'Cognee Cloud');
  assert.equal(status.syncedPlaybooks, 1);
  assert.equal(status.totalPlaybooks, 1);
  assert.ok(status.graphNodesLinked >= 4);
});

test('MemoryService falls back cleanly to local ORG mirror when Cognee credentials are absent', async () => {
  const svc = new MemoryService({
    apiUrl: '',
    apiKey: '',
    datasetName: 'arbio_local_mirror',
  });

  const incidentCopy: Incident = { ...sampleIncident, id: 'INC-LOCAL-1' };
  const res = await svc.mapResolutionToMemory({
    property: sampleProperty,
    incident: incidentCopy,
    verificationNote: 'Resolved locally.',
  });

  assert.equal(res.synced, false);
  assert.equal(incidentCopy.outcomeMappedToMemory, true);
  assert.ok(svc.getPersistedGraphSummary().entities.includes('Incident:INC-LOCAL-1'));

  const fetched = await svc.fetchOrganizationalPlaybook({
    query: 'cleaning turnover missed apartment unavailable',
    property: sampleProperty,
    localPlaybooks: [
      {
        ...samplePlaybook,
        id: 'mem-clean-1',
        propertyId: 'prop-other',
        propertyCode: 'BER-XBG-11',
        title: 'Cleaning Turnover Failure Compensation Playbook',
        symptom: 'Cleaning provider missed turnover window',
        rootCause: 'Provider dispatch delay',
        verifiedResolution: 'Dispatch standby crew and issue owner revenue credit',
      },
    ],
  });

  assert.equal(fetched.cogneeLiveHits, 0);
  assert.ok(fetched.matchedPlaybooks.some((p) => p.id === 'mem-clean-1'));
});

test('Client src/services/MemoryService maps verified resolutions to structured knowledge graph nodes and fetches playbooks', async () => {
  const { MemoryService: ClientMemoryService } = await import('../src/services/MemoryService.ts');

  const requests: Array<{ url: string; method?: string; body?: string }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, method: init?.method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (url.includes('/api/incidents/INC-TEST-204/commit-memory')) {
      return new Response(
        JSON.stringify({
          card: { ...samplePlaybook, syncedToCognee: true },
          synced: true,
          datasetName: 'arbio_berlin_ops',
          mappedEntities: [
            `Playbook:${samplePlaybook.id}`,
            `Property:${sampleProperty.code}`,
            `Equipment:Vaillant ecoTEC plus VCW 206`,
            `Incident:${sampleIncident.id}`,
          ],
          graphRelations: [
            `(${samplePlaybook.id})-[VERIFIED_PLAYBOOK_FOR]->(${sampleProperty.code})`,
            `(${samplePlaybook.id})-[LEARNED_FROM_INCIDENT]->(${sampleIncident.id})`,
          ],
          syncMessage: 'Persisted directly to Cognee operational knowledge graph.',
          incident: { ...sampleIncident, outcomeMappedToMemory: true, outcomeMemorySyncedLive: true },
          tribalMemory: [{ ...samplePlaybook, syncedToCognee: true }],
          graph: sampleGraph,
          analytics: {
            totalIncidents: 1,
            resolvedIncidents: 1,
            autonomousDeflections: 1,
            avgResolutionMinutes: 12,
            estimatedSavingsEur: 240,
            memoryCardsCount: 1,
          },
          providers: [],
          cognitiveMemory: {
            engine: 'Cognee Cloud',
            mode: 'live',
            connected: true,
            datasetName: 'arbio_berlin_ops',
            totalPlaybooks: 1,
            syncedPlaybooks: 1,
            verifiedOutcomesMapped: 5,
            graphNodesLinked: 4,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('/api/memory/playbook')) {
      return new Response(
        JSON.stringify({
          propertyCode: sampleProperty.code,
          evidence: [
            {
              id: 'ev-1',
              source: 'Cognee',
              title: samplePlaybook.title,
              snippet: samplePlaybook.verifiedResolution,
              confidence: 0.96,
              liveApi: true,
              epistemicStatus: 'verified',
            },
            {
              id: 'ev-hyp',
              source: 'Cognee',
              title: 'Unverified hypothesis note',
              snippet: 'Hypothesis only',
              confidence: 0.45,
              liveApi: false,
              epistemicStatus: 'hypothesis',
            },
          ],
          matchedPlaybooks: [{ ...samplePlaybook, syncedToCognee: true }],
          cogneeLiveHits: 1,
          datasetName: 'arbio_berlin_ops',
          cognitiveMemory: {
            engine: 'Cognee Cloud',
            mode: 'live',
            connected: true,
            datasetName: 'arbio_berlin_ops',
            totalPlaybooks: 1,
            syncedPlaybooks: 1,
            verifiedOutcomesMapped: 5,
            graphNodesLinked: 4,
          },
          providers: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  };

  const client = new ClientMemoryService({ baseUrl: 'http://localhost:3000', fetchImpl: mockFetch });

  // Validation rejects unverified/empty resolutions
  await assert.rejects(
    () =>
      client.mapResolutionToMemory('INC-TEST-204', {
        propertyId: sampleProperty.id,
        propertyCode: sampleProperty.code,
        district: sampleProperty.district,
        category: 'heating',
        title: 'Incomplete card',
        symptom: 'Cold',
        rootCause: 'Unknown',
        verifiedResolution: '   ',
        safetyNote: 'None',
        source: 'learned_from_incident',
      }),
    /verified resolution/i
  );

  const mapped = await client.mapResolutionToMemory(
    'INC-TEST-204',
    {
      propertyId: sampleProperty.id,
      propertyCode: sampleProperty.code,
      district: sampleProperty.district,
      category: 'heating',
      title: samplePlaybook.title,
      symptom: samplePlaybook.symptom,
      rootCause: samplePlaybook.rootCause,
      verifiedResolution: samplePlaybook.verifiedResolution,
      safetyNote: samplePlaybook.safetyNote,
      source: 'learned_from_incident',
    },
    { verificationNote: 'Confirmed warm', savingsEur: 240 }
  );

  assert.equal(mapped.synced, true);
  assert.equal(mapped.knowledgeGraphNodes.length, 4);
  assert.equal(mapped.knowledgeGraphNodes[0].nodeType, 'Playbook');
  assert.equal(mapped.knowledgeGraphNodes[0].epistemicStatus, 'verified');
  assert.equal(mapped.knowledgeGraphNodes[0].relations.length, 2);

  const playbook = await client.fetchOrganizationalPlaybook(sampleProperty.id, 'boiler F.28', {
    category: 'heating',
    verifiedOnly: true,
  });

  assert.equal(playbook.cogneeLiveHits, 1);
  assert.equal(playbook.matchedPlaybooks.length, 1);
  assert.equal(playbook.evidence.length, 1);
  assert.equal(playbook.evidence[0].epistemicStatus, 'verified');
  assert.ok(requests.some((r) => r.method === 'POST' && r.url.includes('/commit-memory')));
  assert.ok(requests.some((r) => r.method === 'GET' && r.url.includes('/api/memory/playbook')));
});
