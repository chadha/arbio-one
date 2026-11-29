import { CheckCircle2, GitBranch, ShieldAlert, XCircle } from 'lucide-react';
import type { RecurrenceCluster } from '../../shared/types';

interface PredictiveIntelligenceViewProps {
 clusters: RecurrenceCluster[];
 isBusy: boolean;
 onCampaignDecision: (clusterId: string, decision: 'approve' | 'reject') => void;
 onInspectInGraph: (equipmentModel: string) => void;
}

const EPISTEMIC_STYLE: Record<string, { label: string; color: string }> = {
 observed: { label: 'Observed', color: 'text-ink' },
 dataset_derived: { label: 'Dataset-Derived', color: 'text-brass' },
 verified: { label: 'Verified', color: 'text-sage' },
 hypothesis: { label: 'Hypothesis', color: 'text-ochre' },
};

export function PredictiveIntelligenceView({
 clusters,
 isBusy,
 onCampaignDecision,
 onInspectInGraph,
}: PredictiveIntelligenceViewProps) {
 return (
 <div className="space-y-6">
 <div className="bg-linen border border-ink/8 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Predictive Recurrence & Preventive Campaigns
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Cross-property risk patterns inferred from shared equipment models, supplier batches,
 and verified repair outcomes. Every recommendation requires human approval.
 </p>
 </div>
 <span className="font-mono text-xs text-ink/60 tabular-nums whitespace-nowrap shrink-0">
 {clusters.length} active clusters
 </span>
 </div>

 {clusters.map((cluster) => (
 <article
 key={cluster.id}
 className="bg-linen border border-ink/8 rounded-lg overflow-hidden"
 >
 <div className="px-5 py-4 border-b border-ink/8 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
 <div>
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="capitalize font-medium text-ochre inline-flex items-center gap-1">
 <ShieldAlert className="w-3.5 h-3.5" />
 <span>{cluster.category} pattern</span>
 </span>
 <span aria-hidden="true">·</span>
 <span>{cluster.supplierName}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">{cluster.batchTag}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">
 {Math.round(cluster.confidenceScore * 100)}% confidence
 </span>
 </div>
 <h3 className="mt-1 font-display text-base font-semibold text-ink">
 {cluster.equipmentModel}
 </h3>
 </div>

 <div className="flex items-center gap-4 shrink-0">
 <div className="text-right">
 <div className="text-[11px] text-ink/60">Simulated Net Avoidance</div>
 <div className="font-mono text-base font-semibold text-sage tabular-nums">
 €{cluster.estimatedAvoidedCostEur}
 </div>
 </div>
 <button
 type="button"
 onClick={() => onInspectInGraph(cluster.equipmentModel)}
 className="px-3 py-2 rounded-md border border-ink/8 bg-ivory hover:bg-stone text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <GitBranch className="w-3.5 h-3.5" />
 <span>View in Graph</span>
 </button>
 </div>
 </div>

 <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
 {/* Left: Verified Failed Units vs Unaffected At-Risk Units */}
 <div className="lg:col-span-7 space-y-5">
 <div>
 <h4 className="text-xs font-semibold text-ink mb-2">
 Verified Historical Failures ({cluster.propertiesWithVerifiedFailures.length} of{' '}
 {cluster.totalPropertiesSharingModel} units)
 </h4>
 <div className="overflow-x-auto border border-ink/8 rounded-md">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="bg-ivory border-b border-ink/8 text-[11px] text-ink/60">
 <th className="py-2 px-3">Unit</th>
 <th className="py-2 px-3">District</th>
 <th className="py-2 px-3 text-right">Failures</th>
 <th className="py-2 px-3 text-right">Reactive Spend</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {cluster.propertiesWithVerifiedFailures.map((unit) => (
 <tr key={unit.propertyId} className="h-9">
 <td className="py-1.5 px-3 font-mono font-medium text-ink">
 {unit.propertyCode}
 </td>
 <td className="py-1.5 px-3 text-ink/72">{unit.district}</td>
 <td className="py-1.5 px-3 text-right font-mono tabular-nums text-terracotta">
 {unit.failureCount}
 </td>
 <td className="py-1.5 px-3 text-right font-mono tabular-nums text-ink">
 €{unit.totalSpendEur}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 <div>
 <h4 className="text-xs font-semibold text-ochre mb-2">
 Unaffected Apartments Flagged for Preventive Inspection (
 {cluster.atRiskUnaffectedProperties.length})
 </h4>
 <div className="overflow-x-auto border border-ink/8 rounded-md">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="bg-ivory border-b border-ink/8 text-[11px] text-ink/60">
 <th className="py-2 px-3">Unit</th>
 <th className="py-2 px-3">Upcoming Guest</th>
 <th className="py-2 px-3">Check-In</th>
 <th className="py-2 px-3 text-right">Booking at Risk</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {cluster.atRiskUnaffectedProperties.map((unit) => (
 <tr key={unit.propertyId} className="h-9">
 <td className="py-1.5 px-3 font-mono font-medium text-ink">
 {unit.propertyCode} · {unit.district}
 </td>
 <td className="py-1.5 px-3 text-ink/85">{unit.nextGuestName}</td>
 <td className="py-1.5 px-3 font-mono text-ink/60 tabular-nums">
 {unit.nextCheckIn}
 </td>
 <td className="py-1.5 px-3 text-right font-mono font-medium tabular-nums text-ink">
 €{unit.bookingValueAtRiskEur}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </div>

 {/* Right: Epistemic Provenance Ledger + Human Approval Gate */}
 <div className="lg:col-span-5 flex flex-col justify-between space-y-4 lg:border-l lg:border-ink/8 lg:pl-6">
 <div className="space-y-4">
 <div>
 <h4 className="text-xs font-semibold text-ink">
 Evidence & Epistemic Provenance
 </h4>
 <ul className="mt-2 space-y-2 text-xs">
 {cluster.evidenceSummary.map((ev, idx) => {
 const meta = EPISTEMIC_STYLE[ev.status] ?? {
 label: ev.status,
 color: 'text-ink/72',
 };
 return (
 <li key={idx} className="leading-relaxed text-ink/85">
 <span className={`font-medium ${meta.color}`}>{meta.label}: </span>
 <span>{ev.statement}</span>
 </li>
 );
 })}
 </ul>
 </div>

 <div className="pt-3 border-t border-ink/8 text-xs space-y-1.5">
 <div className="font-semibold text-ink">
 Transparent Business Value Formula
 </div>
 <p className="font-mono text-[11px] text-ink/72 tabular-nums">
 ({cluster.atRiskUnaffectedProperties.length} at-risk units × €
 {cluster.avgCostPerIncidentEur} avg reactive cost) − €
 {cluster.estimatedPreventiveCostEur} preventive batch = €
 {cluster.estimatedAvoidedCostEur} net avoidance
 </p>
 <p className="text-[11px] text-ink/60">
 Illustrative seed-data calculation. Preventive hypothesis, not a confirmed
 defect.
 </p>
 </div>

 <div className="pt-3 border-t border-ink/8 text-xs">
 <div className="font-semibold text-ink">Recommended Intervention</div>
 <p className="mt-1 text-ink/85 leading-relaxed">
 {cluster.recommendedAction}
 </p>
 </div>
 </div>

 <div className="pt-4 border-t border-ink/8">
 {cluster.campaignStatus === 'pending' ? (
 <div className="flex flex-wrap items-center gap-2">
 <button
 type="button"
 disabled={isBusy}
 onClick={() => onCampaignDecision(cluster.id, 'approve')}
 className="flex-1 py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
 >
 <CheckCircle2 className="w-3.5 h-3.5" />
 <span>Approve Preventive Sweep (€{cluster.estimatedPreventiveCostEur})</span>
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={() => onCampaignDecision(cluster.id, 'reject')}
 className="py-2.5 px-3.5 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-ink/72 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
 >
 <XCircle className="w-3.5 h-3.5" />
 <span>Reject</span>
 </button>
 </div>
 ) : (
 <div className="flex items-center justify-between text-xs">
 <span
 className={`font-medium ${
 cluster.campaignStatus === 'approved'
 ? 'text-sage'
 : 'text-ink/60'
 }`}
 >
 {cluster.campaignStatus === 'approved'
 ? `Preventive Work Order Dispatched (${cluster.campaignTicketId})`
 : 'Recommendation Rejected — Observing Only'}
 </span>
 </div>
 )}
 </div>
 </div>
 </div>
 </article>
 ))}
 </div>
 );
}
