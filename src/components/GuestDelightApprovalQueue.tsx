import { useCallback, useEffect, useState } from 'react';
import {
 CheckCircle2,
 ShieldCheck,
 Sparkles,
 XCircle,
} from 'lucide-react';
import type {
 GovernedGuestAction,
 GuestJourneyOverviewPayload,
} from '../../shared/guestJourneyTypes';

interface GuestDelightApprovalQueueProps {
 onOpenGuestJourney?: () => void;
}

export function GuestDelightApprovalQueue({ onOpenGuestJourney }: GuestDelightApprovalQueueProps) {
 const [overview, setOverview] = useState<GuestJourneyOverviewPayload | null>(null);
 const [notesByAction, setNotesByAction] = useState<Record<string, string>>({});
 const [busyId, setBusyId] = useState<string | null>(null);
 const [error, setError] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);

 const loadOverview = useCallback(async () => {
 try {
 const res = await fetch('/api/v1/guest-journey/overview');
 if (!res.ok) return;
 const data = (await res.json()) as GuestJourneyOverviewPayload;
 setOverview(data);
 } catch {
 // Silent background load failure handled gracefully
 }
 }, []);

 useEffect(() => {
 void loadOverview();
 }, [loadOverview]);

 const handleDecision = async (action: GovernedGuestAction, decision: 'approve' | 'reject') => {
 setBusyId(action.id);
 setError(null);
 setNotice(null);
 try {
 const res = await fetch(`/api/v1/guest-journey/approvals/${action.id}/decide`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 decision,
 decidedBy: 'Hannah Becker (Operations Manager)',
 note: notesByAction[action.id]?.trim() || undefined,
 }),
 });
 const payload = await res.json();
 if (!res.ok) {
 throw new Error(payload?.message || `Failed to ${decision} action (${res.status})`);
 }
 if (payload.overview) {
 setOverview(payload.overview as GuestJourneyOverviewPayload);
 } else {
 await loadOverview();
 }
 setNotice(
 decision === 'approve'
 ? `Approved & sent "${action.title}" for ${action.guestName}. Peak-End Delight Score updated.`
 : `Rejected "${action.title}" for ${action.guestName}. Nothing was sent to the guest.`
 );
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to save approval decision.');
 } finally {
 setBusyId(null);
 }
 };

 if (!overview) return null;

 const pending = overview.pendingApprovals;
 const recentHistory = overview.approvalHistory.slice(0, 4);

 return (
 <section
 id="guest-delight-approval-queue"
 className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4"
 >
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-ink/8">
 <div>
 <div className="flex items-center gap-2">
 <Sparkles className="w-4 h-4 text-sage" />
 <h2 className="font-display text-sm font-semibold text-ink">
 Guest Delight Human Approval Queue (Approval Cards)
 </h2>
 </div>
 <p className="text-xs text-ink/60 mt-0.5">
 Guardrail: No guest message, recovery gesture, gift, refund, upsell, or review request is sent without explicit Operations approval.
 </p>
 </div>

 <div className="flex items-center gap-3 shrink-0">
 <span className="font-mono tabular-nums text-xs font-semibold text-ochre">
 {pending.length} Pending Approval
 </span>
 {onOpenGuestJourney && (
 <button
 type="button"
 onClick={onOpenGuestJourney}
 className="px-3 py-1.5 text-xs font-medium text-ink bg-linen border border-ink/8 hover:bg-ivory rounded-lg cursor-pointer whitespace-nowrap"
 >
 Inspect Guest Journey
 </button>
 )}
 </div>
 </div>

 {error && (
 <div className="bg-terracotta/10 border border-terracotta/30 text-terracotta rounded-lg px-3.5 py-2.5 text-xs font-medium">
 {error}
 </div>
 )}
 {notice && (
 <div className="bg-sage/12 border border-sage/35 text-sage rounded-lg px-3.5 py-2.5 text-xs font-medium">
 {notice}
 </div>
 )}

 {pending.length === 0 ? (
 <div className="rounded-lg border border-ink/8 bg-ivory p-4 text-xs text-ink/72 flex items-center justify-between gap-3">
 <span>All Guest Delight outbound actions are currently reviewed and cleared.</span>
 <span className="font-mono text-[11px] text-sage font-semibold">
 {overview.approvalHistory.filter((h) => h.status === 'approved_sent').length} Approved &amp; Sent
 </span>
 </div>
 ) : (
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
 {pending.map((action) => (
 <div
 key={action.id}
 className="rounded-xl border border-ochre/40 bg-ochre/12/40 p-4 space-y-3 flex flex-col justify-between"
 >
 <div className="space-y-2.5">
 <div className="flex items-start justify-between gap-3">
 <div>
 <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-ochre">
 {action.kind.replace('_', ' ')} · Stage: {action.stageId.replace('_', ' ')}
 </p>
 <h3 className="font-display text-sm font-semibold text-ink mt-0.5">
 {action.title}
 </h3>
 <p className="text-xs text-ink/72">
 Guest: <span className="font-medium text-ink">{action.guestName}</span> ·{' '}
 {action.propertyName}
 </p>
 </div>
 <div className="text-right shrink-0">
 <p className="font-mono tabular-nums text-sm font-semibold text-ink">
 €{action.costEur}
 </p>
 <p className="font-mono text-[10px] text-ink/60">
 {action.shaclThresholdTriggered ? 'SHACL > €25' : 'Human Gate'}
 </p>
 </div>
 </div>

 <div className="rounded-lg border border-ink/8 bg-linen p-3 space-y-1.5">
 <p className="font-mono text-[10px] uppercase tracking-wide text-ink/60">
 Draft Copy to Guest
 </p>
 <p className="text-xs text-ink leading-relaxed">
 “{action.draftMessage}”
 </p>
 </div>

 <div className="space-y-1 text-[11px] text-ink/72">
 <p className="flex items-center gap-1.5 text-sage font-medium">
 <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
 <span>
 {action.shaclRuleNote} · GDPR Personalization:{' '}
 {action.personalizationUsed ? 'Consented' : 'Disabled (Generic)'}
 </span>
 </p>
 <p className="text-[11px] text-ink/72">
 <span className="font-medium text-ink">Grounded Stay Facts:</span>{' '}
 {action.groundedFacts.join(' · ')}
 </p>
 </div>
 </div>

 <div className="pt-2 border-t border-ochre/40/70 space-y-2.5">
 <input
 type="text"
 value={notesByAction[action.id] ?? ''}
 onChange={(e) =>
 setNotesByAction((prev) => ({ ...prev, [action.id]: e.target.value }))
 }
 placeholder="Optional Operations approval rationale..."
 className="w-full rounded-lg border border-ink/12 bg-linen px-3 py-1.5 text-xs text-ink focus:border-[#7A9A82] focus:outline-none"
 />
 <div className="flex items-center gap-2">
 <button
 type="button"
 disabled={busyId === action.id}
 onClick={() => void handleDecision(action, 'approve')}
 className="flex-1 py-2 px-3 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
 >
 <CheckCircle2 className="w-3.5 h-3.5" />
 <span>{busyId === action.id ? 'Approving...' : 'Approve & Send'}</span>
 </button>
 <button
 type="button"
 disabled={busyId === action.id}
 onClick={() => void handleDecision(action, 'reject')}
 className="py-2 px-3 rounded-lg border border-terracotta/30 bg-linen hover:bg-terracotta/10 text-terracotta text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
 >
 <XCircle className="w-3.5 h-3.5" />
 <span>Reject</span>
 </button>
 </div>
 </div>
 </div>
 ))}
 </div>
 )}

 {/* Recent Governed Approval Audit Trail */}
 {recentHistory.length > 0 && (
 <div className="pt-3 border-t border-ink/8 space-y-2">
 <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-ink/60">
 Recent Guest Delight Decisions
 </p>
 <div className="divide-y divide-ink/8">
 {recentHistory.map((item) => (
 <div
 key={item.id}
 className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
 >
 <div className="min-w-0">
 <span className="font-medium text-ink">{item.title}</span>
 <span className="text-ink/60">
 {' '}
 · {item.guestName} · €{item.costEur}
 </span>
 </div>
 <div className="flex items-center gap-2 shrink-0 text-[11px]">
 <span
 className={`font-mono font-semibold ${
 item.status === 'approved_sent' ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {item.status === 'approved_sent' ? 'APPROVED & SENT' : 'REJECTED'}
 </span>
 <span className="text-ink/60">by {item.decidedBy ?? 'Operations'}</span>
 </div>
 </div>
 ))}
 </div>
 </div>
 )}
 </section>
 );
}
