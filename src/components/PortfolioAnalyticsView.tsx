import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Upload, XCircle } from 'lucide-react';
import type {
 AnalyticsSummary,
 EvalSuiteSummary,
 Incident,
 OnboardingGapScanResult,
 PmsPlatform,
 Property,
 ProviderStatus,
 Reservation,
 Ticket,
 TribalMemoryCard,
} from '../../shared/types';
import { OnboardingGapScanner } from './OnboardingGapScanner';
import { OperationsBoardView } from './OperationsBoardView';
import { TribalMemoryView } from './TribalMemoryView';

interface PortfolioAnalyticsViewProps {
 analytics: AnalyticsSummary;
 providers: ProviderStatus[];
 properties: Property[];
 reservations: Reservation[];
 incidents: Incident[];
 preventiveTickets: Ticket[];
 tribalMemory: TribalMemoryCard[];
 evalSummary: EvalSuiteSummary;
 isBusy: boolean;
 onOpenIncident: (incidentId: string) => void;
 onTriggerHandoff: (incidentId: string) => void;
 onCreateNew: () => void;
 onImportDataset: (jsonText: string) => Promise<void>;
 onScanOnboardingGaps: (payload: {
 rawNotes: string;
 pmsPlatform: PmsPlatform;
 imageUrl?: string;
 imageDataUrl?: string;
 }) => Promise<OnboardingGapScanResult>;
 onCommitOnboardedUnit: (scan: OnboardingGapScanResult) => Promise<void>;
 onRunEvals: () => Promise<void>;
 initialTab?: 'workorders' | 'gapscanner' | 'memory' | 'analytics';
}

