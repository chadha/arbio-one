import type {
  CognitiveMemoryStatus,
  EvidenceItem,
  Incident,
  OperationalGraphSnapshot,
  Property,
  TribalMemoryCard,
} from '../shared/types.ts';
import {
  isValidExternalHttpUrl,
  markProviderCallError,
  markProviderCallSuccess,
  sanitizeRemoteError,
} from '../server/services/partners.ts';

const COGNEE_PROVIDER_LABEL = 'Operational Graph (Cognee / ORG)';
const DEFAULT_COGNEE_DATASET = 'arbio_berlin_ops';

export interface MemoryServiceOptions {
  apiUrl?: string;
  apiKey?: string;
  datasetName?: string;
  fetchImpl?: typeof fetch;
}

export interface MemorySyncResult {
  synced: boolean;
  message: string;
  datasetName: string;
  mappedEntities: string[];
  graphRelations: string[];
}

export interface MapResolutionToMemoryParams {
  property: Property;
  incident?: Incident;
  playbookCard?: TribalMemoryCard;
  verificationNote?: string;
  savingsEur?: number;
}

export interface FetchOrganizationalPlaybookParams {
  query: string;
  property: Property;
  localPlaybooks: TribalMemoryCard[];
}

export interface OrganizationalPlaybookResult {
  evidence: EvidenceItem[];
  matchedPlaybooks: TribalMemoryCard[];
  cogneeLiveHits: number;
  datasetName: string;
}

interface PersistedOutcomeRecord {
  id: string;
  propertyId: string;
  propertyCode: string;
  district: string;
  detectedDevice: string;
  rootCause: string;
  resolutionPath: string;
  verificationNote: string;
  syncedLive: boolean;
  mappedAt: string;
}

