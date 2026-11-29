import {
 AlertTriangle,
 BrainCircuit,
 CheckCircle2,
 Database,
 ExternalLink,
 GitBranch,
 Link2,
 ShieldAlert,
 ShieldCheck,
 Wifi,
 WifiOff,
} from 'lucide-react';
import type {
 CognitiveMemoryStatus,
 Incident,
 Property,
 Reservation,
} from '../../shared/types';

interface IntelligencePanelProps {
 incident: (Incident & { cognitiveMemory?: CognitiveMemoryStatus }) | null;
 property: Property | undefined;
 reservation: Reservation | undefined;
 cognitiveMemory?: CognitiveMemoryStatus;
 isBusy: boolean;
 onApproveDispatch: () => void;
 onRejectDispatch?: () => void;
 onInspectPortfolioCluster?: (clusterId: string) => void;
}

const SAFETY_LABELS: Record<string, { label: string; colorClass: string }> = {
 safe_self_fix: { label: 'Safe Self-Service', colorClass: 'text-sage' },
 supervised_reset: { label: 'Supervised Single Reset', colorClass: 'text-ochre' },
 specialist_only: { label: 'Specialist Only (Self-Fix Blocked)', colorClass: 'text-terracotta' },
};

function CognitiveMemoryStatusBar({
 cognitiveMemory,
 incident,
}: {
 cognitiveMemory?: CognitiveMemoryStatus;
 incident?: (Incident & { cognitiveMemory?: CognitiveMemoryStatus }) | null;
}) {
 const memory = cognitiveMemory ?? incident?.cognitiveMemory;

 if (!memory) {
 return (
 <section
 className="px-4 py-3 bg-ivory border-b border-ink/8"
 aria-label="Cognitive Memory status"
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
 <BrainCircuit className="w-3.5 h-3.5 text-ink/60 shrink-0" />
 <span>Cognitive Memory</span>
 </span>
 <span className="text-[11px] font-medium text-ink/60 whitespace-nowrap shrink-0">
 Status Pending
 </span>
 </div>
 </section>
 );
 }

 const cogneeEvidenceCount =
 incident?.evidence.filter((e) => e.source === 'Cognee' || e.source === 'ResolutionGraph')
 .length ?? 0;

 const modeLabel = memory.connected
 ? memory.mode === 'live'
 ? 'Live'
 : 'Sandbox'
 : memory.mode === 'live'
 ? 'Fallback'
 : 'Local Mirror';

 const connectionState = memory.connected
 ? {
 label: 'Engine Connected',
 colorClass: 'text-sage',
 Icon: Wifi,
 }
 : {
 label: 'Engine Disconnected',
 colorClass: 'text-ochre',
 Icon: WifiOff,
 };

 const mappingStatus = incident
 ? incident.memoryCommittedId
 ? {
 label:
 memory.connected && incident.outcomeMemorySyncedLive !== false
 ? 'Synced to Cognee Graph'
 : 'Playbook & Outcome Mapped',
 colorClass: 'text-sage',
 }
 : incident.outcomeMappedToMemory
 ? {
 label:
 memory.connected && incident.outcomeMemorySyncedLive !== false
 ? 'Outcome Synced (Cognee)'
 : 'Verified Outcome Mapped',
 colorClass: 'text-sage',
 }
 : {
 label: `${cogneeEvidenceCount} Graph Recalls Active`,
 colorClass: 'text-brass',
 }
 : null;

 const formattedSyncTime = memory.lastSyncAt
 ? new Date(memory.lastSyncAt).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })
 : null;

 const formattedQueryTime = memory.lastQueryAt
 ? new Date(memory.lastQueryAt).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })
 : null;

 const ConnectionIcon = connectionState.Icon;

 return (
 <section
 className="px-4 py-3 bg-ivory border-b border-ink/8 space-y-2.5"
 aria-label="Cognitive Memory status"
 >
 {/* Row 1: Title, Engine Mode & Connection Status */}
 <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
 <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
 <BrainCircuit className="w-3.5 h-3.5 text-sage shrink-0" />
 <span>Cognitive Memory</span>
 <span className="font-normal text-ink/60">
 · {memory.engine} ({modeLabel})
 </span>
 </span>
 <span
 className={`inline-flex items-center gap-1 font-medium text-[11px] whitespace-nowrap shrink-0 ${connectionState.colorClass}`}
 >
 <ConnectionIcon className="w-3 h-3 shrink-0" />
 <span>{connectionState.label}</span>
 </span>
 </div>

 {/* Row 2: Structured Tabular Metrics (Synced Playbooks, Knowledge Graph Nodes, Mapped Outcomes) */}
 <dl className="grid grid-cols-3 divide-x divide-ink/8 border-t border-b border-ink/8 py-2 text-[11px]">
 <div className="pr-2.5 flex flex-col justify-between gap-1">
 <dt className="text-ink/60 leading-tight">Synced Playbooks</dt>
 <dd className="text-xs font-mono tabular-nums font-semibold text-ink">
 {memory.syncedPlaybooks}
 <span className="text-ink/60 font-normal">/{memory.totalPlaybooks}</span>
 </dd>
 </div>
 <div className="px-2.5 flex flex-col justify-between gap-1">
 <dt className="text-ink/60 leading-tight inline-flex items-center gap-1">
 <Link2 className="w-3 h-3 text-ink/60 shrink-0" />
 <span>Graph Nodes</span>
 </dt>
 <dd className="text-xs font-mono tabular-nums font-semibold text-ink">
 {memory.graphNodesLinked} <span className="text-[11px] text-ink/60 font-sans font-normal">linked</span>
 </dd>
 </div>
 <div className="pl-2.5 flex flex-col justify-between gap-1">
 <dt className="text-ink/60 leading-tight">Mapped Outcomes</dt>
 <dd className="text-xs font-mono tabular-nums font-semibold text-ink">
 {memory.verifiedOutcomesMapped}
 </dd>
 </div>
 </dl>

 {/* Row 3: Dataset, Timestamps & Active Incident Mapping State */}
 <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-ink/60">
 <span className="inline-flex items-center gap-1 font-mono tabular-nums">
 <Database className="w-3 h-3 text-ink/60 shrink-0" />
 <span>{memory.datasetName}</span>
 {formattedSyncTime && <span>· sync {formattedSyncTime}</span>}
 {formattedQueryTime && <span>· query {formattedQueryTime}</span>}
 </span>
 {mappingStatus && (
 <span className={`font-medium whitespace-nowrap shrink-0 ${mappingStatus.colorClass}`}>
 {mappingStatus.label}
 </span>
 )}
 </div>

 {memory.lastError && (
 <p className="text-[11px] text-terracotta leading-snug">
 Sync notice: {memory.lastError}
 </p>
 )}
 </section>
 );
}

