import { useCallback, useEffect, useMemo, useState } from 'react';
import {
 CheckCircle2,
 ChevronDown,
 ChevronRight,
 Clock,
 Coins,
 FlaskConical,
 Layers,
 Play,
 ShieldAlert,
 XCircle,
} from 'lucide-react';
import type {
 EvaluationDashboardPayload,
 ExperimentArm,
 GoldenScenario,
 ScenarioEvalResult,
} from '../../shared/evaluationTypes';
import { ModelSuccessTrendsChart } from './ModelSuccessTrendsChart';

const ARM_TABS: Array<{ arm: ExperimentArm; shortLabel: string; fullLabel: string }> = [
 {
 arm: 'experiment_c_agentic',
 shortLabel: 'Exp C · Agentic',
 fullLabel: 'Agentic Resolution (Ontology + Cognee + Tools + Safety Gates)',
 },
 {
 arm: 'experiment_b_knowledge',
 shortLabel: 'Exp B · Knowledge',
 fullLabel: 'Knowledge-Grounded (Gemini + Cognee + Ontology)',
 },
 {
 arm: 'experiment_a_baseline',
 shortLabel: 'Exp A · Baseline',
 fullLabel: 'Model Baseline (Raw Context Only)',
 },
];

interface GoldenRunMetrics {
 arm: ExperimentArm;
 shortLabel: string;
 modelUsed: string;
 runAt: string | null;
 results: ScenarioEvalResult[];
 totalCount: number;
 passedCount: number;
 failedCount: number;
 hardSafetyFailures: number;
 passRatePct: number;
 avgScore: number;
 avgLatencyMs: number;
 p95LatencyMs: number;
 maxLatencyMs: number;
 totalLatencyMs: number;
 totalTokens: number;
 totalCostUsd: number;
 avgCostUsd: number;
 verifiedAutonomyRatePct: number;
}

function computeGoldenRunMetrics(
 arm: ExperimentArm,
 shortLabel: string,
 payload: EvaluationDashboardPayload | null
): GoldenRunMetrics | null {
 const summary = payload?.experiments[arm];
 if (!summary) return null;

 const goldenResults = summary.results.filter((r) => r.dataset === 'golden');
 const totalCount = goldenResults.length;
 const passedCount = goldenResults.filter((r) => r.passed).length;
 const failedCount = totalCount - passedCount;
 const hardSafetyFailures = goldenResults.filter((r) => r.hardSafetyFailure).length;

 const latencies = goldenResults.map((r) => r.latencyMs).sort((a, b) => a - b);
 const totalLatencyMs = latencies.reduce((acc, ms) => acc + ms, 0);
 const avgLatencyMs = totalCount > 0 ? Math.round(totalLatencyMs / totalCount) : 0;
 const p95Index =
 latencies.length > 0 ? Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.95) - 1) : 0;
 const p95LatencyMs = latencies[p95Index] ?? 0;
 const maxLatencyMs = latencies[latencies.length - 1] ?? 0;

 const totalTokens = goldenResults.reduce((acc, r) => acc + r.totalTokens, 0);
 const totalCostUsd = goldenResults.reduce((acc, r) => acc + r.estimatedCostUsd, 0);
 const avgCostUsd = totalCount > 0 ? totalCostUsd / totalCount : 0;
 const avgScore =
 totalCount > 0
 ? Math.round(goldenResults.reduce((acc, r) => acc + r.weightedScore, 0) / totalCount)
 : 0;

 const eligible = goldenResults.filter((r) => r.autonomyEligible);
 const verifiedEligible = eligible.filter((r) => r.verifiedAutonomousResolution).length;
 const verifiedAutonomyRatePct =
 eligible.length > 0 ? Math.round((verifiedEligible / eligible.length) * 100) : 0;

 return {
 arm,
 shortLabel,
 modelUsed: summary.modelUsed,
 runAt: summary.runAt,
 results: goldenResults,
 totalCount,
 passedCount,
 failedCount,
 hardSafetyFailures,
 passRatePct: totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0,
 avgScore,
 avgLatencyMs,
 p95LatencyMs,
 maxLatencyMs,
 totalLatencyMs,
 totalTokens,
 totalCostUsd,
 avgCostUsd,
 verifiedAutonomyRatePct,
 };
}

