import { useRef, useState } from 'react';
import {
 AlertTriangle,
 Camera,
 Check,
 Copy,
 FileSearch,
 Loader2,
 Mail,
 PlusCircle,
 X,
} from 'lucide-react';
import type { OnboardingGapScanResult, PmsPlatform } from '../../shared/types';
import boilerPreview from '../assets/images/incident_boiler_f28_1795890611896.jpg';
import routerPreview from '../assets/images/incident_router_red_1795890613255.jpg';

interface OnboardingGapScannerProps {
 onScan: (payload: {
 rawNotes: string;
 pmsPlatform: PmsPlatform;
 imageUrl?: string;
 imageDataUrl?: string;
 }) => Promise<OnboardingGapScanResult>;
 onCommitUnit: (scan: OnboardingGapScanResult) => Promise<void>;
}

const PRESET_HANDOVERS: Array<{
 id: string;
 label: string;
 pms: PmsPlatform;
 imageUrl?: string;
 previewSrc?: string;
 rawNotes: string;
}> = [
 {
 id: 'preset-kreuzberg-whatsapp',
 label: 'Kreuzberg Altbau (WhatsApp Export + Boiler Photo)',
 pms: 'Smoobu',
 imageUrl: '/src/assets/images/incident_boiler_f28_1795890611896.jpg',
 previewSrc: boilerPreview,
 rawNotes: `[WhatsApp Handover — Ex-Host Thomas K. → Arbio Acquisition Ops]
14:12 Thomas: Hey team, handing over Bergmannstr. 61 2OG left (unit BER-KB-6D, 2BR Altbau, usually €235/night on Smoobu).
14:14 Thomas: Heating is the Vaillant ecoTEC plus combi in the kitchen cupboard (see photo) — sometimes trips in frost, my plumber Klaus fixes it but I forgot to send his mobile.
14:16 Thomas: Front door has a Nuki keypad, wood swells when it rains so guests have to pull hard. Backup key is somewhere in the cellar? Not 100% sure of lockbox code.
14:18 Thomas: Wi-Fi is Vodafone cable I think, router is behind the sofa. Don't have the admin password or gas shutoff map handy right now.`,
 },
 {
 id: 'preset-mitte-apaleo',
 label: 'Mitte Executive Flat (Apaleo Migration Note + Router)',
 pms: 'Apaleo',
 imageUrl: '/src/assets/images/incident_router_red_1795890613255.jpg',
 previewSrc: routerPreview,
 rawNotes: `[Apaleo Portfolio Migration Memo — Torstrasse Asset Holding]
Unit: BER-MT-5C · Linienstrasse 144, 10115 Berlin (Mitte) · ADR €295/night
Access: Salto KS mobile key on main entrance + courtyard gate (courtyard pin not listed in Apaleo).
Network: AVM FRITZ!Box 7590 AX on hallway sideboard (photo attached). Cleaners sometimes bump the yellow DSL lead; Telekom contract ID missing from handover folder.
Owner KPI note: Owner threatened to exit if Q4 occupancy drops below 82% or if review score dips under 4.7.`,
 },
];

