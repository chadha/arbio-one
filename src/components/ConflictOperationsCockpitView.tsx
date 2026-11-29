import { useEffect, useState } from 'react';
import {
 AlertTriangle,
 ArrowRight,
 CheckCircle2,
 Database,
 Play,
 ShieldCheck,
 XCircle,
} from 'lucide-react';
import type {
 ConflictOperationsAnalytics,
 ConflictTicket,
 ConflictTicketState,
 LearningRecord,
} from '../../shared/conflictTypes';
import type { ConflictContextPayload } from '../hooks/useConflictEngine';
import { EvaluationDashboardPanel } from './EvaluationDashboardPanel';
import { GuestDelightApprovalQueue } from './GuestDelightApprovalQueue';
import { TrustGateTimelinePanel } from './TrustGateTimelinePanel';

interface ConflictOperationsCockpitViewProps {
 context: ConflictContextPayload | null;
 tickets: ConflictTicket[];
 analytics: ConflictOperationsAnalytics | null;
 learningRecords: LearningRecord[];
 selectedTicketId: string | null;
 onSelectTicket: (id: string | null) => void;
 isMutating: boolean;
 error: string | null;
 onApproveTicket: (
 ticketId: string,
 payload: { notes?: string; modifiedCompensationEur?: number }
 ) => Promise<void>;
 onRejectOrRequestEvidence: (
 ticketId: string,
 payload: { reason: string; requestMoreEvidence: boolean }
 ) => Promise<void>;
 onExecuteTicket: (ticketId: string) => Promise<void>;
 onOpenCustomerExperience: (ticketId?: string) => void;
 onInitiateTrustGate?: (incidentId: string) => Promise<{
 duplicateReused?: boolean;
 serviceUnavailable?: boolean;
 errorMessage?: string;
 sandboxTestOtpHint?: string;
 } | null>;
 onTriggerVoiceFallback?: (challengeId: string) => Promise<void>;
 onCheckTrustGateOtp?: (params: {
 challengeId: string;
 code: string;
 guestId: string;
 bookingId: string;
 incidentId: string;
 sessionId: string;
 }) => Promise<{ verified: boolean; message: string } | null>;
 onApproveTrustGate?: (
 incidentId: string,
 decision: 'approved' | 'denied',
 reason: string
 ) => Promise<void>;
 onExecuteTrustGate?: (incidentId: string) => Promise<void>;
}

type CockpitTab = 'overview' | 'evidence' | 'analysis' | 'timeline';

function stateTextColor(state: ConflictTicketState): string {
 if (state === 'Closed' || state === 'Resolved' || state === 'Learning') return 'text-sage';
 if (state === 'AwaitingApproval' || state === 'EvidencePending') return 'text-ochre';
 if (state === 'Rejected' || state === 'ExecutionFailed') return 'text-terracotta';
 if (state === 'Approved' || state === 'Executing') return 'text-sage';
 return 'text-ink';
}

