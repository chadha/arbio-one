import type {
  AnalyticsSummary,
  CognitiveMemoryStatus,
  EpistemicStatus,
  EvidenceItem,
  Incident,
  OperationalGraphSnapshot,
  ProviderStatus,
  TribalMemoryCard,
} from '../../shared/types';

export type DraftTribalMemoryCard = Omit<
  TribalMemoryCard,
  'id' | 'createdAt' | 'syncedToCognee'
>;

export type KnowledgeGraphNodeType =
  | 'Playbook'
  | 'Property'
  | 'District'
  | 'Equipment'
  | 'Incident'
  | 'Technician'
  | 'Entity';

export interface PersistedKnowledgeGraphNode {
  id: string;
  label: string;
  nodeType: KnowledgeGraphNodeType;
  epistemicStatus: EpistemicStatus;
  syncedToCognee: boolean;
  datasetName: string;
  relations: string[];
}

export interface MapResolutionOptions {
  verificationNote?: string;
  savingsEur?: number;
  signal?: AbortSignal;
}

export interface MapResolutionResponse {
  card: TribalMemoryCard;
  synced: boolean;
  datasetName: string;
  mappedEntities: string[];
  graphRelations: string[];
  knowledgeGraphNodes: PersistedKnowledgeGraphNode[];
  syncMessage: string;
  incident: Incident;
  tribalMemory: TribalMemoryCard[];
  graph: OperationalGraphSnapshot;
  analytics: AnalyticsSummary;
  providers: ProviderStatus[];
  cognitiveMemory: CognitiveMemoryStatus;
}

export interface FetchPlaybookOptions {
  category?: TribalMemoryCard['category'];
  verifiedOnly?: boolean;
  limit?: number;
  signal?: AbortSignal;
}

export interface FetchPlaybookResponse {
  propertyCode: string;
  evidence: EvidenceItem[];
  matchedPlaybooks: TribalMemoryCard[];
  cogneeLiveHits: number;
  datasetName: string;
  cognitiveMemory: CognitiveMemoryStatus;
  providers: ProviderStatus[];
}

export interface MemoryStatusResponse {
  cognitiveMemory: CognitiveMemoryStatus;
  providers: ProviderStatus[];
}

export interface MemoryServiceClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  defaultHeaders?: Record<string, string>;
}

const KNOWN_NODE_TYPES = new Set<KnowledgeGraphNodeType>([
  'Playbook',
  'Property',
  'District',
  'Equipment',
  'Incident',
  'Technician',
]);

function parseEntityDescriptor(raw: string): {
  nodeType: KnowledgeGraphNodeType;
  label: string;
} {
  const separatorIdx = raw.indexOf(':');
  if (separatorIdx === -1) {
    return { nodeType: 'Entity', label: raw.trim() };
  }
  const prefix = raw.slice(0, separatorIdx).trim() as KnowledgeGraphNodeType;
  const label = raw.slice(separatorIdx + 1).trim();
  return {
    nodeType: KNOWN_NODE_TYPES.has(prefix) ? prefix : 'Entity',
    label: label || raw.trim(),
  };
}

/**
 * Converts persisted Cognee entity descriptors (`Type:Label`) and relation triples
 * into structured knowledge graph node records for UI inspection and auditability.
 */
export function buildKnowledgeGraphNodes(params: {
  mappedEntities: string[];
  graphRelations: string[];
  syncedToCognee: boolean;
  datasetName: string;
}): PersistedKnowledgeGraphNode[] {
  const { mappedEntities, graphRelations, syncedToCognee, datasetName } = params;
  const seen = new Set<string>();
  const nodes: PersistedKnowledgeGraphNode[] = [];

  for (const descriptor of mappedEntities) {
    const trimmed = descriptor.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);

    const { nodeType, label } = parseEntityDescriptor(trimmed);
    const linkedRelations = graphRelations.filter((rel) => rel.includes(`(${label})`));

    nodes.push({
      id: trimmed,
      label,
      nodeType,
      epistemicStatus: 'verified',
      syncedToCognee,
      datasetName,
      relations: linkedRelations,
    });
  }

  return nodes;
}

