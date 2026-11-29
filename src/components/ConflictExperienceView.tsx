import { useEffect, useRef, useState } from 'react';
import {
 ArrowRight,
 AudioLines,
 CheckCircle2,
 Clock,
 Mic,
 MicOff,
 Send,
 ShieldCheck,
 Volume2,
} from 'lucide-react';
import type {
 ConflictTicket,
 ConflictTicketState,
} from '../../shared/conflictTypes';
import type { ConflictContextPayload } from '../hooks/useConflictEngine';
import { GuestJourneyView } from './GuestJourneyView';
import { TrustGateTimelinePanel } from './TrustGateTimelinePanel';

interface ConflictExperienceViewProps {
 context: ConflictContextPayload | null;
 tickets: ConflictTicket[];
 selectedTicketId: string | null;
 onSelectTicket: (id: string | null) => void;
 isMutating: boolean;
 error: string | null;
 onSubmitComplaint: (params: {
 complaint: string;
 customerId: string;
 apartmentId?: string;
 bookingId?: string;
 channel?: 'chat' | 'voice';
 }) => Promise<ConflictTicket | null>;
 onSendFollowUp: (ticketId: string, message: string, channel?: 'chat' | 'voice') => Promise<void>;
 onOpenOperationsCockpit: (ticketId?: string) => void;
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
 prefillDraft?: { engine: 'guest' | 'owner'; message: string; nonce: number } | null;
}

const PROGRESS_MILESTONES: Array<{ key: string; label: string; states: ConflictTicketState[] }> = [
 { key: 'intake', label: '01. Submitted', states: ['Submitted'] },
 {
 key: 'investigate',
 label: '02. Evidence & Analysis',
 states: ['Investigating', 'EvidencePending', 'RecommendationReady'],
 },
 { key: 'approval', label: '03. Manager Review', states: ['AwaitingApproval'] },
 { key: 'execute', label: '04. Authorized Action', states: ['Approved', 'Executing', 'ExecutionFailed'] },
 { key: 'resolved', label: '05. Resolved & Learned', states: ['Resolved', 'Learning', 'Closed'] },
];

function getMilestoneIndex(state: ConflictTicketState): number {
 if (state === 'Rejected') return 2;
 const idx = PROGRESS_MILESTONES.findIndex((m) => m.states.includes(state));
 return idx >= 0 ? idx : 0;
}

function formatStateLabel(state: ConflictTicketState): string {
 switch (state) {
 case 'AwaitingApproval':
 return 'Awaiting Manager Approval';
 case 'EvidencePending':
 return 'Additional Info Requested';
 case 'RecommendationReady':
 return 'Proposal Ready';
 case 'ExecutionFailed':
 return 'Execution Retry Needed';
 default:
 return state;
 }
}

function getStateTextClass(state: ConflictTicketState): string {
 if (state === 'Closed' || state === 'Resolved' || state === 'Learning') return 'text-sage';
 if (state === 'AwaitingApproval' || state === 'EvidencePending') return 'text-ochre';
 if (state === 'Rejected' || state === 'ExecutionFailed') return 'text-terracotta';
 return 'text-ink';
}

