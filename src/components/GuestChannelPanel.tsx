import React, { useMemo, useRef, useState } from 'react';
import {
 AlertTriangle,
 Camera,
 CheckCircle2,
 Loader2,
 Mic,
 MicOff,
 Send,
 ShieldAlert,
 Sparkles,
 Volume2,
 VolumeX,
} from 'lucide-react';
import type { UnifiedStayRecord } from '../../shared/inboxTypes';
import type {
 DemoScenario,
 Incident,
 Property,
 Reservation,
} from '../../shared/types';
import { fixDelightEarnMiddleware } from '../hooks/useUnifiedInbox';
import { speakWithGradiumOrFallback, stopActiveVoice } from '../utils/voice';

interface GuestChannelPanelProps {
 incidents: Incident[];
 activeIncident: Incident | null;
 matchedStay?: UnifiedStayRecord | null;
 isComposerMode: boolean;
 scenarios: DemoScenario[];
 properties: Property[];
 reservations: Reservation[];
 selectedScenarioId: string;
 draftPropertyId: string;
 draftMessage: string;
 draftImageUrl: string;
 draftImageDataUrl: string | null;
 isSubmitting: boolean;
 errorMessage: string | null;
 onSelectScenario: (scenario: DemoScenario) => void;
 onChangePropertyId: (propertyId: string) => void;
 onChangeDraftMessage: (msg: string) => void;
 onUploadImageDataUrl: (dataUrl: string | null) => void;
 onSubmitNewIncident: () => void;
 onSendFollowUp: (message: string, channel?: 'chat' | 'voice') => void;
 onVerifyResolution?: (confirmed: boolean, feedback?: string) => void;
}

interface SpeechRecognitionLike {
 lang: string;
 interimResults: boolean;
 onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
 onerror: (() => void) | null;
 onend: (() => void) | null;
 start: () => void;
 stop: () => void;
}