export function IntelligencePanel({
 incident,
 property,
 reservation,
 cognitiveMemory,
 isBusy,
 onApproveDispatch,
 onRejectDispatch,
 onInspectPortfolioCluster,
}: IntelligencePanelProps) {
 const resolvedMemory = cognitiveMemory ?? incident?.cognitiveMemory;

 if (!incident || !incident.diagnosis) {
 return (
 <section className="flex flex-col bg-linen border border-ink/8 rounded-lg min-h-[620px] lg:h-[calc(100vh-104px)] overflow-hidden">
 <div className="px-4 py-3.5 border-b border-ink/8">
 <h2 className="font-display text-sm font-semibold text-ink">
 Triage, Graph Correlation & Policy
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Gemini Multimodal · Cognee Cognitive Memory · Tavily
 </p>
 </div>
 <CognitiveMemoryStatusBar cognitiveMemory={resolvedMemory} incident={incident} />
 <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
 <p className="font-display text-sm font-semibold text-ink">
 Ready to analyze an incoming guest report
 </p>
 <p className="mt-1.5 text-xs text-ink/60 max-w-xs leading-relaxed">
 Select one of the Berlin apartment incidents on the left and click Run Triage to
 inspect live Gemini Vision diagnostics, Cognee cognitive memory recall, cross-property
 graph correlations, and policy guardrails.
 </p>
 </div>
 </section>
 );
 }

 const { diagnosis, policy, evidence, portfolioCorrelation } = incident;
 const safetyMeta = SAFETY_LABELS[diagnosis.safetyClass] ?? {
 label: diagnosis.safetyClass,
 colorClass: 'text-ink/72',
 };

 return (
 <section className="flex flex-col bg-linen border border-ink/8 rounded-lg min-h-[620px] lg:h-[calc(100vh-104px)] overflow-hidden">
 <div className="px-4 py-3.5 border-b border-ink/8 flex items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Triage, Graph Correlation & Policy
 </h2>
 <p className="text-xs text-ink/60 mt-0.5 font-mono">
 {diagnosis.modelUsed} · Confidence {Math.round(diagnosis.confidenceScore * 100)}%
 </p>
 </div>
 <span className={`text-xs font-medium ${safetyMeta.colorClass} whitespace-nowrap shrink-0`}>
 {safetyMeta.label}
 </span>
 </div>

 <CognitiveMemoryStatusBar cognitiveMemory={resolvedMemory} incident={incident} />

 <div className="flex-1 overflow-y-auto divide-y divide-ink/8">
 {/* Cross-Property Portfolio Pattern Alert (The Winning Breakthrough!) */}
 {portfolioCorrelation && (
 <div className="p-4 bg-ochre/12 space-y-2">
 <div className="flex items-center justify-between gap-2">
 <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ochre">
 <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
 <span>Portfolio-Level Pattern Detected</span>
 </span>
 <span className="font-mono text-xs font-semibold text-sage tabular-nums">
 €{portfolioCorrelation.estimatedAvoidedCostEur} avoidable
 </span>
 </div>
 <p className="text-xs text-ink leading-relaxed">
 {portfolioCorrelation.headline}
 </p>
 <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
 <span className="text-ink/60">
 At-risk: <span className="font-mono text-ink">{portfolioCorrelation.unaffectedAtRiskUnits.join(', ')}</span>
 </span>
 {onInspectPortfolioCluster && (
 <button
 type="button"
 onClick={() => onInspectPortfolioCluster(portfolioCorrelation.clusterId)}
 className="inline-flex items-center gap-1 font-medium text-brass hover:underline cursor-pointer whitespace-nowrap shrink-0"
 >
 <GitBranch className="w-3 h-3" />
 <span>Preventive Campaign</span>
 </button>
 )}
 </div>
 </div>
 )}

 {/* Section 1: Multimodal Diagnosis */}
 <div className="p-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 01. Multimodal Diagnosis (Observed + AI)
 </h3>
 <span className="font-mono text-xs font-medium text-brass tabular-nums">
 {diagnosis.detectedErrorCode}
 </span>
 </div>

 <p className="text-sm font-medium text-ink leading-snug">
 {diagnosis.summary}
 </p>

 <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-1">
 <div>
 <dt className="text-ink/60">Detected Hardware</dt>
 <dd className="font-medium text-ink mt-0.5">{diagnosis.detectedDevice}</dd>
 </div>
 <div>
 <dt className="text-ink/60">Est. Dispatch Cost</dt>
 <dd className="font-mono font-medium text-ink tabular-nums mt-0.5">
 €{diagnosis.estimatedDispatchCostEur}
 </dd>
 </div>
 <div className="col-span-2">
 <dt className="text-ink/60">Root Cause Hypothesis</dt>
 <dd className="text-ink/85 mt-0.5 leading-relaxed">{diagnosis.rootCause}</dd>
 </div>
 </dl>

 {diagnosis.selfFixSteps.length > 0 && (
 <div className="pt-1">
 <div className="text-xs font-medium text-ink/72 mb-1.5">
 Guided Resolution Steps
 </div>
 <ol className="list-decimal list-inside space-y-1 text-xs text-ink/85">
 {diagnosis.selfFixSteps.map((step, i) => (
 <li key={i} className="leading-relaxed">
 {step}
 </li>
 ))}
 </ol>
 </div>
 )}
 </div>

 {/* Section 2: Property-Asset-Reservation Ontology */}
 {property && reservation && (
 <div className="p-4 space-y-2.5">
 <h3 className="text-xs font-semibold text-ink">
 02. Property & Acquisition Ontology
 </h3>
 <div className="text-xs text-ink/85 space-y-1.5">
 <div className="flex items-center justify-between gap-2">
 <span className="text-ink/60">Unit & District</span>
 <span className="font-medium text-ink">
 {property.code} · {property.district}
 </span>
 </div>
 <div className="flex items-center justify-between gap-2">
 <span className="text-ink/60">Acquired Portfolio</span>
 <span className="text-ink text-right truncate max-w-[65%]">
 {property.acquiredPortfolio}
 </span>
 </div>
 <div className="flex items-center justify-between gap-2">
 <span className="text-ink/60">Booking at Risk</span>
 <span className="font-mono font-medium text-ink tabular-nums">
 €{reservation.bookingValueEur} · {reservation.guestTier.toUpperCase()}
 </span>
 </div>
 </div>
 </div>
 )}

 {/* Section 3: Grounded Evidence (Cognee ORG + Tavily) */}
 <div className="p-4 space-y-2.5">
 <div className="flex items-center justify-between">
 <h3 className="text-xs font-semibold text-ink">
 03. Evidence Ledger (Cognee Graph · Tavily)
 </h3>
 <span className="font-mono text-xs text-ink/60 tabular-nums">
 {evidence.length} sources
 </span>
 </div>

 <div className="divide-y divide-ink/8">
 {evidence.map((ev) => (
 <div key={ev.id} className="py-2.5 first:pt-0 last:pb-0">
 <div className="flex items-center justify-between gap-2 text-[11px] text-ink/60">
 <span className="font-medium text-ink">
 {ev.source}
 <span className="font-normal text-ink/60">
 {' '}
 · {ev.liveApi ? 'Live API' : 'Sandbox'}
 {ev.epistemicStatus ? ` · ${ev.epistemicStatus.replace('_', ' ')}` : ''}
 </span>
 </span>
 <span className="font-mono tabular-nums">
 {Math.round(ev.confidence * 100)}%
 </span>
 </div>
 <div className="mt-0.5 text-xs font-medium text-ink flex items-center gap-1.5">
 <span className="truncate">{ev.title}</span>
 {ev.url && (
 <a
 href={ev.url}
 target="_blank"
 rel="noreferrer"
 className="text-brass hover:underline shrink-0"
 title="Open external source"
 >
 <ExternalLink className="w-3 h-3" />
 </a>
 )}
 </div>
 <p className="mt-1 text-xs text-ink/72 leading-relaxed">{ev.snippet}</p>
 </div>
 ))}
 </div>
 </div>

 {/* Section 4: Deterministic Resolution Policy Engine */}
 {policy && (
 <div className="p-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 04. Deterministic Policy Gate
 </h3>
 <span className="font-mono text-xs text-ink/60 tabular-nums">
 SLA {policy.slaTargetMinutes}m · Cap €{policy.autoApproveBudgetLimitEur}
 </span>
 </div>

 <p className="text-xs text-ink/85 leading-relaxed">{policy.rationale}</p>

 <ul className="space-y-2">
 {policy.checks.map((check) => (
 <li key={check.id} className="flex items-start gap-2 text-xs">
 {check.passed ? (
 <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0 mt-0.5" />
 ) : (
 <AlertTriangle className="w-3.5 h-3.5 text-ochre shrink-0 mt-0.5" />
 )}
 <div className="min-w-0">
 <span className="font-medium text-ink">{check.ruleName}</span>
 <p className="text-ink/60 leading-snug mt-0.5">{check.detail}</p>
 </div>
 </li>
 ))}
 <li className="flex items-start gap-2 text-xs">
 <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0 mt-0.5" />
 <div className="min-w-0">
 <span className="font-medium text-ink">
 Tenant & Property Isolation (Secure by Design)
 </span>
 <p className="text-ink/60 leading-snug mt-0.5">
 Scoped strictly to {property?.code ?? 'unit'} context; guest PII masked in
 Technician Brief and Property Owner updates.
 </p>
 </div>
 </li>
 </ul>

 {incident.status === 'awaiting_approval' && !incident.ticket && (
 <div className="pt-2 flex flex-wrap gap-2">
 <button
 type="button"
 disabled={isBusy}
 onClick={onApproveDispatch}
 className="flex-1 py-2.5 px-3.5 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
 >
 <ShieldCheck className="w-4 h-4" />
 <span>Approve Dispatch (€{policy.estimatedCostEur})</span>
 </button>
 {onRejectDispatch && (
 <button
 type="button"
 disabled={isBusy}
 onClick={onRejectDispatch}
 className="py-2.5 px-3 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-ink/72 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Reject
 </button>
 )}
 </div>
 )}

 {incident.humanDecisionLog && incident.humanDecisionLog.length > 0 && (
 <div className="pt-2 border-t border-ink/8 space-y-1">
 <div className="text-[11px] font-medium text-ink/60">
 Human Governance Audit Trail
 </div>
 {incident.humanDecisionLog.map((entry, idx) => (
 <div key={idx} className="text-[11px] text-ink/85">
 <span className="font-medium capitalize text-ink">{entry.action}</span> ·{' '}
 {entry.actor} — {entry.reason}
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* Section 5: Deterministic 11-State Lifecycle Timeline */}
 {incident.lifecycleHistory && incident.lifecycleHistory.length > 0 && (
 <div className="p-4 space-y-2.5">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 05. Closed-Loop Lifecycle Timeline
 </h3>
 <span className="font-mono text-[11px] font-medium text-brass tabular-nums">
 {incident.lifecycleState ?? 'Active'}
 </span>
 </div>

 <ol className="space-y-2">
 {incident.lifecycleHistory.map((step, idx) => (
 <li
 key={`${step.to}-${idx}`}
 className="text-[11px] pb-2 border-b border-ink/8 last:border-b-0 last:pb-0"
 >
 <div className="flex items-center justify-between gap-2">
 <span className="font-mono font-semibold text-ink">
 {step.from ? `${step.from} → ${step.to}` : step.to}
 </span>
 <span className="font-mono text-ink/45 tabular-nums shrink-0">
 {new Date(step.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}
 </span>
 </div>
 <div className="text-ink/72 mt-0.5 leading-snug">
 <span className="font-medium text-ink/85">{step.actor}:</span> {step.reason}
 </div>
 </li>
 ))}
 </ol>
 </div>
 )}
 </div>
 </section>
 );
}
