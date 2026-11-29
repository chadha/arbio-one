import { useState } from 'react';
import {
 AlertTriangle,
 CheckCircle2,
 ChevronDown,
 ChevronRight,
 Clock,
 KeyRound,
 PhoneCall,
 Play,
 ShieldAlert,
 ShieldCheck,
 Smartphone,
 XCircle,
} from 'lucide-react';
import type {
 TrustGateCase,
 TrustGateTimelineStage,
} from '../../shared/trustgateTypes';

interface TrustGateTimelinePanelProps {
 trustGate: TrustGateCase;
 mode: 'guest' | 'operations';
 isMutating?: boolean;
 onInitiateVerification?: (incidentId: string) => Promise<{
 duplicateReused?: boolean;
 serviceUnavailable?: boolean;
 errorMessage?: string;
 sandboxTestOtpHint?: string;
 } | null>;
 onTriggerVoiceFallback?: (challengeId: string) => Promise<void>;
 onCheckOtp?: (params: {
 challengeId: string;
 code: string;
 guestId: string;
 bookingId: string;
 incidentId: string;
 sessionId: string;
 }) => Promise<{ verified: boolean; message: string } | null>;
 onRecordApproval?: (
 incidentId: string,
 decision: 'approved' | 'denied',
 reason: string
 ) => Promise<void>;
 onExecuteAction?: (incidentId: string) => Promise<void>;
 onOpenOperationsCockpit?: () => void;
}

function getStageVisual(status: TrustGateTimelineStage['status']): {
 Icon: typeof CheckCircle2;
 colorClass: string;
 borderClass: string;
 label: string;
} {
 switch (status) {
 case 'completed':
 return {
 Icon: CheckCircle2,
 colorClass: 'text-sage',
 borderClass: 'border-[#7A9A82]',
 label: 'Completed',
 };
 case 'awaiting_approval':
 return {
 Icon: Clock,
 colorClass: 'text-ochre',
 borderClass: 'border-[#C99A4B]',
 label: 'Awaiting Approval',
 };
 case 'denied':
 return {
 Icon: XCircle,
 colorClass: 'text-terracotta',
 borderClass: 'border-[#B5533C]',
 label: 'Denied / Failed',
 };
 case 'warning':
 return {
 Icon: AlertTriangle,
 colorClass: 'text-ochre',
 borderClass: 'border-[#C99A4B]',
 label: 'Service Warning',
 };
 case 'active':
 return {
 Icon: ShieldAlert,
 colorClass: 'text-ink',
 borderClass: 'border-ink',
 label: 'Action Needed',
 };
 default:
 return {
 Icon: Clock,
 colorClass: 'text-ink/45',
 borderClass: 'border-ink/8',
 label: 'Pending',
 };
 }
}

