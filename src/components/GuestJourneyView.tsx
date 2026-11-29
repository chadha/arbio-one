import { useCallback, useEffect, useMemo, useState } from 'react';
import {
 AlertTriangle,
 ArrowRight,
 CheckCircle2,
 Clock,
 Lock,
 RefreshCw,
 ShieldCheck,
 Sparkles,
 Wrench,
 XCircle,
} from 'lucide-react';
import {
 Area,
 CartesianGrid,
 ComposedChart,
 Line,
 ReferenceLine,
 ResponsiveContainer,
 Tooltip,
 XAxis,
 YAxis,
} from 'recharts';
import type {
 GuestJourneyOverviewPayload,
 JourneyStageId,
 StageHealthStatus,
 StayJourneyState,
} from '../../shared/guestJourneyTypes';

interface GuestJourneyViewProps {
 onOpenOperationsCockpit: () => void;
}

function stageStatusMeta(status: StageHealthStatus): {
 label: string;
 textClass: string;
 borderClass: string;
 bgClass: string;
} {
 switch (status) {
 case 'ok':
 return {
 label: 'OK',
 textClass: 'text-sage',
 borderClass: 'border-sage/35',
 bgClass: 'bg-sage/12',
 };
 case 'failed':
 return {
 label: 'Failed',
 textClass: 'text-terracotta',
 borderClass: 'border-terracotta/30',
 bgClass: 'bg-terracotta/10',
 };
 case 'at_risk':
 return {
 label: 'At Risk',
 textClass: 'text-ochre',
 borderClass: 'border-ochre/40',
 bgClass: 'bg-ochre/12',
 };
 default:
 return {
 label: 'Pending',
 textClass: 'text-ink/60',
 borderClass: 'border-ink/8',
 bgClass: 'bg-ivory',
 };
 }
}

function StageStatusIcon({ status }: { status: StageHealthStatus }) {
 if (status === 'ok') return <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0" />;
 if (status === 'failed') return <XCircle className="w-3.5 h-3.5 text-terracotta shrink-0" />;
 if (status === 'at_risk') return <AlertTriangle className="w-3.5 h-3.5 text-ochre shrink-0" />;
 return <Clock className="w-3.5 h-3.5 text-ink/45 shrink-0" />;
}

