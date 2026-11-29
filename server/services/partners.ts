import type {
  ClickHouseEvent,
  EvidenceItem,
  Property,
  ProviderStatus,
} from '../../shared/types.ts';
import { getGeminiModelName } from './gemini.ts';

const GRADIUM_EU_TTS = 'https://eu.api.gradium.ai/api/speech/tts';
const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';

const providerRuntimeState = new Map<
  string,
  { lastSuccessfulCall?: string; error?: string }
>();

export function markProviderCallSuccess(provider: string) {
  providerRuntimeState.set(provider, {
    lastSuccessfulCall: new Date().toISOString(),
    error: undefined,
  });
}

export function markProviderCallError(provider: string, error: string) {
  const prev = providerRuntimeState.get(provider);
  providerRuntimeState.set(provider, {
    lastSuccessfulCall: prev?.lastSuccessfulCall,
    error,
  });
}

export function isValidExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getProviderStatuses(): ProviderStatus[] {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const gradiumKey = process.env.GRADIUM_API_KEY?.trim();
  const clickhouseUrl = process.env.CLICKHOUSE_URL?.trim();
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  const cogneeUrl = process.env.COGNEE_API_URL?.trim();

  const geminiLive = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
  const gradiumLive = Boolean(gradiumKey);
  const clickhouseLive = Boolean(clickhouseUrl && isValidExternalHttpUrl(clickhouseUrl));
  const tavilyLive = Boolean(tavilyKey);
  const cogneeLive = Boolean(cogneeUrl && isValidExternalHttpUrl(cogneeUrl));

  const buildStatus = (
    provider: string,
    role: string,
    live: boolean,
    endpoint: string
  ): ProviderStatus => {
    const runtime = providerRuntimeState.get(provider);
    return {
      provider,
      role,
      mode: live ? 'live' : 'sandbox',
      connected: live,
      endpoint,
      lastSuccessfulCall: runtime?.lastSuccessfulCall,
      error: runtime?.error,
    };
  };

  return [
    buildStatus(
      'Google Gemini',
      'Multimodal vision diagnosis, cross-property executive reasoning & playbook drafting',
      geminiLive,
      getGeminiModelName()
    ),
    buildStatus(
      'Operational Graph (Cognee / ORG)',
      'Entity-relationship ontology, live tribal memory write-back & preventive risk graph',
      cogneeLive,
      cogneeLive ? new URL(cogneeUrl!).origin : 'In-Memory ORG Engine'
    ),
    buildStatus(
      'Gradium Voice',
      'Low-latency EU voice synthesis for calm guest troubleshooting & dispatch updates',
      gradiumLive,
      GRADIUM_EU_TTS
    ),
    buildStatus(
      'ClickHouse',
      'Append-only incident event telemetry, SLA metrics & avoided cost analytics',
      clickhouseLive,
      clickhouseLive ? new URL(clickhouseUrl!).origin : 'ClickHouse Schema Mirror'
    ),
    buildStatus(
      'Tavily',
      'External appliance fault-code verification & Berlin emergency vendor research',
      tavilyLive,
      TAVILY_SEARCH_URL
    ),
  ];
}

/**
 * 1. TAVILY — Live External Manufacturer Error Code & Berlin Vendor Lookup
 */
