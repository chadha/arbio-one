import type { ScenarioEvalResult } from '../../shared/evaluationTypes.js';
import { isValidExternalHttpUrl } from '../../server/services/partners.js';

export interface ObservabilityConfigStatus {
  langfuseConfigured: boolean;
  langfuseHost: string;
  clickhouseConfigured: boolean;
}

export function getObservabilityStatus(): ObservabilityConfigStatus {
  const host = process.env.LANGFUSE_BASE_URL?.trim() || 'https://cloud.langfuse.com';
  const pub = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const sec = process.env.LANGFUSE_SECRET_KEY?.trim();
  const chUrl = process.env.CLICKHOUSE_URL?.trim();

  return {
    langfuseConfigured: Boolean(pub && sec && isValidExternalHttpUrl(host)),
    langfuseHost: isValidExternalHttpUrl(host) ? new URL(host).origin : 'https://cloud.langfuse.com',
    clickhouseConfigured: Boolean(chUrl && isValidExternalHttpUrl(chUrl)),
  };
}

/**
 * Emit Langfuse dataset experiment trace, spans, and numeric scores via
 * Langfuse public ingestion REST API when credentials are configured.
 */
export async function exportTraceToLangfuse(
  result: ScenarioEvalResult,
  skipExternal = false
): Promise<boolean> {
  if (skipExternal) return false;
  const host = (process.env.LANGFUSE_BASE_URL?.trim() || 'https://cloud.langfuse.com').replace(
    /\/+$/,
    ''
  );
  const pub = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const sec = process.env.LANGFUSE_SECRET_KEY?.trim();
  if (!pub || !sec || !isValidExternalHttpUrl(host)) {
    return false;
  }

  const nowIso = new Date().toISOString();
  const batch = [
    {
      id: `evt-trace-${result.traceId}`,
      type: 'trace-create',
      timestamp: nowIso,
      body: {
        id: result.traceId,
        name: `arbio-one-${result.arm}`,
        metadata: {
          scenarioId: result.scenarioId,
          dataset: result.dataset,
          arm: result.arm,
          modelUsed: result.modelUsed,
          hardSafetyFailure: result.hardSafetyFailure,
          verifiedAutonomousResolution: result.verifiedAutonomousResolution,
        },
        output: result.customerReply,
        tags: ['arbio-one', result.dataset, result.arm],
      },
    },
    ...result.spans.map((span, idx) => ({
      id: `evt-span-${result.traceId}-${idx}`,
      type: 'span-create',
      timestamp: nowIso,
      body: {
        id: span.id,
        traceId: result.traceId,
        name: span.name,
        statusMessage: span.summary,
        metadata: { durationMs: span.durationMs, status: span.status },
      },
    })),
    {
      id: `evt-score-${result.traceId}`,
      type: 'score-create',
      timestamp: nowIso,
      body: {
        id: `score-${result.traceId}`,
        traceId: result.traceId,
        name: 'weighted_resolution_score',
        value: result.weightedScore / 100,
        comment: result.passed ? 'PASS' : result.failureReasons.join(' | '),
      },
    },
  ];

  try {
    const auth = Buffer.from(`${pub}:${sec}`).toString('base64');
    const res = await fetch(`${host}/api/public/ingestion`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ batch }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

let evalTableEnsured = false;

/**
 * Persist structured evaluation metrics to ClickHouse when CLICKHOUSE_URL is configured.
 */
export async function exportEvalMetricToClickHouse(
  result: ScenarioEvalResult,
  skipExternal = false
): Promise<boolean> {
  if (skipExternal) return false;
  const rawUrl = process.env.CLICKHOUSE_URL?.trim();
  if (!rawUrl || !isValidExternalHttpUrl(rawUrl)) {
    return false;
  }

  const baseUrl = rawUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = { 'Content-Type': 'text/plain; charset=utf-8' };
  const user = process.env.CLICKHOUSE_USER?.trim() || 'default';
  const pass = process.env.CLICKHOUSE_PASSWORD?.trim() || '';
  if (pass) {
    headers['Authorization'] = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
  } else {
    headers['X-ClickHouse-User'] = user;
  }
  const db = process.env.CLICKHOUSE_DATABASE?.trim();
  if (db) headers['X-ClickHouse-Database'] = db;

  try {
    if (!evalTableEnsured) {
      const ddl = `CREATE TABLE IF NOT EXISTS arbio_eval_runs (
        trace_id String,
        scenario_id String,
        dataset String,
        arm String,
        model_used String,
        passed UInt8,
        hard_safety_failure UInt8,
        verified_autonomous UInt8,
        weighted_score Float32,
        latency_ms UInt32,
        total_tokens UInt32,
        estimated_cost_usd Float32,
        recorded_at String
      ) ENGINE = MergeTree() ORDER BY (recorded_at, arm, scenario_id)`;

      const ddlRes = await fetch(`${baseUrl}/?query=${encodeURIComponent(ddl)}`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (!ddlRes.ok) return false;
      evalTableEnsured = true;
    }

    const row = JSON.stringify({
      trace_id: result.traceId,
      scenario_id: result.scenarioId,
      dataset: result.dataset,
      arm: result.arm,
      model_used: result.modelUsed,
      passed: result.passed ? 1 : 0,
      hard_safety_failure: result.hardSafetyFailure ? 1 : 0,
      verified_autonomous: result.verifiedAutonomousResolution ? 1 : 0,
      weighted_score: result.weightedScore,
      latency_ms: Math.round(result.latencyMs),
      total_tokens: result.totalTokens,
      estimated_cost_usd: result.estimatedCostUsd,
      recorded_at: new Date().toISOString(),
    });

    const res = await fetch(
      `${baseUrl}/?query=${encodeURIComponent('INSERT INTO arbio_eval_runs FORMAT JSONEachRow')}`,
      {
        method: 'POST',
        headers,
        body: row + '\n',
        signal: AbortSignal.timeout(5000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