export function GuestJourneyView({ onOpenOperationsCockpit }: GuestJourneyViewProps) {
 const [overview, setOverview] = useState<GuestJourneyOverviewPayload | null>(null);
 const [selectedStayId, setSelectedStayId] = useState<string>('stay-lena-berlin');
 const [selectedStageId, setSelectedStageId] = useState<JourneyStageId>('problem_recovery');
 const [isLoading, setIsLoading] = useState<boolean>(true);
 const [isMutating, setIsMutating] = useState<boolean>(false);
 const [error, setError] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);

 const loadOverview = useCallback(async () => {
 try {
 const res = await fetch('/api/v1/guest-journey/overview');
 if (!res.ok) throw new Error(`Failed to load Guest Journey (${res.status})`);
 const data = (await res.json()) as GuestJourneyOverviewPayload;
 setOverview(data);
 setError(null);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to reach Guest Journey API.');
 } finally {
 setIsLoading(false);
 }
 }, []);

 useEffect(() => {
 void loadOverview();
 }, [loadOverview]);

 const selectedStay: StayJourneyState | null = useMemo(() => {
 if (!overview) return null;
 return overview.stays.find((s) => s.stayId === selectedStayId) ?? overview.stays[0] ?? null;
 }, [overview, selectedStayId]);

 const pendingForStay = useMemo(() => {
 if (!overview || !selectedStay) return [];
 return overview.pendingApprovals.filter((a) => a.stayId === selectedStay.stayId);
 }, [overview, selectedStay]);

 const selectedStageSpec = useMemo(() => {
 if (!overview) return null;
 return overview.framework.find((f) => f.stageId === selectedStageId) ?? overview.framework[0] ?? null;
 }, [overview, selectedStageId]);

 const selectedStageSnapshot = useMemo(() => {
 if (!selectedStay) return null;
 return selectedStay.stages.find((s) => s.stageId === selectedStageId) ?? null;
 }, [selectedStay, selectedStageId]);

 const runMutation = async (url: string, init: RequestInit, successMsg: string) => {
 setIsMutating(true);
 setError(null);
 setNotice(null);
 try {
 const res = await fetch(url, {
 ...init,
 headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
 });
 const payload = await res.json();
 if (!res.ok) {
 throw new Error(payload?.message || `Request failed (${res.status})`);
 }
 if (payload.overview) {
 setOverview(payload.overview as GuestJourneyOverviewPayload);
 } else {
 await loadOverview();
 }
 setNotice(successMsg);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Mutation failed.');
 } finally {
 setIsMutating(false);
 }
 };

 const handleToggleConsent = (field: 'personalizationConsent' | 'messagingConsent') => {
 if (!selectedStay) return;
 const nextVal = !selectedStay.consent[field];
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/consent`,
 {
 method: 'PATCH',
 body: JSON.stringify({
 [field]: nextVal,
 updatedBy: 'Guest Privacy Controls',
 }),
 },
 field === 'personalizationConsent'
 ? `GDPR Personalization Consent set to ${nextVal ? 'ON (Art. 6(1)(a))' : 'OFF (Contract-only non-personalized mode)'}.`
 : `GDPR Messaging Consent set to ${nextVal ? 'ON' : 'OFF'}.`
 );
 };

 if (isLoading && !overview) {
 return (
 <div className="bg-linen border border-ink/8 rounded-xl p-8 text-sm text-ink/72">
 Loading Guest Delight Framework and 7-stage stay journeys...
 </div>
 );
 }

 if (!overview || !selectedStay) {
 return (
 <div className="bg-linen border border-ink/8 rounded-xl p-8 text-sm text-terracotta">
 {error || 'No stays available.'}
 </div>
 );
 }

 const scoreDeltaVsPreIncident =
 selectedStay.preIncidentScore !== null
 ? Math.round((selectedStay.liveDelightScore - selectedStay.preIncidentScore) * 10) / 10
 : null;

 return (
 <div className="space-y-6">
 {/* Top Stay Selector & GDPR Consent Bar */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
 <div>
 <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-sage">
 Guest Delight Framework · 7-Stage Kano + Peak-End Model · Ontology v1.1.0
 </p>
 <h2 className="font-display text-lg font-semibold text-ink mt-0.5">
 {selectedStay.facts.guestName} — {selectedStay.facts.propertyName}
 </h2>
 <p className="text-xs text-ink/72 mt-0.5">
 Booking <span className="font-mono text-ink">{selectedStay.facts.bookingCode}</span> ·{' '}
 Party of <span className="font-mono tabular-nums text-ink">{selectedStay.facts.partySize}</span>{' '}
 ({selectedStay.facts.adultsCount} adults, {selectedStay.facts.childrenCount} children) ·{' '}
 <span className="font-mono tabular-nums text-ink">{selectedStay.facts.nights}</span> nights in{' '}
 {selectedStay.facts.city} ({selectedStay.facts.checkInDate} → {selectedStay.facts.checkOutDate})
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 <div className="inline-flex items-center p-1 bg-stone rounded-lg">
 {overview.stays.map((stay) => (
 <button
 key={stay.stayId}
 type="button"
 onClick={() => {
 setSelectedStayId(stay.stayId);
 setSelectedStageId(stay.currentStageId);
 setNotice(null);
 setError(null);
 }}
 className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 selectedStay.stayId === stay.stayId
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {stay.facts.guestName} ({stay.facts.apartmentCode})
 </button>
 ))}
 </div>

 <button
 type="button"
 onClick={onOpenOperationsCockpit}
 className="px-3.5 py-2 text-xs font-medium text-ivory bg-ink hover:bg-ink rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <span>Operations Approval Queue ({overview.pendingApprovals.length})</span>
 <ArrowRight className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>

 {/* GDPR Explicit Consent & Guardrails Bar */}
 <div className="pt-3 border-t border-ink/8 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
 <div className="flex flex-wrap items-center gap-4">
 <label className="inline-flex items-center gap-2 cursor-pointer select-none">
 <input
 type="checkbox"
 checked={selectedStay.consent.personalizationConsent}
 disabled={isMutating}
 onChange={() => handleToggleConsent('personalizationConsent')}
 className="rounded border-ink/12 text-sage focus:ring-[#7A9A82]"
 />
 <span className="font-medium text-ink">GDPR Personalization Consent</span>
 <span
 className={`font-mono text-[11px] font-semibold ${
 selectedStay.consent.personalizationConsent ? 'text-sage' : 'text-ochre'
 }`}
 >
 {selectedStay.consent.personalizationConsent ? 'ACTIVE' : 'OFF (GENERIC ONLY)'}
 </span>
 </label>

 <label className="inline-flex items-center gap-2 cursor-pointer select-none">
 <input
 type="checkbox"
 checked={selectedStay.consent.messagingConsent}
 disabled={isMutating}
 onChange={() => handleToggleConsent('messagingConsent')}
 className="rounded border-ink/12 text-sage focus:ring-[#7A9A82]"
 />
 <span className="font-medium text-ink">GDPR Messaging Consent</span>
 <span
 className={`font-mono text-[11px] font-semibold ${
 selectedStay.consent.messagingConsent ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {selectedStay.consent.messagingConsent ? 'ACTIVE' : 'DISABLED'}
 </span>
 </label>
 </div>

 <div className="flex items-center gap-2 text-[11px] text-ink/72">
 <ShieldCheck className="w-3.5 h-3.5 text-sage shrink-0" />
 <span>
 Zero fabricated facts · All messages, gifts, refunds &amp; upsells require Operations approval
 </span>
 </div>
 </div>
 </section>

 {error && (
 <div className="bg-terracotta/10 border border-terracotta/30 text-terracotta rounded-xl px-4 py-3 text-xs font-medium">
 {error}
 </div>
 )}
 {notice && (
 <div className="bg-sage/12 border border-sage/35 text-sage rounded-xl px-4 py-3 text-xs font-medium">
 {notice}
 </div>
 )}

 {/* Active Basic Failure Pause Banner */}
 {selectedStay.delightersPaused && selectedStay.activeIncident && (
 <div className="bg-terracotta/10 border border-terracotta/30 rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
 <div className="flex items-start gap-3">
 <Lock className="w-4 h-4 text-terracotta mt-0.5 shrink-0" />
 <div>
 <p className="text-xs font-semibold text-terracotta">
 Delighters Automatically Paused — Open Basic Expectation Failure ({selectedStay.activeIncident.incidentId})
 </p>
 <p className="text-xs text-terracotta mt-0.5 leading-relaxed">
 {selectedStay.activeIncident.title}. SHACL DelighterBasicGateShape blocks all delighters until physical
 repair is verified and Basic comfort is restored.
 </p>
 </div>
 </div>
 <button
 type="button"
 disabled={isMutating}
 onClick={() =>
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/incidents/resolve`,
 {
 method: 'POST',
 body: JSON.stringify({
 resolutionMinutes: 42,
 technicianName: 'Jonas Weber (Berlin Thermal Express)',
 evidenceSummary:
 'Boiler loop repressurized to 1.6 bar, radiators bled, room temperature verified at 21.5°C in 42 minutes.',
 }),
 },
 'Incident resolved in 42 min (<60m SLA). Recovery Gesture (€38) queued in Operations Approval Card.'
 )
 }
 className="px-3.5 py-2 text-xs font-semibold text-ivory bg-ink hover:bg-ink disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Wrench className="w-3.5 h-3.5" />
 <span>Complete Repair in 42 min &amp; Propose Recovery Gesture</span>
 </button>
 </div>
 )}

 {/* 4-Column Flat KPI Strip */}
 <section className="grid grid-cols-2 lg:grid-cols-4 bg-linen border border-ink/8 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-ink/8">
 <div className="p-4">
 <p className="text-xs text-ink/60">Live Peak-End Delight Score</p>
 <div className="flex items-baseline gap-2 mt-1">
 <p
 className={`font-mono tabular-nums text-2xl font-semibold ${
 selectedStay.liveDelightScore >= 8
 ? 'text-sage'
 : selectedStay.liveDelightScore >= 6
 ? 'text-ochre'
 : 'text-terracotta'
 }`}
 >
 {selectedStay.liveDelightScore.toFixed(1)}
 <span className="text-xs font-normal text-ink/60"> / 10</span>
 </p>
 {scoreDeltaVsPreIncident !== null && (
 <span
 className={`font-mono tabular-nums text-xs font-semibold ${
 scoreDeltaVsPreIncident > 0 ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {scoreDeltaVsPreIncident > 0 ? `+${scoreDeltaVsPreIncident.toFixed(1)}` : scoreDeltaVsPreIncident.toFixed(1)}{' '}
 vs pre-incident ({selectedStay.preIncidentScore?.toFixed(1)})
 </span>
 )}
 </div>
 <p className="text-[11px] text-ink/60 mt-0.5">
 Peak-End weights: Recovery 28% · Checkout 24%
 </p>
 </div>

 <div className="p-4">
 <p className="text-xs text-ink/60">Delighter Guardrail State</p>
 <p
 className={`font-display text-base font-semibold mt-1.5 ${
 selectedStay.delightersPaused ? 'text-terracotta' : 'text-sage'
 }`}
 >
 {selectedStay.delightersPaused ? 'Paused (Basic Failing)' : 'Eligible (Basics Met)'}
 </p>
 <p className="text-[11px] text-ink/60 mt-1">
 {selectedStay.openBasicFailure ? '1 open Basic failure active' : '0 open Basic failures'}
 </p>
 </div>

 <div className="p-4">
 <p className="text-xs text-ink/60">Service Recovery SLA</p>
 <p className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {selectedStay.incidentHistory[0]?.resolutionMinutes
 ? `${selectedStay.incidentHistory[0].resolutionMinutes} min`
 : selectedStay.activeIncident
 ? 'Open'
 : 'No Faults'}
 </p>
 <p className="text-[11px] text-ink/60 mt-0.5">
 Target &lt; {overview.peakEndRuleSummary.slaFastRecoveryMinutes} min for Peak-End boost
 </p>
 </div>

 <div className="p-4">
 <p className="text-xs text-ink/60">Review Request Gate (CQ-014)</p>
 <p
 className={`font-display text-base font-semibold mt-1.5 ${
 selectedStay.reviewRequestEligible ? 'text-sage' : 'text-ochre'
 }`}
 >
 {selectedStay.reviewRequestEligible ? 'Qualified (>= 8.0)' : 'Blocked'}
 </p>
 <p className="text-[11px] text-ink/60 mt-1">
 {pendingForStay.length} action(s) pending Ops approval
 </p>
 </div>
 </section>

 {/* HORIZONTAL 7-STAGE GUEST JOURNEY TIMELINE */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 7-Stage Guest Journey Timeline
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Click any stage to inspect Kano expectations (Basic / Performance / Delighter), signals received, and governed actions.
 </p>
 </div>
 <span className="font-mono text-[11px] text-ink/72">
 Peak-End Anchors: Stage 05 (28%) &amp; Stage 06 (24%)
 </span>
 </div>

 <div className="overflow-x-auto pb-1">
 <div className="grid grid-cols-7 gap-2.5 min-w-[920px]">
 {overview.framework.map((spec) => {
 const snap = selectedStay.stages.find((s) => s.stageId === spec.stageId);
 const status: StageHealthStatus = snap?.status ?? 'pending';
 const meta = stageStatusMeta(status);
 const isSelected = selectedStageId === spec.stageId;
 const isCurrent = selectedStay.currentStageId === spec.stageId;

 return (
 <button
 key={spec.stageId}
 type="button"
 onClick={() => setSelectedStageId(spec.stageId)}
 className={`text-left rounded-lg border p-3 transition-colors cursor-pointer flex flex-col justify-between min-h-[136px] ${
 isSelected
 ? 'border-ink bg-ivory'
 : `${meta.borderClass} bg-linen hover:bg-ivory`
 }`}
 >
 <div className="space-y-1.5">
 <div className="flex items-center justify-between gap-1">
 <span className="font-mono text-[10px] font-semibold text-ink/60">
 0{spec.order}
 </span>
 <span className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${meta.textClass}`}>
 <StageStatusIcon status={status} />
 <span>{meta.label}</span>
 </span>
 </div>

 <p className="font-display text-xs font-semibold text-ink leading-snug">
 {spec.label}
 </p>

 <p className="font-mono tabular-nums text-[10px] text-ink/72">
 Weight {Math.round(spec.peakEndWeight * 100)}%
 {spec.isPeakEndAnchor ? ' · Peak-End' : ''}
 </p>
 </div>

 <div className="pt-2 mt-2 border-t border-ink/8 space-y-1">
 <div className="flex items-center justify-between text-[11px]">
 <span className="text-ink/60">Score</span>
 <span className="font-mono tabular-nums font-semibold text-ink">
 {snap && snap.stageScore > 0 ? snap.stageScore.toFixed(1) : '—'}
 </span>
 </div>
 <div className="flex items-center justify-between text-[10px] text-ink/60">
 <span>{snap?.signalsReceived.length ?? 0} signals</span>
 <span>{snap?.actionsTaken.length ?? 0} actions</span>
 </div>
 {isCurrent && (
 <p className="font-mono text-[10px] font-semibold text-sage">
 Current Stage
 </p>
 )}
 </div>
 </button>
 );
 })}
 </div>
 </div>
 </section>

 {/* PEAK-END CURVE + NEXT-BEST DELIGHT ACTION & INTERACTIVE LENA DEMO CONTROLS */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* LEFT (7 cols): Peak-End Delight Score Curve */}
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 Live Peak-End Delight Score Curve (0–10)
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Visibly tracks the Night 2 boiler dip and the Peak-End lift after fast 42-min recovery, approved gesture, and warm checkout.
 </p>
 </div>
 {selectedStay.peakEndBreakdown.finishedHigherThanPreIncident && (
 <span className="font-mono text-[11px] font-semibold text-sage whitespace-nowrap">
 Service Recovery Paradox Achieved
 </span>
 )}
 </div>

 <div className="h-[260px] w-full">
 <ResponsiveContainer width="100%" height="100%">
 <ComposedChart
 data={selectedStay.scoreCurve}
 margin={{ top: 12, right: 16, bottom: 8, left: -14 }}
 >
 <defs>
 <linearGradient id="delightScoreFill" x1="0" y1="0" x2="0" y2="1">
 <stop offset="5%" stopColor="#7A9A82" stopOpacity={0.18} />
 <stop offset="95%" stopColor="#7A9A82" stopOpacity={0.01} />
 </linearGradient>
 </defs>
 <CartesianGrid stroke="#EFEAE2" strokeDasharray="3 3" vertical={false} />
 <XAxis
 dataKey="label"
 tick={{ fontSize: 11, fill: '#1C1B19' }}
 axisLine={{ stroke: '#EFEAE2' }}
 tickLine={false}
 />
 <YAxis
 domain={[0, 10]}
 ticks={[0, 2, 4, 6, 8, 10]}
 tick={{ fontSize: 11, fill: '#1C1B19' }}
 axisLine={false}
 tickLine={false}
 />
 <ReferenceLine
 y={8}
 stroke="#7A9A82"
 strokeDasharray="4 4"
 label={{
 value: 'Review Gate (8.0)',
 position: 'insideTopRight',
 fill: '#7A9A82',
 fontSize: 10,
 }}
 />
 <Tooltip
 content={({ active, payload }) => {
 if (!active || !payload?.length) return null;
 const pt = payload[0].payload as StayJourneyState['scoreCurve'][number];
 return (
 <div className="bg-linen border border-ink/8 rounded-lg p-3 max-w-[260px] text-xs space-y-1">
 <div className="flex items-center justify-between gap-3">
 <span className="font-semibold text-ink">{pt.label}</span>
 <span
 className={`font-mono tabular-nums font-semibold ${
 pt.isIncidentDip ? 'text-terracotta' : 'text-sage'
 }`}
 >
 {pt.score.toFixed(1)} / 10
 </span>
 </div>
 <p className="text-[11px] text-ink/72 leading-relaxed">{pt.eventNote}</p>
 </div>
 );
 }}
 />
 <Area
 type="monotone"
 dataKey="score"
 stroke="none"
 fill="url(#delightScoreFill)"
 />
 <Line
 type="monotone"
 dataKey="score"
 stroke="#1C1B19"
 strokeWidth={2.25}
 dot={(props) => {
 const { cx, cy, payload } = props as {
 cx?: number;
 cy?: number;
 payload?: StayJourneyState['scoreCurve'][number];
 };
 if (cx === undefined || cy === undefined || !payload) return <g key="empty" />;
 const fill = payload.isIncidentDip
 ? '#B5533C'
 : payload.isPeakEndMoment
 ? '#7A9A82'
 : '#1C1B19';
 return (
 <circle
 key={`pt-${payload.stepIndex}`}
 cx={cx}
 cy={cy}
 r={payload.isIncidentDip || payload.isPeakEndMoment ? 5.5 : 4}
 fill={fill}
 stroke="#FBF9F5"
 strokeWidth={2}
 />
 );
 }}
 />
 </ComposedChart>
 </ResponsiveContainer>
 </div>

 {/* Score Milestone Breakdown */}
 <div className="grid grid-cols-3 gap-3 pt-3 border-t border-ink/8 text-xs">
 <div>
 <p className="text-[11px] text-ink/60">Pre-Incident Baseline</p>
 <p className="font-mono tabular-nums font-semibold text-ink mt-0.5">
 {selectedStay.preIncidentScore !== null ? `${selectedStay.preIncidentScore.toFixed(1)} / 10` : '—'}
 </p>
 </div>
 <div>
 <p className="text-[11px] text-ink/60">Peak-End Recovery + End</p>
 <p className="font-mono tabular-nums font-semibold text-sage mt-0.5">
 {selectedStay.peakEndBreakdown.finalPeakEndScore.toFixed(1)} / 10
 </p>
 </div>
 <div>
 <p className="text-[11px] text-ink/60">Outcome Verification</p>
 <p className="font-medium text-ink mt-0.5">
 {selectedStay.peakEndBreakdown.finishedHigherThanPreIncident
 ? 'Higher than pre-incident'
 : selectedStay.openBasicFailure
 ? 'In active recovery dip'
 : 'Monitoring stay'}
 </p>
 </div>
 </div>
 </section>

 {/* RIGHT (5 cols): Next-Best Delight Action & Interactive Demo Controls */}
 <section className="lg:col-span-5 space-y-4">
 <div className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <div className="flex items-center gap-2">
 <Sparkles className="w-4 h-4 text-sage" />
 <h3 className="font-display text-sm font-semibold text-ink">
 Next-Best Delight Action
 </h3>
 </div>
 <span className="font-mono text-[11px] text-ink/60">
 Human Approval Required
 </span>
 </div>

 <div className="rounded-lg border border-ink/8 bg-ivory p-3.5 space-y-2">
 <p className="text-xs font-semibold text-ink">
 {selectedStay.nextBestAction.title}
 </p>
 <p className="text-xs text-ink/72 leading-relaxed">
 {selectedStay.nextBestAction.summary}
 </p>
 {selectedStay.nextBestAction.blockedReason && (
 <p className="text-[11px] font-medium text-terracotta">
 {selectedStay.nextBestAction.blockedReason}
 </p>
 )}
 <div className="pt-2 border-t border-ink/8 space-y-1">
 <p className="font-mono text-[10px] uppercase tracking-wide text-ink/60">
 Grounded Stay Record Facts (Zero Invented Data)
 </p>
 <ul className="text-[11px] text-ink/85 space-y-0.5">
 {selectedStay.nextBestAction.groundedFacts.map((fact, idx) => (
 <li key={idx}>• {fact}</li>
 ))}
 </ul>
 </div>
 </div>

 {pendingForStay.length > 0 && (
 <div className="flex items-center justify-between gap-2 rounded-lg border border-ochre/40 bg-ochre/12 px-3.5 py-2.5 text-xs">
 <span className="text-ochre font-medium">
 {pendingForStay.length} queued draft(s) waiting in Operations Approval Card
 </span>
 <button
 type="button"
 onClick={onOpenOperationsCockpit}
 className="font-semibold text-ochre underline cursor-pointer whitespace-nowrap"
 >
 Review in Ops →
 </button>
 </div>
 )}
 </div>

 {/* Interactive Lena End-to-End Walkthrough Controls */}
 <div className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between">
 <h3 className="font-display text-sm font-semibold text-ink">
 Interactive Stay Progression Controls
 </h3>
 <button
 type="button"
 disabled={isMutating}
 onClick={() =>
 void runMutation(
 '/api/v1/guest-journey/demo/reset-all',
 { method: 'POST' },
 'Restored full seeded Lena & Marco Guest Delight journeys.'
 )
 }
 className="inline-flex items-center gap-1 text-[11px] font-medium text-ink/72 hover:text-ink cursor-pointer"
 >
 <RefreshCw className="w-3 h-3" />
 <span>Restore Demo Seed</span>
 </button>
 </div>

 <p className="text-xs text-ink/60 leading-relaxed">
 Replay Lena’s Berlin stay step-by-step to watch Basic failure pause delighters, 42-min recovery propose an
 Ops-gated €38 gesture, and Peak-End scoring finish higher than pre-incident.
 </p>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
 {selectedStay.stayId === 'stay-lena-berlin' && (
 <button
 type="button"
 disabled={isMutating}
 onClick={() => {
 setSelectedStageId('stay');
 void runMutation(
 '/api/v1/guest-journey/demo/lena/reset',
 { method: 'POST', body: JSON.stringify({ stage: 'pre_incident' }) },
 'Reset Lena to Stay Night 1 (Pre-incident score 8.2 / 10).'
 );
 }}
 className="px-3 py-2 text-xs font-medium text-ink bg-linen border border-ink/8 hover:bg-ivory rounded-lg cursor-pointer text-left"
 >
 1. Reset Lena to Night 1 (8.2)
 </button>
 )}

 <button
 type="button"
 disabled={isMutating || selectedStay.openBasicFailure}
 onClick={() => {
 setSelectedStageId('problem_recovery');
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/incidents/open`,
 {
 method: 'POST',
 body: JSON.stringify({
 title: 'Vaillant ecoTEC Boiler F.22 — No Heating & Hot Water (Night 2)',
 category: 'heating_boiler',
 severity: 'high',
 nightNumber: 2,
 }),
 },
 'Night 2 boiler incident opened: stay moved to Problem & Recovery, all delighters paused, score dipped.'
 );
 }}
 className="px-3 py-2 text-xs font-medium text-terracotta bg-terracotta/10 border border-terracotta/30 hover:bg-terracotta/15 disabled:opacity-45 rounded-lg cursor-pointer text-left"
 >
 2. Trigger Night 2 Boiler Fault
 </button>

 <button
 type="button"
 disabled={isMutating || !selectedStay.openBasicFailure}
 onClick={() => {
 setSelectedStageId('problem_recovery');
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/incidents/resolve`,
 {
 method: 'POST',
 body: JSON.stringify({ resolutionMinutes: 42 }),
 },
 'Fixed in 42 min (<60m SLA). Late Checkout + Breakfast Voucher (€38) queued for Operations Approval.'
 );
 }}
 className="px-3 py-2 text-xs font-medium text-sage bg-sage/12 border border-sage/35 hover:bg-sage/18 disabled:opacity-45 rounded-lg cursor-pointer text-left"
 >
 3. Fix in 42 min + Queue Gesture
 </button>

 <button
 type="button"
 disabled={isMutating || selectedStay.openBasicFailure}
 onClick={() => {
 setSelectedStageId('checkout');
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/actions/queue`,
 {
 method: 'POST',
 body: JSON.stringify({
 stageId: 'checkout',
 kind: 'message',
 kanoType: 'delighter',
 }),
 },
 'Warm Checkout message queued in Operations Approval Card (human approval required before send).'
 );
 }}
 className="px-3 py-2 text-xs font-medium text-ink bg-linen border border-ink/8 hover:bg-ivory disabled:opacity-45 rounded-lg cursor-pointer text-left"
 >
 4. Queue Warm Checkout Message
 </button>

 <button
 type="button"
 disabled={isMutating || !selectedStay.reviewRequestEligible}
 onClick={() => {
 setSelectedStageId('post_stay');
 void runMutation(
 `/api/v1/guest-journey/stays/${selectedStay.stayId}/actions/queue`,
 {
 method: 'POST',
 body: JSON.stringify({
 stageId: 'post_stay',
 kind: 'review_request',
 kanoType: 'delighter',
 }),
 },
 'Post-stay Review Request queued in Operations Approval Card (Score >= 8.0, 0 open incidents).'
 );
 }}
 className="px-3 py-2 text-xs font-medium text-ink bg-linen border border-ink/8 hover:bg-ivory disabled:opacity-45 rounded-lg cursor-pointer text-left sm:col-span-2"
 >
 5. Queue Post-stay Review Request (Requires Score &gt;= 8.0 &amp; 0 Open Incidents)
 </button>
 </div>
 </div>
 </section>
 </div>

 {/* SELECTED STAGE KANO MODEL & SIGNALS INSPECTOR */}
 {selectedStageSpec && selectedStageSnapshot && (
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-5">
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-4 border-b border-ink/8">
 <div>
 <p className="font-mono text-[11px] font-semibold text-sage">
 Stage 0{selectedStageSpec.order} · {selectedStageSpec.label} · Peak-End Weight{' '}
 {Math.round(selectedStageSpec.peakEndWeight * 100)}%
 </p>
 <h3 className="font-display text-base font-semibold text-ink mt-0.5">
 Guest Need: {selectedStageSpec.guestNeed}
 </h3>
 </div>
 <div className="text-xs text-left md:text-right">
 <p className="text-ink/60">Stage KPI</p>
 <p className="font-medium text-ink">
 {selectedStageSpec.kpi.name} · <span className="font-mono text-sage">{selectedStageSpec.kpi.target}</span>
 </p>
 </div>
 </div>

 {/* 3-Column Kano Expectations Matrix */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 <div className="rounded-lg border border-ink/8 p-4 space-y-2">
 <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink">
 Kano Basic (Must-Have)
 </p>
 <ul className="space-y-1.5 text-xs text-ink/85">
 {selectedStageSpec.basicExpectations.map((b, i) => (
 <li key={i}>• {b}</li>
 ))}
 </ul>
 </div>

 <div className="rounded-lg border border-ink/8 p-4 space-y-2">
 <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink">
 Kano Performance (More is Better)
 </p>
 <ul className="space-y-1.5 text-xs text-ink/85">
 {selectedStageSpec.performanceFactors.map((p, i) => (
 <li key={i}>• {p}</li>
 ))}
 </ul>
 </div>

 <div className="rounded-lg border border-sage/35 bg-sage/12/50 p-4 space-y-2">
 <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-sage">
 Kano Delighters (Gated by Basics &amp; GDPR)
 </p>
 <ul className="space-y-1.5 text-xs text-ink/85">
 {selectedStageSpec.delighters.map((d, i) => (
 <li key={i}>• {d}</li>
 ))}
 </ul>
 </div>
 </div>

 {/* Live Signals Received & Actions Taken at this Stage */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
 <div className="rounded-lg border border-ink/8 p-4 space-y-2.5">
 <h4 className="font-display text-xs font-semibold text-ink">
 Observable Signals Received ({selectedStageSnapshot.signalsReceived.length})
 </h4>
 {selectedStageSnapshot.signalsReceived.length === 0 ? (
 <p className="text-xs text-ink/60">
 No signals recorded at this stage yet. Expected triggers:{' '}
 {selectedStageSpec.observableSignals.join(' · ')}
 </p>
 ) : (
 <ul className="divide-y divide-ink/8">
 {selectedStageSnapshot.signalsReceived.map((sig) => (
 <li key={sig.id} className="py-2 first:pt-0 text-xs space-y-0.5">
 <div className="flex items-center justify-between gap-2">
 <span className="font-mono text-[10px] font-semibold uppercase text-ink/72">
 {sig.source} · {sig.kanoType}
 </span>
 <span className="font-mono text-[10px] text-ink/60">
 {sig.factualReference}
 </span>
 </div>
 <p className="text-ink leading-relaxed">{sig.summary}</p>
 </li>
 ))}
 </ul>
 )}
 </div>

 <div className="rounded-lg border border-ink/8 p-4 space-y-2.5">
 <h4 className="font-display text-xs font-semibold text-ink">
 Recommended Agent Action &amp; Execution Log
 </h4>
 <p className="text-xs text-ink/72 leading-relaxed bg-ivory border border-ink/8 rounded-md p-2.5">
 {selectedStageSpec.recommendedAgentAction}
 </p>
 {selectedStageSnapshot.actionsTaken.length > 0 && (
 <ul className="space-y-1 text-xs text-ink pt-1">
 {selectedStageSnapshot.actionsTaken.map((act, idx) => (
 <li key={idx} className="flex items-start gap-2">
 <CheckCircle2 className="w-3.5 h-3.5 text-sage mt-0.5 shrink-0" />
 <span>{act}</span>
 </li>
 ))}
 </ul>
 )}
 </div>
 </div>
 </section>
 )}
 </div>
 );
}
