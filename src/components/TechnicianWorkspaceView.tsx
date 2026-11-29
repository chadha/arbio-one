import { useMemo, useState } from 'react';
import {
 AlertTriangle,
 Camera,
 CheckCircle2,
 CheckSquare,
 ClipboardCheck,
 KeyRound,
 Loader2,
 MapPin,
 ShieldAlert,
 Square,
 Wrench,
 XCircle,
} from 'lucide-react';
import type { EvidenceAttachment, Technician, WorkOrder } from '../../shared/types';

interface TechnicianWorkspaceViewProps {
 workOrders: WorkOrder[];
 technicians: Technician[];
 isBusy: boolean;
 onUpdateWorkOrder: (
 workOrderId: string,
 payload: {
 status?: WorkOrder['status'];
 diagnosisNotes?: string;
 note?: string;
 partsUsed?: string[];
 actionsTaken?: string[];
 checklistItemId?: string;
 checklistCompleted?: boolean;
 rejectionReason?: string;
 repairUnsuccessful?: boolean;
 }
 ) => Promise<void>;
 onUploadEvidence: (
 workOrderId: string,
 payload: {
 kind: EvidenceAttachment['kind'];
 label: string;
 valueOrUrl: string;
 uploadedBy: string;
 }
 ) => Promise<void>;
 onOpenIncident: (incidentId: string) => void;
}

const STATUS_LABELS: Record<WorkOrder['status'], { label: string; colorClass: string }> = {
 assigned: { label: 'Assigned · Needs ACK', colorClass: 'text-ochre' },
 accepted: { label: 'Accepted · En Route', colorClass: 'text-brass' },
 in_progress: { label: 'On-Site In Progress', colorClass: 'text-brass' },
 completed: { label: 'Completed · Awaiting Guest', colorClass: 'text-sage' },
 rejected: { label: 'Rejected · Re-routing', colorClass: 'text-terracotta' },
};