export function OnboardingGapScanner({
 onScan,
 onCommitUnit,
}: OnboardingGapScannerProps) {
 const [pmsPlatform, setPmsPlatform] = useState<PmsPlatform>('Smoobu');
 const [rawNotes, setRawNotes] = useState(PRESET_HANDOVERS[0].rawNotes);
 const [presetImageUrl, setPresetImageUrl] = useState<string | undefined>(
 PRESET_HANDOVERS[0].imageUrl
 );
 const [previewSrc, setPreviewSrc] = useState<string | undefined>(
 PRESET_HANDOVERS[0].previewSrc
 );
 const [uploadedDataUrl, setUploadedDataUrl] = useState<string | undefined>(undefined);

 const [isScanning, setIsScanning] = useState(false);
 const [isCommitting, setIsCommitting] = useState(false);
 const [scanResult, setScanResult] = useState<OnboardingGapScanResult | null>(null);
 const [errorMsg, setErrorMsg] = useState<string | null>(null);
 const [copiedEmail, setCopiedEmail] = useState(false);
 const [committedNotice, setCommittedNotice] = useState<string | null>(null);

 const fileInputRef = useRef<HTMLInputElement | null>(null);

 const handleLoadPreset = (preset: (typeof PRESET_HANDOVERS)[number]) => {
 setPmsPlatform(preset.pms);
 setRawNotes(preset.rawNotes);
 setPresetImageUrl(preset.imageUrl);
 setPreviewSrc(preset.previewSrc);
 setUploadedDataUrl(undefined);
 setScanResult(null);
 setCommittedNotice(null);
 setErrorMsg(null);
 };

 const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;
 if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
 setErrorMsg('Upload a JPEG, PNG, or WebP apartment photo.');
 return;
 }
 const reader = new FileReader();
 reader.onload = () => {
 if (typeof reader.result === 'string') {
 setUploadedDataUrl(reader.result);
 setPreviewSrc(reader.result);
 setPresetImageUrl(undefined);
 setErrorMsg(null);
 }
 };
 reader.readAsDataURL(file);
 };

 const handleRunScan = async () => {
 setIsScanning(true);
 setErrorMsg(null);
 setCommittedNotice(null);
 try {
 const result = await onScan({
 rawNotes,
 pmsPlatform,
 imageUrl: uploadedDataUrl ? undefined : presetImageUrl,
 imageDataUrl: uploadedDataUrl,
 });
 setScanResult(result);
 } catch (err) {
 setErrorMsg(err instanceof Error ? err.message : 'Unable to scan handover input.');
 } finally {
 setIsScanning(false);
 }
 };

 const handleCommit = async () => {
 if (!scanResult) return;
 setIsCommitting(true);
 setErrorMsg(null);
 try {
 await onCommitUnit(scanResult);
 setCommittedNotice(
 `${scanResult.propertyCode} (${scanResult.pmsPlatform}) committed to Arbio live portfolio, Knowledge Graph, and Cognee Cloud.`
 );
 } catch (err) {
 setErrorMsg(err instanceof Error ? err.message : 'Unable to commit unit.');
 } finally {
 setIsCommitting(false);
 }
 };

 const handleCopyEmail = () => {
 if (!scanResult) return;
 const full = `Subject: ${scanResult.followUpEmailSubject}\n\n${scanResult.followUpEmailBody}`;
 navigator.clipboard.writeText(full).catch(() => {});
 setCopiedEmail(true);
 window.setTimeout(() => setCopiedEmail(false), 2000);
 };

 return (
 <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
 {/* Left: Multi-Format Acquisition Intake */}
 <section className="lg:col-span-5 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8">
 <h2 className="font-display text-sm font-semibold text-ink">
 Acquired Property Gap & Asset Scanner
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Drop messy handover chats, legacy PMS memos, or walkthrough photos. Gemini extracts
 assets, detects operational gaps, and drafts the gap-closure email.
 </p>
 </div>

 <div className="p-5 space-y-4">
 <div className="space-y-1.5">
 <div className="text-[11px] font-medium text-ink/60">Quick Acquisition Presets</div>
 <div className="flex flex-col gap-1.5">
 {PRESET_HANDOVERS.map((p) => (
 <button
 key={p.id}
 type="button"
 onClick={() => handleLoadPreset(p)}
 className="text-left px-3 py-2 rounded-md border border-ink/8 bg-ivory hover:bg-stone text-xs font-medium text-ink transition-colors cursor-pointer"
 >
 {p.label}
 </button>
 ))}
 </div>
 </div>

 <div className="grid grid-cols-4 gap-1.5">
 {(['Smoobu', 'Apaleo', 'Hostaway', 'Mews'] as PmsPlatform[]).map((pms) => (
 <button
 key={pms}
 type="button"
 onClick={() => setPmsPlatform(pms)}
 className={`py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
 pmsPlatform === pms
 ? 'bg-ink border-ink text-ivory'
 : 'bg-linen border-ink/8 text-ink/72 hover:text-ink'
 }`}
 >
 {pms}
 </button>
 ))}
 </div>

 <div>
 <label className="text-[11px] font-medium text-ink/60">
 Multi-Format Handover Notes / WhatsApp Export / PDF Text
 </label>
 <textarea
 rows={7}
 value={rawNotes}
 onChange={(e) => setRawNotes(e.target.value)}
 placeholder="Paste WhatsApp handover chat, owner email, or PMS export..."
 className="mt-1 w-full px-3 py-2 text-xs bg-ivory border border-ink/8 rounded-md text-ink focus:outline-none focus:bg-linen focus:border-brass"
 />
 </div>

 {/* Walkthrough Photo Attachment */}
 <div className="space-y-2">
 <div className="flex items-center justify-between">
 <span className="text-[11px] font-medium text-ink/60">
 Property / Equipment Walkthrough Photo
 </span>
 <input
 ref={fileInputRef}
 type="file"
 accept="image/jpeg,image/png,image/webp"
 onChange={handlePhotoUpload}
 className="hidden"
 />
 <button
 type="button"
 onClick={() => fileInputRef.current?.click()}
 className="text-xs font-medium text-brass hover:underline inline-flex items-center gap-1 cursor-pointer"
 >
 <Camera className="w-3.5 h-3.5" />
 <span>Upload Photo</span>
 </button>
 </div>

 {previewSrc && (
 <div className="relative rounded-md overflow-hidden border border-ink/8 bg-ivory">
 <img
 src={previewSrc}
 alt="Property handover attachment"
 className="w-full h-36 object-cover"
 />
 <button
 type="button"
 onClick={() => {
 setPreviewSrc(undefined);
 setPresetImageUrl(undefined);
 setUploadedDataUrl(undefined);
 }}
 className="absolute top-2 right-2 p-1 rounded bg-linen/90 text-ink border border-ink/8 hover:bg-linen cursor-pointer"
 title="Remove photo"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 </div>
 )}
 </div>

 {errorMsg && (
 <div className="p-2.5 rounded-md bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta">
 {errorMsg}
 </div>
 )}

 <button
 type="button"
 disabled={isScanning || (!rawNotes.trim() && !previewSrc)}
 onClick={handleRunScan}
 className="w-full py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 {isScanning ? (
 <>
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 <span>Extracting Assets & Detecting Gaps...</span>
 </>
 ) : (
 <>
 <FileSearch className="w-3.5 h-3.5" />
 <span>Scan Handover & Detect Operational Gaps</span>
 </>
 )}
 </button>
 </div>
 </section>

 {/* Right: Extracted Structured Ontology, Gap Risk & Auto-Drafted Email */}
 <section className="lg:col-span-7 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 {!scanResult ? (
 <div className="p-10 text-center space-y-2">
 <p className="font-display text-sm font-semibold text-ink">
 Zero-Blindspot Acquisition Onboarding
 </p>
 <p className="text-xs text-ink/60 max-w-md mx-auto leading-relaxed">
 Run a scan to turn messy legacy Smoobu, Apaleo, Hostaway, or Mews handovers into
 structured property assets, quantified monthly revenue-at-risk gaps, and a
 ready-to-send follow-up email.
 </p>
 </div>
 ) : (
 <div className="divide-y divide-ink/8">
 {/* Header + Readiness Score + Commit CTA */}
 <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4">
 <div>
 <div className="flex items-center gap-2 text-xs font-mono text-ink/60">
 <span className="font-semibold text-ink">{scanResult.propertyCode}</span>
 <span>·</span>
 <span>{scanResult.pmsPlatform} Migration</span>
 <span>·</span>
 <span>ADR €{scanResult.nightlyRateEur}/night</span>
 </div>
 <h3 className="mt-1 font-display text-base font-semibold text-ink">
 {scanResult.propertyName} ({scanResult.district})
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">{scanResult.address}</p>
 </div>

 <div className="flex items-center gap-5 shrink-0">
 <div className="text-right">
 <div className="text-[11px] text-ink/60">Go-Live Readiness</div>
 <div
 className={`font-mono text-lg font-semibold tabular-nums ${
 scanResult.readinessScorePct >= 75 ? 'text-sage' : 'text-ochre'
 }`}
 >
 {scanResult.readinessScorePct}%
 </div>
 </div>
 <div className="text-right">
 <div className="text-[11px] text-ink/60">Gap Revenue Risk</div>
 <div className="font-mono text-lg font-semibold text-terracotta tabular-nums">
 €{scanResult.estimatedMonthlyRevenueRiskEur}/mo
 </div>
 </div>
 </div>
 </div>

 {/* Extracted Assets & Quirks */}
 <div className="p-5 space-y-3">
 <div className="flex items-center justify-between gap-2">
 <h4 className="text-xs font-semibold text-ink">
 01. Extracted Physical Assets & Tribal Quirks ({scanResult.extractedAssets.length})
 </h4>
 <button
 type="button"
 disabled={isCommitting || Boolean(committedNotice)}
 onClick={handleCommit}
 className="px-3 py-1.5 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 {isCommitting ? (
 <Loader2 className="w-3.5 h-3.5 animate-spin" />
 ) : (
 <PlusCircle className="w-3.5 h-3.5" />
 )}
 <span>
 {committedNotice ? 'Added to Live Graph' : 'Commit Unit to Live Portfolio'}
 </span>
 </button>
 </div>

 {committedNotice && (
 <div className="p-2.5 rounded-md bg-sage/12 border border-sage/30 text-xs text-sage">
 {committedNotice}
 </div>
 )}

 <div className="divide-y divide-ink/8">
 {scanResult.extractedAssets.map((asset, idx) => (
 <div key={idx} className="py-2.5 first:pt-0 last:pb-0 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-medium text-ink">
 {asset.name} — <span className="font-mono">{asset.model}</span>
 </span>
 <span className="font-mono text-[11px] text-ink/60 uppercase">
 {asset.category}
 </span>
 </div>
 <p className="text-ink/72 mt-0.5">
 Location: {asset.locationInUnit}
 {asset.knownQuirk ? ` · Quirk: ${asset.knownQuirk}` : ''}
 </p>
 </div>
 ))}
 </div>
 </div>

 {/* Detected Operational Gaps */}
 <div className="p-5 space-y-3">
 <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
 <AlertTriangle className="w-3.5 h-3.5 text-ochre" />
 <span>02. Automated Gap Detection ({scanResult.detectedGaps.length} missing items)</span>
 </h4>
 <div className="divide-y divide-ink/8">
 {scanResult.detectedGaps.map((gap) => (
 <div
 key={gap.id}
 className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 text-xs"
 >
 <div className="min-w-0">
 <div className="font-medium text-ink">
 <span
 className={`font-mono uppercase text-[10px] mr-2 ${
 gap.severity === 'high'
 ? 'text-terracotta'
 : gap.severity === 'medium'
 ? 'text-ochre'
 : 'text-ink/60'
 }`}
 >
 [{gap.severity}]
 </span>
 {gap.field}
 </div>
 <p className="text-ink/72 mt-0.5 leading-relaxed">{gap.whyItMatters}</p>
 </div>
 <span className="font-mono text-xs font-medium text-terracotta tabular-nums whitespace-nowrap shrink-0">
 €{gap.estimatedMonthlyRiskEur}/mo
 </span>
 </div>
 ))}
 </div>
 </div>

 {/* Auto-Drafted Gap-Closure Follow-Up Email */}
 <div className="p-5 space-y-2.5 bg-ivory/60">
 <div className="flex items-center justify-between gap-2">
 <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
 <Mail className="w-3.5 h-3.5 text-brass" />
 <span>03. Auto-Drafted Follow-Up Email to Outgoing Manager / Owner</span>
 </h4>
 <button
 type="button"
 onClick={handleCopyEmail}
 className="px-2.5 py-1 rounded border border-ink/8 bg-linen hover:bg-stone text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 {copiedEmail ? (
 <>
 <Check className="w-3.5 h-3.5 text-sage" />
 <span>Copied</span>
 </>
 ) : (
 <>
 <Copy className="w-3.5 h-3.5 text-ink/60" />
 <span>Copy Email</span>
 </>
 )}
 </button>
 </div>
 <div className="text-xs font-medium text-ink">
 Subject: {scanResult.followUpEmailSubject}
 </div>
 <pre className="whitespace-pre-wrap font-sans text-xs text-ink/85 leading-relaxed bg-linen border border-ink/8 rounded-md p-3.5">
 {scanResult.followUpEmailBody}
 </pre>
 </div>
 </div>
 )}
 </section>
 </div>
 );
}