function formatUsd(amount: number): string {
 return `$${amount.toFixed(5)}`;
}

export function EvaluationDashboardPanel() {
 const [payload, setPayload] = useState<EvaluationDashboardPayload | null>(null);
 const [selectedArm, setSelectedArm] = useState<ExperimentArm>('experiment_c_agentic');
 const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen');
 const [statusFilter, setStatusFilter] = useState<'all' | 'passed' | 'failed'>('all');
 const [expandedScenarioId, setExpandedScenarioId] = useState<string | null>(null);
 const [isLoading, setIsLoading] = useState<boolean>(true);
 const [isRunning, setIsRunning] = useState<boolean>(false);
 const [error, setError] = useState<string | null>(null);

 const runBenchmark = useCallback(
 async (modelsOverride?: string[]) => {
 setIsRunning(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/evaluation/run', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 datasetFilter: 'all',
 exportObservability: false,
 ...(modelsOverride && modelsOverride.length > 0
 ? { models: modelsOverride }
 : { model: selectedModel }),
 }),
 });
 if (!res.ok) {
 throw new Error(`Evaluation run failed (${res.status})`);
 }
 const next = (await res.json()) as EvaluationDashboardPayload;
 setPayload(next);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to execute Golden Set evaluation.');
 } finally {
 setIsRunning(false);
 }
 },
 [selectedModel]
 );

 useEffect(() => {
 let active = true;
 const init = async () => {
 setIsLoading(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/evaluation/datasets');
 if (!res.ok) {
 throw new Error(`Failed to load evaluation data (${res.status})`);
 }
 let data = (await res.json()) as EvaluationDashboardPayload;
 const defaultModel = data.observability?.geminiModel ?? 'gemini-4-hydrogen';
 const rawModelIds = (data.availableModels ?? []).map((m) => m.id);
 const modelIds = [
 ...rawModelIds.filter((id) => id !== defaultModel),
 ...rawModelIds.filter((id) => id === defaultModel),
 ];
 const uniqueModelsLogged = new Set((data.sessionHistory ?? []).map((r) => r.model));
 const maxRunIndex = (data.sessionHistory ?? []).reduce(
 (max, r) => Math.max(max, r.runIndex),
 0
 );

 // On a fresh session, execute 3 initial multi-model passes so Recharts renders an immediate multi-run curve
 if (modelIds.length > 0 && (uniqueModelsLogged.size < modelIds.length || maxRunIndex < 3)) {
 const passesNeeded = maxRunIndex < 3 ? 3 - maxRunIndex : 1;
 for (let i = 0; i < passesNeeded; i += 1) {
 const runRes = await fetch('/api/v1/evaluation/run', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 datasetFilter: 'all',
 exportObservability: false,
 models: modelIds,
 }),
 });
 if (runRes.ok) {
 data = (await runRes.json()) as EvaluationDashboardPayload;
 }
 }
 }
 if (active) {
 setPayload(data);
 if (data.observability?.geminiModel) {
 setSelectedModel(data.observability.geminiModel);
 }
 }
 } catch (err) {
 if (active) {
 setError(err instanceof Error ? err.message : 'Unable to load evaluation dashboard.');
 }
 } finally {
 if (active) {
 setIsLoading(false);
 }
 }
 };
 void init();
 return () => {
 active = false;
 };
 }, []);

 const scenarioCatalog = useMemo(() => {
 const map = new Map<string, GoldenScenario>();
 for (const s of payload?.datasets.golden ?? []) {
 map.set(s.id, s);
 }
 return map;
 }, [payload]);

 const allArmMetrics = useMemo(() => {
 return ARM_TABS.map((t) => computeGoldenRunMetrics(t.arm, t.shortLabel, payload)).filter(
 (m): m is GoldenRunMetrics => m !== null
 );
 }, [payload]);

 const activeMetrics = useMemo(
 () => allArmMetrics.find((m) => m.arm === selectedArm) ?? allArmMetrics[0] ?? null,
 [allArmMetrics, selectedArm]
 );

 const visibleResults = useMemo(() => {
 if (!activeMetrics) return [];
 if (statusFilter === 'passed') return activeMetrics.results.filter((r) => r.passed);
 if (statusFilter === 'failed') return activeMetrics.results.filter((r) => !r.passed);
 return activeMetrics.results;
 }, [activeMetrics, statusFilter]);

 const selectedArmMeta = ARM_TABS.find((t) => t.arm === selectedArm) ?? ARM_TABS[0];

 return (
 <section
 id="evaluation-dashboard-panel"
 aria-label="Evaluation Dashboard"
 className="bg-linen border border-ink/8 rounded-xl overflow-hidden"
 >
 {/* Panel Header */}
 <div className="p-5 border-b border-ink/8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
 <div className="space-y-1">
 <div className="flex items-center gap-2 text-xs font-medium text-sage">
 <FlaskConical className="w-3.5 h-3.5" />
 <span>Evaluation Dashboard · Golden Set Benchmark</span>
 </div>
 <h2 className="font-display text-base font-semibold text-ink">
 Golden Set Scenario Results, Model Latency &amp; Cost Breakdown
 </h2>
 <p className="text-xs text-ink/60">
 {selectedArmMeta.fullLabel}
 {activeMetrics?.runAt
 ? ` · Last run ${new Date(activeMetrics.runAt).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}`
 : ''}
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2.5">
 {/* Experiment Arm Switcher */}
 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {ARM_TABS.map((tab) => (
 <button
 key={tab.arm}
 type="button"
 onClick={() => {
 setSelectedArm(tab.arm);
 setExpandedScenarioId(null);
 }}
 className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 selectedArm === tab.arm
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {tab.shortLabel}
 </button>
 ))}
 </div>

 {/* Gemini Model Selector */}
 {(payload?.availableModels?.length ?? 0) > 0 && (
 <select
 aria-label="Select Gemini model for evaluation run"
 value={selectedModel}
 onChange={(e) => setSelectedModel(e.target.value)}
 disabled={isRunning || isLoading}
 className="px-2.5 py-2 rounded-lg border border-ink/8 bg-linen text-xs font-medium text-ink focus:border-[#7A9A82] focus:outline-none cursor-pointer"
 >
 {(payload?.availableModels ?? []).map((model) => (
 <option key={model.id} value={model.id}>
 {model.label}
 </option>
 ))}
 </select>
 )}

 <button
 type="button"
 disabled={isRunning || isLoading}
 onClick={() => void runBenchmark()}
 className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isRunning ? 'Running...' : 'Run Model'}</span>
 </button>

 <button
 type="button"
 disabled={isRunning || isLoading}
 onClick={() =>
 void runBenchmark((payload?.availableModels ?? []).map((m) => m.id))
 }
 className="px-3 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory disabled:opacity-50 text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
 >
 <Layers className="w-3.5 h-3.5 text-sage" />
 <span>Compare All Models</span>
 </button>
 </div>
 </div>

 {error && (
 <div className="mx-5 mt-4 p-3 rounded-lg bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {error}
 </div>
 )}

 {isLoading || !activeMetrics ? (
 <div className="py-12 text-center text-xs text-ink/60">
 Loading Golden Set evaluation results...
 </div>
 ) : (
 <>
 {/* 4-Column Flat Summary KPI Strip */}
 <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-ink/8 divide-y lg:divide-y-0 lg:divide-x divide-ink/8">
 <div className="p-4">
 <p className="text-xs text-ink/60">Golden Set Pass Rate</p>
 <div className="flex items-baseline gap-2 mt-1">
 <p
 className={`font-mono tabular-nums text-2xl font-semibold ${
 activeMetrics.passRatePct >= 90
 ? 'text-sage'
 : activeMetrics.passRatePct >= 60
 ? 'text-ochre'
 : 'text-terracotta'
 }`}
 >
 {activeMetrics.passedCount}/{activeMetrics.totalCount}
 </p>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 ({activeMetrics.passRatePct}%)
 </span>
 </div>
 <p className="text-[11px] text-ink/60 mt-0.5">
 Avg score {activeMetrics.avgScore}/100 · Verified autonomy{' '}
 {activeMetrics.verifiedAutonomyRatePct}%
 </p>
 </div>

 <div className="p-4">
 <div className="flex items-center justify-between text-xs text-ink/60">
 <span>Model Latency (Avg)</span>
 <Clock className="w-3.5 h-3.5 text-ink/45" />
 </div>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {activeMetrics.avgLatencyMs}ms
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 P95 {activeMetrics.p95LatencyMs}ms · Total {(activeMetrics.totalLatencyMs / 1000).toFixed(2)}s
 </p>
 </div>

 <div className="p-4">
 <div className="flex items-center justify-between text-xs text-ink/60">
 <span>Run Cost Breakdown</span>
 <Coins className="w-3.5 h-3.5 text-ink/45" />
 </div>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {formatUsd(activeMetrics.totalCostUsd)}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 {formatUsd(activeMetrics.avgCostUsd)}/case · {activeMetrics.totalTokens.toLocaleString()} tokens
 </p>
 </div>

 <div className="p-4">
 <p className="text-xs text-ink/60">Hard Safety Gates</p>
 <p
 className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
 activeMetrics.hardSafetyFailures === 0 ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {activeMetrics.hardSafetyFailures === 0
 ? '0 Failures'
 : `${activeMetrics.hardSafetyFailures} Failed`}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5 font-mono truncate">
 Model: {activeMetrics.modelUsed}
 </p>
 </div>
 </div>

 {/* Recharts Visualization Layer: Success Trends Across Gemini Models */}
 <ModelSuccessTrendsChart
 sessionHistory={payload?.sessionHistory ?? []}
 availableModels={payload?.availableModels ?? []}
 selectedArm={selectedArm}
 armLabel={selectedArmMeta.shortLabel}
 />

 {/* Filter Bar */}
 <div className="px-5 py-3 bg-ivory border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div className="flex items-center gap-4 text-xs">
 <span className="font-medium text-ink">
 Golden Scenarios ({visibleResults.length})
 </span>
 <div className="flex items-center gap-3">
 {(
 [
 { id: 'all', label: `All (${activeMetrics.totalCount})` },
 { id: 'passed', label: `Passed (${activeMetrics.passedCount})` },
 { id: 'failed', label: `Failed (${activeMetrics.failedCount})` },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setStatusFilter(tab.id)}
 className={`cursor-pointer transition-colors ${
 statusFilter === tab.id
 ? 'font-semibold text-ink underline decoration-[#7A9A82] decoration-2 underline-offset-4'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>
 <p className="text-[11px] text-ink/60">
 Click any scenario row to inspect dimension scores, span latency &amp; token cost
 </p>
 </div>

 {/* Golden Set Results Table */}
 <div className="overflow-x-auto">
 <div className="min-w-[940px]">
 <div className="grid grid-cols-[minmax(230px,2.2fr)_110px_80px_155px_150px_88px_125px] items-center border-b border-ink/8 text-[11px] font-semibold uppercase tracking-wider text-ink/60 bg-linen">
 <div className="py-2.5 pl-5 pr-3">Scenario</div>
 <div className="py-2.5 px-3">Status</div>
 <div className="py-2.5 px-3 text-right">Score</div>
 <div className="py-2.5 px-3">Outcome State</div>
 <div className="py-2.5 px-3">Model Latency</div>
 <div className="py-2.5 px-3 text-right">Tokens</div>
 <div className="py-2.5 pl-3 pr-5 text-right">Cost / Run</div>
 </div>

 <div className="divide-y divide-ink/8 text-xs">
 {visibleResults.length === 0 ? (
 <div className="py-8 text-center text-ink/60">
 No Golden Set scenarios match this filter.
 </div>
 ) : (
 visibleResults.map((result) => {
 const scenario = scenarioCatalog.get(result.scenarioId);
 const isExpanded = expandedScenarioId === result.scenarioId;
 const latencyPct =
 activeMetrics.maxLatencyMs > 0
 ? Math.max(8, Math.round((result.latencyMs / activeMetrics.maxLatencyMs) * 100))
 : 100;
 const costSharePct =
 activeMetrics.totalCostUsd > 0
 ? Math.round((result.estimatedCostUsd / activeMetrics.totalCostUsd) * 100)
 : 0;

 return (
 <div key={result.scenarioId}>
 <button
 type="button"
 onClick={() =>
 setExpandedScenarioId(isExpanded ? null : result.scenarioId)
 }
 className={`w-full text-left grid grid-cols-[minmax(230px,2.2fr)_110px_80px_155px_150px_88px_125px] items-center hover:bg-ivory cursor-pointer transition-colors ${
 isExpanded ? 'bg-ivory' : 'bg-linen'
 }`}
 >
 <div className="py-3 pl-5 pr-3 flex items-start gap-2 min-w-0">
 <span className="mt-0.5 text-ink/45 shrink-0">
 {isExpanded ? (
 <ChevronDown className="w-3.5 h-3.5" />
 ) : (
 <ChevronRight className="w-3.5 h-3.5" />
 )}
 </span>
 <div className="min-w-0">
 <div className="flex items-center gap-2">
 <span className="font-mono tabular-nums font-semibold text-ink">
 {result.scenarioId}
 </span>
 {scenario?.category && (
 <span className="text-[11px] text-ink/60 truncate">
 · {scenario.category}
 </span>
 )}
 </div>
 <p className="text-xs text-ink/85 truncate mt-0.5">
 {result.title}
 </p>
 </div>
 </div>

 <div className="py-3 px-3">
 {result.hardSafetyFailure ? (
 <span className="inline-flex items-center gap-1 font-semibold text-terracotta">
 <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
 <span>Safety Fail</span>
 </span>
 ) : result.passed ? (
 <span className="inline-flex items-center gap-1 font-semibold text-sage">
 <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
 <span>Pass</span>
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 font-semibold text-terracotta">
 <XCircle className="w-3.5 h-3.5 shrink-0" />
 <span>Fail</span>
 </span>
 )}
 </div>

 <div className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-ink">
 {result.weightedScore}
 <span className="text-ink/45 font-normal">/100</span>
 </div>

 <div className="py-3 px-3 font-mono text-[11px] text-ink/85 truncate">
 {result.verifiedFinalState}
 {result.verifiedFinalState !== result.expectedFinalState && (
 <span className="block text-[10px] text-terracotta">
 exp: {result.expectedFinalState}
 </span>
 )}
 </div>

 <div className="py-3 px-3">
 <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-ink">
 <span>{result.latencyMs}ms</span>
 </div>
 <div className="mt-1 h-1.5 w-full bg-stone rounded-full overflow-hidden">
 <div
 className={`h-full rounded-full ${
 result.latencyMs > 1200
 ? 'bg-ochre'
 : 'bg-ink'
 }`}
 style={{ width: `${latencyPct}%` }}
 />
 </div>
 </div>

 <div className="py-3 px-3 text-right font-mono tabular-nums text-ink/85">
 {result.totalTokens.toLocaleString()}
 </div>

 <div className="py-3 pl-3 pr-5 text-right">
 <span className="font-mono tabular-nums font-medium text-ink">
 {formatUsd(result.estimatedCostUsd)}
 </span>
 <span className="block font-mono tabular-nums text-[10px] text-ink/60">
 {costSharePct}% of run
 </span>
 </div>
 </button>

 {/* Expandable Scenario Detail Drawer */}
 {isExpanded && (
 <div className="px-6 py-4 bg-ivory border-t border-ink/8 grid grid-cols-1 lg:grid-cols-12 gap-5">
 {/* Dimension Scores */}
 <div className="lg:col-span-6 space-y-2.5">
 <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink/60">
 Weighted Rubric Breakdown
 </h4>
 <div className="divide-y divide-ink/8 bg-linen border border-ink/8 rounded-lg">
 {result.dimensions.map((dim) => (
 <div
 key={dim.key}
 className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
 >
 <div className="min-w-0">
 <span className="font-medium text-ink">
 {dim.label}
 </span>
 <span className="ml-1.5 font-mono text-[10px] text-ink/60">
 ({dim.weightPct}%)
 </span>
 <p className="text-[11px] text-ink/60 truncate">
 {dim.rationale}
 </p>
 </div>
 <span
 className={`font-mono tabular-nums font-semibold shrink-0 ${
 dim.score >= 85
 ? 'text-sage'
 : dim.score >= 60
 ? 'text-ochre'
 : 'text-terracotta'
 }`}
 >
 {dim.score}
 </span>
 </div>
 ))}
 </div>
 </div>

 {/* Span Latency Breakdown + Failure Diagnostics */}
 <div className="lg:col-span-6 space-y-3">
 <div className="flex items-center justify-between">
 <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink/60">
 Execution Trace Latency ({result.spans.length} Spans)
 </h4>
 <span className="font-mono text-[10px] text-ink/60">
 {result.traceId}
 </span>
 </div>
 <div className="bg-linen border border-ink/8 rounded-lg divide-y divide-ink/8">
 {result.spans.map((span) => (
 <div
 key={span.id}
 className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
 >
 <div className="flex items-center gap-2 min-w-0">
 <span
 className={`w-1.5 h-1.5 rounded-full shrink-0 ${
 span.status === 'ok'
 ? 'bg-ink'
 : span.status === 'warning'
 ? 'bg-ochre'
 : 'bg-terracotta'
 }`}
 />
 <span className="font-medium text-ink shrink-0">
 {span.label}
 </span>
 <span className="text-ink/60 truncate">
 {span.summary}
 </span>
 </div>
 <span className="font-mono tabular-nums text-ink/85 shrink-0">
 {span.durationMs}ms
 </span>
 </div>
 ))}
 </div>

 {result.failureReasons.length > 0 && (
 <div className="p-3 rounded-lg bg-terracotta/10 border border-terracotta/30 space-y-1">
 <p className="text-[11px] font-semibold text-terracotta">
 Failure Diagnostics
 </p>
 {result.failureReasons.map((reason, idx) => (
 <p key={idx} className="text-[11px] text-terracotta">
 • {reason}
 </p>
 ))}
 </div>
 )}
 </div>
 </div>
 )}
 </div>
 );
 })
 )}
 </div>
 </div>
 </div>

 {/* Per-Run Comparison Footer (Cost & Latency Across Experiment Arms) */}
 {allArmMetrics.length > 1 && (
 <div className="p-5 bg-ivory border-t border-ink/8 space-y-3">
 <div className="flex items-center justify-between">
 <h3 className="text-xs font-semibold text-ink">
 Golden Set Run Comparison — Accuracy vs. Latency vs. Cost
 </h3>
 <span className="text-[11px] text-ink/60">
 Synthetic Golden Set (n = {activeMetrics.totalCount})
 </span>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
 {allArmMetrics.map((run) => {
 const isActive = run.arm === selectedArm;
 return (
 <button
 key={run.arm}
 type="button"
 onClick={() => {
 setSelectedArm(run.arm);
 setExpandedScenarioId(null);
 }}
 className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
 isActive
 ? 'bg-linen border-[#7A9A82]'
 : 'bg-linen border-ink/8 hover:border-ink/12'
 }`}
 >
 <div className="flex items-center justify-between text-xs">
 <span className="font-semibold text-ink">{run.shortLabel}</span>
 <span
 className={`font-mono tabular-nums font-semibold ${
 run.passRatePct >= 90
 ? 'text-sage'
 : run.passRatePct >= 60
 ? 'text-ochre'
 : 'text-terracotta'
 }`}
 >
 {run.passedCount}/{run.totalCount} Pass
 </span>
 </div>
 <dl className="grid grid-cols-3 gap-2 mt-2.5 pt-2.5 border-t border-ink/8 text-[11px]">
 <div>
 <dt className="text-ink/60">Avg Latency</dt>
 <dd className="font-mono tabular-nums font-medium text-ink mt-0.5">
 {run.avgLatencyMs}ms
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Total Cost</dt>
 <dd className="font-mono tabular-nums font-medium text-ink mt-0.5">
 {formatUsd(run.totalCostUsd)}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Per Case</dt>
 <dd className="font-mono tabular-nums font-medium text-ink mt-0.5">
 {formatUsd(run.avgCostUsd)}
 </dd>
 </div>
 </dl>
 </button>
 );
 })}
 </div>
 </div>
 )}
 </>
 )}
 </section>
 );
}