export function TechnicianWorkspaceView({
 workOrders,
 technicians,
 isBusy,
 onUpdateWorkOrder,
 onUploadEvidence,
 onOpenIncident,
}: TechnicianWorkspaceViewProps) {
 const [selectedTechFilter, setSelectedTechFilter] = useState<string>('all');
 const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string | null>(
 workOrders[0]?.id ?? null
 );

 const [diagnosisInput, setDiagnosisInput] = useState('');
 const [partsInput, setPartsInput] = useState('');
 const [actionsInput, setActionsInput] = useState('');
 const [fieldNoteInput, setFieldNoteInput] = useState('');
 const [evidenceKind, setEvidenceKind] = useState<EvidenceAttachment['kind']>('thermal_reading');
 const [evidenceLabel, setEvidenceLabel] = useState('Boiler Flame & Radiator Outlet Temp');
 const [evidenceValue, setEvidenceValue] = useState('54°C steady · 1.5 bar pressure · Flame steady');
 const [rejectReason, setRejectReason] = useState('');
 const [showRejectBox, setShowRejectBox] = useState(false);
 const [localError, setLocalError] = useState<string | null>(null);
 const [localNotice, setLocalNotice] = useState<string | null>(null);

 const filteredWorkOrders = useMemo(() => {
 if (selectedTechFilter === 'all') return workOrders;
 return workOrders.filter((w) => w.assignedTechnicianId === selectedTechFilter);
 }, [workOrders, selectedTechFilter]);

 const activeWo =
 filteredWorkOrders.find((w) => w.id === selectedWorkOrderId) ??
 filteredWorkOrders[0] ??
 null;

 const handleSelectWo = (wo: WorkOrder) => {
 setSelectedWorkOrderId(wo.id);
 setDiagnosisInput(wo.diagnosisNotes || '');
 setPartsInput(wo.partsUsed.join(', '));
 setActionsInput(wo.actionsTaken.join(', '));
 setShowRejectBox(false);
 setLocalError(null);
 setLocalNotice(null);
 };

 const runAction = async (fn: () => Promise<void>, successMessage: string) => {
 setLocalError(null);
 setLocalNotice(null);
 try {
 await fn();
 setLocalNotice(successMessage);
 } catch (err) {
 setLocalError(err instanceof Error ? err.message : 'Action failed.');
 }
 };

 const handleSaveNotesAndParts = async () => {
 if (!activeWo) return;
 const partsUsed = partsInput
 .split(',')
 .map((s) => s.trim())
 .filter(Boolean);
 const actionsTaken = actionsInput
 .split(',')
 .map((s) => s.trim())
 .filter(Boolean);

 await runAction(
 () =>
 onUpdateWorkOrder(activeWo.id, {
 diagnosisNotes: diagnosisInput || activeWo.diagnosisNotes,
 partsUsed,
 actionsTaken,
 note: fieldNoteInput.trim() || undefined,
 }),
 'Diagnosis, actions, and parts saved to work order.'
 );
 setFieldNoteInput('');
 };

 const handleAttachEvidence = async () => {
 if (!activeWo || !evidenceLabel.trim() || !evidenceValue.trim()) return;
 await runAction(
 () =>
 onUploadEvidence(activeWo.id, {
 kind: evidenceKind,
 label: evidenceLabel.trim(),
 valueOrUrl: evidenceValue.trim(),
 uploadedBy: activeWo.assignedTechnicianName,
 }),
 'Completion evidence attached to work order.'
 );
 };

 const handleSubmitCompletion = async () => {
 if (!activeWo) return;
 if (activeWo.evidence.length === 0) {
 setLocalError(
 'Attach at least one completion evidence record (thermal reading or photo) before submitting completion.'
 );
 return;
 }
 const partsUsed = (partsInput || activeWo.partsUsed.join(', '))
 .split(',')
 .map((s) => s.trim())
 .filter(Boolean);
 const actionsTaken = (actionsInput || activeWo.actionsTaken.join(', '))
 .split(',')
 .map((s) => s.trim())
 .filter(Boolean);

 await runAction(
 () =>
 onUpdateWorkOrder(activeWo.id, {
 status: 'completed',
 diagnosisNotes:
 diagnosisInput.trim() ||
 activeWo.diagnosisNotes ||
 'Cleared condensate airlock and verified ignition electrode & steady heating output.',
 partsUsed: partsUsed.length > 0 ? partsUsed : ['Ignition Electrode Seal'],
 actionsTaken:
 actionsTaken.length > 0
 ? actionsTaken
 : ['Cleared condensate siphon', 'Verified 1.5 bar pressure & radiator heat'],
 }),
 'Work order completed! Incident transitioned to AwaitingVerification for guest confirmation.'
 );
 };

 return (
 <div className="space-y-5">
 {/* Header & Technician Filter Bar */}
 <section className="bg-linen border border-ink/8 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
 <div>
 <h1 className="font-display text-base font-bold text-ink">
 Technician Field Workspace
 </h1>
 <p className="text-xs text-ink/60 mt-0.5">
 Mobile-first dispatch queue · Access codes, diagnostic checklists, safety guardrails & completion evidence
 </p>
 </div>

 <div className="flex items-center gap-2">
 <label htmlFor="tech-filter" className="text-xs text-ink/60 whitespace-nowrap">
 Technician
 </label>
 <select
 id="tech-filter"
 value={selectedTechFilter}
 onChange={(e) => setSelectedTechFilter(e.target.value)}
 className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 >
 <option value="all">All Berlin Technicians ({workOrders.length})</option>
 {technicians.map((t) => (
 <option key={t.id} value={t.id}>
 {t.name} · {t.company}
 </option>
 ))}
 </select>
 </div>
 </section>

 {filteredWorkOrders.length === 0 ? (
 <section className="bg-linen border border-ink/8 rounded-lg p-8 text-center">
 <Wrench className="w-6 h-6 text-ink/45 mx-auto mb-2" />
 <p className="font-display text-sm font-semibold text-ink">
 No work orders in this queue
 </p>
 <p className="mt-1 text-xs text-ink/60 max-w-md mx-auto">
 Trigger a heating incident from Incident Intelligence or the Customer Channel to watch
 Arbio generate a structured work order automatically.
 </p>
 </section>
 ) : (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
 {/* Left Queue: Touch-friendly Tap Rows */}
 <section className="lg:col-span-4 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-4 py-3 border-b border-ink/8 flex items-center justify-between">
 <span className="text-xs font-semibold text-ink">
 Assigned Work Orders
 </span>
 <span className="font-mono text-xs text-ink/60 tabular-nums">
 {filteredWorkOrders.length} total
 </span>
 </div>

 <div className="divide-y divide-ink/8">
 {filteredWorkOrders.map((wo) => {
 const isSelected = activeWo?.id === wo.id;
 const statusMeta = STATUS_LABELS[wo.status];
 return (
 <button
 key={wo.id}
 type="button"
 onClick={() => handleSelectWo(wo)}
 className={`w-full min-h-[64px] text-left px-4 py-3.5 transition-colors cursor-pointer ${
 isSelected ? 'bg-brass/10' : 'hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <span className="font-mono font-semibold text-ink tabular-nums">
 {wo.id} · {wo.propertyCode}
 </span>
 <span className={`text-[11px] font-medium ${statusMeta.colorClass}`}>
 {statusMeta.label}
 </span>
 </div>
 <p className="mt-1 text-xs font-medium text-ink/85 truncate">
 {wo.equipmentModel}
 </p>
 <div className="mt-1 text-[11px] text-ink/60 flex items-center justify-between gap-2">
 <span className="truncate">{wo.assignedTechnicianName}</span>
 <span className="font-mono tabular-nums shrink-0">
 {wo.evidence.length} evidence · €{wo.estimatedCostEur}
 </span>
 </div>
 </button>
 );
 })}
 </div>
 </section>

 {/* Right Detail Panel: Full Mobile-First Execution Surface */}
 {activeWo && (
 <section className="lg:col-span-8 bg-linen border border-ink/8 rounded-lg overflow-hidden divide-y divide-ink/8">
 {/* Work Order Header */}
 <div className="p-5 flex flex-wrap items-start justify-between gap-3">
 <div className="min-w-0">
 <div className="flex items-center gap-2 text-xs">
 <span className="font-mono font-semibold text-ink tabular-nums">
 {activeWo.id}
 </span>
 <span className="text-ink/25">·</span>
 <button
 type="button"
 onClick={() => onOpenIncident(activeWo.incidentId)}
 className="font-mono text-brass hover:underline cursor-pointer"
 >
 Incident {activeWo.incidentId}
 </button>
 </div>
 <h2 className="mt-1 font-display text-base font-bold text-ink">
 {activeWo.propertyName} ({activeWo.propertyCode})
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 {activeWo.buildingName ? `${activeWo.buildingName} · ` : ''}
 {activeWo.teamName} · Assigned to {activeWo.assignedTechnicianName}
 </p>
 </div>

 <div className="text-right shrink-0">
 <div className={`text-xs font-semibold ${STATUS_LABELS[activeWo.status].colorClass}`}>
 {STATUS_LABELS[activeWo.status].label}
 </div>
 <div className="mt-1 font-mono text-[11px] text-ink/60 tabular-nums">
 Priority {activeWo.priority.toUpperCase()} · Cap €{activeWo.estimatedCostEur}
 </div>
 </div>
 </div>

 {/* Status Action Bar (44px+ Thumb Targets) */}
 {activeWo.status !== 'completed' && (
 <div className="p-4 bg-ivory space-y-3">
 <div className="flex flex-wrap gap-2">
 {activeWo.status === 'assigned' && (
 <>
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 runAction(
 () => onUpdateWorkOrder(activeWo.id, { status: 'accepted' }),
 `Work order ${activeWo.id} accepted. Guest notified.`
 )
 }
 className="flex-1 min-h-[44px] px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
 >
 <CheckCircle2 className="w-4 h-4" />
 <span>Accept Assignment</span>
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={() => setShowRejectBox((v) => !v)}
 className="min-h-[44px] px-4 rounded-md border border-ink/8 bg-linen hover:bg-terracotta/12 text-terracotta text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <XCircle className="w-4 h-4" />
 <span>Reject / Re-route</span>
 </button>
 </>
 )}

 {activeWo.status === 'accepted' && (
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 runAction(
 () => onUpdateWorkOrder(activeWo.id, { status: 'in_progress' }),
 `Arrived on-site — work order ${activeWo.id} is now In Progress.`
 )
 }
 className="flex-1 min-h-[44px] px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Wrench className="w-4 h-4" />
 <span>Start On-Site Repair</span>
 </button>
 )}

 {(activeWo.status === 'in_progress' || activeWo.status === 'accepted') && (
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 runAction(
 () =>
 onUpdateWorkOrder(activeWo.id, {
 repairUnsuccessful: true,
 note:
 fieldNoteInput.trim() ||
 'Primary repair unsuccessful; escalating to senior HVAC specialist.',
 }),
 'Repair marked unsuccessful and escalated immediately to Human Operations.'
 )
 }
 className="min-h-[44px] px-4 rounded-md border border-ochre/40 bg-ochre/12 hover:bg-ochre/20 text-ochre text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <AlertTriangle className="w-4 h-4" />
 <span>Escalate Unsuccessful Repair</span>
 </button>
 )}
 </div>

 {showRejectBox && (
 <div className="flex flex-col sm:flex-row gap-2 pt-1">
 <input
 type="text"
 value={rejectReason}
 onChange={(e) => setRejectReason(e.target.value)}
 placeholder="Reason for declining (e.g., stuck on prior emergency call)..."
 className="flex-1 min-h-[44px] px-3 text-xs bg-linen border border-ink/8 rounded-md text-ink"
 />
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 runAction(
 () =>
 onUpdateWorkOrder(activeWo.id, {
 status: 'rejected',
 rejectionReason:
 rejectReason.trim() || 'Technician unavailable; auto-reassigning backup.',
 }),
 'Assignment declined; automatically reassigned to backup Berlin technician.'
 )
 }
 className="min-h-[44px] px-4 rounded-md bg-terracotta text-ivory text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Confirm Reject & Reassign
 </button>
 </div>
 )}
 </div>
 )}

 {/* Location, Access Instructions & Reported Symptoms */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
 <div className="space-y-2">
 <div className="font-semibold text-ink flex items-center gap-1.5">
 <MapPin className="w-3.5 h-3.5 text-brass" />
 <span>Location & Access Instructions</span>
 </div>
 <p className="text-ink font-medium">{activeWo.address}</p>
 <p className="text-ink/72 leading-relaxed flex items-start gap-1.5">
 <KeyRound className="w-3.5 h-3.5 text-ink/60 shrink-0 mt-0.5" />
 <span>{activeWo.accessInstructions}</span>
 </p>
 </div>

 <div className="space-y-2">
 <div className="font-semibold text-ink">
 Reported Symptoms & Equipment
 </div>
 <p className="text-ink/85 leading-relaxed">{activeWo.reportedSymptoms}</p>
 <p className="text-ink/60">
 Asset:{' '}
 <span className="font-medium text-ink">{activeWo.equipmentModel}</span> ·{' '}
 {activeWo.equipmentLocation}
 </p>
 </div>
 </div>

 {/* Safety Guardrails & Historical Context */}
 <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-ivory/50">
 <div className="space-y-1.5">
 <div className="font-semibold text-terracotta flex items-center gap-1.5">
 <ShieldAlert className="w-3.5 h-3.5" />
 <span>Safety Instructions</span>
 </div>
 <ul className="list-disc list-inside space-y-1 text-ink/85">
 {activeWo.safetyInstructions.map((s, i) => (
 <li key={i} className="leading-relaxed">
 {s}
 </li>
 ))}
 </ul>
 </div>

 <div className="space-y-1.5">
 <div className="font-semibold text-ink">
 Previous Property & Building Incidents
 </div>
 <ul className="list-disc list-inside space-y-1 text-ink/72">
 {activeWo.previousIncidentsSummary.map((h, i) => (
 <li key={i} className="leading-relaxed">
 {h}
 </li>
 ))}
 </ul>
 </div>
 </div>

 {/* Interactive Diagnostic Checklist */}
 <div className="p-5 space-y-3">
 <div className="flex items-center justify-between text-xs">
 <span className="font-semibold text-ink flex items-center gap-1.5">
 <ClipboardCheck className="w-3.5 h-3.5 text-brass" />
 <span>Diagnostic Checklist</span>
 </span>
 <span className="font-mono text-ink/60 tabular-nums">
 {activeWo.diagnosticChecklist.filter((c) => c.completed).length}/
 {activeWo.diagnosticChecklist.length} complete
 </span>
 </div>

 <div className="divide-y divide-ink/8">
 {activeWo.diagnosticChecklist.map((item) => (
 <button
 key={item.id}
 type="button"
 disabled={isBusy || activeWo.status === 'completed'}
 onClick={() =>
 runAction(
 () =>
 onUpdateWorkOrder(activeWo.id, {
 checklistItemId: item.id,
 checklistCompleted: !item.completed,
 }),
 `Checklist step updated.`
 )
 }
 className="w-full min-h-[44px] py-2 flex items-start gap-2.5 text-left text-xs cursor-pointer disabled:opacity-60"
 >
 {item.completed ? (
 <CheckSquare className="w-4 h-4 text-sage shrink-0 mt-0.5" />
 ) : (
 <Square className="w-4 h-4 text-ink/45 shrink-0 mt-0.5" />
 )}
 <span
 className={
 item.completed
 ? 'line-through text-ink/45'
 : 'text-ink leading-relaxed'
 }
 >
 {item.step}
 </span>
 </button>
 ))}
 </div>
 </div>

 {/* Diagnosis, Parts, Actions & Evidence Form */}
 <div className="p-5 space-y-4">
 <div className="text-xs font-semibold text-ink">
 Field Diagnosis, Parts Used & Completion Evidence
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
 <div className="md:col-span-2">
 <label className="text-ink/60 font-medium">Root Cause Diagnosis</label>
 <textarea
 rows={2}
 value={diagnosisInput || activeWo.diagnosisNotes}
 onChange={(e) => setDiagnosisInput(e.target.value)}
 placeholder="e.g., Condensate trap airlock + oxidized Q4-2024 ignition electrode..."
 className="mt-1 w-full px-3 py-2 text-xs bg-linen border border-ink/8 rounded-md text-ink"
 />
 </div>

 <div>
 <label className="text-ink/60 font-medium">Parts Used (comma-separated)</label>
 <input
 type="text"
 value={partsInput}
 onChange={(e) => setPartsInput(e.target.value)}
 placeholder="Vaillant Electrode Kit, Siphon Seal"
 className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-3 text-xs bg-linen border border-ink/8 rounded-md text-ink"
 />
 </div>

 <div>
 <label className="text-ink/60 font-medium">Actions Taken (comma-separated)</label>
 <input
 type="text"
 value={actionsInput}
 onChange={(e) => setActionsInput(e.target.value)}
 placeholder="Flushed condensate trap, Tested burn cycle"
 className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-3 text-xs bg-linen border border-ink/8 rounded-md text-ink"
 />
 </div>

 <div className="md:col-span-2 flex flex-col sm:flex-row gap-2">
 <input
 type="text"
 value={fieldNoteInput}
 onChange={(e) => setFieldNoteInput(e.target.value)}
 placeholder="Add timestamped technician field note..."
 className="flex-1 min-h-[44px] sm:min-h-[38px] px-3 text-xs bg-linen border border-ink/8 rounded-md text-ink"
 />
 <button
 type="button"
 disabled={isBusy || activeWo.status === 'completed'}
 onClick={handleSaveNotesAndParts}
 className="min-h-[44px] sm:min-h-[38px] px-4 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink cursor-pointer whitespace-nowrap shrink-0"
 >
 Save Field Record
 </button>
 </div>
 </div>

 {/* Completion Evidence Upload */}
 <div className="pt-3 border-t border-ink/8 space-y-3">
 <div className="flex items-center justify-between text-xs">
 <span className="font-semibold text-ink flex items-center gap-1.5">
 <Camera className="w-3.5 h-3.5 text-brass" />
 <span>Required Completion Evidence ({activeWo.evidence.length} attached)</span>
 </span>
 </div>

 {activeWo.evidence.length > 0 && (
 <ul className="divide-y divide-ink/8 border border-ink/8 rounded-md">
 {activeWo.evidence.map((ev) => (
 <li key={ev.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
 <div className="min-w-0">
 <span className="font-medium text-ink">{ev.label}</span>
 <span className="text-ink/60"> — {ev.valueOrUrl}</span>
 </div>
 <span className="font-mono text-[11px] text-sage shrink-0">
 {ev.kind}
 </span>
 </li>
 ))}
 </ul>
 )}

 {activeWo.status !== 'completed' && (
 <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
 <select
 value={evidenceKind}
 onChange={(e) =>
 setEvidenceKind(e.target.value as EvidenceAttachment['kind'])
 }
 className="sm:col-span-3 min-h-[44px] sm:min-h-[38px] px-2.5 bg-linen border border-ink/8 rounded-md text-ink"
 >
 <option value="thermal_reading">Thermal Reading</option>
 <option value="photo">Repair Photo</option>
 <option value="pressure_gauge">Pressure Gauge</option>
 <option value="note">Verification Note</option>
 </select>
 <input
 type="text"
 value={evidenceLabel}
 onChange={(e) => setEvidenceLabel(e.target.value)}
 placeholder="Evidence label"
 className="sm:col-span-4 min-h-[44px] sm:min-h-[38px] px-2.5 bg-linen border border-ink/8 rounded-md text-ink"
 />
 <input
 type="text"
 value={evidenceValue}
 onChange={(e) => setEvidenceValue(e.target.value)}
 placeholder="Reading or photo reference"
 className="sm:col-span-3 min-h-[44px] sm:min-h-[38px] px-2.5 bg-linen border border-ink/8 rounded-md text-ink"
 />
 <button
 type="button"
 disabled={isBusy}
 onClick={handleAttachEvidence}
 className="sm:col-span-2 min-h-[44px] sm:min-h-[38px] px-3 rounded-md bg-ink hover:bg-ink/88 text-ivory font-medium cursor-pointer whitespace-nowrap"
 >
 Attach
 </button>
 </div>
 )}
 </div>

 {localError && (
 <div className="p-3 rounded-md bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {localError}
 </div>
 )}
 {localNotice && (
 <div className="p-3 rounded-md bg-sage/12 border border-sage/30 text-xs text-sage">
 {localNotice}
 </div>
 )}

 {/* Primary Thumb-Zone Completion CTA */}
 {activeWo.status !== 'completed' && (
 <div className="pt-2">
 <button
 type="button"
 disabled={isBusy}
 onClick={handleSubmitCompletion}
 className="w-full min-h-[48px] px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
 >
 {isBusy ? (
 <Loader2 className="w-4 h-4 animate-spin" />
 ) : (
 <CheckCircle2 className="w-4 h-4" />
 )}
 <span>Submit Work Completion & Request Guest Confirmation</span>
 </button>
 </div>
 )}
 </div>
 </section>
 )}
 </div>
 )}
 </div>
 );
}
