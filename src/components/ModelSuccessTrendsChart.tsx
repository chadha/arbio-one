import { useMemo, useState } from 'react';
import {
 CartesianGrid,
 Line,
 LineChart,
 ReferenceLine,
 ResponsiveContainer,
 Tooltip,
 XAxis,
 YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type {
 BenchmarkModelOption,
 ExperimentArm,
 SessionRunRecord,
} from '../../shared/evaluationTypes';

type TrendMetric = 'goldenPassRatePct' | 'avgWeightedScore' | 'avgLatencyMs';
type TrendScope = 'all_arms' | 'selected_arm';

interface ModelSuccessTrendsChartProps {
 sessionHistory: SessionRunRecord[];
 availableModels: BenchmarkModelOption[];
 selectedArm: ExperimentArm;
 armLabel: string;
}

const MODEL_COLORS: Record<string, string> = {
 'gemini-4-hydrogen': '#7A9A82',
 'gemini-3.1-pro-preview': '#B08D57',
 'gemini-2.5-flash': '#C99A4B',
};

const FALLBACK_COLORS = ['#1C1B19', '#B08D57', '#7A9A82'];

function getModelColor(modelId: string, index: number): string {
 return MODEL_COLORS[modelId] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

interface AggregatedPointMeta {
 goldenPassedCount: number;
 goldenTotalCount: number;
 avgLatencyMs: number;
 totalCostUsd: number;
 armsIncluded: number;
}

interface ChartPoint {
 runLabel: string;
 runIndex: number;
 [key: string]: string | number | AggregatedPointMeta | undefined;
}

interface CustomTooltipPayloadItem {
 dataKey?: string;
 name?: string;
 color?: string;
 value?: number;
 payload?: ChartPoint;
}

interface CustomTooltipProps {
 active?: boolean;
 label?: string;
 payload?: CustomTooltipPayloadItem[];
 metric: TrendMetric;
 modelLabels: Map<string, string>;
}

function TrendTooltip({ active, label, payload, metric, modelLabels }: CustomTooltipProps) {
 if (!active || !payload || payload.length === 0) return null;

 return (
 <div className="bg-linen border border-ink/8 rounded-lg px-3.5 py-2.5 text-xs min-w-[240px]">
 <p className="font-mono font-semibold text-ink pb-1.5 mb-1.5 border-b border-ink/8">
 {label}
 </p>
 <div className="space-y-2">
 {payload.map((entry) => {
 const modelId = String(entry.dataKey ?? '');
 const meta = entry.payload?.[`__meta_${modelId}`] as AggregatedPointMeta | undefined;
 const displayName = modelLabels.get(modelId) ?? modelId;

 return (
 <div key={modelId} className="space-y-0.5">
 <div className="flex items-center justify-between gap-3">
 <span className="inline-flex items-center gap-1.5 font-medium text-ink">
 <span
 className="w-2 h-2 rounded-full shrink-0"
 style={{ backgroundColor: entry.color ?? '#1C1B19' }}
 />
 <span>{displayName}</span>
 </span>
 <span className="font-mono tabular-nums font-semibold text-ink">
 {metric === 'avgLatencyMs'
 ? `${entry.value ?? 0}ms`
 : metric === 'goldenPassRatePct'
 ? `${entry.value ?? 0}%`
 : `${entry.value ?? 0}/100`}
 </span>
 </div>
 {meta && (
 <p className="font-mono tabular-nums text-[10px] text-ink/60 pl-3.5">
 {meta.goldenPassedCount}/{meta.goldenTotalCount} pass · {meta.avgLatencyMs}ms · $
 {meta.totalCostUsd.toFixed(5)}
 </p>
 )}
 </div>
 );
 })}
 </div>
 </div>
 );
}

export function ModelSuccessTrendsChart({
 sessionHistory,
 availableModels,
 selectedArm,
 armLabel,
}: ModelSuccessTrendsChartProps) {
 const [metric, setMetric] = useState<TrendMetric>('goldenPassRatePct');
 const [scope, setScope] = useState<TrendScope>('all_arms');
 const [hiddenModels, setHiddenModels] = useState<Set<string>>(() => new Set());

 const modelLabels = useMemo(() => {
 const map = new Map<string, string>();
 for (const m of availableModels) {
 map.set(m.id, m.label);
 }
 return map;
 }, [availableModels]);

 const scopedHistory = useMemo(
 () =>
 scope === 'all_arms'
 ? sessionHistory
 : sessionHistory.filter((r) => r.arm === selectedArm),
 [sessionHistory, scope, selectedArm]
 );

 const trackedModels = useMemo(() => {
 const ordered: string[] = [];
 for (const m of availableModels) {
 if (scopedHistory.some((r) => r.model === m.id)) {
 ordered.push(m.id);
 }
 }
 for (const r of scopedHistory) {
 if (!ordered.includes(r.model)) {
 ordered.push(r.model);
 }
 }
 return ordered;
 }, [scopedHistory, availableModels]);

 const chartData = useMemo<ChartPoint[]>(() => {
 // Group by (runIndex, model) so 'all_arms' aggregates cleanly across A/B/C per run
 const grouped = new Map<string, SessionRunRecord[]>();
 const runIndices = new Set<number>();

 for (const record of scopedHistory) {
 runIndices.add(record.runIndex);
 const key = `${record.runIndex}::${record.model}`;
 const list = grouped.get(key) ?? [];
 list.push(record);
 grouped.set(key, list);
 }

 const sortedRuns = Array.from(runIndices).sort((a, b) => a - b);
 return sortedRuns.map((runIndex) => {
 const point: ChartPoint = {
 runIndex,
 runLabel: `Run #${runIndex}`,
 };

 for (const modelId of trackedModels) {
 const records = grouped.get(`${runIndex}::${modelId}`);
 if (!records || records.length === 0) continue;

 const goldenPassedCount = records.reduce((s, r) => s + r.goldenPassedCount, 0);
 const goldenTotalCount = records.reduce((s, r) => s + r.goldenTotalCount, 0);
 const passRatePct =
 goldenTotalCount > 0 ? Math.round((goldenPassedCount / goldenTotalCount) * 100) : 0;
 const avgWeightedScore = Math.round(
 records.reduce((s, r) => s + r.avgWeightedScore, 0) / records.length
 );
 const avgLatencyMs = Math.round(
 records.reduce((s, r) => s + r.avgLatencyMs, 0) / records.length
 );
 const totalCostUsd = records.reduce((s, r) => s + r.totalCostUsd, 0);

 const value =
 metric === 'goldenPassRatePct'
 ? passRatePct
 : metric === 'avgWeightedScore'
 ? avgWeightedScore
 : avgLatencyMs;

 point[modelId] = value;
 point[`__meta_${modelId}`] = {
 goldenPassedCount,
 goldenTotalCount,
 avgLatencyMs,
 totalCostUsd,
 armsIncluded: records.length,
 };
 }

 return point;
 });
 }, [scopedHistory, trackedModels, metric]);

 const modelSummaries = useMemo(() => {
 return trackedModels.map((modelId, idx) => {
 const values = chartData
 .map((pt) => pt[modelId])
 .filter((v): v is number => typeof v === 'number');
 const first = values[0] ?? 0;
 const latest = values[values.length - 1] ?? 0;
 const delta = values.length > 1 ? latest - first : 0;
 return {
 modelId,
 label: modelLabels.get(modelId) ?? modelId,
 color: getModelColor(modelId, idx),
 runsCount: values.length,
 latestValue: latest,
 delta,
 };
 });
 }, [trackedModels, chartData, modelLabels]);

 const toggleModel = (modelId: string) => {
 setHiddenModels((prev) => {
 const next = new Set(prev);
 if (next.has(modelId)) {
 next.delete(modelId);
 } else if (next.size < trackedModels.length - 1) {
 next.add(modelId);
 }
 return next;
 });
 };

 const metricLabel =
 metric === 'goldenPassRatePct'
 ? 'Pass Rate (%)'
 : metric === 'avgWeightedScore'
 ? 'Weighted Score'
 : 'Avg Latency (ms)';

 return (
 <div className="p-5 border-b border-ink/8 bg-linen space-y-4">
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
 <div className="space-y-0.5">
 <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
 <TrendingUp className="w-3.5 h-3.5 text-sage" />
 <span>Gemini Model Success Trends (Pass Rate Over Successive Runs)</span>
 </div>
 <p className="text-[11px] text-ink/60">
 Comparing {metricLabel.toLowerCase()} across{' '}
 {scope === 'all_arms' ? 'all experiment arms (A / B / C)' : armLabel} ·{' '}
 {chartData.length} {chartData.length === 1 ? 'run' : 'runs'} in current session
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 {/* Scope Switcher */}
 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 <button
 type="button"
 onClick={() => setScope('all_arms')}
 className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 scope === 'all_arms'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 All Arms (A/B/C)
 </button>
 <button
 type="button"
 onClick={() => setScope('selected_arm')}
 className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 scope === 'selected_arm'
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {armLabel}
 </button>
 </div>

 {/* Metric Switcher */}
 <div className="flex items-center gap-1 p-1 bg-stone rounded-lg">
 {(
 [
 { id: 'goldenPassRatePct', label: 'Pass Rate (%)' },
 { id: 'avgWeightedScore', label: 'Rubric Score' },
 { id: 'avgLatencyMs', label: 'Latency (ms)' },
 ] as const
 ).map((opt) => (
 <button
 key={opt.id}
 type="button"
 onClick={() => setMetric(opt.id)}
 className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
 metric === opt.id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {opt.label}
 </button>
 ))}
 </div>
 </div>
 </div>

 {/* Interactive Model Legend Strip */}
 {modelSummaries.length > 0 && (
 <div className="flex flex-wrap items-center gap-3">
 {modelSummaries.map((item) => {
 const isHidden = hiddenModels.has(item.modelId);
 const deltaPositive =
 metric === 'avgLatencyMs' ? item.delta <= 0 : item.delta >= 0;
 const formattedLatest =
 metric === 'avgLatencyMs'
 ? `${item.latestValue}ms`
 : metric === 'goldenPassRatePct'
 ? `${item.latestValue}%`
 : `${item.latestValue}/100`;
 const formattedDelta =
 item.delta === 0
 ? '0'
 : `${item.delta > 0 ? '+' : ''}${item.delta}${
 metric === 'avgLatencyMs' ? 'ms' : metric === 'goldenPassRatePct' ? '%' : ''
 }`;

 return (
 <button
 key={item.modelId}
 type="button"
 onClick={() => toggleModel(item.modelId)}
 className={`px-3 py-1.5 rounded-lg border text-xs inline-flex items-center gap-2 transition-opacity cursor-pointer ${
 isHidden
 ? 'border-ink/8 bg-ivory opacity-45'
 : 'border-ink/8 bg-linen hover:border-ink/12'
 }`}
 >
 <span
 className="w-2.5 h-2.5 rounded-full shrink-0"
 style={{ backgroundColor: item.color }}
 />
 <span className="font-medium text-ink">{item.label}</span>
 <span className="font-mono tabular-nums font-semibold text-ink">
 {formattedLatest}
 </span>
 {item.runsCount > 1 && (
 <span
 className={`font-mono tabular-nums text-[10px] font-medium ${
 item.delta === 0
 ? 'text-ink/60'
 : deltaPositive
 ? 'text-sage'
 : 'text-terracotta'
 }`}
 >
 ({formattedDelta})
 </span>
 )}
 </button>
 );
 })}
 </div>
 )}

 {/* Recharts Line Chart */}
 {chartData.length === 0 ? (
 <div className="h-[220px] flex items-center justify-center border border-dashed border-ink/8 rounded-lg text-xs text-ink/60">
 Run the Golden Set benchmark to plot Gemini model pass-rate trends for this session.
 </div>
 ) : (
 <div className="h-[245px] w-full">
 <ResponsiveContainer width="100%" height="100%">
 <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 4 }}>
 <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE2" vertical={false} />
 <XAxis
 dataKey="runLabel"
 tick={{ fontSize: 11, fill: '#1C1B19' }}
 axisLine={{ stroke: '#EFEAE2' }}
 tickLine={false}
 />
 <YAxis
 domain={metric === 'avgLatencyMs' ? ['auto', 'auto'] : [0, 100]}
 tick={{ fontSize: 11, fill: '#1C1B19' }}
 axisLine={false}
 tickLine={false}
 width={48}
 tickFormatter={(val: number) =>
 metric === 'avgLatencyMs'
 ? `${val}ms`
 : metric === 'goldenPassRatePct'
 ? `${val}%`
 : `${val}`
 }
 />
 <Tooltip
 content={<TrendTooltip metric={metric} modelLabels={modelLabels} />}
 />
 {metric !== 'avgLatencyMs' && (
 <ReferenceLine
 y={80}
 stroke="#B08D57"
 strokeDasharray="4 4"
 label={{
 value: '80% Pass Gate',
 position: 'insideTopRight',
 fill: '#1C1B19',
 fontSize: 10,
 }}
 />
 )}
 {trackedModels.map((modelId, idx) => {
 if (hiddenModels.has(modelId)) return null;
 const color = getModelColor(modelId, idx);
 return (
 <Line
 key={modelId}
 type="monotone"
 dataKey={modelId}
 name={modelLabels.get(modelId) ?? modelId}
 stroke={color}
 strokeWidth={2.5}
 dot={{ r: 4, strokeWidth: 2, fill: '#FBF9F5', stroke: color }}
 activeDot={{ r: 6, strokeWidth: 2, fill: color, stroke: '#FBF9F5' }}
 connectNulls
 isAnimationActive={false}
 />
 );
 })}
 </LineChart>
 </ResponsiveContainer>
 </div>
 )}
 </div>
 );
}