/**
 * Browser-safe MemoryService encapsulating all Cognee operational knowledge graph
 * interactions via server-side Express proxy routes (keeping Cognee API credentials
 * strictly server-side).
 *
 * Supports both instance usage (`new MemoryService()` / `memoryService`) and static
 * facade calls (`MemoryService.mapResolutionToMemory(...)`).
 */
export class MemoryService {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly defaultHeaders: Record<string, string>;

  constructor(options: MemoryServiceClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
    this.defaultHeaders = { ...(options.defaultHeaders ?? {}) };
  }

  private buildUrl(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private async parseJson<T>(res: Response, fallbackError: string): Promise<T> {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      if (!res.ok) {
        throw new Error(`${fallbackError} (HTTP ${res.status})`);
      }
      throw new Error(`${fallbackError}: invalid JSON response.`);
    }

    if (!res.ok) {
      const serverMsg =
        payload && typeof payload === 'object' && 'error' in payload
          ? String((payload as { error?: unknown }).error ?? '')
          : '';
      throw new Error(serverMsg || `${fallbackError} (HTTP ${res.status})`);
    }

    return payload as T;
  }

  /**
   * Persists a verified incident resolution and its structured playbook directly to
   * Cognee's operational knowledge graph as linked entity nodes and relations.
   */
  public async mapResolutionToMemory(
    incidentId: string,
    card: DraftTribalMemoryCard,
    options: MapResolutionOptions = {}
  ): Promise<MapResolutionResponse> {
    const cleanIncidentId = incidentId.trim();
    if (!cleanIncidentId) {
      throw new Error('A valid incidentId is required to map resolution to memory.');
    }

    const cleanTitle = card.title?.trim();
    const cleanResolution = card.verifiedResolution?.trim();
    if (!cleanTitle || !cleanResolution) {
      throw new Error(
        'Both a playbook title and a verified resolution are required before persisting to Cognee.'
      );
    }

    const sanitizedCard: DraftTribalMemoryCard = {
      ...card,
      title: cleanTitle,
      verifiedResolution: cleanResolution,
      symptom: card.symptom?.trim() ?? '',
      rootCause: card.rootCause?.trim() ?? '',
      safetyNote: card.safetyNote?.trim() ?? '',
    };

    const res = await this.fetchImpl(
      this.buildUrl(`/api/incidents/${encodeURIComponent(cleanIncidentId)}/commit-memory`),
      {
        method: 'POST',
        headers: {
          ...this.defaultHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          card: sanitizedCard,
          verificationNote: options.verificationNote?.trim() || undefined,
          savingsEur: options.savingsEur,
        }),
        signal: options.signal,
      }
    );

    const json = await this.parseJson<
      Partial<MapResolutionResponse> & { error?: string }
    >(res, 'Failed to map resolution to Cognee memory.');

    if (!json.incident || !json.cognitiveMemory || !json.card) {
      throw new Error(json.error || 'Incomplete knowledge graph response from Cognee memory API.');
    }

    const synced = Boolean(json.synced ?? json.card.syncedToCognee);
    const datasetName = json.datasetName ?? json.cognitiveMemory.datasetName;
    const mappedEntities =
      Array.isArray(json.mappedEntities) && json.mappedEntities.length > 0
        ? json.mappedEntities
        : [
            `Playbook:${json.card.id}`,
            `Property:${json.card.propertyCode}`,
            `District:${json.card.district}`,
            ...(json.card.mappedAssetModels ?? []).map((m) => `Equipment:${m}`),
            `Incident:${json.incident.id}`,
          ];
    const graphRelations =
      Array.isArray(json.graphRelations) && json.graphRelations.length > 0
        ? json.graphRelations
        : [
            `(${json.card.id})-[VERIFIED_PLAYBOOK_FOR]->(${json.card.propertyCode})`,
            `(${json.card.id})-[LEARNED_FROM_INCIDENT]->(${json.incident.id})`,
          ];

    const knowledgeGraphNodes = buildKnowledgeGraphNodes({
      mappedEntities,
      graphRelations,
      syncedToCognee: synced,
      datasetName,
    });

