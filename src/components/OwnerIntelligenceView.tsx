import { useState } from 'react';
import { Check, Copy, Loader2, Search, TrendingUp } from 'lucide-react';
import type {
 OwnerCopilotResponse,
 PropertyCommercialMetrics,
} from '../../shared/types';

interface OwnerIntelligenceViewProps {
 metrics: PropertyCommercialMetrics[];
 onAskOwnerCopilot: (propertyId: string, question: string) => Promise<OwnerCopilotResponse>;
}

const OWNER_PRESET_QUESTIONS = [
 'Why is my apartment underperforming compared with similar properties?',
 'How are maintenance outages affecting my RevPAR and cancellation rate?',
 'What pricing and preventive actions should we approve to lift monthly revenue?',
];

export function OwnerIntelligenceView({
 metrics,
 onAskOwnerCopilot,
}: OwnerIntelligenceViewProps) {
 const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
 metrics[0]?.propertyId ?? ''
 );
 const [questionInput, setQuestionInput] = useState(OWNER_PRESET_QUESTIONS[0]);
 const [isQuerying, setIsQuerying] = useState(false);
 const [answer, setAnswer] = useState<OwnerCopilotResponse | null>(null);
 const [errorMsg, setErrorMsg] = useState<string | null>(null);
 const [msgLang, setMsgLang] = useState<'de' | 'en'>('de');
 const [copied, setCopied] = useState(false);

 const active =
 metrics.find((m) => m.propertyId === selectedPropertyId) ?? metrics[0];

 const avgRevpar = Math.round(
 metrics.reduce((s, m) => s + m.revparEur, 0) / Math.max(1, metrics.length)
 );
 const avgPeerRevpar = Math.round(
 metrics.reduce((s, m) => s + m.districtPeerRevparEur, 0) / Math.max(1, metrics.length)
 );
 const atRiskCount = metrics.filter((m) => m.ownerRetentionStatus === 'at_risk').length;
 const totalLeakage = metrics.reduce((s, m) => s + m.maintenanceCostLeakageEur, 0);
 const totalUpside = metrics.reduce((s, m) => s + m.estimatedRevenueUpsideMonthlyEur, 0);

 const runQuery = async (propId: string, q: string) => {
 if (!propId || !q.trim() || isQuerying) return;
 setIsQuerying(true);
 setErrorMsg(null);
 try {
 const res = await onAskOwnerCopilot(propId, q.trim());
 setAnswer(res);
 } catch (err) {
 setErrorMsg(err instanceof Error ? err.message : 'Unable to run owner commercial analysis.');
 } finally {
 setIsQuerying(false);
 }
 };

 const handleSubmit = (e: React.FormEvent) => {
 e.preventDefault();
 if (!active) return;
 void runQuery(active.propertyId, questionInput);
 };

 const handleCopyDraft = () => {
 if (!answer) return;
 const text = msgLang === 'de' ? answer.ownerMessageDraftDe : answer.ownerMessageDraftEn;
 navigator.clipboard.writeText(text).catch(() => {});
 setCopied(true);
 window.setTimeout(() => setCopied(false), 1800);
 };

 if (!active) {
 return (
 <div className="bg-linen border border-ink/8 rounded-lg p-8 text-center text-xs text-ink/60">
 No portfolio commercial data available.
 </div>
 );
 }

 return (
 <div className="space-y-5">
 {/* Top Commercial KPI Strip */}
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-linen border border-ink/8 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-ink/8">
 <div className="p-5">
 <div className="text-xs font-medium text-ink/60">Portfolio Avg RevPAR</div>
 <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
 €{avgRevpar}
 </div>
 <div className="mt-1 text-xs text-ink/60">
 Berlin peer benchmark €{avgPeerRevpar} · Synthetic portfolio model
 </div>
 </div>

 <div className="p-5">
 <div className="text-xs font-medium text-ink/60">Owner Retention Watch</div>
 <div className="mt-2 font-mono text-2xl font-semibold text-terracotta tabular-nums">
 {atRiskCount} at risk
 </div>
 <div className="mt-1 text-xs text-ink/60">
 Units with recurring outages or &gt;10% RevPAR lag
 </div>
 </div>

 <div className="p-5">
 <div className="text-xs font-medium text-ink/60">90-Day Cost Leakage</div>
 <div className="mt-2 font-mono text-2xl font-semibold text-ochre tabular-nums">
 €{totalLeakage.toLocaleString()}
 </div>
 <div className="mt-1 text-xs text-ink/60">
 Reactive call-outs directly eroding owner net yield
 </div>
 </div>

 <div className="p-5">
 <div className="text-xs font-medium text-ink/60">Recoverable Monthly Upside</div>
 <div className="mt-2 font-mono text-2xl font-semibold text-sage tabular-nums">
 +€{totalUpside.toLocaleString()}/mo
 </div>
 <div className="mt-1 text-xs text-ink/60">
 Closing downtime &amp; peer RevPAR gap across 4 PMS
 </div>
 </div>
 </div>

 {/* Main Two-Column Commercial Comparison + Owner Copilot */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left: Property Commercial Performance Comparison Table */}
 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8">
 <h2 className="font-display text-sm font-semibold text-ink">
 Property Commercial Ledger (Multi-PMS)
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Select a unit to inspect operational drag vs. Berlin district peer RevPAR.
 </p>
 </div>

 <div className="max-h-[640px] overflow-y-auto divide-y divide-ink/8">
 {metrics.map((m) => {
 const isSelected = m.propertyId === active.propertyId;
 return (
 <button
 key={m.propertyId}
 type="button"
 onClick={() => {
 setSelectedPropertyId(m.propertyId);
 setAnswer(null);
 setErrorMsg(null);
 }}
 className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
 isSelected ? 'bg-brass/10' : 'hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <div className="flex items-center gap-2 min-w-0">
 <span className="font-mono font-semibold text-ink">
 {m.propertyCode}
 </span>
 <span className="text-ink/60 truncate">{m.district}</span>
 </div>
 <span
 className={`font-medium whitespace-nowrap shrink-0 ${
 m.ownerRetentionStatus === 'at_risk'
 ? 'text-terracotta'
 : m.ownerRetentionStatus === 'watch'
 ? 'text-ochre'
 : 'text-sage'
 }`}
 >
 {m.ownerRetentionStatus === 'at_risk'
 ? 'Retention Risk'
 : m.ownerRetentionStatus === 'watch'
 ? 'Watch'
 : 'Healthy'}
 </span>
 </div>

 <div className="mt-1 text-xs font-medium text-ink/85 truncate">
 {m.propertyName} · <span className="text-ink/60">{m.pmsPlatform}</span>
 </div>

 <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
 <div>
 <span className="text-ink/45 block font-sans">ADR</span>
 <span className="text-ink">€{m.adrEur}</span>
 </div>
 <div>
 <span className="text-ink/45 block font-sans">Occ</span>
 <span className="text-ink">{m.occupancyPct}%</span>
 </div>
 <div>
 <span className="text-ink/45 block font-sans">RevPAR</span>
 <span
 className={
 m.revparDeltaPct < 0 ? 'text-terracotta font-semibold' : 'text-sage'
 }
 >
 €{m.revparEur} ({m.revparDeltaPct >= 0 ? '+' : ''}
 {m.revparDeltaPct}%)
 </span>
 </div>
 <div>
 <span className="text-ink/45 block font-sans">Leakage</span>
 <span className={m.maintenanceCostLeakageEur > 0 ? 'text-ochre' : 'text-ink/60'}>
 €{m.maintenanceCostLeakageEur}
 </span>
 </div>
 </div>
 </button>
 );
 })}
 </div>
 </section>

 {/* Right: Selected Property Commercial Anatomy + Interactive Owner Copilot */}
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-lg overflow-hidden divide-y divide-ink/8">
 {/* Unit Commercial Anatomy */}
 <div className="p-5 space-y-4">
 <div className="flex flex-wrap items-start justify-between gap-3">
 <div>
 <div className="text-xs font-mono text-ink/60">
 {active.propertyCode} · {active.pmsPlatform} · {active.ownerGroup}
 </div>
 <h2 className="mt-1 font-display text-base font-semibold text-ink">
 {active.propertyName} ({active.district})
 </h2>
 </div>
 <div className="text-right shrink-0">
 <div className="text-[11px] text-ink/60">Guest PII Boundary</div>
 <div className="text-xs font-medium text-sage">
 Owner-Scoped · Zero Guest PII
 </div>
 </div>
 </div>

 <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 py-3 border-y border-ink/8 text-xs">
 <div>
 <div className="text-[11px] text-ink/60">ADR</div>
 <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
 €{active.adrEur}
 </div>
 </div>
 <div>
 <div className="text-[11px] text-ink/60">Occupancy</div>
 <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
 {active.occupancyPct}%
 </div>
 </div>
 <div>
 <div className="text-[11px] text-ink/60">RevPAR vs Peer</div>
 <div
 className={`font-mono font-semibold tabular-nums mt-0.5 ${
 active.revparDeltaPct < 0 ? 'text-terracotta' : 'text-sage'
 }`}
 >
 €{active.revparEur} / €{active.districtPeerRevparEur}
 </div>
 </div>
 <div>
 <div className="text-[11px] text-ink/60">Lead Time</div>
 <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
 {active.bookingLeadTimeDays}d
 </div>
 </div>
 <div>
 <div className="text-[11px] text-ink/60">Cancellations</div>
 <div className="font-mono font-semibold text-ochre tabular-nums mt-0.5">
 {active.cancellationRatePct}%
 </div>
 </div>
 <div>
 <div className="text-[11px] text-ink/60">Rating</div>
 <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
 {active.guestRating}★
 </div>
 </div>
 </div>

 {/* Deterministic Evidence Drivers */}
 <div className="space-y-2">
 <div className="text-xs font-semibold text-ink">
 Traceable Performance Drivers (Operations → Revenue)
 </div>
 <div className="divide-y divide-ink/8">
 {active.evidenceDrivers.map((d, idx) => (
 <div key={idx} className="py-2 first:pt-0 last:pb-0 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-medium text-ink">{d.label}</span>
 <span className="font-mono text-[10px] uppercase text-ink/60">
 {d.epistemicStatus.replace('_', ' ')}
 </span>
 </div>
 <p className="text-ink/72 mt-0.5 leading-relaxed">{d.detail}</p>
 </div>
 ))}
 </div>
 </div>
 </div>

 {/* Interactive Owner Copilot Question Bar */}
 <div className="p-5 space-y-3 bg-ivory/50">
 <div className="flex items-center justify-between gap-2">
 <h3 className="text-xs font-semibold text-ink flex items-center gap-1.5">
 <TrendingUp className="w-3.5 h-3.5 text-brass" />
 <span>Owner Intelligence Copilot · Ask Commercial &amp; Performance Questions</span>
 </h3>
 </div>

 <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
 <div className="relative flex-1">
 <Search className="w-4 h-4 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={questionInput}
 onChange={(e) => setQuestionInput(e.target.value)}
 placeholder="Ask as the property owner or revenue manager..."
 className="w-full pl-9 pr-3 py-2 text-xs bg-linen border border-ink/8 rounded-md text-ink focus:outline-none focus:border-brass"
 />
 </div>
 <button
 type="submit"
 disabled={isQuerying || !questionInput.trim()}
 className="px-4 py-2 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 {isQuerying ? (
 <>
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 <span>Analyzing Yield...</span>
 </>
 ) : (
 <span>Ask Owner Copilot</span>
 )}
 </button>
 </form>

 <div className="flex flex-wrap gap-1.5">
 {OWNER_PRESET_QUESTIONS.map((q) => (
 <button
 key={q}
 type="button"
 onClick={() => {
 setQuestionInput(q);
 void runQuery(active.propertyId, q);
 }}
 className="text-left px-2.5 py-1.5 rounded border border-ink/8 bg-linen hover:bg-stone text-[11px] text-ink/85 cursor-pointer"
 >
 {q}
 </button>
 ))}
 </div>

 {errorMsg && (
 <div className="p-2.5 rounded-md bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {errorMsg}
 </div>
 )}
 </div>

 {/* Live Gemini Owner Copilot Response */}
 {answer && (
 <div className="p-5 space-y-4">
 <div className="flex flex-wrap items-start justify-between gap-3">
 <div className="max-w-xl">
 <div className="text-[11px] font-medium text-brass">
 Commercial Synthesis · {answer.propertyCode} · {answer.modelUsed}
 </div>
 <p className="mt-1 text-xs font-medium text-ink leading-relaxed">
 {answer.executiveSummary}
 </p>
 </div>
 <div className="text-right shrink-0">
 <div className="text-[11px] text-ink/60">Est. Monthly Lift</div>
 <div className="font-mono text-lg font-semibold text-sage tabular-nums">
 +€{answer.estimatedMonthlyRevparLiftEur}/mo
 </div>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-ink/8 text-xs">
 <div>
 <div className="font-semibold text-ink">PMS Pricing / Channel Action</div>
 <p className="mt-1 text-ink/85 leading-relaxed">{answer.pricingAction}</p>
 </div>
 <div>
 <div className="font-semibold text-ink">Operational Action</div>
 <p className="mt-1 text-ink/85 leading-relaxed">{answer.operationalAction}</p>
 </div>
 </div>

 <div className="pt-3 border-t border-ink/8 space-y-2">
 <div className="text-xs font-semibold text-ink">
 Evidence Chain Backing Recommendation
 </div>
 <ul className="space-y-1.5 text-xs text-ink/85">
 {answer.evidenceChain.map((ev, idx) => (
 <li key={idx} className="flex items-start justify-between gap-3">
 <span>• {ev.fact}</span>
 <span className="font-mono text-[10px] uppercase text-ink/60 shrink-0">
 {ev.epistemicStatus.replace('_', ' ')}
 </span>
 </li>
 ))}
 </ul>
 </div>

 <div className="p-3.5 rounded-md bg-ivory border border-ink/8 space-y-2">
 <div className="flex items-center justify-between gap-2">
 <span className="text-xs font-semibold text-ink">
 Ready-to-Send Owner Account Message (PII-Free)
 </span>
 <div className="flex items-center gap-2">
 <div className="flex items-center gap-1">
 {(['de', 'en'] as const).map((lang) => (
 <button
 key={lang}
 type="button"
 onClick={() => setMsgLang(lang)}
 className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded border cursor-pointer ${
 msgLang === lang
 ? 'bg-ink border-ink text-ivory'
 : 'bg-linen border-ink/8 text-ink/60'
 }`}
 >
 {lang}
 </button>
 ))}
 </div>
 <button
 type="button"
 onClick={handleCopyDraft}
 className="inline-flex items-center gap-1 text-xs font-medium text-brass hover:underline cursor-pointer"
 >
 {copied ? (
 <>
 <Check className="w-3.5 h-3.5 text-sage" />
 <span className="text-sage">Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3.5 h-3.5" />
 <span>Copy</span>
 </>
 )}
 </button>
 </div>
 </div>
 <p className="text-xs text-ink/85 leading-relaxed">
 {msgLang === 'de' ? answer.ownerMessageDraftDe : answer.ownerMessageDraftEn}
 </p>
 </div>
 </div>
 )}
 </section>
 </div>
 </div>
 );
}