export function GuestChannelPanel({
 incidents,
 activeIncident,
 matchedStay,
 isComposerMode,
 scenarios,
 properties,
 reservations,
 selectedScenarioId,
 draftPropertyId,
 draftMessage,
 draftImageUrl,
 draftImageDataUrl,
 isSubmitting,
 errorMessage,
 onSelectScenario,
 onChangePropertyId,
 onChangeDraftMessage,
 onUploadImageDataUrl,
 onSubmitNewIncident,
 onSendFollowUp,
 onVerifyResolution,
}: GuestChannelPanelProps) {
 const [replyText, setReplyText] = useState('');
 const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
 const [lastVoiceProvider, setLastVoiceProvider] = useState<string | null>(null);
 const [isListening, setIsListening] = useState(false);
 const [imgError, setImgError] = useState<Record<string, boolean>>({});
 const fileInputRef = useRef<HTMLInputElement | null>(null);
 const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

 const activeScenario =
 scenarios.find((s) => s.id === selectedScenarioId) ?? scenarios[0];

 const activeProperty = properties.find(
 (p) => p.id === (isComposerMode ? draftPropertyId : activeIncident?.propertyId)
 );
 const activeReservation = reservations.find((r) =>
 isComposerMode
 ? r.propertyId === draftPropertyId
 : r.id === activeIncident?.reservationId
 );

 const matchingScenarioForActive = activeIncident
 ? scenarios.find((s) => s.propertyId === activeIncident.propertyId) ?? scenarios[0]
 : activeScenario;

 // Fix -> Delight -> Earn middleware: inspect stay object, unresolved incidents, and critical status flags
 const fixDelightEarnEvaluation = useMemo(() => {
 const criticalStatusFlags: Record<string, string> = {};
 if (matchedStay?.openProblem) {
 criticalStatusFlags[`stay_problem_${matchedStay.openProblem.incidentId}`] =
 matchedStay.openProblem.status;
 }
 if (!isComposerMode && activeIncident) {
 criticalStatusFlags[`incident_${activeIncident.id}`] =
 activeIncident.lifecycleState === 'Closed' || activeIncident.lifecycleState === 'Resolved'
 ? 'resolved'
 : activeIncident.status;
 }

 return fixDelightEarnMiddleware({
 stay: matchedStay ?? null,
 activeIncident: isComposerMode ? null : activeIncident,
 incidents,
 propertyId: activeProperty?.id,
 reservationId: activeReservation?.id,
 guestName: activeReservation?.guestName ?? matchedStay?.guestName,
 apartmentCode: activeProperty?.code ?? matchedStay?.apartmentCode,
 draftText: isComposerMode ? draftMessage : replyText,
 actionCards: matchedStay?.replyCards ?? [],
 criticalStatusFlags,
 });
 }, [
 matchedStay,
 isComposerMode,
 activeIncident,
 incidents,
 activeProperty?.id,
 activeProperty?.code,
 activeReservation?.id,
 activeReservation?.guestName,
 draftMessage,
 replyText,
 ]);

 const fixDelightEarnGate = fixDelightEarnEvaluation.gate;
 const replyDraftGuard = fixDelightEarnEvaluation.draftGuard;
 const eligibleRevenueActionCards = useMemo(
 () =>
 fixDelightEarnEvaluation.canRenderRevenueActionCards
 ? fixDelightEarnEvaluation.visibleActionCards.filter(
 (card) => Boolean(card.offer && !card.offer.isCost && card.status !== 'rejected')
 )
 : [],
 [fixDelightEarnEvaluation]
 );

 const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;
 if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
 return;
 }
 const reader = new FileReader();
 reader.onload = () => {
 if (typeof reader.result === 'string') {
 onUploadImageDataUrl(reader.result);
 }
 };
 reader.readAsDataURL(file);
 };

 const handleToggleVoiceDictation = (target: 'new' | 'reply') => {
 if (isListening && recognitionRef.current) {
 recognitionRef.current.stop();
 setIsListening(false);
 return;
 }
 const w = window as unknown as {
 SpeechRecognition?: new () => SpeechRecognitionLike;
 webkitSpeechRecognition?: new () => SpeechRecognitionLike;
 };
 const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
 if (!SpeechRec) return;

 const rec = new SpeechRec();
 rec.lang = 'en-US';
 rec.interimResults = false;
 rec.onresult = (event) => {
 const transcript = event.results[0]?.[0]?.transcript ?? '';
 if (transcript) {
 if (target === 'new') {
 onChangeDraftMessage(draftMessage ? `${draftMessage} ${transcript}` : transcript);
 } else {
 setReplyText((prev) => (prev ? `${prev} ${transcript}` : transcript));
 }
 }
 };
 rec.onerror = () => setIsListening(false);
 rec.onend = () => setIsListening(false);
 recognitionRef.current = rec;
 setIsListening(true);
 rec.start();
 };

 const handleSpeakMessage = async (msgId: string, text: string) => {
 if (speakingMessageId === msgId) {
 stopActiveVoice();
 setSpeakingMessageId(null);
 return;
 }
 setSpeakingMessageId(msgId);
 const result = await speakWithGradiumOrFallback(text);
 setLastVoiceProvider(
 result.provider === 'gradium_live' ? 'Gradium EU Voice' : 'Browser Voice Preview'
 );
 setTimeout(() => {
 setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
 }, 6000);
 };

 const handleSendReply = (e: React.FormEvent) => {
 e.preventDefault();
 if (!replyText.trim() || isSubmitting || !replyDraftGuard.allowedToSend) return;
 onSendFollowUp(replyText.trim(), 'chat');
 setReplyText('');
 };

 const previewImageSrc = draftImageDataUrl || draftImageUrl;

 return (
 <section className="flex flex-col bg-linen border border-ink/8 rounded-lg min-h-[620px] lg:h-[calc(100vh-104px)] overflow-hidden">
 <div className="px-4 py-3.5 border-b border-ink/8 flex items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Guest Channel
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 {activeReservation
 ? `${activeReservation.guestName} · ${activeProperty?.code ?? ''} · ${activeReservation.bookingChannel}`
 : 'Multimodal Chat, Photo & Gradium Voice'}
 </p>
 </div>
 <div className="flex items-center gap-2 shrink-0">
 {!isComposerMode && activeIncident?.lifecycleState && (
 <span className="font-mono text-[11px] font-medium text-brass whitespace-nowrap shrink-0">
 {activeIncident.lifecycleState}
 </span>
 )}
 {lastVoiceProvider && (
 <span className="text-[11px] font-mono text-ink/60 whitespace-nowrap shrink-0">
 {lastVoiceProvider}
 </span>
 )}
 </div>
 </div>

 {/* Fix -> Delight -> Earn Middleware Gate Strip */}
 <div
 className={`px-4 py-2 border-b text-[11px] flex items-center justify-between gap-2 ${
 fixDelightEarnGate.hasBasicExpectationFailure
 ? 'bg-terracotta/10 border-terracotta/30 text-terracotta'
 : fixDelightEarnGate.canRenderRevenueActionCards
 ? 'bg-sage/12 border-sage/35 text-sage'
 : 'bg-ivory border-ink/8 text-ink/85'
 }`}
 >
 <div className="flex items-center gap-1.5 min-w-0">
 {fixDelightEarnGate.hasBasicExpectationFailure ? (
 <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
 ) : fixDelightEarnGate.canRenderRevenueActionCards ? (
 <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
 ) : (
 <Sparkles className="w-3.5 h-3.5 shrink-0" />
 )}
 <span className="truncate font-medium">
 {fixDelightEarnGate.hasBasicExpectationFailure
 ? '1 · Fix Active — Basic failure detected; upsell & revenue cards suppressed'
 : fixDelightEarnGate.canRenderRevenueActionCards
 ? '3 · Earn Ready — Basics verified healthy'
 : '2 · Delight — Basics verified; focus on guest warmth first'}
 </span>
 </div>
 <span className="font-mono text-[10px] shrink-0 uppercase">
 {fixDelightEarnGate.canRenderRevenueActionCards ? 'Upsells OK' : 'Upsells Blocked'}
 </span>
 </div>

 {isComposerMode || !activeIncident ? (
 <div className="flex-1 overflow-y-auto p-4 space-y-5">
 <div>
 <div className="text-xs font-medium text-ink/72 mb-2">
 Berlin Incident Presets
 </div>
 <div className="grid grid-cols-1 gap-1.5">
 {scenarios.map((scenario) => {
 const isSelected = scenario.id === selectedScenarioId;
 return (
 <button
 key={scenario.id}
 type="button"
 onClick={() => onSelectScenario(scenario)}
 className={`w-full text-left px-3 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brass ${
 isSelected
 ? 'bg-ink text-ivory border-ink'
 : 'bg-linen text-ink/85 border-ink/8 hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2">
 <span className="truncate">{scenario.label}</span>
 <span
 className={`text-[11px] shrink-0 ${
 isSelected ? 'text-ink/45' : 'text-ink/60'
 }`}
 >
 Photo attached
 </span>
 </div>
 </button>
 );
 })}
 </div>
 </div>

 <div className="border-t border-ink/8 pt-4 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <label
 htmlFor="property-select"
 className="text-xs font-medium text-ink/72"
 >
 Apartment Unit
 </label>
 {activeProperty && (
 <span className="font-mono text-[11px] text-ink/60 tabular-nums">
 €{activeProperty.nightlyRateEur}/night
 </span>
 )}
 </div>
 <select
 id="property-select"
 value={draftPropertyId}
 onChange={(e) => onChangePropertyId(e.target.value)}
 className="w-full px-3 py-2 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 >
 {properties.map((prop) => (
 <option key={prop.id} value={prop.id}>
 {prop.code} — {prop.name} ({prop.district})
 </option>
 ))}
 </select>

 <div>
 <div className="flex items-center justify-between mb-1.5">
 <span className="text-xs font-medium text-ink/72">
 Guest Evidence Photo
 </span>
 <button
 type="button"
 onClick={() => fileInputRef.current?.click()}
 className="inline-flex items-center gap-1.5 text-xs font-medium text-brass hover:underline cursor-pointer whitespace-nowrap shrink-0"
 >
 <Camera className="w-3.5 h-3.5" />
 <span>Upload photo</span>
 </button>
 <input
 ref={fileInputRef}
 type="file"
 accept="image/jpeg,image/png,image/webp"
 className="hidden"
 onChange={handleFileChange}
 />
 </div>

 <div className="relative rounded-md overflow-hidden border border-ink/8 bg-stone aspect-[4/3]">
 {previewImageSrc && !imgError[previewImageSrc] ? (
 <img
 src={previewImageSrc}
 alt="Guest uploaded apartment incident evidence"
 referrerPolicy="no-referrer"
 onError={() =>
 setImgError((prev) => ({ ...prev, [previewImageSrc]: true }))
 }
 className="w-full h-full object-cover"
 />
 ) : (
 <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-ink/60">
 <Camera className="w-5 h-5 mb-1.5 text-ink/45" />
 <span>No evidence photo attached</span>
 </div>
 )}
 </div>
 </div>

 <div>
 <div className="flex items-center justify-between mb-1.5">
 <label
 htmlFor="guest-message-input"
 className="text-xs font-medium text-ink/72"
 >
 Guest Message / Voice Transcript
 </label>
 <button
 type="button"
 onClick={() => handleToggleVoiceDictation('new')}
 className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
 isListening ? 'text-terracotta' : 'text-ink/72 hover:text-ink'
 }`}
 >
 {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
 <span>{isListening ? 'Stop Mic' : 'Dictate'}</span>
 </button>
 </div>
 <textarea
 id="guest-message-input"
 rows={4}
 value={draftMessage}
 onChange={(e) => onChangeDraftMessage(e.target.value)}
 placeholder="Describe the guest problem..."
 className="w-full px-3 py-2 text-sm text-ink bg-linen border border-ink/8 rounded-md resize-none focus:outline-none focus:border-brass"
 />
 </div>

 {replyDraftGuard.containsBlockedUpsellCopy && (
 <div className="p-2.5 rounded-md bg-terracotta/10 border border-terracotta/30 text-[11px] text-terracotta space-y-1.5">
 <div className="flex items-start gap-1.5 font-medium">
 <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
 <span>{replyDraftGuard.warningMessage}</span>
 </div>
 {replyDraftGuard.suggestedFixFirstDraft && (
 <button
 type="button"
 onClick={() => onChangeDraftMessage(replyDraftGuard.suggestedFixFirstDraft ?? '')}
 className="text-[11px] font-semibold text-ink underline cursor-pointer"
 >
 Apply Fix-first calm reply
 </button>
 )}
 </div>
 )}

 {errorMessage && (
 <div className="p-3 rounded-md bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {errorMessage}
 </div>
 )}

 <button
 type="button"
 disabled={isSubmitting || !draftMessage.trim() || !replyDraftGuard.allowedToSend}
 onClick={onSubmitNewIncident}
 className="w-full py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
 >
 {isSubmitting ? (
 <>
 <Loader2 className="w-4 h-4 animate-spin" />
 <span>Analyzing Photo & Playbooks...</span>
 </>
 ) : (
 <>
 <Send className="w-4 h-4" />
 <span>Run Triage</span>
 </>
 )}
 </button>
 </div>
 </div>
 ) : (
 <>
 <div className="flex-1 overflow-y-auto p-4 space-y-4">
 {activeIncident.messages.map((msg) => {
 const isGuest = msg.sender === 'guest';
 const isSystem = msg.sender === 'system';

 if (isSystem) {
 return (
 <div
 key={msg.id}
 className="py-2 border-y border-ink/8 text-xs text-ink/72 flex items-start justify-between gap-2"
 >
 <span>{msg.text}</span>
 <span className="font-mono text-[11px] text-ink/45 shrink-0 tabular-nums">
 {new Date(msg.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 })}
 </span>
 </div>
 );
 }

 return (
 <div
 key={msg.id}
 className={`flex flex-col ${isGuest ? 'items-end' : 'items-start'}`}
 >
 <div className="flex items-center gap-2 mb-1 text-[11px] text-ink/60">
 <span className="font-medium text-ink/85">
 {isGuest
 ? activeReservation?.guestName ?? 'Guest'
 : msg.sender === 'ops_copilot'
 ? 'Arbio Ops Copilot'
 : 'Arbio Resolve'}
 </span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">
 {new Date(msg.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 })}
 </span>
 </div>

 <div
 className={`max-w-[92%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
 isGuest
 ? 'bg-ink text-ivory'
 : 'bg-ivory text-ink border border-ink/8'
 }`}
 >
 {msg.imageUrl && !imgError[msg.imageUrl] && (
 <div className="mb-2.5 rounded overflow-hidden border border-ivory/15">
 <img
 src={msg.imageUrl}
 alt="Guest incident evidence"
 referrerPolicy="no-referrer"
 onError={() =>
 setImgError((prev) => ({ ...prev, [msg.imageUrl!]: true }))
 }
 className="w-full max-h-44 object-cover"
 />
 </div>
 )}
 <p className="whitespace-pre-wrap">{msg.text}</p>

 {!isGuest && msg.audioReady && (
 <div className="mt-2 pt-2 border-t border-ink/8 flex items-center justify-between">
 <button
 type="button"
 onClick={() => handleSpeakMessage(msg.id, msg.text)}
 className="inline-flex items-center gap-1.5 text-xs font-medium text-brass hover:text-brass cursor-pointer whitespace-nowrap shrink-0"
 >
 {speakingMessageId === msg.id ? (
 <>
 <VolumeX className="w-3.5 h-3.5" />
 <span>Stop Voice</span>
 </>
 ) : (
 <>
 <Volume2 className="w-3.5 h-3.5" />
 <span>Play Voice (Gradium)</span>
 </>
 )}
 </button>
 </div>
 )}
 </div>
 </div>
 );
 })}
 </div>

 {activeIncident.status !== 'resolved' && activeIncident.lifecycleState !== 'Closed' && (
 <div className="border-t border-ink/8 p-3.5 bg-ivory space-y-2.5">
 {activeIncident.lifecycleState === 'AwaitingVerification' && onVerifyResolution && (
 <div className="p-3 rounded-md bg-linen border border-brass/30 space-y-2">
 <div className="text-xs font-semibold text-ink">
 Customer Resolution Confirmation Required
 </div>
 <p className="text-[11px] text-ink/72 leading-relaxed">
 Arbio never closes a problem until you confirm comfort is restored. Confirming
 triggers organizational learning and building-level prevention analysis.
 </p>
 <div className="flex flex-wrap gap-2">
 <button
 type="button"
 disabled={isSubmitting}
 onClick={() =>
 onVerifyResolution(
 true,
 'Yes, the heating is working and the apartment is warm now. Thank you!'
 )
 }
 className="flex-1 min-h-[38px] px-3 py-1.5 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Confirm Problem Resolved
 </button>
 <button
 type="button"
 disabled={isSubmitting}
 onClick={() =>
 onVerifyResolution(
 false,
 'Still cold — the problem is not resolved yet. Please reopen.'
 )
 }
 className="min-h-[38px] px-3 py-1.5 rounded-md border border-[#B5533C] bg-linen hover:bg-terracotta/12 disabled:opacity-50 text-terracotta text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
 >
 Still Unresolved (Reopen)
 </button>
 </div>
 </div>
 )}

 {matchingScenarioForActive && (
 <div className="flex flex-wrap items-center gap-1.5">
 <button
 type="button"
 disabled={isSubmitting}
 onClick={() =>
 onSendFollowUp(matchingScenarioForActive.followUpFailurePrompt, 'chat')
 }
 className="px-2.5 py-1.5 text-xs font-medium rounded border border-ink/8 bg-linen text-ink/85 hover:bg-stone disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
 >
 Simulate: Self-fix failed
 </button>
 <button
 type="button"
 disabled={isSubmitting}
 onClick={() =>
 onSendFollowUp(matchingScenarioForActive.followUpSuccessPrompt, 'chat')
 }
 className="px-2.5 py-1.5 text-xs font-medium rounded border border-ink/8 bg-linen text-sage hover:bg-sage/15 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
 >
 Simulate: Fixed!
 </button>
 </div>
 )}

 {replyDraftGuard.containsBlockedUpsellCopy && (
 <div className="p-2.5 rounded-md bg-terracotta/10 border border-terracotta/30 text-[11px] text-terracotta space-y-1.5">
 <div className="flex items-start gap-1.5 font-medium">
 <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
 <span>{replyDraftGuard.warningMessage}</span>
 </div>
 {replyDraftGuard.suggestedFixFirstDraft && (
 <button
 type="button"
 onClick={() => setReplyText(replyDraftGuard.suggestedFixFirstDraft ?? '')}
 className="text-[11px] font-semibold text-ink underline cursor-pointer"
 >
 Apply Fix-first calm reply
 </button>
 )}
 </div>
 )}

 {errorMessage && (
 <div className="text-xs text-terracotta">{errorMessage}</div>
 )}

 <form onSubmit={handleSendReply} className="flex items-center gap-2">
 <button
 type="button"
 onClick={() => handleToggleVoiceDictation('reply')}
 title="Dictate guest voice message"
 className={`p-2 rounded-md border bg-linen cursor-pointer shrink-0 ${
 isListening
 ? 'border-[#B5533C] text-terracotta'
 : 'border-ink/8 text-ink/72 hover:text-ink'
 }`}
 >
 {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
 </button>
 <input
 type="text"
 value={replyText}
 onChange={(e) => setReplyText(e.target.value)}
 placeholder="Type guest reply..."
 className="flex-1 min-w-0 px-3 py-2 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 />
 <button
 type="submit"
 disabled={isSubmitting || !replyText.trim() || !replyDraftGuard.allowedToSend}
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
 >
 {isSubmitting ? (
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 ) : (
 <Send className="w-3.5 h-3.5" />
 )}
 <span>Send</span>
 </button>
 </form>
 </div>
 )}

 {/* Revenue / Upsell Action Cards: strictly blocked until all critical flags & Basic failures are 'resolved' */}
 {!fixDelightEarnEvaluation.allCriticalFlagsResolved &&
 fixDelightEarnEvaluation.blockedActionCards.length > 0 && (
 <div className="border-t border-terracotta/30 px-3.5 py-2.5 bg-terracotta/10 text-[11px] text-terracotta flex items-start gap-2">
 <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
 <span>
 {fixDelightEarnEvaluation.blockedActionCards.length} revenue/upsell action card
 {fixDelightEarnEvaluation.blockedActionCards.length > 1 ? 's' : ''} hidden until
 all critical status flags are marked resolved (
 {fixDelightEarnEvaluation.unresolvedCriticalFlags[0]}).
 </span>
 </div>
 )}

 {(activeIncident.status === 'resolved' || activeIncident.lifecycleState === 'Closed') &&
 fixDelightEarnEvaluation.allCriticalFlagsResolved &&
 fixDelightEarnEvaluation.canRenderRevenueActionCards && (
 <div className="border-t border-sage/35 p-3.5 bg-sage/12 space-y-2">
 <div className="flex items-center justify-between text-xs">
 <span className="font-semibold text-sage inline-flex items-center gap-1.5">
 <Sparkles className="w-3.5 h-3.5" />
 <span>Earn Unlocked · All Critical Flags Resolved</span>
 </span>
 <span className="font-mono text-[11px] font-semibold text-sage tabular-nums">
 {eligibleRevenueActionCards.length > 0
 ? `${eligibleRevenueActionCards.length} offer${eligibleRevenueActionCards.length > 1 ? 's' : ''} eligible`
 : '+€30 / +€380'}
 </span>
 </div>
 {eligibleRevenueActionCards.length > 0 ? (
 <div className="space-y-1.5">
 {eligibleRevenueActionCards.map((card) => (
 <div
 key={card.id}
 className="px-2.5 py-2 rounded-md bg-linen border border-sage/35 flex items-center justify-between gap-2 text-[11px]"
 >
 <span className="font-medium text-ink truncate">
 {card.offer?.label}
 </span>
 <span className="font-mono font-semibold text-sage tabular-nums shrink-0">
 +€{card.offer?.amountEur}
 </span>
 </div>
 ))}
 </div>
 ) : (
 <p className="text-[11px] text-sage leading-relaxed">
 Incident closed and all critical status flags marked resolved. Relevant late
 checkout or direct rebooking offers are now permitted in the Unified Guest Inbox.
 </p>
 )}
 </div>
 )}
 </>
 )}
 </section>
 );
}
