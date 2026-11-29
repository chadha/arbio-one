import { useEffect, useState } from 'react';
import {
 ArrowRightLeft,
 BookMarked,
 Check,
 CheckCircle,
 Copy,
 Loader2,
 MessageSquare,
 ThumbsDown,
 ThumbsUp,
 Wrench,
} from 'lucide-react';
import type {
 CognitiveMemoryStatus,
 Incident,
 Property,
 Reservation,
 TribalMemoryCard,
} from '../../shared/types';

interface OperationsPanelProps {
 incident: Incident | null;
 property: Property | undefined;
 reservation: Reservation | undefined;
 cognitiveMemory: CognitiveMemoryStatus;
 isBusy: boolean;
 memorySyncNotice: string | null;
 onEscalateManual: () => void;
 onTriggerDynamicHandoff: () => void;
 onMarkResolved: () => void;
 onDraftMemory: () => void;
 onCommitMemory: (
 card: Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'>
 ) => void;
 onSubmitFeedback: (
 rating: 'helpful' | 'needs_adjustment',
 role: 'ops_copilot' | 'technician'
 ) => void;
}

type RolePerspective = 'ops' | 'technician' | 'owner';

export function OperationsPanel({
 incident,
 property,
 reservation,
 cognitiveMemory,
 isBusy,
 memorySyncNotice,
 onEscalateManual,
 onTriggerDynamicHandoff,
 onMarkResolved,
 onDraftMemory,
 onCommitMemory,
 onSubmitFeedback,
}: OperationsPanelProps) {
 const [roleView, setRoleView] = useState<RolePerspective>('ops');
 const [messageLang, setMessageLang] = useState<'de' | 'en'>('de');
 const [copiedKey, setCopiedKey] = useState<'whatsapp' | 'owner' | null>(null);
 const [slaRemainingText, setSlaRemainingText] = useState<string>('--:--');
 const [editableDraft, setEditableDraft] = useState<
 Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'> | null
 >(null);

 useEffect(() => {
 setEditableDraft(incident?.draftMemoryCard ?? null);
 }, [incident?.id, incident?.draftMemoryCard]);

 useEffect(() => {
 if (!incident?.ticket || incident.status === 'resolved') {
 setSlaRemainingText(incident?.status === 'resolved' ? 'Completed' : '--:--');
 return;
 }

 const updateTimer = () => {
 const deadline = new Date(incident.ticket!.slaDeadlineIso).getTime();
 const diffSec = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
 const mins = Math.floor(diffSec / 60);
 const secs = diffSec % 60;
 setSlaRemainingText(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
 };

 updateTimer();
 const interval = window.setInterval(updateTimer, 1000);
 return () => window.clearInterval(interval);
 }, [incident?.ticket, incident?.status]);

 if (!incident) {
 return (
 <section className="flex flex-col bg-linen border border-ink/8 rounded-lg min-h-[620px] lg:h-[calc(100vh-104px)] overflow-hidden">
 <div className="px-4 py-3.5 border-b border-ink/8">
 <h2 className="font-display text-sm font-semibold text-ink">
 Role Workflows & Learning Loop
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Ops Team · WhatsApp Tech · Owner Brief · Cognee Memory
 </p>
 </div>
 <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
 <p className="font-display text-sm font-semibold text-ink">
 Adopted by Design — Role-Native Execution
 </p>
 <p className="mt-1.5 text-xs text-ink/60 max-w-xs leading-relaxed">
 Once an incident is triaged, switch seamlessly between Ops Orchestration, the
 Technician Field Brief, and a PII-safe Property Owner Update.
 </p>
 </div>
 </section>
 );
 }

 const ticket = incident.ticket;
 const primaryAsset = property?.assets[0];

 return (
 <section className="flex flex-col bg-linen border border-ink/8 rounded-lg min-h-[620px] lg:h-[calc(100vh-104px)] overflow-hidden">
 <div className="px-4 py-3 border-b border-ink/8 space-y-2.5">
 <div className="flex items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Role Workflows & Learning Loop
 </h2>
 <p className="text-xs text-ink/60 mt-0.5 font-mono tabular-nums">
 {ticket ? `${ticket.id} · SLA ${slaRemainingText}` : 'Autonomous Resolution Path'}
 </p>
 </div>
 <span
 className={`text-xs font-medium whitespace-nowrap shrink-0 ${
 incident.status === 'resolved'
 ? 'text-sage'
 : ticket
 ? 'text-ochre'
 : 'text-brass'
 }`}
 >
 {incident.status === 'resolved'
 ? 'Verified Fixed'
 : ticket
 ? 'Dispatched'
 : 'Self-Service'}
 </span>
 </div>

 {/* Adopted by Design: Role-Specific View Switcher */}
 <div className="grid grid-cols-3 p-0.5 bg-stone rounded-md">
 {(
 [
 { id: 'ops', label: 'Ops Team' },
 { id: 'technician', label: 'WhatsApp Tech' },
 { id: 'owner', label: 'Owner Brief' },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setRoleView(tab.id)}
 className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap truncate ${
 roleView === tab.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>

 <div className="flex-1 overflow-y-auto divide-y divide-ink/8">
 {/* ROLE 1: OPS TEAM ORCHESTRATION */}
 {roleView === 'ops' && (
 <div className="p-4 space-y-3">
 <h3 className="text-xs font-semibold text-ink">
 01. Ownership & Escalation Controls
 </h3>

 {ticket ? (
 <div className="space-y-3">
 <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
 <div className="col-span-2">
 <dt className="text-ink/60">Current Ticket Owner</dt>
 <dd className="font-medium text-ink mt-0.5">
 {ticket.ownerName} · {ticket.ownerCompany}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">ETA / Fee</dt>
 <dd className="font-mono font-medium text-ink tabular-nums mt-0.5">
 {ticket.etaMinutes} min · €{ticket.estimatedCostEur}
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">SLA Countdown</dt>
 <dd className="font-mono font-medium text-ochre tabular-nums mt-0.5">
 {slaRemainingText}
 </dd>
 </div>
 </dl>

 {ticket.handoffs.length > 0 && (
 <div className="pt-1">
 <div className="text-[11px] font-medium text-ink/60 mb-1.5">
 Ownership Chain ({ticket.handoffs.length})
 </div>
 <ol className="space-y-2">
 {ticket.handoffs.map((h) => (
 <li
 key={h.id}
 className="text-xs text-ink/85 pb-2 border-b border-ink/8 last:border-b-0 last:pb-0"
 >
 <div className="flex items-center justify-between gap-2 font-medium text-ink">
 <span className="truncate">{h.toOwner}</span>
 <span className="font-mono text-[11px] text-ink/45 tabular-nums shrink-0">
 {new Date(h.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 })}
 </span>
 </div>
 <p className="text-[11px] text-ink/60 mt-0.5">
 From {h.fromOwner} — {h.reason}
 </p>
 </li>
 ))}
 </ol>
 </div>
 )}

 {incident.status !== 'resolved' && (
 <div className="space-y-2 pt-1">
 <button
 type="button"
 disabled={isBusy}
 onClick={onTriggerDynamicHandoff}
 className="w-full py-2 px-3.5 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-ink text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <ArrowRightLeft className="w-3.5 h-3.5 text-ochre" />
 <span>Simulate Tech Timeout (Re-Assign)</span>
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={onMarkResolved}
 className="w-full py-2 px-3.5 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <CheckCircle className="w-3.5 h-3.5" />
 <span>Confirm Guest Fixed & Close</span>
 </button>
 </div>
 )}
 </div>
 ) : (
 <div className="space-y-3">
 <p className="text-xs text-ink/72 leading-relaxed">
 {incident.status === 'resolved'
 ? 'Resolved autonomously without dispatching a technician. Full call-out fee saved.'
 : 'Currently handled via guided guest self-service. Escalate manually anytime if on-site work is needed.'}
 </p>

 {incident.status !== 'resolved' && (
 <div className="space-y-2">
 <button
 type="button"
 disabled={isBusy}
 onClick={onEscalateManual}
 className="w-full py-2 px-3.5 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-ink text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <Wrench className="w-3.5 h-3.5 text-terracotta" />
 <span>Escalate & Dispatch Technician</span>
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={onMarkResolved}
 className="w-full py-2 px-3.5 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <CheckCircle className="w-3.5 h-3.5" />
 <span>Verify Fixed Autonomously</span>
 </button>
 </div>
 )}
 </div>
 )}
 </div>
 )}

 {/* ROLE 2: WHATSAPP FIELD TECHNICIAN BRIEF (DE / EN) */}
 {roleView === 'technician' && (() => {
 const faultCode = incident.diagnosis?.detectedErrorCode ?? 'FAULT';
 const deviceName = incident.diagnosis?.detectedDevice ?? primaryAsset?.model ?? 'Equipment';
 const whatsappText =
 messageLang === 'de'
 ? `Hallo ${ticket?.ownerName?.split(' ')[0] ?? 'Team'}, Arbio Einsatz ${property?.code ?? ''} (${property?.address ?? 'Berlin'}).\nGerät: ${deviceName} (${primaryAsset?.locationInUnit ?? 'Wohnung'}).\nFehler: ${faultCode} — ${incident.diagnosis?.rootCause ?? incident.title}.\nZugang: ${property?.accessType ?? 'Smart Lock'} (Code aktiv, bitte kurz bestätigen).${primaryAsset?.knownQuirk ? `\nObjekt-Hinweis: ${primaryAsset.knownQuirk}` : ''}\nBudget freigegeben bis €${ticket?.estimatedCostEur ?? incident.policy?.autoApproveBudgetLimitEur ?? 150}. Danke!`
 : `Hi ${ticket?.ownerName?.split(' ')[0] ?? 'team'}, Arbio dispatch for ${property?.code ?? ''} (${property?.address ?? 'Berlin'}).\nAsset: ${deviceName} (${primaryAsset?.locationInUnit ?? 'in unit'}).\nFault: ${faultCode} — ${incident.diagnosis?.rootCause ?? incident.title}.\nAccess: ${property?.accessType ?? 'Smart Lock'} (temporary PIN active, reply with ETA).${primaryAsset?.knownQuirk ? `\nBuilding note: ${primaryAsset.knownQuirk}` : ''}\nPre-approved up to €${ticket?.estimatedCostEur ?? incident.policy?.autoApproveBudgetLimitEur ?? 150}. Thanks!`;

 const copyWhatsApp = () => {
 navigator.clipboard.writeText(whatsappText).catch(() => {});
 setCopiedKey('whatsapp');
 window.setTimeout(() => setCopiedKey(null), 1800);
 };

 return (
 <div className="p-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink flex items-center gap-1.5">
 <MessageSquare className="w-3.5 h-3.5 text-sage" />
 <span>WhatsApp Field Dispatch</span>
 </h3>
 <div className="flex items-center gap-1">
 {(['de', 'en'] as const).map((lang) => (
 <button
 key={lang}
 type="button"
 onClick={() => setMessageLang(lang)}
 className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded border cursor-pointer ${
 messageLang === lang
 ? 'bg-ink border-ink text-ivory'
 : 'bg-linen border-ink/8 text-ink/60'
 }`}
 >
 {lang}
 </button>
 ))}
 </div>
 </div>

 <div className="p-3 rounded-md bg-ivory border border-ink/8 space-y-2">
 <div className="flex items-center justify-between text-[11px] text-ink/60">
 <span>PII Masked · Unit Scoped</span>
 <button
 type="button"
 onClick={copyWhatsApp}
 className="inline-flex items-center gap-1 text-brass font-medium hover:underline cursor-pointer"
 >
 {copiedKey === 'whatsapp' ? (
 <>
 <Check className="w-3 h-3 text-sage" />
 <span className="text-sage">Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3 h-3" />
 <span>Copy WhatsApp</span>
 </>
 )}
 </button>
 </div>
 <pre className="whitespace-pre-wrap font-sans text-xs text-ink leading-relaxed">
 {whatsappText}
 </pre>
 </div>

 {incident.status !== 'resolved' && (
 <button
 type="button"
 disabled={isBusy}
 onClick={onMarkResolved}
 className="w-full py-2 px-3.5 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <CheckCircle className="w-3.5 h-3.5" />
 <span>Mark On-Site Repair Verified</span>
 </button>
 )}
 </div>
 );
 })()}

 {/* ROLE 3: PROPERTY OWNER RETENTION & PMS REVENUE BRIEF */}
 {roleView === 'owner' && (() => {
 const pms = property?.pmsPlatform ?? 'Smoobu';
 const adr = property?.nightlyRateEur ?? 220;
 const bookingVal = reservation?.bookingValueEur ?? adr * 3;
 const otaPenaltyRisk = Math.round(adr * 2.5);
 const pricingAction =
 incident.status === 'resolved'
 ? `Keep ${pms} dynamic ADR €${adr}/night live — stay & 4.9★ ranking protected.`
 : ticket
 ? `Hold ${pms} instant-book for tonight until technician confirms ${incident.diagnosis?.detectedErrorCode ?? 'repair'} cleared.`
 : `Keep ${pms} pricing active (€${adr} ADR) — guided self-fix avoids €${bookingVal} refund exposure.`;

 const ownerMessage =
 messageLang === 'de'
 ? `Kurzes Update zu ${property?.name ?? property?.code} (${pms}): Heute trat eine Meldung (${incident.diagnosis?.detectedErrorCode ?? 'Technik'}) auf. Unser Team hat den Vorfall sofort abgesichert — die laufende Buchung (€${bookingVal}) bleibt geschützt.${ticket ? ` Ein Fachbetrieb ist bereits koordiniert (Kostenrahmen €${ticket.estimatedCostEur}).` : ' Keine Handwerkerkosten entstanden (€0).'} ${incident.portfolioCorrelation ? 'Da das Modell in mehreren Objekten auffällig ist, prüfen wir parallel eine präventive Hersteller-Garantie.' : ''}`
 : `Quick update on ${property?.name ?? property?.code} (${pms}): We handled a ${incident.diagnosis?.detectedErrorCode ?? 'technical'} alert today while keeping the active stay (€${bookingVal}) and OTA review score protected.${ticket ? ` A vetted Berlin specialist is dispatched (approved €${ticket.estimatedCostEur}).` : ' Resolved without a call-out charge (€0 owner cost).'} ${incident.portfolioCorrelation ? 'We also flagged this equipment batch for supplier warranty review.' : ''}`;

 const copyOwnerUpdate = () => {
 navigator.clipboard.writeText(ownerMessage).catch(() => {});
 setCopiedKey('owner');
 window.setTimeout(() => setCopiedKey(null), 1800);
 };

 return (
 <div className="p-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 Owner Retention & PMS Revenue Brief
 </h3>
 <div className="flex items-center gap-1">
 {(['de', 'en'] as const).map((lang) => (
 <button
 key={lang}
 type="button"
 onClick={() => setMessageLang(lang)}
 className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded border cursor-pointer ${
 messageLang === lang
 ? 'bg-ink border-ink text-ivory'
 : 'bg-linen border-ink/8 text-ink/60'
 }`}
 >
 {lang}
 </button>
 ))}
 </div>
 </div>

 <dl className="grid grid-cols-2 gap-3 text-xs">
 <div>
 <dt className="text-ink/60">PMS & Unit ADR</dt>
 <dd className="font-mono font-medium text-ink tabular-nums mt-0.5">
 {pms} · €{adr}/night ({property?.occupancyPct ?? 86}% occ.)
 </dd>
 </div>
 <div>
 <dt className="text-ink/60">Revenue Protected</dt>
 <dd className="font-mono font-medium text-sage tabular-nums mt-0.5">
 €{bookingVal} stay + €{otaPenaltyRisk} OTA risk
 </dd>
 </div>
 <div className="col-span-2">
 <dt className="text-ink/60">Dynamic Pricing / Channel Action</dt>
 <dd className="text-ink font-medium mt-0.5 leading-relaxed">
 {pricingAction}
 </dd>
 </div>
 </dl>

 <div className="p-3 rounded-md bg-ivory border border-ink/8 space-y-1.5">
 <div className="flex items-center justify-between text-[11px]">
 <span className="text-sage font-medium">
 Guest PII Masked · {property?.ownerGroup ?? 'Owner Account'}
 </span>
 <button
 type="button"
 onClick={copyOwnerUpdate}
 className="inline-flex items-center gap-1 text-brass font-medium hover:underline cursor-pointer"
 >
 {copiedKey === 'owner' ? (
 <>
 <Check className="w-3 h-3 text-sage" />
 <span className="text-sage">Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3 h-3" />
 <span>Copy Update</span>
 </>
 )}
 </button>
 </div>
 <p className="text-xs text-ink/85 leading-relaxed">{ownerMessage}</p>
 </div>
 </div>
 );
 })()}

 {/* Adopted by Design: Usefulness Feedback Loop */}
 <div className="px-4 py-3 bg-ivory/70 flex items-center justify-between gap-2">
 <div className="text-[11px] text-ink/72">
 {incident.adoptionFeedback ? (
 <span>
 Feedback logged:{' '}
 <strong className="text-ink capitalize">
 {incident.adoptionFeedback.rating.replace('_', ' ')}
 </strong>
 </span>
 ) : (
 <span>Was this AI brief actionable?</span>
 )}
 </div>
 <div className="flex items-center gap-1.5 shrink-0">
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 onSubmitFeedback('helpful', roleView === 'technician' ? 'technician' : 'ops_copilot')
 }
 className={`px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
 incident.adoptionFeedback?.rating === 'helpful'
 ? 'bg-sage/12 border-sage/40 text-sage'
 : 'bg-linen border-ink/8 text-ink/72 hover:text-ink'
 }`}
 >
 <ThumbsUp className="w-3 h-3" />
 <span>Helpful</span>
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 onSubmitFeedback(
 'needs_adjustment',
 roleView === 'technician' ? 'technician' : 'ops_copilot'
 )
 }
 className={`px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
 incident.adoptionFeedback?.rating === 'needs_adjustment'
 ? 'bg-ochre/12 border-ochre/40 text-ochre'
 : 'bg-linen border-ink/8 text-ink/72 hover:text-ink'
 }`}
 >
 <ThumbsDown className="w-3 h-3" />
 <span>Adjust</span>
 </button>
 </div>
 </div>

 {/* Section 2: Organizational Learning Loop -> Cognee Cloud Write-Back */}
 <div className="p-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink">
 02. Organizational Learning ({cognitiveMemory.engine})
 </h3>
 {incident.memoryCommittedId ? (
 <span className="text-xs font-medium text-sage whitespace-nowrap shrink-0">
 {cognitiveMemory.connected && incident.outcomeMemorySyncedLive !== false
 ? 'Synced to Cognee'
 : 'Mapped to ORG'}
 </span>
 ) : (
 <span className="font-mono text-[11px] text-ink/60 tabular-nums whitespace-nowrap shrink-0">
 {cognitiveMemory.syncedPlaybooks}/{cognitiveMemory.totalPlaybooks} synced
 </span>
 )}
 </div>

 <p className="text-xs text-ink/72 leading-relaxed">
 Turn this verified resolution into a reusable apartment playbook so the next incident
 resolves faster or is prevented portfolio-wide.
 </p>

 {!editableDraft && !incident.memoryCommittedId && (
 <button
 type="button"
 disabled={isBusy}
 onClick={onDraftMemory}
 className="w-full py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 {isBusy ? (
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 ) : (
 <BookMarked className="w-3.5 h-3.5" />
 )}
 <span>Draft Tribal Knowledge Card</span>
 </button>
 )}

 {editableDraft && !incident.memoryCommittedId && (
 <div className="space-y-2.5 pt-1">
 <div>
 <label className="text-[11px] font-medium text-ink/60">
 Playbook Title
 </label>
 <input
 type="text"
 value={editableDraft.title}
 onChange={(e) =>
 setEditableDraft({ ...editableDraft, title: e.target.value })
 }
 className="mt-1 w-full px-2.5 py-1.5 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 />
 </div>

 <div>
 <label className="text-[11px] font-medium text-ink/60">
 Verified Resolution Steps
 </label>
 <textarea
 rows={3}
 value={editableDraft.verifiedResolution}
 onChange={(e) =>
 setEditableDraft({
 ...editableDraft,
 verifiedResolution: e.target.value,
 })
 }
 className="mt-1 w-full px-2.5 py-1.5 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 />
 </div>

 <div>
 <label className="text-[11px] font-medium text-ink/60">
 Safety Guardrail
 </label>
 <input
 type="text"
 value={editableDraft.safetyNote}
 onChange={(e) =>
 setEditableDraft({ ...editableDraft, safetyNote: e.target.value })
 }
 className="mt-1 w-full px-2.5 py-1.5 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 />
 </div>

 <button
 type="button"
 disabled={isBusy}
 onClick={() => onCommitMemory(editableDraft)}
 className="w-full py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 {isBusy ? (
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 ) : (
 <BookMarked className="w-3.5 h-3.5" />
 )}
 <span>Commit to Cognee Cloud</span>
 </button>
 </div>
 )}

 {memorySyncNotice && (
 <div className="p-2.5 rounded-md bg-sage/12 border border-sage/30 text-xs text-sage">
 {memorySyncNotice}
 </div>
 )}
 </div>
 </div>
 </section>
 );
}