const DOMAIN_SYNONYM_GROUPS: Array<{ triggers: string[]; targets: string[] }> = [
  {
    triggers: ['boiler', 'heat', 'heating', 'cold', 'vaillant', 'radiator', 'f.28', 'thermostat'],
    targets: ['boiler', 'heating', 'vaillant', 'radiator', 'thermostat', 'hvac'],
  },
  {
    triggers: ['wi-fi', 'wifi', 'router', 'internet', 'dsl', 'fritz', 'network', 'offline'],
    targets: ['fritz', 'wifi', 'wi-fi', 'router', 'network', 'dsl'],
  },
  {
    triggers: ['lock', 'door', 'pin', 'code', 'key', 'nuki', 'access', 'entry'],
    targets: ['lock', 'nuki', 'access', 'door', 'cylinder', 'pin'],
  },
  {
    triggers: ['clean', 'cleaning', 'housekeeping', 'turnover', 'linen', 'dirty', 'unavailable'],
    targets: ['clean', 'cleaning', 'housekeeping', 'turnover', 'availability'],
  },
  {
    triggers: ['washer', 'dishwasher', 'oven', 'fridge', 'appliance', 'leak', 'drain'],
    targets: ['appliance', 'dishwasher', 'washer', 'oven', 'fridge', 'drain'],
  },
  {
    triggers: ['power', 'breaker', 'fuse', 'outlet', 'electric', 'electrical', 'light'],
    targets: ['electrical', 'breaker', 'fuse', 'power', 'circuit'],
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9äöüß.\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

/**
 * MemoryService — Encapsulates all interactions with Cognee for persistent
 * organizational memory and Operational Resolution Graph (ORG) synchronization.
 *
 * Core methods:
 * - `mapResolutionToMemory`: Persists incident resolutions, verified outcomes,
 *   and approved playbooks directly to the Cognee operational knowledge graph.
 * - `fetchOrganizationalPlaybook`: Retrieves relevant organizational playbooks,
 *   verified outcomes, and property ontology context from Cognee + local playbooks.
 */
export class MemoryService {
  private readonly apiUrlOverride?: string;
  private readonly apiKeyOverride?: string;
  private readonly datasetName: string;
  private readonly fetchImpl: typeof fetch;

  private lastSyncAt?: string;
  private lastQueryAt?: string;
  private lastError?: string;
  private mappedOutcomeIds = new Set<string>();
  private persistedEntities = new Set<string>();
  private persistedRelations = new Set<string>();
  private persistedOutcomes = new Map<string, PersistedOutcomeRecord>();

  constructor(options: MemoryServiceOptions = {}) {
    this.apiUrlOverride = options.apiUrl;
    this.apiKeyOverride = options.apiKey;
    this.datasetName = options.datasetName?.trim() || DEFAULT_COGNEE_DATASET;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private getApiRoot(): string | null {
    const rawUrl = (this.apiUrlOverride ?? process.env.COGNEE_API_URL)?.trim();
    if (!rawUrl || !isValidExternalHttpUrl(rawUrl)) return null;
    const trimmed = rawUrl.replace(/\/+$/, '');
    return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
  }

  private getApiKey(): string | null {
    const apiKey = (this.apiKeyOverride ?? process.env.COGNEE_API_KEY)?.trim();
    return apiKey || null;
  }

  private getAuthHeaders(): Record<string, string> {
    const apiKey = this.getApiKey();
    if (!apiKey) return {};
    return { 'X-Api-Key': apiKey };
  }

  public isLiveConfigured(): boolean {
    return Boolean(this.getApiRoot() && this.getApiKey());
  }

  public getDatasetName(): string {
    return this.datasetName;
  }

  public getPersistedGraphSummary(): { entities: string[]; relations: string[] } {
    return {
      entities: Array.from(this.persistedEntities),
      relations: Array.from(this.persistedRelations),
    };
  }

  private recordGraphTriples(mappedEntities: string[], graphRelations: string[]): void {
    for (const entity of mappedEntities) {
      this.persistedEntities.add(entity);
    }
    for (const relation of graphRelations) {
      this.persistedRelations.add(relation);
    }
  }

  /**
   * Low-level Cognee Cloud ingestion (`/api/v1/add` + non-blocking `/api/v1/cognify`).
   */
  private async ingestToCogneeGraph(
    filename: string,
    documentBody: string,
    mappedEntities: string[],
    graphRelations: string[]
  ): Promise<MemorySyncResult> {
    this.recordGraphTriples(mappedEntities, graphRelations);

    const apiRoot = this.getApiRoot();
    const apiKey = this.getApiKey();

    if (!apiRoot || !apiKey) {
      this.lastSyncAt = new Date().toISOString();
      return {
        synced: false,
        message: 'Persisted to local ORG mirror (Cognee Cloud credentials not configured).',
        datasetName: this.datasetName,
        mappedEntities,
        graphRelations,
      };
    }

    try {
      const form = new FormData();
      form.append('data', new Blob([documentBody], { type: 'text/plain' }), filename);
      form.append('datasetName', this.datasetName);

      const addRes = await this.fetchImpl(`${apiRoot}/add`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: form,
        signal: AbortSignal.timeout(8000),
      });

      if (!addRes.ok) {
        const errBody = await addRes.text().catch(() => '');
        const cleanErr = sanitizeRemoteError(addRes.status, errBody);
        this.lastError = cleanErr;
        markProviderCallError(COGNEE_PROVIDER_LABEL, cleanErr);
        return {
          synced: false,
          message: `Cognee ingest failed (${cleanErr}); persisted to local ORG.`,
          datasetName: this.datasetName,
          mappedEntities,
          graphRelations,
        };
      }

      this.lastSyncAt = new Date().toISOString();
      this.lastError = undefined;
      markProviderCallSuccess(COGNEE_PROVIDER_LABEL);

      // Trigger background knowledge-graph cognification without blocking request latency
      void this.fetchImpl(`${apiRoot}/cognify`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ datasets: [this.datasetName] }),
        signal: AbortSignal.timeout(10000),
      }).catch(() => {});

      return {
        synced: true,
        message: `Persisted directly to Cognee operational knowledge graph (${this.datasetName}).`,
        datasetName: this.datasetName,
        mappedEntities,
        graphRelations,
      };
    } catch {
      this.lastError = 'Cognee graph write timeout';
      markProviderCallError(COGNEE_PROVIDER_LABEL, this.lastError);
      return {
        synced: false,
        message: 'Cognee graph write timeout; persisted to local ORG.',
        datasetName: this.datasetName,
        mappedEntities,
        graphRelations,
      };
    }
  }

  /**
   * Persist an incident resolution, verified outcome, or approved playbook directly
   * into the Cognee operational knowledge graph with explicit entity-relation triples.
   */
  public async mapResolutionToMemory(
    params: MapResolutionToMemoryParams
  ): Promise<MemorySyncResult> {
    const { property, incident, playbookCard, verificationNote, savingsEur } = params;
    const assetModels = property.assets.map((a) => a.model);

    // Case 1: Persisting a structured Organizational Playbook (from incident learning or onboarding)
    if (playbookCard) {
      playbookCard.mappedAssetModels = assetModels;
      if (incident) {
        playbookCard.linkedIncidentId = incident.id;
      }

      const mappedEntities = [
        `Playbook:${playbookCard.id}`,
        `Property:${property.code}`,
        `District:${property.district}`,
        ...assetModels.map((m) => `Equipment:${m}`),
        ...(incident ? [`Incident:${incident.id}`] : []),
      ];

      const graphRelations = [
        `(${playbookCard.id})-[VERIFIED_PLAYBOOK_FOR]->(${property.code})`,
        ...assetModels.map((m) => `(${playbookCard.id})-[RESOLVES_EQUIPMENT]->(${m})`),
        ...(incident ? [`(${playbookCard.id})-[LEARNED_FROM_INCIDENT]->(${incident.id})`] : []),
      ];

      const playbookDoc = [
        `ENTITY_TYPE: VERIFIED_ORGANIZATIONAL_PLAYBOOK`,
        `Playbook ID: ${playbookCard.id}`,
        `Title: ${playbookCard.title}`,
        `Property: ${property.code} — ${property.name} (${property.district})`,
        `PMS Platform: ${property.pmsPlatform ?? 'Arbio Core'}`,
        `Category: ${playbookCard.category}`,
        `Linked Equipment Models: ${assetModels.join('; ')}`,
        ...(incident ? [`Source Incident: ${incident.id}`] : []),
        `Symptom: ${playbookCard.symptom}`,
        `Root Cause: ${playbookCard.rootCause}`,
        `Verified Resolution: ${playbookCard.verifiedResolution}`,
        `Safety Guardrail: ${playbookCard.safetyNote}`,
        `Graph Relations: ${graphRelations.join('; ')}`,
        `Committed At: ${playbookCard.createdAt}`,
      ].join('\n');

      const result = await this.ingestToCogneeGraph(
        `playbook-${property.code.toLowerCase()}-${playbookCard.id}.txt`,
        playbookDoc,
        mappedEntities,
        graphRelations
      );

      playbookCard.syncedToCognee = result.synced;
      if (incident) {
        incident.outcomeMappedToMemory = true;
        incident.outcomeMemorySyncedLive =
          Boolean(incident.outcomeMemorySyncedLive) || result.synced;
        this.mappedOutcomeIds.add(incident.id);
      }

      return result;
    }

    // Case 2: Persisting a Verified Incident Outcome directly to the knowledge graph
    if (!incident) {
      return {
        synced: false,
        message: 'No incident or playbook supplied for Cognee mapping.',
        datasetName: this.datasetName,
        mappedEntities: [],
        graphRelations: [],
      };
    }

    const detectedDevice = incident.diagnosis?.detectedDevice ?? assetModels[0] ?? 'Unit Asset';
    const errorCode = incident.diagnosis?.detectedErrorCode ?? 'RESOLVED';
    const resolutionPath = incident.deflectedAutonomously
      ? 'Autonomous Guest Self-Service Resolution'
      : incident.ticket
        ? `Field Technician Resolution (${incident.ticket.ownerName}, ${incident.ticket.ownerCompany})`
        : 'Arbio Ops Copilot Resolution';
    const rootCause = incident.diagnosis?.rootCause ?? incident.title;
    const outcomeNote = verificationNote ?? 'Guest verified resolution completed.';

    const mappedEntities = [
      `Incident:${incident.id}`,
      `Property:${property.code}`,
      `District:${property.district}`,
      `Equipment:${detectedDevice}`,
      ...(incident.ticket ? [`Technician:${incident.ticket.ownerName}`] : []),
    ];

    const graphRelations = [
      `(${incident.id})-[OCCURRED_AT]->(${property.code})`,
      `(${incident.id})-[AFFECTED_ASSET]->(${detectedDevice})`,
      `(${incident.id})-[VERIFIED_OUTCOME]->(${resolutionPath})`,
      ...(incident.ticket ? [`(${incident.id})-[RESOLVED_BY]->(${incident.ticket.ownerName})`] : []),
    ];

    const outcomeDoc = [
      `ENTITY_TYPE: VERIFIED_INCIDENT_OUTCOME`,
      `Incident ID: ${incident.id}`,
      `Property: ${property.code} — ${property.name} (${property.district})`,
      `PMS Platform: ${property.pmsPlatform ?? 'Arbio Core'}`,
      `Detected Equipment: ${detectedDevice} (Error Code: ${errorCode})`,
      `Installed Property Assets: ${assetModels.join('; ')}`,
      `Verified Root Cause: ${rootCause}`,
      `Resolution Path: ${resolutionPath}`,
      `Resolution Duration: ${incident.resolutionMinutes ?? 4} minutes`,
      `Verified Outcome Note: ${outcomeNote}`,
      `Measured Operational Savings: EUR ${savingsEur ?? 0}`,
      `Graph Relations: ${graphRelations.join('; ')}`,
      `Verified Timestamp: ${incident.resolvedAt ?? new Date().toISOString()}`,
    ].join('\n');

    const result = await this.ingestToCogneeGraph(
      `outcome-${property.code.toLowerCase()}-${incident.id.toLowerCase()}.txt`,
      outcomeDoc,
      mappedEntities,
      graphRelations
    );

    this.mappedOutcomeIds.add(incident.id);
    this.persistedOutcomes.set(incident.id, {
      id: incident.id,
      propertyId: property.id,
      propertyCode: property.code,
      district: property.district,
      detectedDevice,
      rootCause,
      resolutionPath,
      verificationNote: outcomeNote,
      syncedLive: result.synced,
      mappedAt: incident.resolvedAt ?? new Date().toISOString(),
    });
    incident.outcomeMappedToMemory = true;
    incident.outcomeMemorySyncedLive = result.synced;

    return result;
  }

  /**
   * Fetch grounded organizational playbooks and operational memory from Cognee Cloud
   * merged with Arbio's verified property playbooks, mapped outcomes, and asset ontology quirks.
   */
  public async fetchOrganizationalPlaybook(
    params: FetchOrganizationalPlaybookParams
  ): Promise<OrganizationalPlaybookResult> {
    const { query, property, localPlaybooks } = params;
    const cogneeLiveItems = await this.queryCogneeCloud(query, property);
    const { localItems, matchedPlaybooks } = this.matchLocalOrganizationalPlaybooks(
      query,
      property,
      localPlaybooks
    );

    return {
      evidence: [...cogneeLiveItems, ...localItems],
      matchedPlaybooks,
      cogneeLiveHits: cogneeLiveItems.length,
      datasetName: this.datasetName,
    };
  }

  /**
   * Execute semantic chunk search against Cognee Cloud `/api/v1/search`.
   */
  private async queryCogneeCloud(query: string, property: Property): Promise<EvidenceItem[]> {
    const apiRoot = this.getApiRoot();
    const apiKey = this.getApiKey();
    if (!apiRoot || !apiKey) {
      return [];
    }

    const assetModels = property.assets.map((a) => a.model).join(', ');
    const searchQuery = `${property.code} ${property.district} ${assetModels}: ${query}`.slice(
      0,
      320
    );

    try {
      const res = await this.fetchImpl(`${apiRoot}/search`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: searchQuery,
          searchType: 'CHUNKS',
          datasets: [this.datasetName],
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const cleanErr = sanitizeRemoteError(res.status, errBody);
        this.lastError = cleanErr;
        markProviderCallError(COGNEE_PROVIDER_LABEL, cleanErr);
        return [];
      }

      this.lastQueryAt = new Date().toISOString();
      this.lastError = undefined;
      markProviderCallSuccess(COGNEE_PROVIDER_LABEL);

      const raw = (await res.json()) as unknown;
      const entries = Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object' && Array.isArray((raw as { results?: unknown[] }).results)
          ? (raw as { results: unknown[] }).results
          : raw
            ? [raw]
            : [];

      const items: EvidenceItem[] = [];
      entries.slice(0, 2).forEach((entry, idx) => {
        const text =
          typeof entry === 'string'
            ? entry
            : entry && typeof entry === 'object'
              ? String(
                  (entry as Record<string, unknown>).search_result ??
                    (entry as Record<string, unknown>).text ??
                    (entry as Record<string, unknown>).content ??
                    JSON.stringify(entry)
                )
              : '';
        const cleaned = text.trim();
        if (cleaned && cleaned !== '[]' && cleaned !== '{}') {
          items.push({
            id: `cognee-live-${idx}-${Date.now()}`,
            source: 'Cognee',
            title: `Cognee Organizational Playbook Recall #${idx + 1}`,
            snippet: cleaned.slice(0, 340),
            confidence: 0.92,
            liveApi: true,
            epistemicStatus: 'verified',
          });
        }
      });

      return items;
    } catch {
      this.lastError = 'Graph search timeout';
      markProviderCallError(COGNEE_PROVIDER_LABEL, this.lastError);
      return [];
    }
  }

  /**
   * Match local verified playbooks, recently persisted outcomes, and property asset ontology quirks.
   */
  private matchLocalOrganizationalPlaybooks(
    query: string,
    property: Property,
    localPlaybooks: TribalMemoryCard[]
  ): { localItems: EvidenceItem[]; matchedPlaybooks: TribalMemoryCard[] } {
    const cogneeLive = this.isLiveConfigured();
    const localItems: EvidenceItem[] = [];
    const lowerQuery = `${query} ${property.code} ${property.district}`.toLowerCase();
    const queryTokens = new Set(tokenize(query));
    const propertyAssetTokens = new Set(
      property.assets.flatMap((asset) => tokenize(`${asset.model} ${asset.name} ${asset.category}`))
    );

    const scoredPlaybooks = localPlaybooks
      .map((card) => {
        let score = 0;
        if (card.propertyId === property.id) score += 10;

        const haystack = [
          card.title,
          card.symptom,
          card.rootCause,
          card.verifiedResolution,
          card.category,
          ...(card.mappedAssetModels ?? []),
        ]
          .join(' ')
          .toLowerCase();

        for (const group of DOMAIN_SYNONYM_GROUPS) {
          if (
            group.triggers.some((trigger) => lowerQuery.includes(trigger)) &&
            group.targets.some((target) => haystack.includes(target))
          ) {
            score += 5;
          }
        }

        for (const token of queryTokens) {
          if (haystack.includes(token)) {
            score += 2;
          }
        }

        for (const assetToken of propertyAssetTokens) {
          if (haystack.includes(assetToken)) {
            score += 1;
          }
        }

        return { card, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const matchedPlaybooks = scoredPlaybooks.map((entry) => entry.card);

    matchedPlaybooks.forEach((card) => {
      localItems.push({
        id: `cognee-mem-${card.id}`,
        source: 'Cognee',
        title: card.title,
        snippet: `${card.verifiedResolution} Safety: ${card.safetyNote}`,
        confidence: card.propertyId === property.id ? 0.97 : 0.86,
        liveApi: Boolean(cogneeLive && card.syncedToCognee),
        epistemicStatus: 'verified',
      });
    });

    // Include recently mapped in-session verified outcomes for immediate closed-loop recall
    const matchingOutcomes = Array.from(this.persistedOutcomes.values())
      .filter((outcome) => {
        if (outcome.propertyId === property.id) return true;
        const haystack =
          `${outcome.detectedDevice} ${outcome.rootCause} ${outcome.resolutionPath} ${outcome.verificationNote}`.toLowerCase();
        for (const token of queryTokens) {
          if (haystack.includes(token)) return true;
        }
        return false;
      })
      .slice(0, 2);

    matchingOutcomes.forEach((outcome) => {
      localItems.push({
        id: `cognee-outcome-${outcome.id}`,
        source: 'ResolutionGraph',
        title: `Verified Outcome · ${outcome.propertyCode} (${outcome.detectedDevice})`,
        snippet: `${outcome.resolutionPath}. Root cause: ${outcome.rootCause}. ${outcome.verificationNote}`,
        confidence: outcome.propertyId === property.id ? 0.95 : 0.84,
        liveApi: Boolean(cogneeLive && outcome.syncedLive),
        epistemicStatus: 'verified',
      });
    });

    property.assets.forEach((asset) => {
      if (asset.knownQuirk) {
        localItems.push({
          id: `ont-${asset.id}`,
          source: 'PropertyOntology',
          title: `${property.code} Asset · ${asset.model}`,
          snippet: `Location: ${asset.locationInUnit}. Acquired quirk: ${asset.knownQuirk}`,
          confidence: 0.99,
          liveApi: false,
          epistemicStatus: 'dataset_derived',
        });
      }
    });

    return { localItems, matchedPlaybooks };
  }

  /**
   * Real-time Cognitive Memory status snapshot surfaced to App.tsx & IntelligencePanel.
   */
  public getStatus(params: {
    tribalMemory: TribalMemoryCard[];
    incidents: Incident[];
    graph: OperationalGraphSnapshot;
  }): CognitiveMemoryStatus {
    const { tribalMemory, incidents, graph } = params;
    const live = this.isLiveConfigured();
    const syncedPlaybooks = tribalMemory.filter((m) => m.syncedToCognee).length;

    const resolvedOutcomeCount = new Set([
      ...this.mappedOutcomeIds,
      ...incidents
        .filter((i) => i.status === 'resolved' || i.outcomeMappedToMemory || i.memoryCommittedId)
        .map((i) => i.id),
    ]).size;

    return {
      engine: live ? 'Cognee Cloud' : 'Local ORG Mirror',
      mode: live ? 'live' : 'sandbox',
      connected: live,
      datasetName: this.datasetName,
      totalPlaybooks: tribalMemory.length,
      syncedPlaybooks,
      verifiedOutcomesMapped: resolvedOutcomeCount + graph.stats.historicalIncidents,
      graphNodesLinked: Math.max(graph.nodes.length, this.persistedEntities.size),
      lastSyncAt: this.lastSyncAt,
      lastQueryAt: this.lastQueryAt,
      lastError: this.lastError,
    };
  }
}

export const memoryService = new MemoryService();