export function PortfolioAnalyticsView({
 analytics,
 providers,
 properties,
 reservations,
 incidents,
 preventiveTickets,
 tribalMemory,
 evalSummary,
 isBusy,
 onOpenIncident,
 onTriggerHandoff,
 onCreateNew,
 onImportDataset,
 onScanOnboardingGaps,
 onCommitOnboardedUnit,
 onRunEvals,
 initialTab,
}: PortfolioAnalyticsViewProps) {
 const [activeTab, setActiveTab] = useState<'workorders' | 'gapscanner' | 'memory' | 'analytics'>(
 initialTab ?? 'workorders'
 );
 const [isRunningEvals, setIsRunningEvals] = useState(false);
 const [datasetText, setDatasetText] = useState('');
 const [importFeedback, setImportFeedback] = useState<{
 type: 'success' | 'error';
 message: string;
 } | null>(null);
 const [isImporting, setIsImporting] = useState(false);

 useEffect(() => {
 if (initialTab) {
 setActiveTab(initialTab);
 }
 }, [initialTab]);

 const handleImport = async () => {
 if (!datasetText.trim()) return;
 setIsImporting(true);
 setImportFeedback(null);
 try {
 await onImportDataset(datasetText);
 setImportFeedback({
 type: 'success',
 message: 'Custom Arbio portfolio dataset imported cleanly into the live workspace.',
 });
 setDatasetText('');
 } catch (err) {
 setImportFeedback({
 type: 'error',
 message: err instanceof Error ? err.message : 'Invalid JSON dataset format.',
 });
 } finally {
 setIsImporting(false);
 }
 };

 return (
 <div className="space-y-5">
 {/* Sub-navigation segmented tabs for Operations & Learning */}
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div className="flex items-center p-1 bg-linen border border-ink/8 rounded-lg">
 {(
 [
 {
 id: 'workorders',
 label: `Work Orders & ClickHouse (${incidents.length + preventiveTickets.length})`,
 },
 {
 id: 'gapscanner',
 label: 'Acquired Unit Gap Scanner',
 },
 {
 id: 'memory',
 label: `Cognee Tribal Memory (${tribalMemory.length})`,
 },
 {
 id: 'analytics',
 label: `Evals (${evalSummary.passedChecks}/${evalSummary.totalChecks}), ROI & Providers`,
 },
 ] as const
 ).map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
 activeTab === tab.id
 ? 'bg-ink text-ivory'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>

 {activeTab === 'workorders' && (
 <OperationsBoardView
 incidents={incidents}
 preventiveTickets={preventiveTickets}
 properties={properties}
 reservations={reservations}
 events={analytics.recentEvents}
 isBusy={isBusy}
 onOpenIncident={onOpenIncident}
 onTriggerHandoff={onTriggerHandoff}
 onCreateNew={onCreateNew}
 />
 )}

 {activeTab === 'gapscanner' && (
 <OnboardingGapScanner
 onScan={onScanOnboardingGaps}
 onCommitUnit={onCommitOnboardedUnit}
 />
 )}

 {activeTab === 'memory' && <TribalMemoryView cards={tribalMemory} />}

 {activeTab === 'analytics' && (
 <div className="space-y-6">
 {/* Executable Deterministic Workflow & Policy Evaluation Suite */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div>
 <h2 className="font-display text-sm font-semibold text-ink">
 Deterministic Workflow &amp; Policy Evaluation Suite
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Live automated assertions verifying safety guardrails, €150 approval gates, ORG
 graph integrity, RevPAR math, and zero guest PII leakage.
 </p>
 </div>
 <div className="flex items-center gap-4 shrink-0">
 <div className="text-right">
 <div className="font-mono text-sm font-semibold text-sage tabular-nums">
 {evalSummary.passedChecks}/{evalSummary.totalChecks} PASS ({evalSummary.passRatePct}%)
 </div>
 <div className="font-mono text-[11px] text-ink/60 tabular-nums">
 {evalSummary.totalLatencyMs}ms total
 </div>
 </div>
 <button
 type="button"
 disabled={isRunningEvals}
 onClick={async () => {
 setIsRunningEvals(true);
 try {
 await onRunEvals();
 } finally {
 setIsRunningEvals(false);
 }
 }}
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isRunningEvals ? 'Running...' : 'Run Deterministic Evals'}</span>
 </button>
 </div>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] font-medium text-ink/60">
 <th className="py-2.5 px-5">Check</th>
 <th className="py-2.5 px-4">Suite</th>
 <th className="py-2.5 px-4">Observed Verification</th>
 <th className="py-2.5 px-4 text-right">Latency</th>
 <th className="py-2.5 px-5 text-right">Result</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8 text-xs">
 {evalSummary.results.map((r) => (
 <tr key={r.id} className="hover:bg-ivory">
 <td className="py-2.5 px-5">
 <div className="font-medium text-ink">
 <span className="font-mono text-ink/60 mr-1.5">{r.id}</span>
 {r.name}
 </div>
 <div className="text-[11px] text-ink/60 mt-0.5">{r.assertion}</div>
 </td>
 <td className="py-2.5 px-4 font-mono text-[11px] text-ink/72 whitespace-nowrap">
 {r.suite}
 </td>
 <td className="py-2.5 px-4 font-mono text-[11px] text-ink/85">
 {r.observedOutput}
 </td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink/60 whitespace-nowrap">
 {r.latencyMs}ms
 </td>
 <td className="py-2.5 px-5 text-right whitespace-nowrap">
 {r.passed ? (
 <span className="inline-flex items-center gap-1 font-medium text-sage">
 <CheckCircle2 className="w-3.5 h-3.5" />
 <span>PASS</span>
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 font-medium text-terracotta">
 <XCircle className="w-3.5 h-3.5" />
 <span>FAIL</span>
 </span>
 )}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 {/* Berlin District Breakdown */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-4 border-b border-ink/8">
 <h2 className="font-display text-sm font-semibold text-ink">
 Operational Cost & Avoidance by Berlin District
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Distinguishing seed-data historical spend from measured autonomous savings.
 </p>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse">
 <thead>
 <tr className="border-b border-ink/8 bg-ivory text-[11px] font-medium text-ink/60">
 <th className="py-2.5 px-5">District</th>
 <th className="py-2.5 px-4 text-right">Units</th>
 <th className="py-2.5 px-4 text-right">Total Incidents</th>
 <th className="py-2.5 px-4 text-right">Historical Spend</th>
 <th className="py-2.5 px-5 text-right">Recorded Savings</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8 text-xs">
 {analytics.districtBreakdown.map((row) => (
 <tr key={row.district} className="h-11 hover:bg-ivory">
 <td className="py-2.5 px-5 font-medium text-ink">{row.district}</td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink/85">
 {row.propertiesCount}
 </td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink/85">
 {row.incidents}
 </td>
 <td className="py-2.5 px-4 text-right font-mono tabular-nums text-terracotta">
 €{row.recurringSpendEur}
 </td>
 <td className="py-2.5 px-5 text-right font-mono font-medium tabular-nums text-sage">
 €{row.savingsEur}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 {/* Transparent Live vs Sandbox Provider Adapter Status + Dataset Importer */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden flex flex-col">
 <div className="px-5 py-4 border-b border-ink/8">
 <h3 className="font-display text-sm font-semibold text-ink">
 Partner Integration Transparency (Live vs. Sandbox)
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Every external provider explicitly declares live API mode or local sandbox mode.
 </p>
 </div>
 <div className="divide-y divide-ink/8 flex-1">
 {providers.map((p) => (
 <div key={p.provider} className="px-5 py-3 flex items-start justify-between gap-4">
 <div className="min-w-0">
 <div className="text-xs font-semibold text-ink">{p.provider}</div>
 <p className="text-xs text-ink/60 mt-0.5">{p.role}</p>
 {p.error && (
 <p className="text-[11px] text-terracotta mt-0.5">Last error: {p.error}</p>
 )}
 </div>
 <div className="text-right shrink-0">
 <div
 className={`text-xs font-medium ${
 p.mode === 'live' ? 'text-sage' : 'text-ochre'
 }`}
 >
 {p.mode === 'live' ? 'Live API' : 'Sandbox Mode'}
 </div>
 <div className="font-mono text-[11px] text-ink/45 max-w-[160px] truncate">
 {p.endpoint}
 </div>
 {p.lastSuccessfulCall && (
 <div className="font-mono text-[10px] text-ink/60 tabular-nums">
 OK{' '}
 {new Date(p.lastSuccessfulCall).toLocaleTimeString([], {
 hour: '2-digit',
 minute: '2-digit',
 })}
 </div>
 )}
 </div>
 </div>
 ))}
 </div>
 </div>

 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden flex flex-col">
 <div className="px-5 py-4 border-b border-ink/8">
 <h3 className="font-display text-sm font-semibold text-ink">
 Drop-In Arbio Portfolio Dataset Importer
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Replace seeded Berlin units with official hackathon JSON containing properties,
 reservations, technicians, historicalIncidents, or tribalMemory arrays.
 </p>
 </div>
 <div className="p-5 flex-1 flex flex-col space-y-3">
 <textarea
 rows={8}
 value={datasetText}
 onChange={(e) => setDatasetText(e.target.value)}
 placeholder='{"properties": [...], "reservations": [...], "historicalIncidents": [...]}'
 className="w-full flex-1 px-3 py-2 font-mono text-xs bg-ivory border border-ink/8 rounded-md text-ink focus:outline-none focus:bg-linen focus:border-brass"
 />

 {importFeedback && (
 <div
 className={`text-xs ${
 importFeedback.type === 'success' ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {importFeedback.message}
 </div>
 )}

 <button
 type="button"
 disabled={isImporting || !datasetText.trim()}
 onClick={handleImport}
 className="w-full py-2.5 px-4 rounded-md bg-ink hover:bg-ink/88 disabled:opacity-50 text-ivory text-xs font-medium cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
 >
 <Upload className="w-3.5 h-3.5" />
 <span>{isImporting ? 'Importing Dataset...' : 'Import Arbio JSON Dataset'}</span>
 </button>
 </div>
 </div>
 </div>
 </div>
 )}
 </div>
 );
}
