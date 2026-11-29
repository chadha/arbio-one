import { useMemo, useState } from 'react';
import { ArrowRightLeft, Search } from 'lucide-react';
import type {
 ClickHouseEvent,
 Incident,
 Property,
 Reservation,
 Ticket,
} from '../../shared/types';

interface OperationsBoardViewProps {
 incidents: Incident[];
 preventiveTickets: Ticket[];
 properties: Property[];
 reservations: Reservation[];
 events: ClickHouseEvent[];
 isBusy: boolean;
 onOpenIncident: (incidentId: string) => void;
 onTriggerHandoff: (incidentId: string) => void;
 onCreateNew: () => void;
}

const STATUS_STYLE: Record<Incident['status'], { label: string; cls: string }> = {
 intake: { label: 'Intake', cls: 'text-ink/65' },
 triaged: { label: 'Triaged', cls: 'text-ink/80' },
 self_fix_guided: { label: 'Self-Fix Guided', cls: 'text-brass' },
 awaiting_approval: { label: 'Needs Approval', cls: 'text-ochre' },
 escalated: { label: 'Dispatched', cls: 'text-terracotta' },
 reassigned: { label: 'Re-Assigned', cls: 'text-ochre' },
 resolved: { label: 'Resolved', cls: 'text-sage' },
};

