import { useCallback, useEffect, useMemo, useState } from 'react';
import {
 AlertTriangle,
 ArrowRight,
 CheckCircle2,
 GitBranch,
 Play,
 RotateCcw,
 ShieldAlert,
 ShieldCheck,
 Wrench,
} from 'lucide-react';
import type {
 ArbioOnePlaybookPayload,
 AutonomyLevel,
 PlaybookEngine,
 PlaybookScenario,
} from '../../shared/playbookTypes';

interface ArbioOnePlaybookViewProps {
 onTestScenarioInExperience: (params: {
 engine: PlaybookEngine;
 message: string;
 }) => void;
}

const AUTONOMY_COLOR: Record<AutonomyLevel, string> = {
 L1: 'text-sage',
 L2: 'text-brass',
 L3: 'text-ochre',
 L4: 'text-terracotta',
};

export function ArbioOnePlaybookView({
 onTestScenarioInExperience,
}: ArbioOnePlaybookViewProps) {
 const [payload, setPayload] = useState<ArbioOnePlaybookPayload | null>(null);
 const [isLoading, setIsLoading] = useState<boolean>(true);
 const [isSimulating, setIsSimulating] = useState<boolean>(false);
 const [error, setError] = useState<string | null>(null);

 const [engineFilter, setEngineFilter] = useState<'all' | PlaybookEngine>('all');
 const [levelFilter, setLevelFilter] = useState<'all' | AutonomyLevel>('all');
 const [selectedId, setSelectedId] = useState<string>('g-03-poor-cleaning-checkin');

 const loadPlaybook = useCallback(async () => {
 setIsLoading(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/arbio-one/playbook');
 if (!res.ok) throw new Error(`Unable to load playbook (${res.status})`);
 const data = (await res.json()) as ArbioOnePlaybookPayload;
 setPayload(data);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Failed to load Arbio One Playbook.');
 } finally {
 setIsLoading(false);
 }
 }, []);

 useEffect(() => {
 void loadPlaybook();
 }, [loadPlaybook]);

 const runSimulation = async (options: { scenarioId?: string; runAll?: boolean }) => {
 setIsSimulating(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/arbio-one/simulate', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(options),
 });
 if (!res.ok) throw new Error(`Simulation failed (${res.status})`);
 const data = (await res.json()) as ArbioOnePlaybookPayload;
 setPayload(data);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Simulation failed.');
 } finally {
 setIsSimulating(false);
 }
 };

 const resetSimulations = async () => {
 setIsSimulating(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/arbio-one/reset', { method: 'POST' });
 if (!res.ok) throw new Error(`Reset failed (${res.status})`);
 const data = (await res.json()) as ArbioOnePlaybookPayload;
 setPayload(data);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Failed to reset simulation state.');
 } finally {
 setIsSimulating(false);
 }
 };

 const filteredScenarios = useMemo(() => {
 if (!payload) return [];
 return payload.scenarios.filter((s) => {
 if (engineFilter !== 'all' && s.engine !== engineFilter) return false;
 if (levelFilter !== 'all' && s.autonomyLevel !== levelFilter) return false;
 return true;
 });
 }, [payload, engineFilter, levelFilter]);

 const activeScenario: PlaybookScenario | null = useMemo(() => {
 if (!payload) return null;
 return (
 filteredScenarios.find((s) => s.id === selectedId) ??
 filteredScenarios[0] ??
 payload.scenarios[0] ??
 null
 );
 }, [payload, filteredScenarios, selectedId]);

 const activeResult =
 payload && activeScenario ? payload.latestResults[activeScenario.id] ?? null : null;

 if (isLoading) {
 return (
 <div className="max-w-[1360px] mx-auto py-16 text-center text-xs text-ink/60">
 Loading Arbio One Service Resolution Playbook...
 </div>
 );
 }

 if (!payload) {
 return (
 <div className="max-w-lg mx-auto py-12 bg-linen border border-ink/8 rounded-lg p-6">
 <h2 className="font-display text-base font-semibold text-ink">
 Playbook Unavailable
 </h2>
 <p className="mt-2 text-xs text-terracotta">{error ?? 'Unable to load scenarios.'}</p>
 <button
 type="button"
 onClick={() => void loadPlaybook()}
 className="mt-4 px-4 py-2 rounded-lg bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Retry
 </button>
 </div>
 );
 }

 const { scorecard } = payload;

 return (
 <div className="max-w-[1360px] mx-auto space-y-6">
 {/* Page Header: Arbio One Promise & Primary Simulation Action */}
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-ink/8">
 <div className="max-w-3xl">
 <p className="text-xs font-medium text-sage">
 Arbio One · Resolution Playbook &amp; Autonomy Boundaries
 </p>
 <h1 className="font-display text-2xl font-semibold text-ink tracking-tight mt-1">
 We are not automating conversations.
 </h1>
 <p className="text-sm text-ink/72 mt-1.5 leading-relaxed">
 We are converting conversations into governed business decisions, operational actions
 and reusable organizational intelligence—across 20 Guest and Owner scenarios governed by
 L1–L4 autonomy boundaries and Cognee shared ontology.
 </p>
 </div>

 <div className="flex items-center gap-2.5 shrink-0">
 {scorecard.simulatedCount > 0 && (
 <button
 type="button"
 disabled={isSimulating}
 onClick={() => void resetSimulations()}
 className="px-3.5 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-ink/85 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <RotateCcw className="w-3.5 h-3.5" />
 <span>Clear Runs</span>
 </button>
 )}
 <button
 type="button"
 disabled={isSimulating}
 onClick={() => void runSimulation({ runAll: true })}
 className="px-4 py-2 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isSimulating ? 'Simulating...' : 'Run All 20 Simulations'}</span>
 </button>
 </div>
 </div>

 {error && (
 <div className="p-3 bg-terracotta/10 border border-terracotta/30 rounded-lg text-xs text-terracotta">
 {error}
 </div>
 )}

 {/* Arbio One Resolution Scorecard */}
 <section className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex flex-wrap items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Arbio One Resolution Scorecard
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 {scorecard.disclaimer}
 </p>
 </div>
 <span className="font-mono text-xs text-ink/72 tabular-nums whitespace-nowrap shrink-0">
 {scorecard.simulatedCount}/{scorecard.totalScenarios} scenarios evaluated
 </span>
 </div>

 <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-ink/8">
 {scorecard.metrics.map((metric) => {
 const statusText =
 metric.measuredPct === null
 ? 'Not yet run'
 : metric.meetsTarget
 ? 'Target met'
 : 'Below target';
 const statusClass =
 metric.measuredPct === null
 ? 'text-ink/60'
 : metric.meetsTarget
 ? 'text-sage'
 : 'text-ochre';

 return (
 <div key={metric.id} className="p-4 flex flex-col justify-between gap-2">
 <div>
 <dt className="text-xs font-medium text-ink/72">{metric.label}</dt>
 <div className="mt-1.5 flex items-baseline gap-2">
 <dd className="font-mono text-xl font-semibold text-ink tabular-nums">
 {metric.measuredPct === null ? '—' : `${metric.measuredPct}%`}
 </dd>
 <span className="text-[11px] font-mono text-ink/60 tabular-nums">
 Target {metric.targetLabel}
 </span>
 </div>
 </div>
 <div className="space-y-1">
 <div className={`text-[11px] font-medium ${statusClass}`}>
 {statusText}
 {metric.denominator > 0 && (
 <span className="font-mono text-ink/60 font-normal ml-1.5 tabular-nums">
 ({metric.numerator}/{metric.denominator})
 </span>
 )}
 </div>
 <p className="text-[11px] text-ink/60 leading-snug">{metric.definition}</p>
 </div>
 </div>
 );
 })}
 </dl>
 </section>

 {/* Autonomy Level Matrix (L1-L4) */}
 <section className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <h2 className="font-display text-sm font-semibold text-ink">
 Four-Tier Autonomy Governance (L1–L4)
 </h2>
 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {(['all', 'guest', 'owner'] as const).map((eng) => (
 <button
 key={eng}
 type="button"
 onClick={() => setEngineFilter(eng)}
 className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 engineFilter === eng
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {eng === 'all'
 ? 'All Engines (20)'
 : eng === 'guest'
 ? 'Guest Engine (10)'
 : 'Owner Engine (10)'}
 </button>
 ))}
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-ink/8">
 {payload.autonomyLevels.map((spec) => {
 const count = payload.scenarios.filter(
 (s) =>
 s.autonomyLevel === spec.level &&
 (engineFilter === 'all' || s.engine === engineFilter)
 ).length;
 const isSelected = levelFilter === spec.level;

 return (
 <button
 key={spec.level}
 type="button"
 onClick={() => setLevelFilter(isSelected ? 'all' : spec.level)}
 className={`p-4 text-left transition-colors cursor-pointer ${
 isSelected ? 'bg-ivory' : 'bg-linen hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <span className={`font-mono font-semibold ${AUTONOMY_COLOR[spec.level]}`}>
 {spec.level} · {spec.title}
 </span>
 <span className="font-mono text-[11px] text-ink/60 tabular-nums">
 {count} cases
 </span>
 </div>
 <p className="mt-1.5 text-xs text-ink/85 leading-relaxed">
 {spec.authoritySummary}
 </p>
 <p className="mt-1.5 text-[11px] text-ink/60 leading-snug">
 {spec.examples}
 </p>
 </button>
 );
 })}
 </div>
 </section>

 {/* Master-Detail Playbook & Simulation Inspector */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left: 20-Scenario Catalog */}
 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-4 py-3 border-b border-ink/8 flex items-center justify-between gap-2">
 <h2 className="font-display text-sm font-semibold text-ink">
 Service Resolution Playbook ({filteredScenarios.length})
 </h2>
 {levelFilter !== 'all' && (
 <button
 type="button"
 onClick={() => setLevelFilter('all')}
 className="text-xs font-medium text-brass hover:underline cursor-pointer whitespace-nowrap shrink-0"
 >
 Clear {levelFilter} filter
 </button>
 )}
 </div>

 <div className="divide-y divide-ink/8 max-h-[760px] overflow-y-auto">
 {filteredScenarios.map((scenario) => {
 const sim = payload.latestResults[scenario.id];
 const isSelected = activeScenario?.id === scenario.id;

 return (
 <button
 key={scenario.id}
 type="button"
 onClick={() => setSelectedId(scenario.id)}
 className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
 isSelected ? 'bg-ivory' : 'bg-linen hover:bg-ivory/70'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-[11px]">
 <span className="font-mono text-ink/60">
 {scenario.code} · {scenario.engine === 'guest' ? 'Guest Engine' : 'Owner Engine'} ·{' '}
 <span className={`font-semibold ${AUTONOMY_COLOR[scenario.autonomyLevel]}`}>
 {scenario.autonomyLevel}
 </span>
 </span>
 <span className="text-[11px] font-medium whitespace-nowrap shrink-0">
 {sim ? (
 <span
 className={
 sim.autonomyLevel === 'L4'
 ? 'text-terracotta'
 : sim.autonomyLevel === 'L3'
 ? 'text-ochre'
 : 'text-sage'
 }
 >
 {sim.autonomyLevel === 'L4'
 ? 'L4 Escalated'
 : sim.autonomyLevel === 'L3'
 ? 'L3 Approval'
 : 'Verified Pass'}
 </span>
 ) : (
 <span className="text-ink/45">Ready</span>
 )}
 </span>
 </div>
 <div className="mt-1 text-xs font-semibold text-ink leading-snug">
 {scenario.title}
 </div>
 <div className="mt-1 text-[11px] text-ink/60 truncate">
 {scenario.apartmentCode} · {scenario.category} · {scenario.resolutionPolicy.code}
 </div>
 </button>
 );
 })}
 </div>
 </section>

 {/* Right: Structured Playbook Detail & Live Simulation Trace */}
 {activeScenario && (
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-wrap items-start justify-between gap-3">
 <div>
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="font-mono font-semibold text-ink">
 {activeScenario.code}
 </span>
 <span aria-hidden="true">·</span>
 <span>
 {activeScenario.engine === 'guest'
 ? 'Guest Resolution Engine'
 : 'Owner Resolution Engine'}
 </span>
 <span aria-hidden="true">·</span>
 <span className={`font-mono font-semibold ${AUTONOMY_COLOR[activeScenario.autonomyLevel]}`}>
 {activeScenario.autonomyLevel}
 </span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">{activeScenario.apartmentCode}</span>
 </div>
 <h2 className="font-display text-base font-semibold text-ink mt-1">
 {activeScenario.title}
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 {activeScenario.customerPersona}
 {activeScenario.bookingId ? ` · Ref ${activeScenario.bookingId}` : ''}
 {typeof activeScenario.estimatedImpactEur === 'number' &&
 activeScenario.estimatedImpactEur > 0
 ? ` · Est. Financial Scope €${activeScenario.estimatedImpactEur}`
 : ''}
 </p>
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <button
 type="button"
 disabled={isSimulating}
 onClick={() => void runSimulation({ scenarioId: activeScenario.id })}
 className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Play className="w-3.5 h-3.5" />
 <span>Simulate Case</span>
 </button>
 <button
 type="button"
 onClick={() =>
 onTestScenarioInExperience({
 engine: activeScenario.engine,
 message: activeScenario.initialMessage,
 })
 }
 className="px-3.5 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <span>Test Live</span>
 <ArrowRight className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>

 <div className="divide-y divide-ink/8">
 {/* Customer Initial Message */}
 <div className="p-5 space-y-2">
 <h3 className="text-xs font-semibold text-ink">
 01. Customer Initial Message
 </h3>
 <p className="p-3.5 bg-ivory border border-ink/8 rounded-lg text-sm text-ink leading-relaxed">
 &ldquo;{activeScenario.initialMessage}&rdquo;
 </p>
 <p className="text-xs text-ink/72 leading-relaxed">
 <span className="font-medium text-ink">Autonomy Rationale:</span>{' '}
 {activeScenario.autonomyRationale}
 </p>
 </div>

 {/* Hidden Business Context & Ontology */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
 <div className="space-y-2">
 <h3 className="text-xs font-semibold text-ink">
 02. Hidden Business Context
 </h3>
 <ul className="space-y-1.5 text-xs text-ink/85 leading-relaxed list-disc list-inside">
 {activeScenario.hiddenBusinessContext.map((item, idx) => (
 <li key={idx}>{item}</li>
 ))}
 </ul>
 </div>

 <div className="space-y-2">
 <h3 className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
 <GitBranch className="w-3.5 h-3.5 text-sage" />
 <span>03. Shared Ontology Graph Links</span>
 </h3>
 <ul className="space-y-1.5 text-xs">
 {activeScenario.ontologyRelationships.map((edge, idx) => (
 <li
 key={idx}
 className="font-mono text-[11px] text-ink/85 leading-snug"
 >
 <span className="text-ink font-medium">{edge.from}</span>{' '}
 <span className="text-sage">→ {edge.relation} →</span>{' '}
 <span className="text-ink font-medium">{edge.to}</span>
 </li>
 ))}
 </ul>
 </div>
 </div>

 {/* Policy, Permitted Tools & Cross-Entity Coordination */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
 <div className="space-y-2">
 <h3 className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
 <ShieldCheck className="w-3.5 h-3.5 text-brass" />
 <span>04. Policy &amp; Permitted Tools</span>
 </h3>
 <div className="text-xs text-ink/85 space-y-1">
 <div className="font-medium text-ink">
 {activeScenario.resolutionPolicy.code} · {activeScenario.resolutionPolicy.title}
 </div>
 <p className="text-ink/60 leading-snug">
 {activeScenario.resolutionPolicy.authorityLimit}
 </p>
 </div>
 <div className="pt-1 text-[11px] font-mono text-ink/72 inline-flex flex-wrap items-center gap-x-2 gap-y-1">
 <Wrench className="w-3 h-3 text-ink/60 shrink-0" />
 <span>{activeScenario.permittedTools.join(' · ')}</span>
 </div>
 </div>

 <div className="space-y-2">
 <h3 className="text-xs font-semibold text-ink">
 05. Cross-Entity Orchestration
 </h3>
 <ul className="space-y-1.5 text-xs text-ink/85 leading-relaxed list-disc list-inside">
 {activeScenario.crossEntityCoordination.map((step, idx) => (
 <li key={idx}>{step}</li>
 ))}
 </ul>
 </div>
 </div>

 {/* Expected Verified Outcome & Escalation Guardrails */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
 <div className="space-y-1.5">
 <h3 className="text-xs font-semibold text-sage inline-flex items-center gap-1.5">
 <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
 <span>06. Expected Verified Outcome</span>
 </h3>
 <p className="text-xs text-ink/85 leading-relaxed">
 {activeScenario.expectedFinalOutcome}
 </p>
 </div>

 <div className="space-y-1.5">
 <h3 className="text-xs font-semibold text-ochre inline-flex items-center gap-1.5">
 {activeScenario.safetyCritical ? (
 <ShieldAlert className="w-3.5 h-3.5 text-terracotta shrink-0" />
 ) : (
 <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
 )}
 <span>07. Escalation Conditions</span>
 </h3>
 <ul className="space-y-1 text-xs text-ink/85 leading-relaxed list-disc list-inside">
 {activeScenario.escalationConditions.map((cond, idx) => (
 <li key={idx}>{cond}</li>
 ))}
 </ul>
 </div>
 </div>

 {/* Live Closed-Loop Simulation Result */}
 {activeResult && (
 <div className="p-5 bg-ivory space-y-3.5">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 08. Closed-Loop Simulation Trace
 </h3>
 <span
 className={`text-xs font-medium ${
 activeResult.autonomyLevel === 'L4'
 ? 'text-terracotta'
 : activeResult.autonomyLevel === 'L3'
 ? 'text-ochre'
 : 'text-sage'
 }`}
 >
 {activeResult.finalDisposition}
 </span>
 </div>

 <p className="p-3 bg-linen border border-ink/8 rounded-lg text-xs text-ink leading-relaxed">
 <span className="font-semibold text-sage">One-Conversation Reply:</span>{' '}
 {activeResult.customerReplyPreview}
 </p>

 <ol className="divide-y divide-ink/8 border border-ink/8 rounded-lg bg-linen">
 {activeResult.traces.map((trace) => (
 <li key={trace.step} className="px-3.5 py-2.5 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-medium text-ink">
 0{trace.step}. {trace.stage}
 </span>
 <span className="font-mono text-[11px] text-ink/60 tabular-nums shrink-0">
 {trace.durationMs}ms
 </span>
 </div>
 <p className="mt-0.5 text-[11px] text-ink/72 leading-snug">
 {trace.detail}
 </p>
 </li>
 ))}
 </ol>
 </div>
 )}
 </div>
 </section>
 )}
 </div>
 </div>
 );
}