export async function searchTavilyTroubleshooting(
  query: string,
  property: Property
): Promise<EvidenceItem[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  const assetModels = property.assets.map((a) => a.model).join(' ');
  const searchQuery = `${assetModels} ${query} troubleshooting Berlin`.slice(0, 240);

  if (apiKey) {
    try {
      const res = await fetch(TAVILY_SEARCH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          query: searchQuery,
          search_depth: 'basic',
          max_results: 2,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        markProviderCallSuccess('Tavily');
        const data = (await res.json()) as {
          results?: Array<{ title?: string; content?: string; url?: string; score?: number }>;
        };
        if (Array.isArray(data.results) && data.results.length > 0) {
          return data.results.map((r, idx) => ({
            id: `tav-live-${idx}-${Date.now()}`,
            source: 'Tavily',
            title: r.title || 'External Manufacturer Guidance',
            snippet: (r.content || '').slice(0, 320),
            url: r.url && isValidExternalHttpUrl(r.url) ? r.url : undefined,
            confidence: typeof r.score === 'number' ? Math.min(1, r.score) : 0.85,
            liveApi: true,
            epistemicStatus: 'observed',
          }));
        }
      } else {
        markProviderCallError('Tavily', `HTTP ${res.status}`);
      }
    } catch {
      markProviderCallError('Tavily', 'Search timeout');
    }
  }

  const lower = `${query} ${assetModels}`.toLowerCase();
  if (lower.includes('vaillant') || lower.includes('boiler') || lower.includes('f.28')) {
    return [
      {
        id: `tav-ref-vaillant-${Date.now()}`,
        source: 'Tavily',
        title: 'Vaillant ecoTEC plus F.28 Official Fault Reference',
        snippet:
          'Fault F.28 indicates unsuccessful ignition after 3 attempts (gas supply, condensate trap, or ignition electrode). One front-panel Reset [X] press is permitted; recurring F.28 requires a DVGW-certified HVAC technician.',
        url: 'https://www.vaillant.de/heizung/service/stoerungscodes/',
        confidence: 0.92,
        liveApi: false,
        epistemicStatus: 'dataset_derived',
      },
    ];
  }

  if (lower.includes('fritz') || lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('router')) {
    return [
      {
        id: `tav-ref-fritz-${Date.now()}`,
        source: 'Tavily',
        title: 'AVM FRITZ!Box 7590 AX Red Info / Blinking DSL Diagnostic',
        snippet:
          'Flashing Power/DSL with solid or blinking red Info LED signals DSL synchronization failure or loose TAE/RJ45 link. Power-cycle 45s and check line splitter before opening Telekom line fault.',
        url: 'https://en.avm.de/service/knowledge-base/',
        confidence: 0.91,
        liveApi: false,
        epistemicStatus: 'dataset_derived',
      },
    ];
  }

  return [
    {
      id: `tav-ref-lock-${Date.now()}`,
      source: 'Tavily',
      title: 'Nuki / Smart Cylinder Red LED Ring Motor Blocked Guide',
      snippet:
        'A flashing red ring indicates elevated motor resistance (door latch pressure or warped wooden frame). Pull door toward frame to align deadbolt before re-entering PIN; avoid forcing knob.',
      url: 'https://help.nuki.io/',
      confidence: 0.9,
      liveApi: false,
      epistemicStatus: 'dataset_derived',
    },
  ];
}

/**
 * 3. GRADIUM — EU-Resident Real-Time Voice Synthesis (TTS)
 */
let cachedGradiumVoiceId: string | null = null;

async function resolveGradiumVoiceIds(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch('https://eu.api.gradium.ai/api/voices/', {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    const list = Array.isArray(data)
      ? data
      : data && typeof data === 'object' && Array.isArray((data as { voices?: unknown[] }).voices)
        ? (data as { voices: unknown[] }).voices
        : [];
    const ids: string[] = [];
    for (const v of list) {
      if (v && typeof v === 'object') {
        const rec = v as Record<string, unknown>;
        const uid = rec.uid ?? rec.voice_id ?? rec.id;
        if (typeof uid === 'string' && uid.trim()) {
          ids.push(uid.trim());
        }
      }
    }
    return ids;
  } catch {
    return [];
  }
}

export async function synthesizeGradiumVoice(
  text: string
): Promise<{ audioBuffer: Buffer; mimeType: string; provider: 'gradium_live' } | null> {
  const apiKey = process.env.GRADIUM_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const cleanText = text.slice(0, 800);
  const candidateIds: string[] = [];
  if (cachedGradiumVoiceId) candidateIds.push(cachedGradiumVoiceId);
  if (process.env.GRADIUM_VOICE_ID?.trim()) candidateIds.push(process.env.GRADIUM_VOICE_ID.trim());
  // Known Gradium EU library voices (Emma EN, Mia DE, Kelly EN)
  for (const fallbackId of ['YTpq7expH9539ERJ', 'b35yykvVppLXyw_l', 'LFZvm12tW_z0xfGo']) {
    if (!candidateIds.includes(fallbackId)) candidateIds.push(fallbackId);
  }

  const callTts = (vid: string) =>
    fetch(GRADIUM_EU_TTS, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: cleanText,
        voice_id: vid,
        output_format: 'wav',
        only_audio: true,
      }),
      signal: AbortSignal.timeout(10000),
    });

  try {
    let lastError = 'HTTP 400';

    for (const vid of candidateIds) {
      const res = await callTts(vid);
      if (res.ok) {
        cachedGradiumVoiceId = vid;
        markProviderCallSuccess('Gradium Voice');
        const arrayBuffer = await res.arrayBuffer();
        return {
          audioBuffer: Buffer.from(arrayBuffer),
          mimeType: 'audio/wav',
          provider: 'gradium_live',
        };
      }
      const errBody = await res.text().catch(() => '');
      lastError = sanitizeRemoteError(res.status, errBody);
      if (res.status === 401 || res.status === 403) break;
    }

    // Last resort: query account voices and test up to 5
    const discovered = await resolveGradiumVoiceIds(apiKey);
    for (const vid of discovered.filter((id) => !candidateIds.includes(id)).slice(0, 5)) {
      const res = await callTts(vid);
      if (res.ok) {
        cachedGradiumVoiceId = vid;
        markProviderCallSuccess('Gradium Voice');
        const arrayBuffer = await res.arrayBuffer();
        return {
          audioBuffer: Buffer.from(arrayBuffer),
          mimeType: 'audio/wav',
          provider: 'gradium_live',
        };
      }
      const errBody = await res.text().catch(() => '');
      lastError = sanitizeRemoteError(res.status, errBody);
    }

    markProviderCallError('Gradium Voice', lastError);
    return null;
  } catch {
    markProviderCallError('Gradium Voice', 'TTS timeout');
    return null;
  }
}

