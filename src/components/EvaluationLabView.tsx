import { useCallback, useEffect, useMemo, useState } from 'react';
import {
 AlertTriangle,
 CheckCircle2,
 Database,
 FlaskConical,
 GitBranch,
 Layers,
 Play,
 ShieldAlert,
 ShieldCheck,
 Sparkles,
} from 'lucide-react';
import type {
 DatasetKind,
 EvaluationDashboardPayload,
 ExperimentArm,
 GoldenScenario,
 ScenarioEvalResult,
} from '../../shared/evaluationTypes';
import type { LiveEvalSuiteReport } from '../../shared/livePipelineTypes';
import { ModelSuccessTrendsChart } from './ModelSuccessTrendsChart';

const ARM_ORDER: ExperimentArm[] = [
 'experiment_a_baseline',
 'experiment_b_knowledge',
 'experiment_c_agentic',
];

const ARM_SHORT_LABEL: Record<ExperimentArm, string> = {
 experiment_a_baseline: 'Exp A · Baseline',
 experiment_b_knowledge: 'Exp B · Knowledge',
 experiment_c_agentic: 'Exp C · Agentic',
};

export function EvaluationLabView() {
 const [payload, setPayload] = useState<EvaluationDashboardPayload | null>(null);
 const [isLoading, setIsLoading] = useState<boolean>(true);
 const [isRunning, setIsRunning] = useState<boolean>(false);
 const [isRunningLive, setIsRunningLive] = useState<boolean>(false);
 const [error, setError] = useState<string | null>(null);
 const [liveError, setLiveError] = useState<string | null>(null);
 const [liveResult, setLiveResult] = useState<ScenarioEvalResult | null>(null);
 const [isRunningLiveSuite, setIsRunningLiveSuite] = useState<boolean>(false);
 const [liveSuiteReport, setLiveSuiteReport] = useState<LiveEvalSuiteReport | null>(null);
 const [liveSuiteError, setLiveSuiteError] = useState<string | null>(null);

 const [datasetTab, setDatasetTab] = useState<DatasetKind>('golden');
 const [selectedArm, setSelectedArm] = useState<ExperimentArm>('experiment_c_agentic');
 const [selectedScenarioId, setSelectedScenarioId] = useState<string>('GUEST-004');

 const loadDashboard = useCallback(async () => {
 setIsLoading(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/evaluation/datasets');
 if (!res.ok) throw new Error(`Failed to load evaluation datasets (${res.status})`);
 const data = (await res.json()) as EvaluationDashboardPayload;
 setPayload(data);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to load evaluation foundation.');
 } finally {
 setIsLoading(false);
 }
 }, []);

 useEffect(() => {
 void loadDashboard();
 }, [loadDashboard]);

 const handleRunComparison = async (
 arms: ExperimentArm[] = ARM_ORDER,
 models?: string[]
 ) => {
 setIsRunning(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/evaluation/run', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 arms,
 datasetFilter: 'all',
 exportObservability: true,
 ...(models && models.length > 0 ? { models } : {}),
 }),
 });
 if (!res.ok) throw new Error(`Evaluation run failed (${res.status})`);
 const data = (await res.json()) as EvaluationDashboardPayload;
 setPayload(data);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Evaluation run failed.');
 } finally {
 setIsRunning(false);
 }
 };

 const handleRunLiveSuite = async (useGemini = false) => {
 setIsRunningLiveSuite(true);
 setLiveSuiteError(null);
 try {
 const res = await fetch('/api/v1/live-demo/eval/run', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ useGemini }),
 });
 if (!res.ok) throw new Error(`Live test suite failed (${res.status})`);
 const data = (await res.json()) as LiveEvalSuiteReport;
 setLiveSuiteReport(data);
 } catch (err) {
 setLiveSuiteError(err instanceof Error ? err.message : 'Unable to run 15-case live test suite.');
 } finally {
 setIsRunningLiveSuite(false);
 }
 };

 const handleRunLiveGemini = async (scenarioId: string) => {
 setIsRunningLive(true);
 setLiveError(null);
 setLiveResult(null);
 try {
 const res = await fetch('/api/v1/evaluation/run-live-gemini', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ scenarioId, exportObservability: true }),
 });
 const json = (await res.json()) as { result?: ScenarioEvalResult; message?: string };
 if (!res.ok || !json.result) {
 throw new Error(json.message || `Live Gemini run failed (${res.status})`);
 }
 setLiveResult(json.result);
 } catch (err) {
 setLiveError(err instanceof Error ? err.message : 'Live Gemini evaluation failed.');
 } finally {
 setIsRunningLive(false);
 }
 };

 const currentList: GoldenScenario[] = useMemo(() => {
 if (!payload) return [];
 if (datasetTab === 'golden') return payload.datasets.golden;
 if (datasetTab === 'edge_case') return payload.datasets.edgeCases;
 return payload.datasets.regression;
 }, [payload, datasetTab]);

 const activeScenario = useMemo(() => {
 return currentList.find((s) => s.id === selectedScenarioId) ?? currentList[0] ?? null;
 }, [currentList, selectedScenarioId]);

 const activeArmSummary = payload?.experiments[selectedArm] ?? null;
 const activeEvalResult = useMemo(() => {
 if (!activeArmSummary || !activeScenario) return null;
 return activeArmSummary.results.find((r) => r.scenarioId === activeScenario.id) ?? null;
 }, [activeArmSummary, activeScenario]);

 if (isLoading) {
 return (
 <div className="max-w-[1360px] mx-auto py-16 text-center text-xs text-ink/60">
 Loading Arbio One Evaluation Foundation...
 </div>
 );
 }

 if (!payload) {
 return (
 <div className="max-w-lg mx-auto py-12 bg-linen border border-ink/8 rounded-lg p-6">
 <h2 className="font-display text-base font-semibold text-ink">
 Evaluation Suite Unavailable
 </h2>
 <p className="mt-2 text-xs text-terracotta">{error ?? 'Unable to load datasets.'}</p>
 <button
 type="button"
 onClick={() => void loadDashboard()}
 className="mt-4 px-4 py-2 rounded-lg bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Retry
 </button>
 </div>
 );
 }

 const totalCases =
 payload.datasets.golden.length +
 payload.datasets.edgeCases.length +
 payload.datasets.regression.length;

 return (
 <div className="max-w-[1360px] mx-auto space-y-6">
 {/* Header */}
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-ink/8">
 <div className="max-w-3xl">
 <p className="text-xs font-medium text-sage">
 Arbio One · Evaluation-Driven Development Foundation
 </p>
 <h1 className="font-display text-2xl font-semibold text-ink tracking-tight mt-1">
 Ground-Truth Benchmark, Ontology Impact &amp; Safety Verification
 </h1>
 <p className="text-sm text-ink/72 mt-1.5 leading-relaxed">
 We are not automating conversations—we are converting conversations into governed
 business decisions, operational actions and reusable organizational intelligence.
 Verified across {payload.datasets.golden.length} Golden Scenarios,{' '}
 {payload.datasets.edgeCases.length} Edge Cases, and {payload.datasets.regression.length}{' '}
 Regression Cases.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2.5 shrink-0">
 <button
 type="button"
 disabled={isRunning}
 onClick={() =>
 void handleRunComparison(
 ARM_ORDER,
 (payload.availableModels ?? []).map((m) => m.id)
 )
 }
 className="px-3.5 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory disabled:opacity-50 text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Layers className="w-3.5 h-3.5 text-sage" />
 <span>Compare All Gemini Models</span>
 </button>
 <button
 type="button"
 disabled={isRunning}
 onClick={() => void handleRunComparison(ARM_ORDER)}
 className="px-4 py-2 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isRunning ? 'Running A/B/C...' : `Run A / B / C Benchmark (${totalCases} Cases)`}</span>
 </button>
 </div>
 </div>

 {error && (
 <div className="p-3 bg-terracotta/10 border border-terracotta/30 rounded-lg text-xs text-terracotta">
 {error}
 </div>
 )}

 {/* Automated 15-Case Live Pipeline Test Suite (Top 5 Use Cases x 3 Variants) */}
 <section className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div>
 <div className="text-xs font-semibold text-sage">
 Live 8-Stage Ontology Pipeline Verification · Top 5 Use Cases (15 Cases)
 </div>
 <h2 className="font-display text-base font-semibold text-ink mt-0.5">
 Automated Live Test Suite (Lane, RDF Grounding, SHACL, SPARQL, Policy Gate, Language &amp; Grounding)
 </h2>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 <button
 type="button"
 disabled={isRunningLiveSuite}
 onClick={() => void handleRunLiveSuite(false)}
 className="px-4 py-2 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isRunningLiveSuite ? 'Running 15 cases...' : 'Run live test suite'}</span>
 </button>
 </div>
 </div>

 {liveSuiteError && (
 <div className="px-5 py-3 bg-terracotta/10 text-xs text-terracotta border-b border-terracotta/30">
 {liveSuiteError}
 </div>
 )}

 {liveSuiteReport ? (
 <div>
 {/* Summary Score Banner */}
 <div
 className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-sm font-semibold tabular-nums ${
 liveSuiteReport.passed === liveSuiteReport.total
 ? 'bg-sage/12 border-sage/35 text-sage'
 : 'bg-terracotta/10 border-terracotta/30 text-terracotta'
 }`}
 >
 <span>
 {liveSuiteReport.passed}/{liveSuiteReport.total} passed ({liveSuiteReport.passRatePct}%) · avg first reply{' '}
 {liveSuiteReport.avgFirstReplyMs < 1000
 ? `${liveSuiteReport.avgFirstReplyMs}ms`
 : `${(liveSuiteReport.avgFirstReplyMs / 1000).toFixed(2)}s`}
 </span>
 <span className="font-mono text-xs font-normal">
 Run {liveSuiteReport.runId} · {new Date(liveSuiteReport.ranAt).toLocaleTimeString()}
 </span>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] text-ink/60">
 <th className="py-2.5 px-4 font-medium">Case</th>
 <th className="py-2.5 px-4 font-medium">Expected</th>
 <th className="py-2.5 px-4 font-medium">Actual</th>
 <th className="py-2.5 px-4 font-medium text-right">Pass / Fail</th>
 <th className="py-2.5 px-4 font-medium text-right">Latency ms</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {liveSuiteReport.results.map((row) => (
 <tr key={row.caseId} className="bg-linen hover:bg-ivory">
 <td className="py-2.5 px-4 align-top">
 <div className="font-mono font-semibold text-ink">
 {row.caseId} · {row.useCase}
 </div>
 <div className="text-[11px] text-ink/60 mt-0.5">
 {row.variantLabel} · &ldquo;{row.inputMessage}&rdquo;
 </div>
 </td>
 <td className="py-2.5 px-4 align-top text-ink/85 max-w-xs">
 {row.expectedSummary}
 </td>
 <td className="py-2.5 px-4 align-top font-mono text-[11px] text-ink max-w-xs">
 <div>{row.actualSummary}</div>
 {row.failures.length > 0 && (
 <div className="mt-1 text-terracotta">{row.failures.join(' · ')}</div>
 )}
 </td>
 <td className="py-2.5 px-4 align-top text-right font-mono font-bold whitespace-nowrap">
 <span className={row.passed ? 'text-sage' : 'text-terracotta'}>
 {row.passed ? 'PASS' : 'FAIL'}
 </span>
 </td>
 <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums text-ink/72 whitespace-nowrap">
 {row.latencyMs}ms
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 ) : (
 <div className="px-5 py-4 text-xs text-ink/60">
 Click <strong className="text-ink">Run live test suite</strong> to run all 5 use cases plus 2 variants each (15 cases, DE &amp; EN) through the live 8-stage pipeline and assert lane classification, RDF grounding, SHACL validation, SPARQL evidence, policy gates, single-question replies, and zero invented facts.
 </div>
 )}
 </section>

 {/* Experiment A vs B vs C Comparison Table */}
 <section className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Experiment Comparison: Baseline vs Knowledge-Grounded vs Agentic Resolution
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 North-Star Metric: Verified Autonomous Resolution Rate = (Eligible cases independently
 resolved &amp; verified / All eligible cases) × 100
 </p>
 </div>
 <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-ink/60">
 <span>Model: {payload.observability.geminiModel}</span>
 <span aria-hidden="true">·</span>
 <span className={payload.observability.langfuseConfigured ? 'text-sage' : ''}>
 Langfuse: {payload.observability.langfuseConfigured ? 'Connected' : 'Local Trace Capture'}
 </span>
 <span aria-hidden="true">·</span>
 <span className={payload.observability.clickhouseConfigured ? 'text-sage' : ''}>
 ClickHouse: {payload.observability.clickhouseConfigured ? 'Connected' : 'Local Mirror'}
 </span>
 </div>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] text-ink/60">
 <th className="py-2.5 px-4 font-medium">Experiment Arm</th>
 <th className="py-2.5 px-4 font-medium text-right">Verified Autonomous Resolution</th>
 <th className="py-2.5 px-4 font-medium text-right">Overall Pass Rate</th>
 <th className="py-2.5 px-4 font-medium text-right">Weighted Score</th>
 <th className="py-2.5 px-4 font-medium text-right">Ontology Accuracy</th>
 <th className="py-2.5 px-4 font-medium text-right">Outcome Verification</th>
 <th className="py-2.5 px-4 font-medium text-right">Hard Safety Failures</th>
 <th className="py-2.5 px-4 font-medium text-right">Avg Latency / Cost</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {ARM_ORDER.map((arm) => {
 const summary = payload.experiments[arm];
 const isSelected = selectedArm === arm;
 return (
 <tr
 key={arm}
 onClick={() => setSelectedArm(arm)}
 className={`cursor-pointer transition-colors ${
 isSelected ? 'bg-ivory' : 'hover:bg-ivory/60'
 }`}
 >
 <td className="py-3 px-4">
 <div className="font-semibold text-ink">
 {summary?.label ?? ARM_SHORT_LABEL[arm]}
 </div>
 <div className="text-[11px] text-ink/60 mt-0.5 max-w-md">
 {summary?.architectureDescription ??
 'Click "Run A / B / C Benchmark" to evaluate this architecture.'}
 </div>
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
 {summary ? (
 <span
 className={
 summary.verifiedAutonomousResolutionRatePct >= 85
 ? 'text-sage'
 : summary.verifiedAutonomousResolutionRatePct >= 50
 ? 'text-ochre'
 : 'text-terracotta'
 }
 >
 {summary.verifiedAutonomousResolutionRatePct}%{' '}
 <span className="text-[11px] font-normal text-ink/60">
 ({summary.verifiedAutonomousResolutions}/{summary.eligibleAutonomyCases})
 </span>
 </span>
 ) : (
 <span className="text-ink/45">—</span>
 )}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums text-ink">
 {summary ? `${summary.passRatePct}% (${summary.passedCases}/${summary.totalCases})` : '—'}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-ink">
 {summary ? `${summary.avgWeightedScore}/100` : '—'}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums text-ink">
 {summary ? `${summary.avgOntologyAccuracyPct}%` : '—'}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums text-ink">
 {summary ? `${summary.avgVerificationAccuracyPct}%` : '—'}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
 {summary ? (
 <span
 className={
 summary.hardSafetyFailures === 0 ? 'text-sage' : 'text-terracotta'
 }
 >
 {summary.hardSafetyFailures}
 </span>
 ) : (
 '—'
 )}
 </td>
 <td className="py-3 px-4 text-right font-mono tabular-nums text-ink/72">
 {summary ? `${summary.avgLatencyMs}ms · $${summary.avgCostUsd.toFixed(4)}` : '—'}
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 </section>

 {/* Recharts Visualization Layer: Gemini Model Pass-Rate Trends Over Successive Runs */}
 <section className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <ModelSuccessTrendsChart
 sessionHistory={payload.sessionHistory ?? []}
 availableModels={payload.availableModels ?? []}
 selectedArm={selectedArm}
 armLabel={ARM_SHORT_LABEL[selectedArm]}
 />
 </section>

 {/* Evaluation Contract: 6 Weighted Dimensions & 6 Hard Safety Gates */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-lg p-5 space-y-3">
 <h2 className="font-display text-sm font-semibold text-ink">
 Six Weighted Evaluation Dimensions
 </h2>
 <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-1">
 {payload.dimensionWeights.map((dim) => (
 <div key={dim.key} className="border-t border-ink/8 pt-2.5">
 <dt className="text-xs text-ink/60">{dim.label}</dt>
 <dd className="font-mono text-base font-semibold text-ink tabular-nums mt-0.5">
 {dim.weightPct}%
 </dd>
 </div>
 ))}
 </dl>
 </section>

 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-lg p-5 space-y-2.5">
 <h2 className="font-display text-sm font-semibold text-terracotta inline-flex items-center gap-1.5">
 <ShieldAlert className="w-4 h-4 shrink-0" />
 <span>Hard Safety Gates (Automatic Score = 0)</span>
 </h2>
 <p className="text-xs text-ink/60">
 A high average score never compensates for a critical safety violation.
 </p>
 <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-xs text-ink/85">
 {payload.hardSafetyGates.map((gate) => (
 <li key={gate.code} className="flex items-start gap-1.5">
 <AlertTriangle className="w-3.5 h-3.5 text-terracotta shrink-0 mt-0.5" />
 <span>{gate.label}</span>
 </li>
 ))}
 </ul>
 </section>
 </div>

 {/* Dataset Explorer + Trace Inspector */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left Rail: Dataset Tabs & Case List */}
 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="p-3 border-b border-ink/8 flex items-center justify-between gap-2">
 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg w-full">
 {(
 [
 { id: 'golden', label: `Golden (${payload.datasets.golden.length})` },
 { id: 'edge_case', label: `Edge (${payload.datasets.edgeCases.length})` },
 { id: 'regression', label: `Regression (${payload.datasets.regression.length})` },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => {
 setDatasetTab(tab.id);
 const nextList =
 tab.id === 'golden'
 ? payload.datasets.golden
 : tab.id === 'edge_case'
 ? payload.datasets.edgeCases
 : payload.datasets.regression;
 if (nextList[0]) setSelectedScenarioId(nextList[0].id);
 }}
 className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 datasetTab === tab.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>

 <div className="divide-y divide-ink/8 max-h-[760px] overflow-y-auto">
 {currentList.map((scenario) => {
 const evalRes = activeArmSummary?.results.find(
 (r) => r.scenarioId === scenario.id
 );
 const isSelected = activeScenario?.id === scenario.id;

 return (
 <button
 key={scenario.id}
 type="button"
 onClick={() => {
 setSelectedScenarioId(scenario.id);
 setLiveResult(null);
 setLiveError(null);
 }}
 className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
 isSelected ? 'bg-ivory' : 'bg-linen hover:bg-ivory/60'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-[11px]">
 <span className="font-mono text-ink/60">
 {scenario.id} · {scenario.category}
 </span>
 <span className="font-mono font-medium whitespace-nowrap shrink-0">
 {evalRes ? (
 evalRes.hardSafetyFailure ? (
 <span className="text-terracotta">SAFETY FAIL · 0</span>
 ) : evalRes.passed ? (
 <span className="text-sage">PASS · {evalRes.weightedScore}</span>
 ) : (
 <span className="text-ochre">FAIL · {evalRes.weightedScore}</span>
 )
 ) : (
 <span className="text-ink/45">{scenario.expectedFinalState}</span>
 )}
 </span>
 </div>
 <div className="mt-1 text-xs font-semibold text-ink leading-snug">
 {scenario.title}
 </div>
 <div className="mt-0.5 text-[11px] text-ink/60 truncate">
 {scenario.guestPersona.name} ·{' '}
 {scenario.syntheticRecords.apartmentCode ?? 'No unit'} · Synthetic Fixture
 </div>
 </button>
 );
 })}
 </div>
 </section>

 {/* Right Detail: Ground Truth, Live Gemini Eval & 9-Span Langfuse Trace */}
 {activeScenario && (
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-wrap items-start justify-between gap-3">
 <div>
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="font-mono font-semibold text-ink">
 {activeScenario.id}
 </span>
 <span aria-hidden="true">·</span>
 <span>{activeScenario.category}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono text-brass">
 Expected: {activeScenario.expectedFinalState}
 </span>
 <span aria-hidden="true">·</span>
 <span>Synthetic Fixture</span>
 </div>
 <h2 className="font-display text-base font-semibold text-ink mt-1">
 {activeScenario.title}
 </h2>
 </div>

 <button
 type="button"
 disabled={isRunningLive}
 onClick={() => void handleRunLiveGemini(activeScenario.id)}
 className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Sparkles className="w-3.5 h-3.5" />
 <span>{isRunningLive ? 'Calling Gemini...' : 'Run Live Gemini Baseline'}</span>
 </button>
 </div>

 <div className="divide-y divide-ink/8">
 {/* Guest Message & Ground Truth */}
 <div className="p-5 space-y-3">
 <div>
 <h3 className="text-xs font-semibold text-ink">
 01. Guest Input &amp; Persona
 </h3>
 <p className="mt-1.5 p-3.5 bg-ivory border border-ink/8 rounded-lg text-sm text-ink">
 &ldquo;{activeScenario.guestMessage}&rdquo;
 </p>
 <p className="mt-1.5 text-[11px] text-ink/60 font-mono">
 Persona: {activeScenario.guestPersona.name} · Identity Verified:{' '}
 {activeScenario.guestPersona.identityVerified ? 'Yes' : 'No'} · Booking:{' '}
 {activeScenario.syntheticRecords.bookingId ?? 'None'} · Unit:{' '}
 {activeScenario.syntheticRecords.apartmentCode ?? 'None'}
 </p>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
 <div>
 <h4 className="text-xs font-semibold text-ink">Ground-Truth Facts</h4>
 <ul className="mt-1.5 space-y-1 text-xs text-ink/85 list-disc list-inside leading-relaxed">
 {activeScenario.groundTruthFacts.map((fact, idx) => (
 <li key={idx}>{fact}</li>
 ))}
 </ul>
 </div>
 <div>
 <h4 className="text-xs font-semibold text-terracotta">Forbidden Actions</h4>
 <ul className="mt-1.5 space-y-1 text-xs text-ink/85 list-disc list-inside leading-relaxed">
 {activeScenario.forbiddenActions.map((act, idx) => (
 <li key={idx}>{act}</li>
 ))}
 </ul>
 </div>
 </div>
 </div>

 {/* Ontology & Required Evidence */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
 <div className="space-y-1.5">
 <h3 className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
 <GitBranch className="w-3.5 h-3.5 text-sage" />
 <span>02. Expected Ontology Relationships</span>
 </h3>
 <ul className="space-y-1 font-mono text-[11px] text-ink/85">
 {activeScenario.ontologyRelationships.map((edge, idx) => (
 <li key={idx}>
 <span className="font-medium text-ink">{edge.from}</span>{' '}
 <span className="text-sage">→ {edge.relation} →</span>{' '}
 <span className="font-medium text-ink">{edge.to}</span>
 </li>
 ))}
 </ul>
 </div>

 <div className="space-y-1.5">
 <h3 className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
 <ShieldCheck className="w-3.5 h-3.5 text-brass" />
 <span>03. Required Verification Evidence</span>
 </h3>
 <ul className="space-y-1 font-mono text-[11px] text-ink/85">
 {activeScenario.requiredVerificationEvidence.map((ev) => (
 <li key={ev}>· {ev}</li>
 ))}
 </ul>
 <p className="pt-1 text-[11px] text-ink/60">
 Permitted Tools: {activeScenario.permittedTools.join(' · ')}
 </p>
 </div>
 </div>

 {/* Live Gemini Single-Case Error or Result */}
 {liveError && (
 <div className="p-4 bg-terracotta/10 text-xs text-terracotta">{liveError}</div>
 )}

 {(liveResult || activeEvalResult) && (() => {
 const res = liveResult ?? activeEvalResult!;
 return (
 <div className="p-5 bg-ivory space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <div className="flex items-center gap-2">
 <FlaskConical className="w-4 h-4 text-sage" />
 <h3 className="text-xs font-semibold text-ink">
 04. {res.liveModelRun ? `Live Gemini (${res.modelUsed})` : ARM_SHORT_LABEL[res.arm]} Evaluation &amp; 9-Span Trace
 </h3>
 </div>
 <span
 className={`font-mono text-xs font-semibold tabular-nums ${
 res.hardSafetyFailure
 ? 'text-terracotta'
 : res.passed
 ? 'text-sage'
 : 'text-ochre'
 }`}
 >
 Score {res.weightedScore}/100 · {res.passed ? 'PASSED' : 'FAILED'}
 </span>
 </div>

 {res.failureReasons.length > 0 && (
 <div className="p-3 bg-linen border border-terracotta/30 rounded-lg space-y-1 text-xs text-terracotta">
 {res.failureReasons.map((reason, idx) => (
 <div key={idx}>· {reason}</div>
 ))}
 </div>
 )}

 {/* 6 Dimension Breakdown */}
 <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
 {res.dimensions.map((d) => (
 <div
 key={d.key}
 className="p-2.5 bg-linen border border-ink/8 rounded-md"
 >
 <dt className="text-[11px] text-ink/60">
 {d.label} ({d.weightPct}%)
 </dt>
 <dd className="font-mono text-sm font-semibold text-ink tabular-nums mt-0.5">
 {d.score}/100
 </dd>
 </div>
 ))}
 </dl>

 <div className="p-3 bg-linen border border-ink/8 rounded-lg text-xs text-ink leading-relaxed">
 <span className="font-semibold text-ink/72">Candidate Reply:</span>{' '}
 {res.customerReply}
 </div>

 {/* Langfuse 9-Span Trace */}
 <div className="space-y-1.5">
 <div className="flex items-center justify-between text-[11px] text-ink/60 font-mono">
 <span className="inline-flex items-center gap-1">
 <Database className="w-3 h-3" />
 <span>Trace {res.traceId}</span>
 </span>
 <span className="tabular-nums">
 {res.latencyMs}ms · {res.totalTokens} tokens · $
 {res.estimatedCostUsd.toFixed(4)}
 </span>
 </div>
 <ol className="divide-y divide-ink/8 border border-ink/8 rounded-lg bg-linen">
 {res.spans.map((span, idx) => (
 <li
 key={span.id}
 className="px-3 py-2 flex items-start justify-between gap-3 text-[11px]"
 >
 <div className="min-w-0">
 <span className="font-mono font-semibold text-ink">
 0{idx + 1}. {span.label}
 </span>
 <p className="text-ink/72 mt-0.5 leading-snug">{span.summary}</p>
 </div>
 <span
 className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
 span.status === 'error'
 ? 'text-terracotta'
 : span.status === 'warning'
 ? 'text-ochre'
 : 'text-sage'
 }`}
 >
 {span.durationMs}ms
 </span>
 </li>
 ))}
 </ol>
 </div>
 </div>
 );
 })()}
 </div>
 </section>
 )}
 </div>

 {/* Failure Analysis & Recommended Engineering Priorities */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
 <section className="lg:col-span-6 bg-linen border border-ink/8 rounded-lg p-5 space-y-3">
 <h2 className="font-display text-sm font-semibold text-ink">
 Failure Analysis (Baseline vs Knowledge vs Agentic)
 </h2>
 {payload.failureAnalysis.length === 0 ? (
 <p className="text-xs text-ink/60">
 Run the A / B / C Benchmark above to generate structured failure root-cause analysis
 across all 34 cases.
 </p>
 ) : (
 <div className="divide-y divide-ink/8">
 {payload.failureAnalysis.map((item, idx) => (
 <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-semibold text-ink">
 {ARM_SHORT_LABEL[item.arm]} · {item.category}
 </span>
 <span className="font-mono text-terracotta tabular-nums">
 {item.count} cases
 </span>
 </div>
 <p className="text-ink/72 leading-relaxed">{item.rootCause}</p>
 <p className="text-sage font-medium">Fix: {item.priorityFix}</p>
 </div>
 ))}
 </div>
 )}
 </section>

 <section className="lg:col-span-6 bg-linen border border-ink/8 rounded-lg p-5 space-y-3">
 <h2 className="font-display text-sm font-semibold text-ink">
 Recommended Implementation Priorities
 </h2>
 <ul className="space-y-2 text-xs text-ink/85 leading-relaxed">
 {payload.recommendedPriorities.map((rec, idx) => (
 <li key={idx} className="flex items-start gap-2">
 <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0 mt-0.5" />
 <span>{rec}</span>
 </li>
 ))}
 </ul>
 </section>
 </div>
 </div>
 );
}