export function TrustGateTimelinePanel({
 trustGate,
 mode,
 isMutating = false,
 onInitiateVerification,
 onTriggerVoiceFallback,
 onCheckOtp,
 onRecordApproval,
 onExecuteAction,
 onOpenOperationsCockpit,
}: TrustGateTimelinePanelProps) {
 const [otpInput, setOtpInput] = useState('');
 const [sandboxOtpHint, setSandboxOtpHint] = useState<string | null>(null);
 const [statusFeedback, setStatusFeedback] = useState<{
 tone: 'neutral' | 'success' | 'warning' | 'danger';
 text: string;
 } | null>(null);
 const [approvalReason, setApprovalReason] = useState('');
 const [showAuditLog, setShowAuditLog] = useState(mode === 'operations');

 const challenge = trustGate.challenge;
 const policy = trustGate.policyEvaluation;
 const approval = trustGate.humanApproval;
 const resolution = trustGate.resolution;

 // Explicit, unmistakable semantic distinctions between Verified, Authorized, Denied, and Awaiting Approval
 const identityLabel =
 challenge?.verificationStatus === 'verified'
 ? 'Verified'
 : challenge?.verificationStatus === 'pending'
 ? 'OTP Pending'
 : challenge?.verificationStatus === 'service_unavailable'
 ? 'Provider Unavailable'
 : challenge?.verificationStatus
 ? 'Verification Failed'
 : 'Not Verified';

 const identityColor =
 challenge?.verificationStatus === 'verified'
 ? 'text-sage'
 : challenge?.verificationStatus === 'pending' ||
 challenge?.verificationStatus === 'service_unavailable'
 ? 'text-ochre'
 : challenge?.verificationStatus
 ? 'text-terracotta'
 : 'text-ink/72';

 const authLabel = approval
 ? approval.decision === 'approved'
 ? 'Authorized (Manager Approved)'
 : 'Denied (Manager Rejected)'
 : policy?.outcome === 'authorized'
 ? 'Authorized (Automated Policy)'
 : policy?.outcome === 'awaiting_approval'
 ? 'Awaiting Approval'
 : policy?.outcome === 'denied'
 ? 'Denied'
 : 'Pending Verification';

 const authColor =
 approval?.decision === 'approved' || policy?.outcome === 'authorized'
 ? 'text-sage'
 : approval?.decision === 'denied' || policy?.outcome === 'denied'
 ? 'text-terracotta'
 : policy?.outcome === 'awaiting_approval'
 ? 'text-ochre'
 : 'text-ink/72';

 const resolutionLabel =
 resolution.status === 'executed'
 ? 'Executed'
 : resolution.status === 'denied'
 ? 'Denied'
 : resolution.status === 'awaiting_human_approval'
 ? 'Awaiting Approval'
 : 'Blocked Until Authorized';

 const resolutionColor =
 resolution.status === 'executed'
 ? 'text-sage'
 : resolution.status === 'denied'
 ? 'text-terracotta'
 : resolution.status === 'awaiting_human_approval'
 ? 'text-ochre'
 : 'text-ink/72';

 const handleStartOtp = async () => {
 if (!onInitiateVerification) return;
 setStatusFeedback(null);
 const res = await onInitiateVerification(trustGate.incidentId);
 if (!res) return;
 if (res.serviceUnavailable) {
 setStatusFeedback({
 tone: 'danger',
 text: res.errorMessage || 'Vonage Verify service unavailable; sensitive access remains blocked.',
 });
 return;
 }
 if (res.sandboxTestOtpHint) {
 setSandboxOtpHint(res.sandboxTestOtpHint);
 }
 setStatusFeedback({
 tone: res.duplicateReused ? 'warning' : 'neutral',
 text: res.duplicateReused
 ? 'An active verification challenge already exists within the cooldown window — reused existing challenge.'
 : `Verification code sent via SMS to ${trustGate.maskedPhone} (Voice fallback ready).`,
 });
 };

 const handleVerifyOtp = async (e: React.FormEvent) => {
 e.preventDefault();
 if (!onCheckOtp || !challenge || !otpInput.trim()) return;
 setStatusFeedback(null);
 const res = await onCheckOtp({
 challengeId: challenge.challengeId,
 code: otpInput.trim(),
 guestId: trustGate.guestId,
 bookingId: trustGate.bookingId,
 incidentId: trustGate.incidentId,
 sessionId: trustGate.sessionId,
 });
 if (!res) return;
 setOtpInput('');
 if (res.verified) {
 setSandboxOtpHint(null);
 setStatusFeedback({ tone: 'success', text: res.message });
 } else {
 setStatusFeedback({ tone: 'danger', text: res.message });
 }
 };

 return (
 <section
 aria-label="Arbio TrustGate Identity Verification and Authorization"
 className="bg-linen border border-ink/8 rounded-xl p-5 space-y-5"
 >
 {/* Header & Provider Transparency */}
 <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-ink/8">
 <div className="space-y-1">
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="font-semibold text-ink inline-flex items-center gap-1.5">
 <ShieldCheck className="w-4 h-4 text-sage" aria-hidden="true" />
 <span>Arbio × Vonage TrustGate</span>
 </span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">{trustGate.bookingId}</span>
 <span aria-hidden="true">·</span>
 <span
 className={
 trustGate.providerMode === 'vonage_live'
 ? 'font-medium text-sage'
 : 'font-medium text-ochre'
 }
 >
 {trustGate.providerMode === 'vonage_live'
 ? 'Live Vonage Verify API v2'
 : 'Sandbox Mock Mode (Simulated — Not Real Vonage)'}
 </span>
 </div>
 <h3 className="font-display text-base font-semibold text-ink">
 {trustGate.riskAssessment.actionLabel}
 </h3>
 <p className="text-xs text-ink/72 leading-relaxed">
 {trustGate.riskAssessment.rationale}
 </p>
 </div>

 <div className="text-right text-xs space-y-0.5 shrink-0">
 <div className="text-ink/60">Risk Tier</div>
 <div
 className={`font-mono font-semibold uppercase ${
 trustGate.riskAssessment.riskLevel === 'critical'
 ? 'text-terracotta'
 : trustGate.riskAssessment.riskLevel === 'high'
 ? 'text-ochre'
 : 'text-sage'
 }`}
 >
 {trustGate.riskAssessment.riskLevel}
 </div>
 <div className="font-mono text-[11px] text-ink/60">{trustGate.maskedPhone}</div>
 </div>
 </div>

 {/* Explicit State Separation Row: Verified vs Authorized vs Denied vs Awaiting Approval */}
 <dl className="grid grid-cols-1 sm:grid-cols-3 border border-ink/8 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-ink/8">
 <div className="p-3">
 <dt className="text-[11px] text-ink/60">1. Identity Verification</dt>
 <dd className={`mt-1 text-xs font-semibold ${identityColor}`}>{identityLabel}</dd>
 <dd className="mt-0.5 text-[11px] text-ink/60 font-mono tabular-nums">
 {challenge
 ? `Attempts ${challenge.attemptsUsed}/${challenge.maxAttempts} · ${challenge.deliveryStatus.replace(/_/g, ' ')}`
 : 'SMS primary · Voice fallback'}
 </dd>
 </div>

 <div className="p-3">
 <dt className="text-[11px] text-ink/60">2. Authorization Outcome</dt>
 <dd className={`mt-1 text-xs font-semibold ${authColor}`}>{authLabel}</dd>
 <dd className="mt-0.5 text-[11px] text-ink/60 font-mono">
 {policy ? policy.policyCodes.join(', ') : 'Awaiting verified identity'}
 </dd>
 </div>

 <div className="p-3">
 <dt className="text-[11px] text-ink/60">3. Operational Resolution</dt>
 <dd className={`mt-1 text-xs font-semibold ${resolutionColor}`}>{resolutionLabel}</dd>
 <dd className="mt-0.5 text-[11px] text-ink/60 font-mono tabular-nums">
 {resolution.referenceCode ?? 'No credentials released'}
 </dd>
 </div>
 </dl>

 {/* Executed Operational Resolution Summary */}
 {resolution.status === 'executed' && resolution.accessGrantSummary && (
 <div className="p-4 rounded-lg bg-sage/12 border border-sage/35 space-y-1.5 text-xs">
 <div className="flex items-center justify-between gap-2 font-semibold text-sage">
 <span className="inline-flex items-center gap-1.5">
 <KeyRound className="w-4 h-4 shrink-0" />
 <span>Authorized Operational Resolution Executed</span>
 </span>
 <span className="font-mono tabular-nums">{resolution.referenceCode}</span>
 </div>
 <p className="text-sage leading-relaxed">{resolution.accessGrantSummary}</p>
 {resolution.expiresAt && (
 <p className="text-[11px] font-mono tabular-nums text-sage">
 Temporary access expires: {new Date(resolution.expiresAt).toLocaleTimeString()}
 </p>
 )}
 </div>
 )}

 {/* Interactive Guest OTP Verification Controls */}
 {trustGate.riskAssessment.verificationRequired &&
 challenge?.verificationStatus !== 'verified' &&
 resolution.status !== 'denied' && (
 <div className="p-4 rounded-lg bg-ivory border border-ink/8 space-y-3">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div className="space-y-0.5">
 <div className="text-xs font-semibold text-ink">
 Vonage Verify v2 Guest Identity Challenge
 </div>
 <div className="text-[11px] text-ink/72">
 Bound to guest <span className="font-medium">{trustGate.guestName}</span> · booking{' '}
 <span className="font-mono">{trustGate.bookingId}</span> · phone{' '}
 <span className="font-mono">{trustGate.maskedPhone}</span>
 </div>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 {(!challenge ||
 challenge.verificationStatus === 'failed_expired' ||
 challenge.verificationStatus === 'service_unavailable') &&
 onInitiateVerification && (
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleStartOtp()}
 className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <Smartphone className="w-3.5 h-3.5" />
 <span>Send Verification Code (SMS)</span>
 </button>
 )}

 {challenge &&
 challenge.verificationStatus === 'pending' &&
 challenge.deliveryStatus !== 'delivered_voice' &&
 onTriggerVoiceFallback && (
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void onTriggerVoiceFallback(challenge.challengeId)}
 className="px-3 py-2 rounded-lg border border-ink/12 bg-linen hover:bg-stone text-ink text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <PhoneCall className="w-3.5 h-3.5" />
 <span>Fallback to Voice Call</span>
 </button>
 )}
 </div>
 </div>

 {sandboxOtpHint && trustGate.providerMode === 'vonage_sandbox_mock' && (
 <div className="text-xs text-ochre bg-ochre/12 border border-ochre/40 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2">
 <span>
 <strong>Sandbox Mock Mode (Simulated):</strong> Use demo OTP{' '}
 <span className="font-mono font-bold tabular-nums">{sandboxOtpHint}</span> to
 simulate valid verification (or enter any other 6 digits to test invalid OTP).
 </span>
 <button
 type="button"
 onClick={() => setOtpInput(sandboxOtpHint)}
 className="text-xs font-semibold underline cursor-pointer shrink-0"
 >
 Fill Test Code
 </button>
 </div>
 )}

 {challenge &&
 (challenge.verificationStatus === 'pending' ||
 challenge.verificationStatus === 'failed_invalid_otp') &&
 onCheckOtp && (
 <form onSubmit={handleVerifyOtp} className="flex flex-wrap items-center gap-2 pt-1">
 <input
 type="text"
 inputMode="numeric"
 maxLength={8}
 value={otpInput}
 onChange={(e) => setOtpInput(e.target.value)}
 placeholder="Enter 6-digit OTP code"
 aria-label="Enter 6-digit OTP code"
 className="w-56 px-3 py-2 rounded-lg border border-ink/12 bg-linen font-mono tabular-nums text-sm text-ink focus:border-[#7A9A82] focus:outline-none"
 />
 <button
 type="submit"
 disabled={isMutating || !otpInput.trim()}
 className="px-4 py-2 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold cursor-pointer whitespace-nowrap"
 >
 Verify OTP &amp; Evaluate Policy
 </button>
 </form>
 )}
 </div>
 )}

 {/* Operations Manager Human Approval Gate for Sensitive Unautomated Policies */}
 {policy?.outcome === 'awaiting_approval' && !approval && (
 <div className="p-4 rounded-lg bg-ochre/12 border border-ochre/40 space-y-3 text-xs">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <div className="font-semibold text-ochre inline-flex items-center gap-1.5">
 <Clock className="w-4 h-4 shrink-0" />
 <span>Human Approval Required ({policy.policyCodes.join(', ')})</span>
 </div>
 {mode === 'guest' && onOpenOperationsCockpit && (
 <button
 type="button"
 onClick={onOpenOperationsCockpit}
 className="px-3 py-1.5 rounded-md bg-ink text-ivory text-xs font-medium cursor-pointer whitespace-nowrap"
 >
 Approve in Operations Cockpit
 </button>
 )}
 </div>
 <p className="text-ochre leading-relaxed">{policy.reason}</p>

 {mode === 'operations' && onRecordApproval && (
 <div className="space-y-2 pt-1">
 <input
 type="text"
 value={approvalReason}
 onChange={(e) => setApprovalReason(e.target.value)}
 placeholder="Manager authorization note (e.g., confirmed identity and authorized emergency locksmith)"
 className="w-full px-3 py-2 rounded-md border border-ochre/40 bg-linen text-xs text-ink"
 />
 <div className="flex flex-wrap items-center gap-2">
 <button
 type="button"
 disabled={isMutating}
 onClick={() =>
 void onRecordApproval(
 trustGate.incidentId,
 'approved',
 approvalReason.trim() ||
 'Operations Manager verified guest identity and authorized sensitive intervention.'
 )
 }
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink text-ivory text-xs font-semibold cursor-pointer whitespace-nowrap"
 >
 Approve Sensitive Action
 </button>
 <button
 type="button"
 disabled={isMutating}
 onClick={() =>
 void onRecordApproval(
 trustGate.incidentId,
 'denied',
 approvalReason.trim() || 'Denied by Operations Manager pending field verification.'
 )
 }
 className="px-3.5 py-2 rounded-md border border-terracotta/30 bg-linen hover:bg-terracotta/10 text-terracotta text-xs font-semibold cursor-pointer whitespace-nowrap"
 >
 Deny Action
 </button>
 </div>
 </div>
 )}
 </div>
 )}

 {/* Manager Approved -> Ready to Execute Button */}
 {approval?.decision === 'approved' &&
 resolution.status !== 'executed' &&
 onExecuteAction && (
 <div className="p-4 rounded-lg bg-sage/12 border border-sage/35 flex flex-wrap items-center justify-between gap-3 text-xs">
 <div className="text-sage">
 <strong>Manager Approval Recorded ({approval.decidedBy}):</strong> Ready to execute
 authorized operational resolution.
 </div>
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void onExecuteAction(trustGate.incidentId)}
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink text-ivory text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <Play className="w-3.5 h-3.5" />
 <span>Execute Authorized Resolution</span>
 </button>
 </div>
 )}

 {/* Feedback Banner */}
 {statusFeedback && (
 <div
 role={statusFeedback.tone === 'danger' ? 'alert' : 'status'}
 className={`px-3.5 py-2.5 rounded-lg border text-xs ${
 statusFeedback.tone === 'success'
 ? 'bg-sage/12 border-sage/35 text-sage'
 : statusFeedback.tone === 'danger'
 ? 'bg-terracotta/10 border-terracotta/30 text-terracotta'
 : statusFeedback.tone === 'warning'
 ? 'bg-ochre/12 border-ochre/40 text-ochre'
 : 'bg-ivory border-ink/8 text-ink/85'
 }`}
 >
 {statusFeedback.text}
 </div>
 )}

 {/* 7-Stage Visual TrustGate Incident Timeline */}
 <div className="space-y-2.5">
 <div className="flex items-center justify-between">
 <h4 className="font-display text-xs font-semibold text-ink">
 TrustGate Incident Timeline
 </h4>
 <span className="font-mono tabular-nums text-[11px] text-ink/60">
 7 governed stages
 </span>
 </div>

 <ol className="divide-y divide-ink/8 border border-ink/8 rounded-lg">
 {trustGate.timeline.map((stage) => {
 const vis = getStageVisual(stage.status);
 const Icon = vis.Icon;
 return (
 <li key={stage.stageKey} className="px-4 py-3 flex items-start justify-between gap-3">
 <div className="flex items-start gap-2.5 min-w-0">
 <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${vis.colorClass}`} aria-hidden="true" />
 <div className="min-w-0">
 <div className="flex flex-wrap items-center gap-2 text-xs">
 <span className="font-mono tabular-nums text-ink/60">
 0{stage.order}.
 </span>
 <span className="font-semibold text-ink">{stage.label}</span>
 <span aria-hidden="true" className="text-ink/25">
 ·
 </span>
 <span className={`font-medium ${vis.colorClass}`}>{vis.label}</span>
 </div>
 <p className="text-xs text-ink/72 mt-0.5 leading-relaxed">{stage.summary}</p>
 </div>
 </div>
 {stage.timestamp && (
 <time className="font-mono tabular-nums text-[11px] text-ink/60 shrink-0">
 {new Date(stage.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}
 </time>
 )}
 </li>
 );
 })}
 </ol>
 </div>

 {/* Collapsible Redacted Audit Decision Trail */}
 <div className="pt-2 border-t border-ink/8 space-y-2">
 <button
 type="button"
 onClick={() => setShowAuditLog((prev) => !prev)}
 aria-expanded={showAuditLog}
 className="text-xs font-medium text-ink/85 hover:text-ink inline-flex items-center gap-1 cursor-pointer"
 >
 {showAuditLog ? (
 <ChevronDown className="w-3.5 h-3.5" />
 ) : (
 <ChevronRight className="w-3.5 h-3.5" />
 )}
 <span>
 Decision Audit Trail ({trustGate.auditTrail.length} redacted events)
 </span>
 </button>

 {showAuditLog && (
 <ol className="divide-y divide-ink/8 border border-ink/8 rounded-lg bg-ivory text-xs">
 {trustGate.auditTrail.map((ev) => (
 <li key={ev.id} className="px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2">
 <div className="space-y-0.5 min-w-0 flex-1">
 <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink/60">
 <span className="font-mono font-semibold text-ink">
 {ev.eventType}
 </span>
 <span aria-hidden="true">·</span>
 <span>{ev.actor}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">
 {ev.providerMode === 'vonage_live' ? 'vonage_live' : 'sandbox_mock'}
 </span>
 </div>
 <p className="text-xs text-ink/85">{ev.summary}</p>
 </div>
 <time className="font-mono tabular-nums text-[11px] text-ink/60 shrink-0">
 {new Date(ev.timestamp).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 second: '2-digit',
 })}
 </time>
 </li>
 ))}
 </ol>
 )}
 </div>
 </section>
 );
}