    return {
      card: json.card,
      synced,
      datasetName,
      mappedEntities,
      graphRelations,
      knowledgeGraphNodes,
      syncMessage: json.syncMessage ?? 'Persisted verified resolution to operational knowledge graph.',
      incident: json.incident,
      tribalMemory: json.tribalMemory ?? [],
      graph: json.graph as OperationalGraphSnapshot,
      analytics: json.analytics as AnalyticsSummary,
      providers: json.providers ?? [],
      cognitiveMemory: json.cognitiveMemory,
    };
  }

  /**
   * Retrieves grounded organizational playbooks, verified prior resolutions, and
   * property asset context from Cognee Cloud merged with the Operational Resolution Graph.
   */
  public async fetchOrganizationalPlaybook(
    propertyId: string,
    query: string,
    options: FetchPlaybookOptions = {}
  ): Promise<FetchPlaybookResponse> {
    const cleanPropertyId = propertyId.trim();
    const cleanQuery = query.trim();
    if (!cleanPropertyId) {
      throw new Error('propertyId is required to fetch organizational playbooks.');
    }

    const params = new URLSearchParams({
      propertyId: cleanPropertyId,
      query: cleanQuery || `${cleanPropertyId} operational resolution playbook`,
    });

    const res = await this.fetchImpl(this.buildUrl(`/api/memory/playbook?${params.toString()}`), {
      method: 'GET',
      headers: this.defaultHeaders,
      signal: options.signal,
    });

    const json = await this.parseJson<
      Partial<FetchPlaybookResponse> & { error?: string }
    >(res, 'Failed to fetch organizational playbook.');

    if (!json.cognitiveMemory) {
      throw new Error(json.error || 'Missing cognitive memory telemetry in playbook response.');
    }

    let matchedPlaybooks = Array.isArray(json.matchedPlaybooks) ? json.matchedPlaybooks : [];
    let evidence = Array.isArray(json.evidence) ? json.evidence : [];

    if (options.category) {
      matchedPlaybooks = matchedPlaybooks.filter((card) => card.category === options.category);
    }

    if (options.verifiedOnly) {
      matchedPlaybooks = matchedPlaybooks.filter((card) => Boolean(card.verifiedResolution?.trim()));
      evidence = evidence.filter(
        (item) => item.epistemicStatus === 'verified' || item.epistemicStatus === 'dataset_derived'
      );
    }

    if (typeof options.limit === 'number' && options.limit > 0) {
      matchedPlaybooks = matchedPlaybooks.slice(0, options.limit);
      evidence = evidence.slice(0, options.limit);
    }

    return {
      propertyCode: json.propertyCode ?? cleanPropertyId,
      evidence,
      matchedPlaybooks,
      cogneeLiveHits: typeof json.cogneeLiveHits === 'number' ? json.cogneeLiveHits : 0,
      datasetName: json.datasetName ?? json.cognitiveMemory.datasetName,
      cognitiveMemory: json.cognitiveMemory,
      providers: json.providers ?? [],
    };
  }

  /**
   * Fetches real-time Cognee engine connection status, synced playbook count,
   * and linked knowledge graph node count.
   */
  public async getStatus(signal?: AbortSignal): Promise<MemoryStatusResponse> {
    const res = await this.fetchImpl(this.buildUrl('/api/memory/status'), {
      method: 'GET',
      headers: this.defaultHeaders,
      signal,
    });

    const json = await this.parseJson<
      Partial<MemoryStatusResponse> & { error?: string }
    >(res, 'Failed to load cognitive memory status.');

    if (!json.cognitiveMemory) {
      throw new Error(json.error || 'Missing cognitive memory status payload.');
    }

    return {
      cognitiveMemory: json.cognitiveMemory,
      providers: json.providers ?? [],
    };
  }

  // Static convenience facade delegating to the default singleton instance
  public static mapResolutionToMemory(
    incidentId: string,
    card: DraftTribalMemoryCard,
    options?: MapResolutionOptions
  ): Promise<MapResolutionResponse> {
    return memoryService.mapResolutionToMemory(incidentId, card, options);
  }

  public static fetchOrganizationalPlaybook(
    propertyId: string,
    query: string,
    options?: FetchPlaybookOptions
  ): Promise<FetchPlaybookResponse> {
    return memoryService.fetchOrganizationalPlaybook(propertyId, query, options);
  }

  public static getStatus(signal?: AbortSignal): Promise<MemoryStatusResponse> {
    return memoryService.getStatus(signal);
  }
}

export const memoryService = new MemoryService();