export function ConflictExperienceView({
 context,
 tickets,
 selectedTicketId,
 onSelectTicket,
 isMutating,
 error,
 onSubmitComplaint,
 onSendFollowUp,
 onOpenOperationsCockpit,
 onInitiateTrustGate,
 onTriggerVoiceFallback,
 onCheckTrustGateOtp,
 prefillDraft,
}: ConflictExperienceViewProps) {
 const [experienceSubView, setExperienceSubView] = useState<'resolution' | 'guest_journey'>('resolution');
 const [selectedCustomerId, setSelectedCustomerId] = useState<string>('own-lindner-01');
 const [complaintText, setComplaintText] = useState<string>('');
 const [followUpText, setFollowUpText] = useState<string>('');
 const [isListening, setIsListening] = useState<boolean>(false);
 const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
 const recognitionRef = useRef<any>(null);

 const selectedTicket = selectedTicketId
 ? tickets.find((t) => t.id === selectedTicketId) ?? null
 : null;

 const activeCustomer =
 context?.customers.find((c) => c.id === selectedCustomerId) ?? context?.customers[0];

 const customerApartment = context?.apartments.find((a) =>
 activeCustomer?.type === 'owner'
 ? a.ownerId === activeCustomer.id
 : a.id === 'apt-ber-108'
 );
 const customerBooking = context?.bookings.find(
 (b) => b.apartmentId === customerApartment?.id
 );

 // Pre-fill the reference demo complaint on first load for effortless demoing
 useEffect(() => {
 if (context?.demoPrompts.ownerReference && !complaintText && tickets.length === 0 && !prefillDraft) {
 setComplaintText(context.demoPrompts.ownerReference);
 }
 }, [context, complaintText, tickets.length, prefillDraft]);

 // Apply scenario prefill launched from the Arbio One Playbook
 useEffect(() => {
 if (!prefillDraft) return;
 setSelectedCustomerId(prefillDraft.engine === 'owner' ? 'own-lindner-01' : 'gst-weber-02');
 onSelectTicket(null);
 setComplaintText(prefillDraft.message);
 }, [prefillDraft, onSelectTicket]);

 const handleLoadPersonaPreset = (customerId: string) => {
 setSelectedCustomerId(customerId);
 onSelectTicket(null);
 if (customerId === 'own-lindner-01' && context?.demoPrompts.ownerReference) {
 setComplaintText(context.demoPrompts.ownerReference);
 } else if (customerId === 'gst-weber-02' && context?.demoPrompts.guestDispute) {
 setComplaintText(context.demoPrompts.guestDispute);
 }
 };

 const handleToggleVoiceInput = () => {
 const SpeechRec =
 (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
 if (!SpeechRec) return;

 if (isListening && recognitionRef.current) {
 recognitionRef.current.stop();
 setIsListening(false);
 return;
 }

 const rec = new SpeechRec();
 rec.lang = 'en-US';
 rec.interimResults = false;
 rec.onresult = (event: any) => {
 const transcript = event?.results?.[0]?.[0]?.transcript;
 if (transcript) {
 if (selectedTicket) {
 setFollowUpText((prev) => (prev ? `${prev} ${transcript}` : transcript));
 } else {
 setComplaintText((prev) => (prev ? `${prev} ${transcript}` : transcript));
 }
 }
 setIsListening(false);
 };
 rec.onerror = () => setIsListening(false);
 rec.onend = () => setIsListening(false);
 recognitionRef.current = rec;
 setIsListening(true);
 rec.start();
 };

 const handleSpeakMessage = async (msgId: string, text: string) => {
 setSpeakingMsgId(msgId);
 try {
 const res = await fetch('/api/voice/tts', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ text: text.slice(0, 500) }),
 });
 const contentType = res.headers.get('content-type') || '';
 if (contentType.startsWith('audio/')) {
 const blob = await res.blob();
 const url = URL.createObjectURL(blob);
 const audio = new Audio(url);
 audio.onended = () => {
 URL.revokeObjectURL(url);
 setSpeakingMsgId(null);
 };
 await audio.play();
 return;
 }
 } catch {
 // Fallback to browser SpeechSynthesis below
 }

 if ('speechSynthesis' in window) {
 window.speechSynthesis.cancel();
 const utter = new SpeechSynthesisUtterance(text.slice(0, 420));
 utter.onend = () => setSpeakingMsgId(null);
 window.speechSynthesis.speak(utter);
 } else {
 setSpeakingMsgId(null);
 }
 };

 const handleCreateTicket = async (e: React.FormEvent) => {
 e.preventDefault();
 if (!complaintText.trim() || !activeCustomer) return;
 const created = await onSubmitComplaint({
 complaint: complaintText.trim(),
 customerId: activeCustomer.id,
 apartmentId: customerApartment?.id,
 bookingId: customerBooking?.id,
 channel: isListening ? 'voice' : 'chat',
 });
 if (created) {
 onSelectTicket(created.id);
 setComplaintText('');
 }
 };

 const handleReplySubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 if (!selectedTicket || !followUpText.trim()) return;
 const msg = followUpText.trim();
 setFollowUpText('');
 await onSendFollowUp(selectedTicket.id, msg, 'chat');
 };

 const activeMilestoneIdx = selectedTicket ? getMilestoneIndex(selectedTicket.state) : -1;

 return (
 <div className="max-w-[1360px] mx-auto space-y-6">
 {/* Central Product Positioning Header */}
 <div className="space-y-5 pb-5 border-b border-ink/8">
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
 <div className="max-w-3xl">
 <p className="text-xs font-medium text-sage">
 Arbio One · Governed Resolution Intelligence
 </p>
 <h1 className="font-display text-2xl md:text-[28px] font-semibold text-ink tracking-tight leading-tight mt-1.5">
 We are not automating conversations.
 </h1>
 <p className="text-sm md:text-[15px] text-ink/85 font-medium mt-1.5 leading-relaxed">
 We are converting conversations into governed business decisions, operational actions
 and reusable organizational intelligence.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-3 shrink-0">
 <div className="inline-flex items-center p-1 bg-stone rounded-lg">
 <button
 type="button"
 onClick={() => setExperienceSubView('resolution')}
 className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 experienceSubView === 'resolution'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 Conflict Resolution
 </button>
 <button
 type="button"
 onClick={() => setExperienceSubView('guest_journey')}
 className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 experienceSubView === 'guest_journey'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 Guest Journey
 </button>
 </div>

 {experienceSubView === 'resolution' && selectedTicket && (
 <button
 type="button"
 onClick={() => onSelectTicket(null)}
 className="px-4 py-2 text-xs font-medium text-ink bg-linen border border-ink/8 rounded-lg hover:bg-ivory transition-colors cursor-pointer whitespace-nowrap shrink-0"
 >
 New Case
 </button>
 )}
 <button
 type="button"
 onClick={() => onOpenOperationsCockpit(selectedTicket?.id)}
 className="px-4 py-2 text-xs font-medium text-ivory bg-ink hover:bg-ink rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <span>Open Operations Cockpit</span>
 <ArrowRight className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>

 <dl className="grid grid-cols-1 md:grid-cols-3 bg-linen border border-ink/8 rounded-xl divide-y md:divide-y-0 md:divide-x divide-ink/8">
 <div className="px-4 py-3">
 <dt className="font-mono text-[11px] font-semibold text-sage">
 01 · Governed Business Decisions
 </dt>
 <dd className="text-xs text-ink/72 mt-1 leading-relaxed">
 Every claim is verified against PMS, ledger, and policy gates before any financial or
 contractual decision is approved.
 </dd>
 </div>
 <div className="px-4 py-3">
 <dt className="font-mono text-[11px] font-semibold text-ink">
 02 · Operational Actions
 </dt>
 <dd className="text-xs text-ink/72 mt-1 leading-relaxed">
 Authorized dispatch, provider corrective workflows, and payout credits execute with
 receipts and outcome verification.
 </dd>
 </div>
 <div className="px-4 py-3">
 <dt className="font-mono text-[11px] font-semibold text-ink">
 03 · Reusable Organizational Intelligence
 </dt>
 <dd className="text-xs text-ink/72 mt-1 leading-relaxed">
 Verified resolutions write back to Cognee memory to expose recurring failures and
 prevent repeat incidents.
 </dd>
 </div>
 </dl>
 </div>

 {/* Sub-view: Guest Journey (Delight Framework) vs Main Conflict Resolution */}
 {experienceSubView === 'guest_journey' ? (
 <GuestJourneyView
 onOpenOperationsCockpit={() => onOpenOperationsCockpit(selectedTicket?.id)}
 />
 ) : (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* LEFT RAIL: Customer Identity Context + Self-Updating Tickets */}
 <aside className="lg:col-span-4 space-y-6">
 {/* Customer Identity & Context */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex items-center justify-between">
 <h2 className="font-display text-sm font-semibold text-ink">
 01. Customer Identity & Context
 </h2>
 <span className="text-xs text-ink/60">Verified Record</span>
 </div>

 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 <button
 type="button"
 onClick={() => handleLoadPersonaPreset('own-lindner-01')}
 className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 selectedCustomerId === 'own-lindner-01'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 Apartment Owner
 </button>
 <button
 type="button"
 onClick={() => handleLoadPersonaPreset('gst-weber-02')}
 className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 selectedCustomerId === 'gst-weber-02'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 Staying Guest
 </button>
 </div>

 {activeCustomer && (
 <dl className="divide-y divide-ink/8 text-xs">
 <div className="py-2 flex justify-between gap-3">
 <dt className="text-ink/60">Name</dt>
 <dd className="font-medium text-ink text-right">{activeCustomer.name}</dd>
 </div>
 <div className="py-2 flex justify-between gap-3">
 <dt className="text-ink/60">Account Role</dt>
 <dd className="font-medium text-ink capitalize">
 {activeCustomer.type}
 {activeCustomer.ownerAgreementId ? ` · ${activeCustomer.ownerAgreementId}` : ''}
 </dd>
 </div>
 {customerApartment && (
 <div className="py-2 flex justify-between gap-3">
 <dt className="text-ink/60">Apartment</dt>
 <dd className="font-medium text-ink text-right">
 {customerApartment.name}
 </dd>
 </div>
 )}
 {customerBooking && (
 <div className="py-2 flex justify-between gap-3">
 <dt className="text-ink/60">Booking</dt>
 <dd className="font-mono tabular-nums text-ink">
 {customerBooking.id} · {customerBooking.checkIn}
 </dd>
 </div>
 )}
 </dl>
 )}
 </section>

 {/* Self-Updating Tickets Queue */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between">
 <h2 className="font-display text-sm font-semibold text-ink">
 03. Self-Updating Tickets
 </h2>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 {tickets.length} {tickets.length === 1 ? 'case' : 'cases'}
 </span>
 </div>

 {tickets.length === 0 ? (
 <div className="py-6 text-center space-y-2 border-t border-ink/8">
 <p className="text-xs text-ink/60">
 No conflict cases submitted yet. Submit the Berlin Apartment 204 complaint on the right to see real-time ticket orchestration.
 </p>
 </div>
 ) : (
 <div className="divide-y divide-ink/8 border-t border-ink/8">
 {tickets.map((tkt) => {
 const isActive = tkt.id === selectedTicket?.id;
 return (
 <button
 key={tkt.id}
 type="button"
 onClick={() => onSelectTicket(tkt.id)}
 className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
 isActive ? 'bg-sage/12' : 'hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <span className="font-mono tabular-nums font-medium text-ink">
 {tkt.caseNumber}
 </span>
 <span className={`font-medium ${getStateTextClass(tkt.state)}`}>
 {formatStateLabel(tkt.state)}
 </span>
 </div>
 <p className="text-xs text-ink/85 font-medium mt-1 truncate">
 {tkt.subject}
 </p>
 <div className="flex items-center gap-2 text-[11px] text-ink/60 mt-1 font-mono tabular-nums">
 <span>{tkt.customer.name}</span>
 <span aria-hidden="true">·</span>
 <span>
 Est. €{tkt.financialImpact?.estimatedLostRevenueEur ?? 0}
 </span>
 </div>
 </button>
 );
 })}
 </div>
 )}
 </section>
 </aside>

 {/* MAIN STAGE: Live Widget + Conversational Resolution Interface */}
 <div className="lg:col-span-8 space-y-6">
 {/* 02. Live Resolution Status Widget */}
 {selectedTicket && (
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div>
 <div className="flex items-center gap-2 text-xs text-ink/60">
 <span className="font-mono tabular-nums font-semibold text-ink">
 {selectedTicket.caseNumber}
 </span>
 <span aria-hidden="true">·</span>
 <span>{selectedTicket.apartment?.name ?? 'Berlin Unit'}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">
 {selectedTicket.booking?.id ?? 'No Booking'}
 </span>
 </div>
 <h2 className="font-display text-base font-semibold text-ink mt-0.5">
 02. Live Resolution Status — {formatStateLabel(selectedTicket.state)}
 </h2>
 </div>

 {selectedTicket.financialImpact && (
 <div className="text-right">
 <p className="text-[11px] text-ink/60">
 {selectedTicket.state === 'Closed' || selectedTicket.state === 'Resolved'
 ? 'Approved Resolution Credit'
 : 'Estimated Revenue Impact'}
 </p>
 <p className="font-mono tabular-nums text-lg font-semibold text-ink">
 €
 {selectedTicket.proposal?.recommendedCompensationEur ??
 selectedTicket.financialImpact.estimatedLostRevenueEur}
 </p>
 </div>
 )}
 </div>

 {/* 5-Stage Progress Bar */}
 <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
 {PROGRESS_MILESTONES.map((stage, idx) => {
 const done = idx < activeMilestoneIdx || selectedTicket.state === 'Closed';
 const current = idx === activeMilestoneIdx && selectedTicket.state !== 'Closed';
 return (
 <div
 key={stage.key}
 className={`pt-2 border-t-2 ${
 done
 ? 'border-[#7A9A82]'
 : current
 ? 'border-ink'
 : 'border-ink/8'
 }`}
 >
 <p
 className={`text-[11px] font-medium ${
 done
 ? 'text-sage'
 : current
 ? 'text-ink'
 : 'text-ink/45'
 }`}
 >
 {stage.label}
 </p>
 </div>
 );
 })}
 </div>

 {/* Customer Decision Notification Banner when Resolved/Closed */}
 {selectedTicket.notifications.length > 0 && (
 <div className="pt-4 border-t border-ink/8 space-y-2">
 <div className="flex items-center gap-2 text-xs font-semibold text-sage">
 <CheckCircle2 className="w-4 h-4 shrink-0" />
 <span>{selectedTicket.notifications[0].title}</span>
 </div>
 <p className="text-xs text-ink/85 leading-relaxed">
 {selectedTicket.notifications[0].body}
 </p>
 {selectedTicket.executions.length > 0 && (
 <div className="pt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink/72 font-mono tabular-nums">
 {selectedTicket.executions.map((ex) => (
 <span key={ex.id}>
 {ex.externalReference} ({ex.executionMode === 'sandbox_simulation' ? 'Sandbox Credit' : 'Ops Executed'})
 </span>
 ))}
 </div>
 )}
 </div>
 )}

 {/* Callout when Awaiting Manager Approval */}
 {selectedTicket.state === 'AwaitingApproval' && (
 <div className="pt-4 border-t border-ink/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
 <div className="flex items-start gap-2.5 text-xs text-ink/85">
 <Clock className="w-4 h-4 text-ochre shrink-0 mt-0.5" />
 <p>
 Evidence & impact verified. Financial credit review is queued in the{' '}
 <strong className="font-semibold text-ink">Operations Cockpit</strong>{' '}
 for manager authorization under policy POL-FIN-01.
 </p>
 </div>
 <button
 type="button"
 onClick={() => onOpenOperationsCockpit(selectedTicket.id)}
 className="px-3.5 py-2 text-xs font-medium text-ivory bg-ink hover:bg-ink/88 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
 >
 Review in Operations Cockpit
 </button>
 </div>
 )}

 {/* Callout when Additional Evidence Requested */}
 {selectedTicket.state === 'EvidencePending' && (
 <div className="pt-4 border-t border-ink/8 text-xs text-ochre">
 Operations requested additional clarification below. Reply in the chat to attach your confirmation and resume manager approval automatically.
 </div>
 )}
 </section>
 )}

 {/* Arbio × Vonage TrustGate Timeline & Identity Verification */}
 {selectedTicket?.trustGate && (
 <TrustGateTimelinePanel
 trustGate={selectedTicket.trustGate}
 mode="guest"
 isMutating={isMutating}
 onInitiateVerification={onInitiateTrustGate}
 onTriggerVoiceFallback={onTriggerVoiceFallback}
 onCheckOtp={onCheckTrustGateOtp}
 onOpenOperationsCockpit={() => onOpenOperationsCockpit(selectedTicket.id)}
 />
 )}

 {/* Conversational Chat & Voice Composer */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-5">
 <div className="flex items-center justify-between border-b border-ink/8 pb-3">
 <div className="flex items-center gap-2">
 <AudioLines className="w-4 h-4 text-sage" />
 <h2 className="font-display text-sm font-semibold text-ink">
 {selectedTicket ? 'Conversation & Resolution Thread' : 'Submit a New Dispute or Operational Conflict'}
 </h2>
 </div>
 <span className="text-xs text-ink/60">Voice-ready · Audited</span>
 </div>

 {error && (
 <div className="p-3 rounded-lg bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {error}
 </div>
 )}

 {!selectedTicket ? (
 <form onSubmit={handleCreateTicket} className="space-y-4">
 <div className="space-y-1.5">
 <label
 htmlFor="complaint-input"
 className="block text-xs font-medium text-ink/85"
 >
 Describe what happened and how it impacted your apartment or stay
 </label>
 <textarea
 id="complaint-input"
 rows={4}
 value={complaintText}
 onChange={(e) => setComplaintText(e.target.value)}
 placeholder="Example: My apartment was unavailable for four days because the cleaning team didn't arrive..."
 className="w-full rounded-lg border border-ink/12 bg-ivory focus:bg-linen focus:border-[#7A9A82] focus:outline-none px-3.5 py-2.5 text-sm text-ink leading-relaxed"
 />
 </div>

 <div className="flex flex-wrap items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <button
 type="button"
 onClick={handleToggleVoiceInput}
 className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
 isListening
 ? 'border-[#7A9A82] bg-sage/12 text-sage'
 : 'border-ink/8 bg-linen text-ink/85 hover:bg-ivory'
 }`}
 >
 {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
 <span>{isListening ? 'Stop Dictation' : 'Voice Input'}</span>
 </button>
 {context?.demoPrompts.ownerReference && (
 <button
 type="button"
 onClick={() => {
 setSelectedCustomerId('own-lindner-01');
 setComplaintText(context.demoPrompts.ownerReference);
 }}
 className="px-3 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-xs text-ink/72 cursor-pointer"
 >
 Load Berlin Apt 204 Demo
 </button>
 )}
 {context?.demoPrompts.guestLockout && (
 <button
 type="button"
 onClick={() => {
 setSelectedCustomerId('gst-weber-02');
 setComplaintText(context.demoPrompts.guestLockout!);
 }}
 className="px-3 py-2 rounded-lg border border-sage/35 bg-sage/12 hover:bg-sage/18 text-xs font-medium text-sage cursor-pointer"
 >
 Load Lost-Key Lockout Demo
 </button>
 )}
 {context?.demoPrompts.guestLocksmith && (
 <button
 type="button"
 onClick={() => {
 setSelectedCustomerId('gst-weber-02');
 setComplaintText(context.demoPrompts.guestLocksmith!);
 }}
 className="px-3 py-2 rounded-lg border border-ochre/40 bg-ochre/12 hover:bg-ochre/15 text-xs font-medium text-ochre cursor-pointer"
 >
 Load Locksmith Approval Demo
 </button>
 )}
 </div>

 <button
 type="submit"
 disabled={isMutating || !complaintText.trim()}
 className="px-5 py-2.5 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
 >
 <Send className="w-3.5 h-3.5" />
 <span>{isMutating ? 'Investigating & Building Case...' : 'Submit Conflict Case'}</span>
 </button>
 </div>

 <div className="pt-3 border-t border-ink/8 flex items-center gap-2 text-[11px] text-ink/60">
 <ShieldCheck className="w-3.5 h-3.5 text-sage shrink-0" />
 <span>
 Every submission verifies booking, calendar, cleaning dispatch, and agreement records before recommending a resolution.
 </span>
 </div>
 </form>
 ) : (
 <div className="space-y-4">
 <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
 {selectedTicket.messages.map((msg) => {
 const isCustomer = msg.sender === 'customer';
 return (
 <div
 key={msg.id}
 className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
 >
 <div className="flex items-center gap-2 text-[11px] text-ink/60 mb-1">
 <span className="font-medium text-ink/85">{msg.senderName}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">
 {new Date(msg.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 })}
 </span>
 {!isCustomer && (
 <button
 type="button"
 onClick={() => void handleSpeakMessage(msg.id, msg.text)}
 title="Play voice update"
 className="inline-flex items-center gap-1 text-sage hover:underline cursor-pointer"
 >
 <Volume2 className="w-3 h-3" />
 <span>{speakingMsgId === msg.id ? 'Playing' : 'Listen'}</span>
 </button>
 )}
 </div>
 <div
 className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
 isCustomer
 ? 'bg-ink text-ivory'
 : 'bg-ivory border border-ink/8 text-ink'
 }`}
 >
 {msg.text}
 </div>

 {msg.followUpPrompts && msg.followUpPrompts.length > 0 && (
 <div className="mt-2 flex flex-wrap gap-2">
 {msg.followUpPrompts.map((q, idx) => (
 <button
 key={idx}
 type="button"
 onClick={() =>
 setFollowUpText(
 'Please apply any approved credit directly to my next monthly owner payout statement.'
 )
 }
 className="text-left text-xs text-sage bg-sage/12 hover:bg-sage/18 border border-sage/35 rounded-lg px-3 py-1.5 cursor-pointer transition-colors"
 >
 Suggested reply to: “{q}”
 </button>
 ))}
 </div>
 )}
 </div>
 );
 })}
 </div>

 {/* Follow-up Input */}
 <form onSubmit={handleReplySubmit} className="pt-3 border-t border-ink/8 flex items-center gap-2">
 <button
 type="button"
 onClick={handleToggleVoiceInput}
 aria-label="Voice follow-up"
 className={`p-2.5 rounded-lg border cursor-pointer shrink-0 ${
 isListening
 ? 'border-[#7A9A82] bg-sage/12 text-sage'
 : 'border-ink/8 text-ink/72 hover:bg-ivory'
 }`}
 >
 {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
 </button>
 <input
 type="text"
 value={followUpText}
 onChange={(e) => setFollowUpText(e.target.value)}
 placeholder={
 selectedTicket.state === 'EvidencePending'
 ? 'Provide the requested clarification to resume approval...'
 : 'Send a follow-up question or payout preference...'
 }
 className="flex-1 rounded-lg border border-ink/12 px-3.5 py-2 text-sm text-ink focus:border-[#7A9A82] focus:outline-none"
 />
 <button
 type="submit"
 disabled={isMutating || !followUpText.trim()}
 className="px-4 py-2 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Send Reply
 </button>
 </form>
 </div>
 )}
 </section>
 </div>
 </div>
 )}
 </div>
 );
}