export function OperationsBoardView({
 incidents,
 preventiveTickets,
 properties,
 reservations,
 events,
 isBusy,
 onOpenIncident,
 onTriggerHandoff,
 onCreateNew,
}: OperationsBoardViewProps) {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterMode, setFilterMode] = useState<'all' | 'active' | 'dispatched' | 'resolved'>('all');

 const filtered = useMemo(() => {
 return incidents.filter((inc) => {
 if (filterMode === 'active' && inc.status === 'resolved') return false;
 if (filterMode === 'dispatched' && !inc.ticket) return false;
 if (filterMode === 'resolved' && inc.status !== 'resolved') return false;

 if (!searchQuery.trim()) return true;
 const prop = properties.find((p) => p.id === inc.propertyId);
 const res = reservations.find((r) => r.id === inc.reservationId);
 const hay = `${inc.id} ${inc.title} ${prop?.code ?? ''} ${prop?.district ?? ''} ${
 res?.guestName ?? ''
 } ${inc.ticket?.ownerName ?? ''}`.toLowerCase();
 return hay.includes(searchQuery.toLowerCase());
 });
 }, [incidents, properties, reservations, searchQuery, filterMode]);

 return (
 <div className="space-y-6">
 {/* Preventive Inspection Campaigns (Approved from Predictive Risk) */}
 {preventiveTickets.length > 0 && (
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex items-center justify-between">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 Approved Preventive Maintenance Work Orders
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Consolidated portfolio sweeps triggered before affected guests check in.
 </p>
 </div>
 <span className="font-mono text-xs text-sage tabular-nums">
 {preventiveTickets.length} active
 </span>
 </div>
 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] font-medium text-ink/60">
 <th className="py-2 px-5">Work Order</th>
 <th className="py-2 px-4">Target Units</th>
 <th className="py-2 px-4">Assigned Specialist</th>
 <th className="py-2 px-5 text-right">Batch Cost</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {preventiveTickets.map((t) => (
 <tr key={t.id} className="h-11">
 <td className="py-2 px-5">
 <span className="font-mono font-medium text-sage">{t.id}</span>
 <span className="text-ink ml-2 font-medium">{t.title}</span>
 </td>
 <td className="py-2 px-4 font-mono text-ink/85">{t.propertyCode}</td>
 <td className="py-2 px-4 text-ink">
 {t.ownerName} · <span className="text-ink/60">{t.ownerCompany}</span>
 </td>
 <td className="py-2 px-5 text-right font-mono font-medium tabular-nums text-ink">
 €{t.estimatedCostEur}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 )}

 {/* Reactive Incident Work Orders */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Live Guest Incident Work Orders & Handoffs
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Autonomous deflection, field technician dispatch, and dynamic SLA re-ownership.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 <div className="relative">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={searchQuery}
 onChange={(e) => setSearchQuery(e.target.value)}
 placeholder="Search unit, guest, owner..."
 className="pl-8 pr-3 py-1.5 text-xs bg-ivory border border-ink/8 rounded-md text-ink focus:outline-none focus:bg-linen focus:border-brass w-52"
 />
 </div>

 <div className="flex items-center p-0.5 bg-stone rounded-md">
 {(
 [
 { id: 'all', label: 'All' },
 { id: 'active', label: 'Active' },
 { id: 'dispatched', label: 'Dispatched' },
 { id: 'resolved', label: 'Resolved' },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setFilterMode(tab.id)}
 className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 filterMode === tab.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>
 </div>

 {filtered.length === 0 ? (
 <div className="p-10 text-center">
 <p className="text-sm font-medium text-ink">No matching incidents</p>
 <p className="text-xs text-ink/60 mt-1">
 Adjust your search filter or simulate a new guest report to populate the board.
 </p>
 <button
 type="button"
 onClick={onCreateNew}
 className="mt-4 px-4 py-2 rounded-md bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Simulate Guest Incident
 </button>
 </div>
 ) : (
 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] font-medium text-ink/60">
 <th className="py-2.5 px-5">Incident</th>
 <th className="py-2.5 px-4">Unit & Guest</th>
 <th className="py-2.5 px-4">Status</th>
 <th className="py-2.5 px-4">Current Owner</th>
 <th className="py-2.5 px-4 text-right">Handoffs</th>
 <th className="py-2.5 px-4 text-right">Cost / Value</th>
 <th className="py-2.5 px-5 text-right">Action</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8 text-xs">
 {filtered.map((inc) => {
 const prop = properties.find((p) => p.id === inc.propertyId);
 const res = reservations.find((r) => r.id === inc.reservationId);
 const st = STATUS_STYLE[inc.status];

 return (
 <tr key={inc.id} className="hover:bg-ivory transition-colors h-12">
 <td className="py-2.5 px-5">
 <button
 type="button"
 onClick={() => onOpenIncident(inc.id)}
 className="text-left group cursor-pointer"
 >
 <div className="font-mono font-medium text-brass group-hover:underline tabular-nums">
 {inc.id}
 </div>
 <div className="text-ink/85 truncate max-w-[230px]">
 {inc.title}
 </div>
 </button>
 </td>
 <td className="py-2.5 px-4">
 <div className="font-medium text-ink">
 {prop?.code ?? inc.propertyId} · {prop?.district ?? 'Berlin'}
 </div>
 <div className="text-ink/60">{res?.guestName ?? 'Guest'}</div>
 </td>
 <td className="py-2.5 px-4">
 <span className={`font-medium ${st.cls}`}>{st.label}</span>
 <div className="text-[11px] text-ink/60 capitalize">
 {inc.severity} priority
 </div>
 </td>
 <td className="py-2.5 px-4">
 {inc.ticket ? (
 <div>
 <div className="font-medium text-ink">
 {inc.ticket.ownerName}
 </div>
 <div className="text-[11px] text-ink/60">
 {inc.ticket.ownerCompany} · ETA {inc.ticket.etaMinutes}m
 </div>
 </div>
 ) : (
 <span className="text-ink/72">Autonomous Agent</span>
 )}
 </td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink/85">
 {inc.ticket ? inc.ticket.handoffs.length : 0}
 </td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink">
 {inc.ticket
 ? `€${inc.ticket.estimatedCostEur}`
 : inc.status === 'resolved'
 ? '€0 (Deflected)'
 : `€${inc.diagnosis?.estimatedDispatchCostEur ?? 0} est.`}
 </td>
 <td className="py-2.5 px-5 text-right">
 <div className="inline-flex items-center gap-2">
 {inc.ticket && inc.status !== 'resolved' && (
 <button
 type="button"
 disabled={isBusy}
 onClick={() => onTriggerHandoff(inc.id)}
 className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-ink/8 bg-linen hover:bg-stone text-ink font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 <ArrowRightLeft className="w-3 h-3 text-ochre" />
 <span>Re-Assign</span>
 </button>
 )}
 <button
 type="button"
 onClick={() => onOpenIncident(inc.id)}
 className="px-2.5 py-1.5 rounded bg-stone hover:bg-[#EFEAE2] text-ink font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Open
 </button>
 </div>
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 )}
 </div>

 {/* Live ClickHouse Event Audit Stream */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex items-center justify-between">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 ClickHouse Real-Time Incident & Pattern Event Ledger
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Append-only audit trail of every triage, cross-property correlation, campaign approval, and memory commit.
 </p>
 </div>
 <span className="font-mono text-xs text-ink/60 tabular-nums">
 {events.length} events
 </span>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] font-medium text-ink/60">
 <th className="py-2 px-5">Timestamp</th>
 <th className="py-2 px-4">Target</th>
 <th className="py-2 px-4">Event</th>
 <th className="py-2 px-4">Actor & Detail</th>
 <th className="py-2 px-4 text-right">Latency</th>
 <th className="py-2 px-5 text-right">Avoided / Saved</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8 text-xs">
 {events.slice(0, 15).map((ev) => (
 <tr key={ev.id} className="h-10 hover:bg-ivory">
 <td className="py-2 px-5 font-mono text-[11px] text-ink/60 tabular-nums whitespace-nowrap">
 {new Date(ev.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}
 </td>
 <td className="py-2 px-4 font-mono text-[11px] text-ink whitespace-nowrap">
 {ev.incidentId} · {ev.propertyCode}
 </td>
 <td className="py-2 px-4 font-mono text-[11px] text-brass whitespace-nowrap">
 {ev.eventType}
 </td>
 <td className="py-2 px-4 text-ink/85 max-w-md truncate">
 <span className="font-medium text-ink">{ev.actor}:</span> {ev.detail}
 </td>
 <td className="py-2 px-4 text-right font-mono text-[11px] text-ink/60 tabular-nums whitespace-nowrap">
 {ev.latencyMs}ms
 </td>
 <td className="py-2 px-5 text-right font-mono text-[11px] font-medium text-sage tabular-nums whitespace-nowrap">
 {ev.estimatedSavingsEur > 0 ? `+€${ev.estimatedSavingsEur}` : '—'}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </div>
 );
}
