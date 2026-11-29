import { useCallback, useEffect, useState } from 'react';
import {
 AlertTriangle,
 Check,
 CheckCircle2,
 Coffee,
 Copy,
 HeartHandshake,
 Home,
 KeyRound,
 PhoneCall,
 RotateCcw,
 ShieldCheck,
 Thermometer,
 Wifi,
} from 'lucide-react';
import type {
 DelightOverviewPayload,
 DelightSeason,
 MicroRecoveryCase,
} from '../../shared/delightTypes';

const IMAGE_MAP = {
 arrival_courtyard: '/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg',
 partner_bakery: '/src/assets/images/partner_bakery_coffee_1795941143620.jpg',
 owner_care_proof: '/src/assets/images/owner_care_proof_apartment_1795941144427.jpg',
} as const;

type DelightTab = 'arrival' | 'recovery' | 'owner' | 'strategy';

const RECOVERY_PRESETS: Array<{
 label: string;
 message: string;
 bookingValueEur: number;
 requestedAmountEur?: number;
 hasActiveComplaint?: boolean;
}> = [
 {
 label: 'Broken coffee machine (Minor friction)',
 message:
 'Good morning! The espresso machine stopped brewing and is leaking water onto the counter.',
 bookingValueEur: 680,
 },
 {
 label: 'Missing extra towels (Minor friction)',
 message: 'Could we get two extra bath towels? There were only two left in the bathroom.',
 bookingValueEur: 420,
 },
 {
 label: 'Lockout in pouring rain (Empathy guardrail)',
 message:
 'I am locked out in the rain at midnight and my phone is almost dead — please help me get in!',
 bookingValueEur: 680,
 },
 {
 label: 'Bereavement / Medical emergency (Empathy guardrail)',
 message:
 'We just got news of a medical emergency and family bereavement and have to leave for the hospital tonight.',
 bookingValueEur: 680,
 },
 {
 label: '€120 refund request (Over micro-budget)',
 message: 'The street outside was noisy and I want a €120 partial refund right now.',
 bookingValueEur: 680,
 requestedAmountEur: 120,
 },
];

function ResilientPhoto({
 slot,
 alt,
 caption,
}: {
 slot: keyof typeof IMAGE_MAP;
 alt: string;
 caption?: string;
}) {
 const [failed, setFailed] = useState(false);

 if (failed) {
 return (
 <div className="w-full aspect-[4/3] rounded-lg bg-stone border border-ink/8 flex flex-col items-center justify-center p-4 text-center">
 <Home className="w-5 h-5 text-ink/60 mb-1.5" aria-hidden="true" />
 <p className="text-xs font-medium text-ink/85">{alt}</p>
 </div>
 );
 }

 return (
 <figure className="relative overflow-hidden rounded-lg border border-ink/8 bg-ivory">
 <img
 src={IMAGE_MAP[slot]}
 alt={alt}
 referrerPolicy="no-referrer"
 onError={() => setFailed(true)}
 className="w-full aspect-[4/3] object-cover block"
 />
 {caption && (
 <figcaption className="absolute inset-x-0 bottom-0 px-3.5 py-2.5 bg-gradient-to-t from-ink/80 via-ink/45 to-transparent text-xs text-ivory leading-snug">
 {caption}
 </figcaption>
 )}
 </figure>
 );
}

interface ProductDelightViewProps {
 initialTab?: DelightTab;
 embedded?: boolean;
}