/**
 * 4. CLICKHOUSE — Real-Time Incident Lifecycle Event Ingestion
 */
let clickHouseTableEnsured = false;

function getClickHouseHeaders(contentType = 'text/plain; charset=utf-8'): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': contentType,
  };
  const user = process.env.CLICKHOUSE_USER?.trim() || 'default';
  const pass = process.env.CLICKHOUSE_PASSWORD?.trim() || '';
  if (pass) {
    headers['Authorization'] = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
  } else if (user) {
    headers['X-ClickHouse-User'] = user;
  }
  const db = process.env.CLICKHOUSE_DATABASE?.trim();
  if (db) headers['X-ClickHouse-Database'] = db;
  return headers;
}

export function sanitizeRemoteError(status: number, bodyText: string): string {
  const compact = bodyText.replace(/\s+/g, ' ').trim().slice(0, 110);
  return compact ? `HTTP ${status}: ${compact}` : `HTTP ${status}`;
}

export async function persistEventToClickHouse(event: ClickHouseEvent): Promise<boolean> {
  const rawUrl = process.env.CLICKHOUSE_URL?.trim();
  if (!rawUrl || !isValidExternalHttpUrl(rawUrl)) {
    return false;
  }

  const baseUrl = rawUrl.replace(/\/+$/, '');
  const headers = getClickHouseHeaders();

  try {
    if (!clickHouseTableEnsured) {
      const ddl = `CREATE TABLE IF NOT EXISTS arbio_incident_events (
        id String,
        incident_id String,
        property_code String,
        district String,
        event_type String,
        actor String,
        latency_ms UInt32,
        estimated_savings_eur Float32,
        detail String,
        event_ts String
      ) ENGINE = MergeTree() ORDER BY (event_ts, incident_id)`;

      const ddlRes = await fetch(`${baseUrl}/?query=${encodeURIComponent(ddl)}`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (!ddlRes.ok) {
        const errBody = await ddlRes.text().catch(() => '');
        markProviderCallError('ClickHouse', sanitizeRemoteError(ddlRes.status, errBody));
        return false;
      }
      clickHouseTableEnsured = true;
    }

    const row = JSON.stringify({
      id: event.id,
      incident_id: event.incidentId,
      property_code: event.propertyCode,
      district: event.district,
      event_type: event.eventType,
      actor: event.actor,
      latency_ms: Math.round(event.latencyMs),
      estimated_savings_eur: event.estimatedSavingsEur,
      detail: event.detail,
      event_ts: event.timestamp,
    });

    const insertQuery = 'INSERT INTO arbio_incident_events FORMAT JSONEachRow';
    const res = await fetch(`${baseUrl}/?query=${encodeURIComponent(insertQuery)}`, {
      method: 'POST',
      headers,
      body: row + '\n',
      signal: AbortSignal.timeout(6000),
    });

    if (res.ok) {
      markProviderCallSuccess('ClickHouse');
      return true;
    }
    const errBody = await res.text().catch(() => '');
    markProviderCallError('ClickHouse', sanitizeRemoteError(res.status, errBody));
    return false;
  } catch {
    markProviderCallError('ClickHouse', 'Ingest timeout');
    return false;
  }
}