export function ConflictOperationsCockpitView({
 context,
 tickets,
 analytics,
 learningRecords,
 selectedTicketId,
 onSelectTicket,
 isMutating,
 error,
 onApproveTicket,
 onRejectOrRequestEvidence,
 onExecuteTicket,
 onOpenCustomerExperience,
 onInitiateTrustGate,
 onTriggerVoiceFallback,
 onCheckTrustGateOtp,
 onApproveTrustGate,
 onExecuteTrustGate,
}: ConflictOperationsCockpitViewProps) {
 const [queueFilter, setQueueFilter] = useState<'all' | 'approval' | 'closed'>('all');
 const [activeTab, setActiveTab] = useState<CockpitTab>('overview');
 const [managerNotes, setManagerNotes] = useState('');
 const [compOverrideEur, setCompOverrideEur] = useState<string>('');

 const filteredTickets = tickets.filter((t) => {
 if (queueFilter === 'approval') {
 return (
 t.state === 'AwaitingApproval' ||
 t.state === 'Approved' ||
 (t.trustGate?.policyEvaluation?.outcome === 'awaiting_approval' && !t.trustGate.humanApproval)
 );
 }
 if (queueFilter === 'closed') return t.state === 'Closed' || t.state === 'Resolved';
 return true;
 });

 const selectedTicket =
 (selectedTicketId ? tickets.find((t) => t.id === selectedTicketId) : undefined) ??
 filteredTickets[0] ??
 tickets[0] ??
 null;

 useEffect(() => {
 if (selectedTicket?.proposal) {
 setCompOverrideEur(String(selectedTicket.proposal.recommendedCompensationEur));
 } else {
 setCompOverrideEur('');
 }
 }, [selectedTicket?.id, selectedTicket?.proposal?.recommendedCompensationEur]);

 const handleApprove = async () => {
 if (!selectedTicket) return;
 const numeric = Number(compOverrideEur);
 const modifiedCompensationEur =
 Number.isFinite(numeric) &&
 numeric >= 0 &&
 numeric !== selectedTicket.proposal?.recommendedCompensationEur
 ? numeric
 : undefined;
 await onApproveTicket(selectedTicket.id, {
 notes: managerNotes.trim() || undefined,
 modifiedCompensationEur,
 });
 setManagerNotes('');
 };

 const handleRequestEvidence = async () => {
 if (!selectedTicket) return;
 await onRejectOrRequestEvidence(selectedTicket.id, {
 reason:
 managerNotes.trim() ||
 'Please confirm your preferred payout method (monthly owner statement credit vs. standalone SEPA).',
 requestMoreEvidence: true,
 });
 setManagerNotes('');
 };

 const handleReject = async () => {
 if (!selectedTicket) return;
 await onRejectOrRequestEvidence(selectedTicket.id, {
 reason:
 managerNotes.trim() ||
 'Compensation amount requires further commercial review with Owner Account Lead.',
 requestMoreEvidence: false,
 });
 setManagerNotes('');
 };

 return (
 <div className="max-w-[1400px] mx-auto space-y-6">
 {/* Cockpit Header */}
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-ink/8">
 <div className="max-w-3xl">
 <p className="text-xs font-medium text-sage">
 Arbio Operations Cockpit · Governed Decisions, Actions &amp; Intelligence
 </p>
 <h1 className="font-display text-2xl font-semibold text-ink tracking-tight mt-1">
 We are not automating conversations.
 </h1>
 <p className="text-sm text-ink/72 mt-1 leading-relaxed">
 We are converting conversations into governed business decisions, operational actions
 and reusable organizational intelligence.
 </p>
 </div>
 <div className="flex flex-wrap items-center gap-2 shrink-0">
 <button
 type="button"
 onClick={() => {
 document
 .getElementById('guest-delight-approval-queue')
 ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 }}
 className="px-3.5 py-2 text-xs font-medium text-ochre bg-ochre/12 border border-ochre/40 hover:bg-ochre/20 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <span>Guest Delight Approvals</span>
 </button>
 <button
 type="button"
 onClick={() => {
 document
 .getElementById('evaluation-dashboard-panel')
 ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 }}
 className="px-3.5 py-2 text-xs font-medium text-sage bg-sage/12 border border-sage/35 hover:bg-sage/18 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <span>Evaluation Dashboard</span>
 </button>
 <button
 type="button"
 onClick={() => onOpenCustomerExperience(selectedTicket?.id)}
 className="px-4 py-2 text-xs font-medium text-ink bg-linen border border-ink/8 hover:bg-ivory rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <span>Switch to Customer Experience</span>
 <ArrowRight className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>

 {/* 4-Column Flat KPI Strip */}
 <section className="grid grid-cols-2 lg:grid-cols-4 bg-linen border border-ink/8 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-ink/8">
 <div className="p-4">
 <p className="text-xs text-ink/60">Active Conflict Cases</p>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {analytics?.totalTickets ?? tickets.length}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5">
 {analytics?.openTickets ?? 0} open · {analytics?.resolvedOrClosedCount ?? 0} closed
 </p>
 </div>
 <div className="p-4">
 <p className="text-xs text-ink/60">Awaiting Manager Approval</p>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ochre mt-1">
 {analytics?.awaitingApprovalCount ?? 0}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5">Governed by POL-FIN-01 (&gt;€150 cap)</p>
 </div>
 <div className="p-4">
 <p className="text-xs text-ink/60">Estimated Revenue Impact</p>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 €{(analytics?.totalEstimatedImpactEur ?? 0).toLocaleString()}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5">Deterministic PMS &amp; Agreement calc</p>
 </div>
 <div className="p-4">
 <p className="text-xs text-ink/60">Approved Compensation</p>
 <p className="font-mono tabular-nums text-2xl font-semibold text-sage mt-1">
 €{(analytics?.totalApprovedCompensationEur ?? 0).toLocaleString()}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5">
 {learningRecords.length} learning records stored
 </p>
 </div>
 </section>

 {error && (
 <div className="p-3 rounded-lg bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {error}
 </div>
 )}

 {/* Arbio × Vonage TrustGate Operations Panel when active ticket has an access verification case */}
 {selectedTicket?.trustGate && (
 <TrustGateTimelinePanel
 trustGate={selectedTicket.trustGate}
 mode="operations"
 isMutating={isMutating}
 onInitiateVerification={onInitiateTrustGate}
 onTriggerVoiceFallback={onTriggerVoiceFallback}
 onCheckOtp={onCheckTrustGateOtp}
 onRecordApproval={onApproveTrustGate}
 onExecuteAction={onExecuteTrustGate}
 />
 )}

 {/* Main 3-Zone Operations Grid */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* ZONE 1: Incoming Ticket Queue */}
 <aside className="lg:col-span-3 bg-linen border border-ink/8 rounded-xl p-4 space-y-3">
 <div className="flex items-center justify-between">
 <h2 className="font-display text-sm font-semibold text-ink">Conflict Queue</h2>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 {filteredTickets.length}
 </span>
 </div>

 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {(
 [
 { id: 'all', label: 'All' },
 { id: 'approval', label: 'Review' },
 { id: 'closed', label: 'Closed' },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setQueueFilter(tab.id)}
 className={`flex-1 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
 queueFilter === tab.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>

 {filteredTickets.length === 0 ? (
 <div className="py-8 text-center space-y-3 border-t border-ink/8">
 <p className="text-xs text-ink/60">
 No tickets in this queue yet. Open the Customer Experience to submit the Berlin Apartment 204 complaint.
 </p>
 <button
 type="button"
 onClick={() => onOpenCustomerExperience()}
 className="px-3.5 py-2 rounded-lg bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Submit Reference Demo Case
 </button>
 </div>
 ) : (
 <div className="divide-y divide-ink/8 border-t border-ink/8">
 {filteredTickets.map((tkt) => {
 const active = tkt.id === selectedTicket?.id;
 return (
 <button
 key={tkt.id}
 type="button"
 onClick={() => onSelectTicket(tkt.id)}
 className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
 active ? 'bg-sage/12' : 'hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between text-xs">
 <span className="font-mono tabular-nums font-semibold text-ink">
 {tkt.caseNumber}
 </span>
 <span className="uppercase text-[10px] font-semibold text-ink/60">
 {tkt.priority}
 </span>
 </div>
 <p className="text-xs font-medium text-ink mt-1 line-clamp-2">
 {tkt.subject}
 </p>
 <div className="flex items-center justify-between text-[11px] mt-1.5">
 <span className={`font-medium ${stateTextColor(tkt.state)}`}>
 {tkt.state}
 </span>
 <span className="font-mono tabular-nums text-ink/60">
 €{tkt.proposal?.recommendedCompensationEur ?? tkt.financialImpact?.estimatedLostRevenueEur ?? 0}
 </span>
 </div>
 </button>
 );
 })}
 </div>
 )}
 </aside>

 {/* ZONE 2: Deep Investigation, Ontology Graph, Evidence, Root Cause & Timeline */}
 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 {!selectedTicket ? (
 <div className="py-12 text-center space-y-2">
 <p className="text-sm font-medium text-ink">Select a conflict ticket to inspect</p>
 <p className="text-xs text-ink/60">
 Entity relationships, timestamped evidence, root-cause facts vs. hypotheses, financial math, and agent execution history appear here.
 </p>
 </div>
 ) : (
 <>
 <div className="space-y-1">
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="font-mono tabular-nums font-semibold text-ink">
 {selectedTicket.caseNumber}
 </span>
 <span aria-hidden="true">·</span>
 <span className={`font-semibold ${stateTextColor(selectedTicket.state)}`}>
 {selectedTicket.state}
 </span>
 <span aria-hidden="true">·</span>
 <span>
 {selectedTicket.customer.name} ({selectedTicket.customer.type})
 </span>
 </div>
 <h2 className="font-display text-base font-semibold text-ink">
 {selectedTicket.subject}
 </h2>
 <p className="text-xs text-ink/72 leading-relaxed">
 “{selectedTicket.originalComplaint}”
 </p>
 </div>

 {/* Tab Navigation */}
 <div className="flex items-center gap-4 border-b border-ink/8 text-xs font-medium overflow-x-auto">
 {(
 [
 { id: 'overview', label: 'Entities & Impact' },
 { id: 'evidence', label: `Evidence (${selectedTicket.evidence.length})` },
 { id: 'analysis', label: 'Root Cause' },
 { id: 'timeline', label: `Agent Timeline (${selectedTicket.timeline.length})` },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
 activeTab === tab.id
 ? 'border-[#7A9A82] text-ink'
 : 'border-transparent text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>

 {/* TAB 1: ENTITY GRAPH + BUSINESS IMPACT */}
 {activeTab === 'overview' && (
 <div className="space-y-5">
 <div className="space-y-2.5">
 <h3 className="text-xs font-semibold text-ink">
 Resolved Entity Relationship Graph
 </h3>
 <div className="divide-y divide-ink/8 border-t border-b border-ink/8">
 {selectedTicket.entityGraph.map((edge, idx) => (
 <div
 key={`${edge.fromId}-${edge.relation}-${edge.toId}-${idx}`}
 className="py-2 flex items-center justify-between gap-2 text-xs"
 >
 <span className="font-medium text-ink truncate">
 {edge.fromType}: {edge.fromLabel}
 </span>
 <span className="font-mono text-[10px] text-sage shrink-0">
 — {edge.relation} →
 </span>
 <span className="text-ink/85 text-right truncate">
 {edge.toType}: {edge.toLabel}
 </span>
 </div>
 ))}
 </div>
 </div>

 {selectedTicket.financialImpact && (
 <div className="space-y-2.5 pt-2 border-t border-ink/8">
 <div className="flex items-center justify-between">
 <h3 className="text-xs font-semibold text-ink">
 Business &amp; Revenue Impact Calculation
 </h3>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 Confidence {selectedTicket.financialImpact.confidencePct}% · Data{' '}
 {selectedTicket.financialImpact.dataCompletenessPct}%
 </span>
 </div>
 <dl className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
 <div>
 <dt className="text-ink/60">Affected Dates</dt>
 <dd className="font-mono tabular-nums text-ink mt-0.5">
 {selectedTicket.financialImpact.affectedDates.join(', ')}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Gross Booking Revenue</dt>
 <dd className="font-mono tabular-nums text-ink mt-0.5">
 {selectedTicket.financialImpact.affectedNights} nights × €
 {selectedTicket.financialImpact.applicableNightlyRateEur} = €
 {selectedTicket.financialImpact.grossBookingRevenueEur}
 </dd>
 </div>
 <div className="col-span-2">
 <dt className="text-ink/60">Calculation Methodology</dt>
 <dd className="font-mono tabular-nums text-ink mt-0.5">
 {selectedTicket.financialImpact.calculationFormula}
 </dd>
 </div>
 </dl>
 <p className="text-[11px] text-ochre bg-ochre/12 border border-ochre/40 rounded-lg px-3 py-2">
 {selectedTicket.financialImpact.disclaimer}
 </p>
 </div>
 )}
 </div>
 )}

 {/* TAB 2: EVIDENCE TIMELINE */}
 {activeTab === 'evidence' && (
 <div className="divide-y divide-ink/8">
 {selectedTicket.evidence.map((ev) => (
 <div key={ev.id} className="py-3 first:pt-0 space-y-1">
 <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink/60">
 <span className="font-medium text-ink">{ev.sourceSystem}</span>
 <span className="font-mono tabular-nums">
 {ev.sourceRef} · {ev.timestamp.slice(0, 10)}
 </span>
 </div>
 <p className="text-xs font-medium text-ink">{ev.title}</p>
 <p className="text-xs text-ink/72 leading-relaxed">{ev.excerpt}</p>
 <p className="text-[11px] text-ink/60">
 Status: {ev.epistemicStatus.replace(/_/g, ' ')} · Synthetic demo business record
 </p>
 </div>
 ))}
 </div>
 )}

 {/* TAB 3: ROOT CAUSE (CONFIRMED FACTS VS HYPOTHESES) */}
 {activeTab === 'analysis' && selectedTicket.rootCause && (
 <div className="space-y-4 text-xs">
 <dl className="grid grid-cols-2 gap-3 pb-3 border-b border-ink/8">
 <div>
 <dt className="text-ink/60">Failed Process</dt>
 <dd className="font-medium text-ink mt-0.5">
 {selectedTicket.rootCause.failedProcess}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Responsible Entity</dt>
 <dd className="font-medium text-ink mt-0.5">
 {selectedTicket.rootCause.responsibleEntity}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Recurrence (Last 30 Days)</dt>
 <dd className="font-mono tabular-nums font-semibold text-terracotta mt-0.5">
 {selectedTicket.rootCause.priorRelatedCount30d} incidents (
 {selectedTicket.rootCause.isRecurringPattern ? 'Recurring pattern' : 'Isolated'})
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Analysis Confidence</dt>
 <dd className="font-mono tabular-nums font-medium text-ink mt-0.5">
 {selectedTicket.rootCause.confidencePct}%
 </dd>
 </div>
 </dl>

 <div className="space-y-2">
 <h3 className="font-semibold text-sage">Confirmed Facts (Evidence-Cited)</h3>
 <ul className="space-y-2">
 {selectedTicket.rootCause.confirmedFacts.map((f, idx) => (
 <li key={idx} className="text-ink leading-relaxed">
 <span>{f.statement}</span>{' '}
 <span className="font-mono text-[11px] text-ink/60">
 [{f.evidenceRef}]
 </span>
 </li>
 ))}
 </ul>
 </div>

 <div className="space-y-2 pt-3 border-t border-ink/8">
 <h3 className="font-semibold text-ochre">
 Hypotheses &amp; Verification Gaps (Unconfirmed)
 </h3>
 <ul className="space-y-2">
 {selectedTicket.rootCause.hypothesesAndGaps.map((h, idx) => (
 <li key={idx} className="text-ink/72 leading-relaxed">
 <p>{h.statement}</p>
 <p className="text-[11px] text-ink/60 mt-0.5">
 Verification needed: {h.verificationNeeded}
 </p>
 </li>
 ))}
 </ul>
 </div>
 </div>
 )}

 {/* TAB 4: REAL AGENT EXECUTION TIMELINE */}
 {activeTab === 'timeline' && (
 <ol className="divide-y divide-ink/8">
 {selectedTicket.timeline.map((step) => (
 <li key={step.id} className="py-3 first:pt-0 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-semibold text-ink">
 {String(step.stepNumber).padStart(2, '0')}. {step.agent} · {step.stage}
 </span>
 <span className="font-mono tabular-nums text-[11px] text-ink/60">
 {step.durationMs}ms ·{' '}
 {new Date(step.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}
 </span>
 </div>
 <p className="text-ink/72">{step.summary}</p>
 <p className="font-mono text-[11px] text-sage">
 {step.fromState ? `${step.fromState} → ${step.toState}` : step.toState} · Actor: {step.actor}
 </p>
 </li>
 ))}
 </ol>
 )}
 </>
 )}
 </section>

 {/* ZONE 3: Resolution Proposal, Human Approval, Execution & Organizational Learning */}
 <aside className="lg:col-span-4 space-y-6">
 {/* Resolution Recommendation & Manager Approval Card */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex items-center justify-between">
 <h2 className="font-display text-sm font-semibold text-ink">
 Resolution &amp; Human Governance
 </h2>
 <ShieldCheck className="w-4 h-4 text-sage" />
 </div>

 {!selectedTicket?.proposal ? (
 <p className="text-xs text-ink/60">
 Submit or select a conflict case to review the AI resolution proposal and policy gates.
 </p>
 ) : (
 <>
 <p className="text-xs text-ink/85 leading-relaxed">
 {selectedTicket.proposal.summary}
 </p>

 <div className="text-[11px] text-ink/60 font-mono">
 Policies: {selectedTicket.proposal.referencedPolicyCodes.join(' · ')}
 </div>

 {/* Itemized Actions */}
 <div className="divide-y divide-ink/8 border-t border-b border-ink/8">
 {selectedTicket.proposal.actions.map((act) => (
 <div key={act.id} className="py-2.5 space-y-1 text-xs">
 <div className="flex items-start justify-between gap-2">
 <span className="font-medium text-ink">{act.title}</span>
 <span className="font-mono text-[11px] text-ink/60 shrink-0 capitalize">
 {act.status}
 </span>
 </div>
 <p className="text-[11px] text-ink/60 leading-relaxed">{act.description}</p>
 <p className="font-mono text-[10px] text-ink/72">
 {act.policyCode} ·{' '}
 {act.executionMode === 'sandbox_simulation'
 ? 'Sandbox financial simulation'
 : 'Internal operations action'}
 {act.executionReceipt ? ` · Receipt: ${act.executionReceipt}` : ''}
 </p>
 </div>
 ))}
 </div>

 {/* Manager Approval Controls (AwaitingApproval) */}
 {selectedTicket.state === 'AwaitingApproval' && (
 <div className="space-y-3 pt-1">
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label
 htmlFor="comp-override"
 className="block text-[11px] font-medium text-ink/85 mb-1"
 >
 Approved Credit (€)
 </label>
 <input
 id="comp-override"
 type="number"
 min={0}
 max={10000}
 value={compOverrideEur}
 onChange={(e) => setCompOverrideEur(e.target.value)}
 className="w-full rounded-lg border border-ink/12 px-3 py-1.5 font-mono tabular-nums text-sm text-ink focus:border-[#7A9A82] focus:outline-none"
 />
 </div>
 <div>
 <label
 htmlFor="manager-notes"
 className="block text-[11px] font-medium text-ink/85 mb-1"
 >
 Manager Decision Note
 </label>
 <input
 id="manager-notes"
 type="text"
 value={managerNotes}
 onChange={(e) => setManagerNotes(e.target.value)}
 placeholder="Optional rationale..."
 className="w-full rounded-lg border border-ink/12 px-3 py-1.5 text-xs text-ink focus:border-[#7A9A82] focus:outline-none"
 />
 </div>
 </div>

 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleApprove()}
 className="w-full py-2.5 px-4 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
 >
 <CheckCircle2 className="w-4 h-4" />
 <span>
 Approve Resolution (€{compOverrideEur || selectedTicket.proposal.recommendedCompensationEur})
 </span>
 </button>

 <div className="grid grid-cols-2 gap-2">
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleRequestEvidence()}
 className="py-2 px-3 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-ink/85 text-xs font-medium cursor-pointer"
 >
 Request More Evidence
 </button>
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleReject()}
 className="py-2 px-3 rounded-lg border border-terracotta/30 bg-linen hover:bg-terracotta/12 text-terracotta text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
 >
 <XCircle className="w-3.5 h-3.5" />
 <span>Reject</span>
 </button>
 </div>
 </div>
 )}

 {/* Controlled Execution Trigger (Approved / ExecutionFailed) */}
 {(selectedTicket.state === 'Approved' ||
 selectedTicket.state === 'ExecutionFailed') && (
 <div className="space-y-3 pt-1">
 <p className="text-xs text-sage font-medium">
 Manager approval recorded. Execute authorized actions to dispatch corrective cleaning, record sandbox payout credit, notify the customer, and write organizational learning.
 </p>
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void onExecuteTicket(selectedTicket.id)}
 className="w-full py-2.5 px-4 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isMutating ? 'Executing & Learning...' : 'Execute Authorized Actions'}</span>
 </button>
 </div>
 )}

 {/* Execution Receipts & Learning Output */}
 {selectedTicket.learningRecord && (
 <div className="pt-3 border-t border-ink/8 space-y-2">
 <div className="flex items-center gap-1.5 text-xs font-semibold text-sage">
 <Database className="w-3.5 h-3.5" />
 <span>Organizational Learning Captured</span>
 </div>
 <p className="text-xs font-medium text-ink">
 {selectedTicket.learningRecord.patternSummary}
 </p>
 <p className="text-xs text-ink/72 leading-relaxed">
 Recommendation: {selectedTicket.learningRecord.operationalRecommendation}
 </p>
 <p className="font-mono text-[11px] text-ink/60">
 {selectedTicket.learningRecord.id} · {selectedTicket.learningRecord.syncMessage}
 </p>
 </div>
 )}
 </>
 )}
 </section>

 {/* Recurring Provider Pattern Intelligence (from /api/v1/knowledge/related-incidents) */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between">
 <h2 className="font-display text-sm font-semibold text-ink">
 Organizational Learning &amp; Provider Patterns
 </h2>
 <AlertTriangle className="w-4 h-4 text-ochre" />
 </div>

 <div className="divide-y divide-ink/8">
 {(context?.relatedIncidents.providerPatterns ?? []).map((pat) => (
 <div key={pat.provider.id} className="py-2.5 first:pt-0 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-medium text-ink">{pat.provider.name}</span>
 <span
 className={`font-mono tabular-nums font-semibold ${
 pat.slaBreachThresholdReached ? 'text-terracotta' : 'text-sage'
 }`}
 >
 {pat.incidentsLast30Days} / 30d
 </span>
 </div>
 <p className="text-[11px] text-ink/72 leading-relaxed">{pat.insight}</p>
 </div>
 ))}
 </div>
 </section>
 </aside>
 </div>

 {/* Guest Delight Human Approval Queue (Approval Cards) */}
 <GuestDelightApprovalQueue
 onOpenGuestJourney={() => onOpenCustomerExperience(selectedTicket?.id)}
 />

 {/* Golden Set Evaluation Dashboard Panel */}
 <EvaluationDashboardPanel />
 </div>
 );
}