export function ProductDelightView({
 initialTab = 'arrival',
 embedded = false,
}: ProductDelightViewProps = {}) {
 const [overview, setOverview] = useState<DelightOverviewPayload | null>(null);
 const [isLoading, setIsLoading] = useState(true);
 const [isMutating, setIsMutating] = useState(false);
 const [error, setError] = useState<string | null>(null);

 const [activeTab, setActiveTab] = useState<DelightTab>(initialTab);
 const [selectedArrivalId, setSelectedArrivalId] = useState<string>('arr-ber-108');
 const [selectedDigestId, setSelectedDigestId] = useState<string>('dig-ber-204');
 const [copiedField, setCopiedField] = useState<string | null>(null);

 // Recovery simulator form state
 const [recoveryMsg, setRecoveryMsg] = useState<string>(RECOVERY_PRESETS[0].message);
 const [bookingValueEur, setBookingValueEur] = useState<string>('680');
 const [requestedAmountEur, setRequestedAmountEur] = useState<string>('');
 const [hasActiveComplaint, setHasActiveComplaint] = useState<boolean>(false);
 const [latestRecovery, setLatestRecovery] = useState<MicroRecoveryCase | null>(null);

 const loadOverview = useCallback(async () => {
 try {
 const res = await fetch('/api/v1/delight/overview');
 if (!res.ok) throw new Error('Unable to load Arbio Product Delight workspace.');
 const data = (await res.json()) as DelightOverviewPayload;
 setOverview(data);
 if (data.recoveryCases.length > 0 && !latestRecovery) {
 setLatestRecovery(data.recoveryCases[0]);
 }
 setError(null);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Failed to load Product Delight data.');
 } finally {
 setIsLoading(false);
 }
 }, [latestRecovery]);

 useEffect(() => {
 void loadOverview();
 }, [loadOverview]);

 const handleCopy = async (label: string, value: string) => {
 try {
 await navigator.clipboard.writeText(value);
 setCopiedField(label);
 window.setTimeout(() => setCopiedField(null), 1800);
 } catch {
 setCopiedField(label);
 window.setTimeout(() => setCopiedField(null), 1800);
 }
 };

 const handleSeasonChange = async (season: DelightSeason) => {
 setIsMutating(true);
 try {
 const res = await fetch('/api/v1/delight/season', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ season }),
 });
 if (res.ok) {
 setOverview((await res.json()) as DelightOverviewPayload);
 }
 } finally {
 setIsMutating(false);
 }
 };

 const handleSmartLockFailure = async (cardId: string) => {
 setIsMutating(true);
 setError(null);
 try {
 const res = await fetch(`/api/v1/delight/arrival/${encodeURIComponent(cardId)}/smart-lock-attempt`, {
 method: 'POST',
 });
 if (!res.ok) throw new Error('Failed to record smart-lock attempt.');
 await loadOverview();
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to update smart-lock status.');
 } finally {
 setIsMutating(false);
 }
 };

 const handleCantFindDoor = async (cardId: string) => {
 setIsMutating(true);
 setError(null);
 try {
 const res = await fetch(`/api/v1/delight/arrival/${encodeURIComponent(cardId)}/cant-find-door`, {
 method: 'POST',
 });
 if (!res.ok) throw new Error('Failed to trigger human arrival assist.');
 await loadOverview();
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to trigger human assist.');
 } finally {
 setIsMutating(false);
 }
 };

 const handleResolveFallback = async (cardId: string) => {
 setIsMutating(true);
 try {
 await fetch(`/api/v1/delight/arrival/${encodeURIComponent(cardId)}/resolve-fallback`, {
 method: 'POST',
 });
 await loadOverview();
 } finally {
 setIsMutating(false);
 }
 };

 const handleArrivalPulse = async (
 cardId: string,
 rating: 'effortless' | 'okay' | 'stressful'
 ) => {
 setIsMutating(true);
 try {
 await fetch(`/api/v1/delight/arrival/${encodeURIComponent(cardId)}/pulse`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ rating }),
 });
 await loadOverview();
 } finally {
 setIsMutating(false);
 }
 };

 const handleEvaluateRecovery = async (e: React.FormEvent) => {
 e.preventDefault();
 if (!recoveryMsg.trim()) return;
 setIsMutating(true);
 setError(null);
 try {
 const parsedReq = requestedAmountEur.trim() ? Number(requestedAmountEur) : undefined;
 const res = await fetch('/api/v1/delight/recovery/evaluate', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 guestMessage: recoveryMsg.trim(),
 bookingValueEur: Number(bookingValueEur) || 680,
 requestedAmountEur:
 typeof parsedReq === 'number' && Number.isFinite(parsedReq) ? parsedReq : undefined,
 hasActiveUnresolvedComplaint: hasActiveComplaint,
 }),
 });
 const json = (await res.json()) as {
 recoveryCase?: MicroRecoveryCase;
 message?: string;
 };
 if (!res.ok || !json.recoveryCase) {
 throw new Error(json.message || 'Recovery evaluation failed.');
 }
 setLatestRecovery(json.recoveryCase);
 await loadOverview();
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Failed to evaluate micro-recovery.');
 } finally {
 setIsMutating(false);
 }
 };

 const handleRedeemVoucher = async (offerId: string) => {
 setIsMutating(true);
 try {
 const res = await fetch(`/api/v1/delight/recovery/${encodeURIComponent(offerId)}/redeem`, {
 method: 'POST',
 });
 const json = (await res.json()) as { recoveryCase?: MicroRecoveryCase };
 if (res.ok && json.recoveryCase) {
 if (latestRecovery?.id === offerId) {
 setLatestRecovery(json.recoveryCase);
 }
 await loadOverview();
 }
 } finally {
 setIsMutating(false);
 }
 };

 const handleOwnerTrustPulse = async (digestId: string, score: number) => {
 setIsMutating(true);
 try {
 await fetch(`/api/v1/delight/owner/${encodeURIComponent(digestId)}/hats`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ score }),
 });
 await loadOverview();
 } finally {
 setIsMutating(false);
 }
 };

 const handleResetDelight = async () => {
 setIsMutating(true);
 try {
 const res = await fetch('/api/v1/delight/reset', { method: 'POST' });
 if (res.ok) {
 const fresh = (await res.json()) as DelightOverviewPayload;
 setOverview(fresh);
 setLatestRecovery(fresh.recoveryCases[0] ?? null);
 }
 } finally {
 setIsMutating(false);
 }
 };

 if (isLoading || !overview) {
 return (
 <div className="max-w-[1360px] mx-auto py-16 text-center text-xs text-ink/60">
 Loading Arbio Product Delight workspace...
 </div>
 );
 }

 const activeArrival =
 overview.arrivalCards.find((c) => c.id === selectedArrivalId) ?? overview.arrivalCards[0];
 const activeDigest =
 overview.ownerDigests.find((d) => d.id === selectedDigestId) ?? overview.ownerDigests[0];

 return (
 <div className="max-w-[1360px] mx-auto space-y-6">
 {/* Header: Strategic Thesis & Sub-Navigation */}
 <div className="space-y-5 pb-5 border-b border-ink/8">
 <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
 {!embedded ? (
 <div className="max-w-3xl">
 <p className="text-xs font-medium text-sage">
 Arbio One · Fix → Delight → Earn
 </p>
 <h1 className="font-display text-2xl md:text-[28px] font-semibold text-ink tracking-tight leading-tight mt-1.5">
 Fix first. Delight next. Earn naturally.
 </h1>
 <p className="text-sm text-ink/72 mt-1.5 leading-relaxed">
 Reliable operations come first. Arbio earns direct re-bookings and owner retention by pairing fast issue recovery with calm hospitality, local warmth, and strict empathy guardrails.
 </p>
 </div>
 ) : (
 <div>
 <p className="text-xs font-medium text-sage">
 Monthly Care Proof · Seasonal Delight Refresh
 </p>
 <h2 className="font-display text-lg font-semibold text-ink mt-0.5">
 Owner Care Proof Digest & Micro-Recovery Guardrails
 </h2>
 </div>
 )}

 <div className="flex flex-wrap items-center gap-3 shrink-0">
 {/* Anti-Habituation Season Selector */}
 <div
 className="flex items-center gap-1 p-1 bg-stone rounded-lg"
 aria-label="Seasonal Anti-Habituation Refresh"
 >
 {(['winter', 'spring', 'summer', 'autumn'] as const).map((s) => (
 <button
 key={s}
 type="button"
 disabled={isMutating}
 onClick={() => void handleSeasonChange(s)}
 className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer whitespace-nowrap transition-colors ${
 overview.activeSeason === s
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {s}
 </button>
 ))}
 </div>

 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleResetDelight()}
 className="px-3.5 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink/85 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <RotateCcw className="w-3.5 h-3.5" />
 <span>Reset Delight Demo</span>
 </button>
 </div>
 </div>

 {/* 4-Column Behavioral & Emotional North-Star Strip */}
 <dl className="grid grid-cols-2 lg:grid-cols-4 bg-linen border border-ink/8 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-ink/8">
 <div className="p-4">
 <dt className="text-xs text-ink/60">Smooth Check-In Pulse (Guest Emotional)</dt>
 <dd className="font-mono tabular-nums text-2xl font-semibold text-sage mt-1">
 {overview.metrics.guestEmotional.smoothCheckInPulsePct}%
 </dd>
 <dd className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 {overview.metrics.guestEmotional.pulsesRecorded} pulses ·{' '}
 {overview.metrics.guestBehavioral.checkInTicketRatePer100}/100 check-in tickets
 </dd>
 </div>

 <div className="p-4">
 <dt className="text-xs text-ink/60">Local Voucher Redemption (Guest Behavioral)</dt>
 <dd className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {overview.metrics.guestBehavioral.voucherRedemptionRatePct}%
 </dd>
 <dd className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 {overview.metrics.guestBehavioral.vouchersRedeemed}/
 {overview.metrics.guestBehavioral.vouchersIssued} redeemed ·{' '}
 {overview.metrics.guestBehavioral.repeatDirectBookingRatePct}% direct repeat
 </dd>
 </div>

 <div className="p-4">
 <dt className="text-xs text-ink/60">Owner Trust HaTS (Owner Emotional)</dt>
 <dd className="font-mono tabular-nums text-2xl font-semibold text-sage mt-1">
 {overview.metrics.ownerEmotional.trustHatsScoreOutOf5.toFixed(2)} / 5
 </dd>
 <dd className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 NPS {overview.metrics.ownerEmotional.ownerNps} ·{' '}
 {overview.metrics.ownerBehavioral.ownerRetentionRatePct}% retention
 </dd>
 </div>

 <div className="p-4">
 <dt className="text-xs text-ink/60">Empathy &amp; Human Fallback Guardrails</dt>
 <dd className="font-mono tabular-nums text-2xl font-semibold text-ink mt-1">
 {overview.metrics.guardrailHealth.empathySuppressionsTriggered}
 </dd>
 <dd className="text-[11px] text-ink/60 mt-0.5 font-mono tabular-nums">
 upsells/surprises suppressed ·{' '}
 {overview.metrics.guardrailHealth.priorityHumanFallbacksTriggered} human call bypasses
 </dd>
 </div>
 </dl>

 {/* Primary Feature Switcher */}
 <div className="flex items-center gap-6 border-b border-ink/8 text-sm font-medium overflow-x-auto">
 {(
 [
 { id: 'arrival', label: '01. Proactive Arrival Guardian' },
 { id: 'recovery', label: '02. Frictionless Recovery & Empathy Gate' },
 { id: 'owner', label: '03. Owner Yield Story & Care Digest' },
 { id: 'strategy', label: '04. Delight Grid, 50-40-10 & Guardrails' },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={`pb-3 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
 activeTab === tab.id
 ? 'border-[#7A9A82] text-ink'
 : 'border-transparent text-ink/60 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>

 {error && (
 <div className="p-3 rounded-lg bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {error}
 </div>
 )}

 {/* ===================================================================== */}
 {/* TAB 1: INITIATIVE A — PROACTIVE ARRIVAL GUARDIAN (GUEST) */}
 {/* ===================================================================== */}
 {activeTab === 'arrival' && activeArrival && (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left: Utility-First No-Login Arrival Card (Anti-Distraction Compliant) */}
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-xl p-6 space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink/8">
 <div>
 <p className="text-xs text-ink/60">
 Initiative A · WhatsApp / SMS Arrival Card · No Login Required · Triggered{' '}
 {activeArrival.triggerLeadHours}h pre-arrival
 </p>
 <h2 className="font-display text-lg font-semibold text-ink mt-0.5">
 {activeArrival.apartmentName}
 </h2>
 <p className="text-xs text-ink/72 mt-0.5">
 {activeArrival.guestName} · {activeArrival.bookingId} ·{' '}
 {activeArrival.arrivalWindow}
 </p>
 </div>

 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {overview.arrivalCards.map((c) => (
 <button
 key={c.id}
 type="button"
 onClick={() => setSelectedArrivalId(c.id)}
 className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors ${
 activeArrival.id === c.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {c.city}
 </button>
 ))}
 </div>
 </div>

 {/* ANTI-DISTRACTION GUARDRAIL: Door Access Code & Wi-Fi ALWAYS first, zero clutter above */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
 <div className="p-4 rounded-xl bg-sage/12 border border-sage/35 space-y-2">
 <div className="flex items-center justify-between text-xs text-sage font-medium">
 <span className="inline-flex items-center gap-1.5">
 <KeyRound className="w-4 h-4" />
 <span>Door Access Code (Offline Cached)</span>
 </span>
 </div>
 <div className="flex items-center justify-between gap-2">
 <span className="font-mono tabular-nums text-2xl font-bold tracking-wider text-ink">
 {activeArrival.doorAccessCode}
 </span>
 <button
 type="button"
 onClick={() => void handleCopy('door', activeArrival.doorAccessCode)}
 className="px-3 py-1.5 rounded-lg bg-ink hover:bg-ink text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 {copiedField === 'door' ? (
 <>
 <Check className="w-3.5 h-3.5" />
 <span>Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3.5 h-3.5" />
 <span>Copy PIN</span>
 </>
 )}
 </button>
 </div>
 <p className="text-[11px] text-sage">
 Works without cell signal · Active through check-out
 </p>
 </div>

 <div className="p-4 rounded-xl bg-ivory border border-ink/8 space-y-2">
 <div className="flex items-center justify-between text-xs text-ink/85 font-medium">
 <span className="inline-flex items-center gap-1.5">
 <Wifi className="w-4 h-4 text-ink" />
 <span>Apartment Wi-Fi</span>
 </span>
 </div>
 <div className="flex items-center justify-between gap-2">
 <div className="min-w-0">
 <p className="font-mono text-xs font-semibold text-ink truncate">
 {activeArrival.wifiNetwork}
 </p>
 <p className="font-mono tabular-nums text-sm text-ink/85">
 {activeArrival.wifiPassword}
 </p>
 </div>
 <button
 type="button"
 onClick={() => void handleCopy('wifi', activeArrival.wifiPassword)}
 className="px-3 py-1.5 rounded-lg border border-ink/12 bg-linen hover:bg-stone text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 {copiedField === 'wifi' ? (
 <>
 <Check className="w-3.5 h-3.5 text-sage" />
 <span>Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3.5 h-3.5" />
 <span>Copy</span>
 </>
 )}
 </button>
 </div>
 <p className="text-[11px] text-ink/60">
 Anti-Distraction Guardrail: Door PIN &amp; Wi-Fi always pinned first
 </p>
 </div>
 </div>

 {/* Weather-Aware Smart Thermostat Comfort Prep */}
 <div className="p-4 rounded-xl bg-ivory border border-ink/8 flex items-start gap-3">
 <Thermometer className="w-4 h-4 text-sage shrink-0 mt-0.5" aria-hidden="true" />
 <div className="text-xs space-y-1">
 <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
 <span>Smart Comfort Prep Active</span>
 <span aria-hidden="true" className="text-ink/25">
 ·
 </span>
 <span className="font-mono tabular-nums text-sage">
 Outside {activeArrival.outsideTempC}°C → Pre-warmed to{' '}
 {activeArrival.preWarmedTargetTempC}°C
 </span>
 </div>
 <p className="text-ink/72 leading-relaxed">{activeArrival.thermostatMessage}</p>
 </div>
 </div>

 {/* Courtyard Door Visual Guide (10-second loop preview frame + 3 concise steps) */}
 <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch pt-1">
 <div className="md:col-span-6">
 <ResilientPhoto
 slot="arrival_courtyard"
 alt={`${activeArrival.apartmentName} illuminated courtyard entrance and smart-lock keypad`}
 caption={`${activeArrival.walkthroughDurationSec}s visual door guide · Rear courtyard oak entrance`}
 />
 </div>
 <div className="md:col-span-6 flex flex-col justify-between space-y-3">
 <div className="space-y-2">
 <h3 className="text-xs font-semibold text-ink">
 Exact Courtyard &amp; Door Steps
 </h3>
 <p className="text-xs text-ink/72 leading-relaxed">
 {activeArrival.walkthroughSummary}
 </p>
 <ol className="space-y-2 pt-1">
 {activeArrival.walkthroughSteps.map((step) => (
 <li key={step.stepNumber} className="text-xs text-ink/85 flex gap-2">
 <span className="font-mono tabular-nums font-semibold text-sage shrink-0">
 0{step.stepNumber}.
 </span>
 <span>{step.instruction}</span>
 </li>
 ))}
 </ol>
 </div>

 {/* Seasonal Surface Delight strictly placed BELOW core access utility */}
 <p className="text-[11px] text-ink/60 pt-2 border-t border-ink/8">
 Seasonal note ({overview.activeSeason}):{' '}
 {activeArrival.seasonalBannerBySeason[overview.activeSeason]}
 </p>
 </div>
 </div>
 </section>

 {/* Right: Seamless Human Fallback Simulator & 1-Tap Emotional Pulse */}
 <aside className="lg:col-span-5 space-y-6">
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-4">
 <div className="flex items-center justify-between">
 <h3 className="font-display text-sm font-semibold text-ink">
 Seamless Human Fallback (Zero AI Loop)
 </h3>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 Failed PINs: {activeArrival.failedSmartLockAttempts}/2
 </span>
 </div>

 <p className="text-xs text-ink/72 leading-relaxed">
 If a guest fails smart-lock entry twice or taps &ldquo;I can&rsquo;t find the
 door,&rdquo; Arbio bypasses standard AI Q&amp;A immediately and opens a priority
 human call with live photo guidance.
 </p>

 {activeArrival.humanFallback.status === 'active_priority_assist' ? (
 <div className="p-4 rounded-lg bg-ochre/12 border border-ochre/40 space-y-2.5 text-xs">
 <div className="flex items-center gap-2 font-semibold text-ochre">
 <PhoneCall className="w-4 h-4 shrink-0" />
 <span>Priority Human Call &amp; Photo Assist Active</span>
 </div>
 <p className="text-ochre leading-relaxed">
 {activeArrival.humanFallback.message}
 </p>
 <p className="font-mono text-[11px] text-ochre">
 Specialist: {activeArrival.humanFallback.assignedSpecialist} · AI Q&amp;A
 Bypassed: Yes
 </p>
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleResolveFallback(activeArrival.id)}
 className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Confirm Guest Safely Inside
 </button>
 </div>
 ) : activeArrival.humanFallback.status === 'resolved' ? (
 <div className="p-3.5 rounded-lg bg-sage/12 border border-sage/35 text-xs text-sage flex items-center gap-2">
 <CheckCircle2 className="w-4 h-4 shrink-0 text-sage" />
 <span>{activeArrival.humanFallback.message}</span>
 </div>
 ) : null}

 <div className="flex flex-wrap gap-2 pt-1">
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleSmartLockFailure(activeArrival.id)}
 className="flex-1 px-3.5 py-2 rounded-lg border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink cursor-pointer whitespace-nowrap"
 >
 Simulate Failed Smart-Lock Entry ({activeArrival.failedSmartLockAttempts + 1})
 </button>
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleCantFindDoor(activeArrival.id)}
 className="flex-1 px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer whitespace-nowrap"
 >
 Guest: &ldquo;I can&rsquo;t find the door&rdquo;
 </button>
 </div>
 </section>

 {/* Post-Check-In 1-Tap Emotional Pulse */}
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <h3 className="font-display text-sm font-semibold text-ink">
 Post-Check-In 1-Tap Pulse (Guest Emotional KPI)
 </h3>
 <p className="text-xs text-ink/72">
 &ldquo;How smooth was getting into {activeArrival.apartmentName.split('·')[0].trim()}
 ?&rdquo;
 </p>
 <div className="grid grid-cols-3 gap-2">
 {(
 [
 { id: 'effortless', label: 'Effortless' },
 { id: 'okay', label: 'Fine' },
 { id: 'stressful', label: 'Needed Help' },
 ] as const
 ).map((opt) => {
 const selected = activeArrival.checkInPulse?.rating === opt.id;
 return (
 <button
 key={opt.id}
 type="button"
 disabled={isMutating}
 onClick={() => void handleArrivalPulse(activeArrival.id, opt.id)}
 className={`py-2.5 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
 selected
 ? 'border-[#7A9A82] bg-sage/12 text-sage'
 : 'border-ink/8 bg-linen hover:bg-ivory text-ink/85'
 }`}
 >
 {opt.label}
 </button>
 );
 })}
 </div>
 {activeArrival.checkInPulse && (
 <p className="text-[11px] text-sage font-medium">
 Recorded &ldquo;{activeArrival.checkInPulse.rating}&rdquo; — live Guest Emotional
 score updated above.
 </p>
 )}
 </section>
 </aside>
 </div>
 )}

 {/* ===================================================================== */}
 {/* TAB 2: INITIATIVE B — FRICTIONLESS RECOVERY & EMPATHY GUARDRAIL */}
 {/* ===================================================================== */}
 {activeTab === 'recovery' && (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left: Interactive Empathy Guardrail & Micro-Budget Simulator */}
 <section className="lg:col-span-6 bg-linen border border-ink/8 rounded-xl p-6 space-y-4">
 <div>
 <p className="text-xs text-ink/60">
 Initiative B · €30–€50 Micro-Budget Autonomy + Gate #1 Anti-Exclusion Guardrail
 </p>
 <h2 className="font-display text-lg font-semibold text-ink mt-0.5">
 Frictionless Recovery &amp; Local Partner Surprise
 </h2>
 <p className="text-xs text-ink/72 mt-1 leading-relaxed">
 Test how Arbio turns verified minor stay friction into a neighborhood bakery
 gesture — while automatically suppressing Fun, Surprise, and Upsells whenever
 distress, safety risk, or an active complaint is detected.
 </p>
 </div>

 <div className="flex flex-wrap gap-2">
 {RECOVERY_PRESETS.map((preset) => (
 <button
 key={preset.label}
 type="button"
 onClick={() => {
 setRecoveryMsg(preset.message);
 setBookingValueEur(String(preset.bookingValueEur));
 setRequestedAmountEur(
 preset.requestedAmountEur ? String(preset.requestedAmountEur) : ''
 );
 setHasActiveComplaint(Boolean(preset.hasActiveComplaint));
 }}
 className="px-3 py-1.5 rounded-lg border border-ink/8 bg-ivory hover:bg-stone text-xs text-ink/85 cursor-pointer"
 >
 {preset.label}
 </button>
 ))}
 </div>

 <form onSubmit={handleEvaluateRecovery} className="space-y-4 pt-2 border-t border-ink/8">
 <div className="space-y-1.5">
 <label htmlFor="recovery-msg" className="block text-xs font-medium text-ink/85">
 Guest Message
 </label>
 <textarea
 id="recovery-msg"
 rows={3}
 value={recoveryMsg}
 onChange={(e) => setRecoveryMsg(e.target.value)}
 className="w-full rounded-lg border border-ink/12 bg-ivory focus:bg-linen focus:border-[#7A9A82] focus:outline-none px-3.5 py-2.5 text-sm text-ink"
 />
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label htmlFor="booking-val" className="block text-xs font-medium text-ink/85 mb-1">
 Booking Value (€) — sets €30–€50 cap
 </label>
 <input
 id="booking-val"
 type="number"
 min={100}
 max={5000}
 value={bookingValueEur}
 onChange={(e) => setBookingValueEur(e.target.value)}
 className="w-full rounded-lg border border-ink/12 px-3 py-2 font-mono tabular-nums text-sm text-ink"
 />
 </div>
 <div>
 <label htmlFor="req-amt" className="block text-xs font-medium text-ink/85 mb-1">
 Optional Requested Credit (€)
 </label>
 <input
 id="req-amt"
 type="number"
 min={0}
 max={1000}
 value={requestedAmountEur}
 onChange={(e) => setRequestedAmountEur(e.target.value)}
 placeholder="Auto (€15–€20)"
 className="w-full rounded-lg border border-ink/12 px-3 py-2 font-mono tabular-nums text-sm text-ink"
 />
 </div>
 </div>

 <label className="flex items-center gap-2 text-xs text-ink/85 cursor-pointer">
 <input
 type="checkbox"
 checked={hasActiveComplaint}
 onChange={(e) => setHasActiveComplaint(e.target.checked)}
 className="rounded border-ink/12"
 />
 <span>Guest currently has an active unresolved complaint (suppresses upsells &amp; surprise copy)</span>
 </label>

 <button
 type="submit"
 disabled={isMutating || !recoveryMsg.trim()}
 className="w-full py-2.5 px-4 rounded-lg bg-ink hover:bg-ink disabled:opacity-50 text-ivory text-xs font-semibold cursor-pointer"
 >
 {isMutating
 ? 'Evaluating Empathy Guardrail & Micro-Budget...'
 : 'Run Empathy Guardrail & Recovery Engine'}
 </button>
 </form>
 </section>

 {/* Right: Live Decision Output + Local Partner Voucher */}
 <section className="lg:col-span-6 space-y-5">
 {latestRecovery && (
 <div className="bg-linen border border-ink/8 rounded-xl p-6 space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-ink/8">
 <div className="flex items-center gap-2 text-xs font-semibold">
 {latestRecovery.decision === 'autonomous_micro_recovery' ? (
 <>
 <Coffee className="w-4 h-4 text-sage" />
 <span className="text-sage">
 Autonomous Micro-Recovery Authorized (Within €
 {latestRecovery.microBudgetCapEur} Cap)
 </span>
 </>
 ) : latestRecovery.decision === 'calm_human_escalation' ? (
 <>
 <HeartHandshake className="w-4 h-4 text-terracotta" />
 <span className="text-terracotta">
 Empathy Guardrail Tripped — Calm Human Routing Only
 </span>
 </>
 ) : (
 <>
 <AlertTriangle className="w-4 h-4 text-ochre" />
 <span className="text-ochre">
 Escalated to Operations Manager (Exceeds €
 {latestRecovery.microBudgetCapEur} Micro-Budget)
 </span>
 </>
 )}
 </div>
 <span className="font-mono tabular-nums text-[11px] text-ink/60">
 Tone: {latestRecovery.guardrail.recommendedTone.replace(/_/g, ' ')}
 </span>
 </div>

 {/* Guardrail Verdict */}
 <dl className="grid grid-cols-3 border border-ink/8 rounded-lg divide-x divide-ink/8 text-xs">
 <div className="p-3">
 <dt className="text-[11px] text-ink/60">Surprise / Celebration</dt>
 <dd
 className={`mt-1 font-semibold ${
 latestRecovery.guardrail.allowSurpriseOrCelebration
 ? 'text-sage'
 : 'text-terracotta'
 }`}
 >
 {latestRecovery.guardrail.allowSurpriseOrCelebration
 ? 'Permitted'
 : 'Suppressed'}
 </dd>
 </div>
 <div className="p-3">
 <dt className="text-[11px] text-ink/60">Automated Upsell</dt>
 <dd className="mt-1 font-semibold text-terracotta">Blocked</dd>
 </div>
 <div className="p-3">
 <dt className="text-[11px] text-ink/60">Human Routing</dt>
 <dd
 className={`mt-1 font-semibold ${
 latestRecovery.guardrail.routeToHumanImmediately
 ? 'text-ochre'
 : 'text-ink'
 }`}
 >
 {latestRecovery.guardrail.routeToHumanImmediately
 ? 'Immediate Priority'
 : 'Ops Logged'}
 </dd>
 </div>
 </dl>

 <p className="text-xs text-ink/72 leading-relaxed">
 {latestRecovery.guardrail.guardrailExplanation}
 </p>

 {/* Guest-Facing Agent Response */}
 <div className="p-4 rounded-lg bg-ivory border border-ink/8 space-y-1.5">
 <p className="text-[11px] font-medium text-ink/60">
 Guest-Facing Response
 </p>
 <p className="text-sm text-ink leading-relaxed">
 &ldquo;{latestRecovery.agentResponse}&rdquo;
 </p>
 <p className="text-[11px] text-ink/72 pt-1">
 Operational Action: {latestRecovery.operationalAction}
 </p>
 </div>

 {/* Local Partner Voucher Card (only when Empathy Guardrail permits) */}
 {latestRecovery.voucher && (
 <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-2 border-t border-ink/8 items-center">
 <div className="sm:col-span-5">
 <ResilientPhoto
 slot="partner_bakery"
 alt={`${latestRecovery.voucher.partnerName} morning coffee and pastries`}
 caption={`${latestRecovery.voucher.distanceMeters}m from apartment`}
 />
 </div>
 <div className="sm:col-span-7 space-y-2 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-display text-sm font-semibold text-ink">
 {latestRecovery.voucher.partnerName}
 </span>
 <span className="font-mono tabular-nums font-bold text-sage">
 €{latestRecovery.voucher.amountEur} Voucher
 </span>
 </div>
 <p className="text-ink/72 leading-relaxed">
 {latestRecovery.voucher.offerDescription}
 </p>
 <div className="flex items-center justify-between pt-1">
 <span className="font-mono tabular-nums font-semibold text-ink">
 Code: {latestRecovery.voucher.voucherCode}
 </span>
 {latestRecovery.voucher.redeemed ? (
 <span className="text-sage font-semibold inline-flex items-center gap-1">
 <CheckCircle2 className="w-3.5 h-3.5" />
 Redeemed
 </span>
 ) : (
 <button
 type="button"
 disabled={isMutating}
 onClick={() => void handleRedeemVoucher(latestRecovery.id)}
 className="px-3 py-1.5 rounded-lg bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer"
 >
 Redeem Partner Voucher
 </button>
 )}
 </div>
 </div>
 </div>
 )}
 </div>
 )}

 {/* Recent Recovery Log */}
 <div className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between">
 <h3 className="font-display text-sm font-semibold text-ink">
 Recent Recovery &amp; Guardrail Decisions
 </h3>
 <span className="font-mono tabular-nums text-xs text-ink/60">
 {overview.recoveryCases.length} recorded
 </span>
 </div>
 <div className="divide-y divide-ink/8">
 {overview.recoveryCases.slice(0, 5).map((item) => (
 <button
 key={item.id}
 type="button"
 onClick={() => setLatestRecovery(item)}
 className={`w-full text-left py-2.5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer ${
 latestRecovery?.id === item.id ? 'bg-sage/12' : 'hover:bg-ivory'
 }`}
 >
 <div className="flex items-center justify-between gap-2 text-xs">
 <span className="font-medium text-ink truncate">
 {item.issueSummary}
 </span>
 <span className="font-mono tabular-nums text-[11px] text-ink/60 shrink-0">
 {item.voucher ? `€${item.voucher.amountEur} voucher` : 'Human routed'}
 </span>
 </div>
 </button>
 ))}
 </div>
 </div>
 </section>
 </div>
 )}

 {/* ===================================================================== */}
 {/* TAB 3: INITIATIVE C — OWNER YIELD STORY & CARE DIGEST */}
 {/* ===================================================================== */}
 {activeTab === 'owner' && activeDigest && (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Main 60-Second Owner Narrative & Verified Care Proof */}
 <section className="lg:col-span-8 bg-linen border border-ink/8 rounded-xl p-6 space-y-6">
 <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-ink/8">
 <div>
 <p className="text-xs text-sage font-medium">
 Initiative C · 60-Second Owner Monthly Digest · {activeDigest.monthLabel}
 </p>
 <h2 className="font-display text-xl font-semibold text-ink mt-0.5">
 {activeDigest.apartmentName}
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Partner: {activeDigest.ownerName} · {activeDigest.neighborhood},{' '}
 {activeDigest.city}
 </p>
 </div>

 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {overview.ownerDigests.map((d) => (
 <button
 key={d.id}
 type="button"
 onClick={() => setSelectedDigestId(d.id)}
 className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors ${
 activeDigest.id === d.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {d.neighborhood}
 </button>
 ))}
 </div>
 </div>

 {/* Revenue Narrative (Human Story Replacing Dry Spreadsheets) */}
 <div className="space-y-3">
 <dl className="grid grid-cols-3 border border-ink/8 rounded-lg divide-x divide-ink/8">
 <div className="p-3.5">
 <dt className="text-[11px] text-ink/60">vs. Neighborhood Avg</dt>
 <dd className="font-mono tabular-nums text-xl font-semibold text-sage mt-0.5">
 +{activeDigest.outperformancePct}%
 </dd>
 </div>
 <div className="p-3.5">
 <dt className="text-[11px] text-ink/60">Monthly Payout Revenue</dt>
 <dd className="font-mono tabular-nums text-xl font-semibold text-ink mt-0.5">
 €{activeDigest.revenueEur.toLocaleString()}
 </dd>
 </div>
 <div className="p-3.5">
 <dt className="text-[11px] text-ink/60">Occupancy</dt>
 <dd className="font-mono tabular-nums text-xl font-semibold text-ink mt-0.5">
 {activeDigest.occupancyPct}%
 </dd>
 </div>
 </dl>

 <p className="text-sm text-ink font-medium leading-relaxed">
 {activeDigest.revenueNarrative}
 </p>
 <p className="text-xs text-ink/72 leading-relaxed">
 Pricing clarity: {activeDigest.pricingClarityHighlight}
 </p>
 </div>

 {/* Post-Turnaround Care Proof Snapshot */}
 <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-4 border-t border-ink/8 items-stretch">
 <div className="md:col-span-6">
 <ResilientPhoto
 slot="owner_care_proof"
 alt={`Verified post-turnaround Care Proof inspection photo of ${activeDigest.apartmentName}`}
 caption={`Verified Care Proof · ${activeDigest.careProof.conditionScoreLabel}`}
 />
 </div>
 <div className="md:col-span-6 flex flex-col justify-between space-y-3">
 <div className="space-y-2">
 <h3 className="font-display text-sm font-semibold text-ink">
 Post-Turnaround Care Proof
 </h3>
 <p className="text-xs text-sage font-medium leading-relaxed">
 Proactive care: {activeDigest.careProof.proactiveMaintenanceNote}
 </p>
 <ul className="space-y-1.5 pt-1">
 {activeDigest.careProof.checklistVerified.map((item, idx) => (
 <li key={idx} className="text-xs text-ink/85 flex items-start gap-2">
 <CheckCircle2
 className="w-3.5 h-3.5 text-sage shrink-0 mt-0.5"
 aria-hidden="true"
 />
 <span>{item}</span>
 </li>
 ))}
 </ul>
 </div>
 <p className="text-[11px] text-ink/60 pt-2 border-t border-ink/8">
 Inspected by {activeDigest.careProof.inspectorName} · Seasonal care (
 {overview.activeSeason}): {activeDigest.seasonalCareFocus[overview.activeSeason]}
 </p>
 </div>
 </div>
 </section>

 {/* Right Rail: Guest Love Snippet, Milestone Celebration & Owner HaTS Trust Pulse */}
 <aside className="lg:col-span-4 space-y-6">
 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <div className="flex items-center justify-between text-xs">
 <h3 className="font-display text-sm font-semibold text-ink">
 Guest Love Snippet
 </h3>
 <span className="font-mono tabular-nums font-semibold text-sage">
 {activeDigest.guestLoveSnippet.reviewRating.toFixed(1)} / 5.0
 </span>
 </div>
 <blockquote className="text-sm text-ink leading-relaxed">
 &ldquo;{activeDigest.guestLoveSnippet.quote}&rdquo;
 </blockquote>
 <p className="text-xs text-ink/60">
 {activeDigest.guestLoveSnippet.guestFirstName} · Stayed{' '}
 {activeDigest.guestLoveSnippet.stayDates}
 </p>
 </section>

 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-2.5">
 <p className="text-[11px] font-medium text-sage">
 Surface Delight · Milestone Celebration
 </p>
 <h3 className="font-display text-sm font-semibold text-ink">
 {activeDigest.milestoneCelebration.title}
 </h3>
 <p className="text-xs text-ink/72 leading-relaxed">
 {activeDigest.milestoneCelebration.detail}
 </p>
 <p className="text-[11px] text-ink/60 pt-2 border-t border-ink/8">
 Anti-Habituation Annual Evolution:{' '}
 {activeDigest.milestoneCelebration.yearlyWrappedLabel}
 </p>
 </section>

 <section className="bg-linen border border-ink/8 rounded-xl p-5 space-y-3">
 <h3 className="font-display text-sm font-semibold text-ink">
 Owner Trust HaTS Pulse
 </h3>
 <p className="text-xs text-ink/72">
 &ldquo;I trust Arbio to care for my property and optimize my yield.&rdquo;
 </p>
 <div className="grid grid-cols-5 gap-1.5">
 {[1, 2, 3, 4, 5].map((score) => {
 const selected = activeDigest.ownerTrustPulse?.score === score;
 return (
 <button
 key={score}
 type="button"
 disabled={isMutating}
 onClick={() => void handleOwnerTrustPulse(activeDigest.id, score)}
 className={`py-2 rounded-lg border font-mono tabular-nums text-xs font-semibold cursor-pointer transition-colors ${
 selected
 ? 'border-[#7A9A82] bg-sage/12 text-sage'
 : 'border-ink/8 bg-linen hover:bg-ivory text-ink/85'
 }`}
 >
 {score}
 </button>
 );
 })}
 </div>
 {activeDigest.ownerTrustPulse && (
 <p className="text-[11px] text-sage font-medium">
 Recorded {activeDigest.ownerTrustPulse.score}/5 — Owner Trust HaTS average
 updated live above.
 </p>
 )}
 </section>
 </aside>
 </div>
 )}

 {/* ===================================================================== */}
 {/* TAB 4: DELIGHT GRID, 50-40-10 RULE, 4 GUARDRAILS & SEGMENTATION */}
 {/* ===================================================================== */}
 {activeTab === 'strategy' && (
 <div className="space-y-6">
 {/* 50-40-10 Quarterly Capacity Allocation */}
 <section className="bg-linen border border-ink/8 rounded-xl p-6 space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Quarterly Roadmap Prioritization — The 50-40-10 Rule
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Engineering &amp; design capacity balanced across core reliability, deep
 functional+emotional moat, and brand warmth.
 </p>
 </div>
 </div>

 {/* Clean Proportional Allocation Bar */}
 <div className="w-full h-3 rounded-full overflow-hidden flex bg-stone">
 <div className="bg-ink h-full" style={{ width: '50%' }} title="50% Low Delight" />
 <div className="bg-ink h-full" style={{ width: '40%' }} title="40% Deep Delight" />
 <div className="bg-[#B08D57] h-full" style={{ width: '10%' }} title="10% Surface Delight" />
 </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
 {overview.roadmapAllocation.map((bucket) => (
 <div key={bucket.bucket} className="space-y-2">
 <div className="flex items-baseline justify-between gap-2">
 <h3 className="font-display text-sm font-semibold text-ink">
 {bucket.label}
 </h3>
 <span className="text-xs text-ink/60">{bucket.focusArea}</span>
 </div>
 <ul className="space-y-1.5 text-xs text-ink/72">
 {bucket.priorities.map((p, i) => (
 <li key={i} className="leading-relaxed">
 • {p}
 </li>
 ))}
 </ul>
 </div>
 ))}
 </div>
 </section>

 {/* Arbio Delight Grid */}
 <section className="bg-linen border border-ink/8 rounded-xl overflow-hidden">
 <div className="px-6 py-4 border-b border-ink/8">
 <h2 className="font-display text-base font-semibold text-ink">
 The Arbio Delight Grid
 </h2>
 </div>
 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse text-xs">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-ink/72">
 <th className="py-3 px-6 font-semibold">Delight Category</th>
 <th className="py-3 px-6 font-semibold">Guest Experience Examples</th>
 <th className="py-3 px-6 font-semibold">Property Owner Experience Examples</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {overview.delightGrid.map((row) => (
 <tr key={row.category} className="align-top">
 <td className="py-4 px-6">
 <div className="font-semibold text-ink">{row.label}</div>
 <div className="text-[11px] text-ink/60 mt-0.5">{row.subtitle}</div>
 </td>
 <td className="py-4 px-6 space-y-1 text-ink/85">
 {row.guestExamples.map((ex, i) => (
 <p key={i} className="leading-relaxed">
 {ex}
 </p>
 ))}
 </td>
 <td className="py-4 px-6 space-y-1 text-ink/85">
 {row.ownerExamples.map((ex, i) => (
 <p key={i} className="leading-relaxed">
 {ex}
 </p>
 ))}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </section>

 {/* Motivational Segmentation & 4 Delight Excellence Guardrails */}
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 <section className="lg:col-span-6 bg-linen border border-ink/8 rounded-xl p-6 space-y-5">
 <h2 className="font-display text-base font-semibold text-ink">
 Motivational Segmentation &amp; HMW Opportunities
 </h2>
 <div className="divide-y divide-ink/8">
 {overview.motivationalSegments.map((seg) => (
 <div key={seg.persona} className="py-4 first:pt-0 last:pb-0 space-y-3 text-xs">
 <h3 className="font-display text-sm font-semibold text-ink">
 {seg.personaLabel}
 </h3>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
 <div className="space-y-1">
 <p className="font-medium text-ink/60">Functional Motivators</p>
 {seg.functionalMotivators.map((m, i) => (
 <p key={i} className="text-ink/85 leading-relaxed">
 • {m}
 </p>
 ))}
 </div>
 <div className="space-y-1">
 <p className="font-medium text-sage">Emotional Motivators</p>
 {seg.emotionalMotivators.map((m, i) => (
 <p key={i} className="text-ink/85 leading-relaxed">
 • {m}
 </p>
 ))}
 </div>
 </div>
 <div className="pt-2 space-y-1.5">
 {seg.hmwOpportunities.map((hmw, i) => (
 <div key={i} className="text-ink/72 leading-relaxed">
 <span className="font-medium text-ink">{hmw.statement}</span>{' '}
 <span className="text-[11px] text-ink/60">
 ({hmw.pillar} · {hmw.delighters.join(', ')})
 </span>
 </div>
 ))}
 </div>
 </div>
 ))}
 </div>
 </section>

 <section className="lg:col-span-6 bg-linen border border-ink/8 rounded-xl p-6 space-y-4">
 <div className="flex items-center gap-2">
 <ShieldCheck className="w-4 h-4 text-sage" aria-hidden="true" />
 <h2 className="font-display text-base font-semibold text-ink">
 The 4 Delight Excellence Guardrails
 </h2>
 </div>
 <div className="divide-y divide-ink/8">
 {overview.guardrailChecklist.map((gate, idx) => (
 <div key={gate.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-semibold text-ink">
 0{idx + 1}. {gate.title}
 </span>
 <span className="text-[11px] text-sage font-medium">
 {gate.northStarAlignment}
 </span>
 </div>
 <p className="text-ink/72 leading-relaxed">{gate.rule}</p>
 </div>
 ))}
 </div>
 </section>
 </div>
 </div>
 )}
 </div>
 );
}
