import { useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  AnalyticsSummary,
  DemoScenario,
  ExecutiveQueryResponse,
  Incident,
  OperationalGraphSnapshot,
  RecurrenceCluster,
  ResolutionAnalyticsSummary,
} from '../../shared/types';
import { CountUpNumber } from './LuxuryConciergePrimitives';
import { useViewMode } from './ViewModeContext';

interface CommandCenterViewProps {
  analytics: AnalyticsSummary;
  resolutionAnalytics?: ResolutionAnalyticsSummary;
  clusters: RecurrenceCluster[];
  graph: OperationalGraphSnapshot;
  incidents: Incident[];
  scenarios: DemoScenario[];
  isQuerying: boolean;
  executiveAnswer: ExecutiveQueryResponse | null;
  queryError: string | null;
  onRunExecutiveQuery: (question: string) => void;
  onOpenClusterInPredictive: (clusterId?: string) => void;
  onOpenKnowledgeGraph: (focusEquipment?: string) => void;
  onLaunchScenario: (scenario: DemoScenario) => void;
  onApproveCampaign: (clusterId: string) => void;
  onOpenGapScanner: () => void;
  onOpenTechnicianWorkspace?: () => void;
  isBusy: boolean;
}

const PRESET_QUESTIONS = [
  'Why are we repeatedly losing money on heating incidents across our Berlin properties?',
  'Which property owners face churn risk from recurring outages, and how should we protect ADR across Smoobu/Apaleo?',
  'Which unaffected Berlin apartments are at highest risk before upcoming VIP check-ins?',
];

export function CommandCenterView({
  analytics,
  resolutionAnalytics,
  clusters,
  graph,
  scenarios,
  isQuerying,
  executiveAnswer,
  queryError,
  onRunExecutiveQuery,
  onOpenClusterInPredictive,
  onOpenKnowledgeGraph,
  onLaunchScenario,
  onApproveCampaign,
  onOpenGapScanner,
  onOpenTechnicianWorkspace,
  isBusy,
}: CommandCenterViewProps) {
  const { isStory, isEngineer } = useViewMode();
  const [questionInput, setQuestionInput] = useState(PRESET_QUESTIONS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim() || isQuerying) return;
    onRunExecutiveQuery(questionInput.trim());
  };

  const leadCluster = clusters[0];

  const cardSurface = isEngineer
    ? 'bg-night-surface border border-ivory/10 rounded-[20px]'
    : 'bg-linen border border-ink/8 rounded-[20px]';
  const subtleSurface = isEngineer
    ? 'bg-night border border-ivory/10'
    : 'bg-stone/70 border border-ink/8';
  const dividerColor = isEngineer ? 'border-ivory/10' : 'border-ink/8';
  const divideXColor = isEngineer ? 'divide-ivory/10' : 'divide-ink/8';
  const textPrimary = isEngineer ? 'text-ivory' : 'text-ink';
  const textMuted = isEngineer ? 'text-ivory/65' : 'text-ink/65';
  const textBody = isEngineer ? 'text-ivory/80' : 'text-ink/78';
  const numClass = isEngineer
    ? 'font-mono tabular-nums'
    : 'font-display font-normal tabular-nums';

  const pillars = isStory
    ? [
        {
          index: '01. Value for Every Stay',
          body: 'Faster fixes, fewer repeat visits, and problems prevented before guests arrive.',
          metric: `${analytics.resolutionImprovementPct}% faster · €${analytics.simulatedPreventiveSavingsEur} saved`,
          tone: 'text-sage',
        },
        {
          index: '02. Built for Trust',
          body: 'Every answer shows where it came from. Guest data stays private.',
          metric: `${analytics.policyGatesEnforced} safety checks · ${analytics.humanApprovalsLogged} host confirmations`,
          tone: 'text-brass',
        },
        {
          index: '03. Made for Every Person',
          body: 'One clear workspace for guests, hosts, field technicians, and apartment owners.',
          metric: `4 calm views · ${analytics.adoptionHelpfulPct}% helpful replies`,
          tone: textPrimary,
        },
        {
          index: '04. Always Learning',
          body: 'Every resolved issue teaches the house memory how to protect similar Berlin apartments.',
          metric: `${graph.stats.verifiedResolutions} lessons kept · ${clusters.length} early warnings`,
          tone: 'text-ochre',
        },
      ]
    : [
        {
          index: '01. Value by Design',
          body: 'Faster triage, autonomous deflection, and cross-property preventive avoidance.',
          metric: `${analytics.resolutionImprovementPct}% faster · €${analytics.simulatedPreventiveSavingsEur} avoidable`,
          tone: 'text-sage',
        },
        {
          index: '02. Secure by Design',
          body: 'Epistemic provenance, tenant PII isolation, safety blocks, and human approvals.',
          metric: `${analytics.policyGatesEnforced} policy gates · ${analytics.humanApprovalsLogged} human decisions`,
          tone: 'text-brass',
        },
        {
          index: '03. Adopted by Design',
          body: 'Role-native views for guests (voice/photo), ops copilot, field techs, and owners.',
          metric: `4 role views · ${analytics.adoptionHelpfulPct}% copilot usefulness`,
          tone: textPrimary,
        },
        {
          index: '04. Organizational Learning',
          body: 'Verified fixes update Cognee memory and re-score risk across Berlin apartments.',
          metric: `${graph.stats.verifiedResolutions} playbooks · ${clusters.length} risk clusters`,
          tone: 'text-ochre',
        },
      ];

  return (
    <div className="space-y-8 luxury-enter">
      {/* 1. Executive Portfolio Brain Query Card */}
      <section className={`${cardSurface} overflow-hidden`}>
        <div className={`p-6 sm:p-8 border-b ${dividerColor}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="max-w-3xl space-y-1.5">
              <div className="label-sc text-sm text-brass">
                {isStory
                  ? 'Portfolio Brain · Calm Oversight Across Berlin'
                  : isEngineer
                    ? 'OPERATIONAL_RESOLUTION_GRAPH · GEMINI_REASONING'
                    : 'Arbio Platform · Portfolio Intelligence'}
              </div>
              <h1
                className={`font-display text-3xl sm:text-4xl font-normal tracking-tight leading-tight ${textPrimary}`}
              >
                {isStory
                  ? 'From a guest problem to fixed. From fixed to never again.'
                  : 'From Guest Problem to Fixed. From Fixed to Never Again.'}
              </h1>
              <p className={`text-[18px] leading-relaxed ${textMuted}`}>
                {isStory
                  ? `Ask a plain question across ${graph.stats.properties} Berlin apartments, ${graph.stats.equipmentModels} shared appliances, and ${graph.stats.historicalIncidents + graph.stats.liveIncidents} past care moments.`
                  : `Query the live Operational Resolution Graph across ${graph.stats.properties} Berlin properties, ${graph.stats.equipmentModels} equipment fleets, and ${graph.stats.historicalIncidents + graph.stats.liveIncidents} incidents.`}
              </p>
            </div>
            <span className={`text-sm whitespace-nowrap shrink-0 ${textMuted}`}>
              {isEngineer ? 'BERLIN_PORTFOLIO · GEMINI_LIVE' : 'Berlin Portfolio · Live Reasoning'}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${textMuted}`}
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask a portfolio-wide operational question..."
                className={`w-full pl-11 pr-4 py-3.5 text-base rounded-[14px] border focus:outline-none transition-colors ${
                  isEngineer
                    ? 'bg-night border-ivory/15 text-ivory placeholder:text-ivory/40 focus:border-brass font-mono text-sm'
                    : 'bg-ivory border-ink/10 text-ink placeholder:text-ink/40 focus:border-brass'
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={isQuerying || !questionInput.trim()}
              className={`px-6 py-3.5 rounded-[14px] text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 ${
                isEngineer
                  ? 'bg-brass hover:bg-brass-light text-night font-mono font-semibold'
                  : 'bg-ink hover:bg-ink/88 text-ivory'
              }`}
            >
              {isQuerying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-brass" strokeWidth={1.5} />
                  <span>{isStory ? 'Checking Portfolio...' : 'Reasoning Over Graph...'}</span>
                </>
              ) : (
                <span>Ask Portfolio Brain</span>
              )}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {PRESET_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setQuestionInput(q);
                  onRunExecutiveQuery(q);
                }}
                className={`text-left px-3.5 py-2 rounded-[12px] border text-sm transition-colors cursor-pointer ${
                  isEngineer
                    ? 'border-ivory/12 bg-night hover:border-brass text-ivory/80 font-mono text-xs'
                    : 'border-ink/10 bg-stone/70 hover:border-brass text-ink/80'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          {isQuerying && (
            <div className="mt-4 px-4 py-3 rounded-[14px] border border-brass/35 brass-shimmer">
              <span className="label-sc text-xs text-brass">
                Synthesizing verified portfolio records...
              </span>
            </div>
          )}

          {queryError && (
            <div className="mt-4 p-4 rounded-[14px] bg-terracotta/10 border border-terracotta/30 text-sm text-terracotta">
              {queryError}
            </div>
          )}
        </div>

        {/* Live Executive Synthesis Output */}
        {executiveAnswer && (
          <div className={`p-6 sm:p-8 space-y-6 ${isEngineer ? 'bg-night/60' : 'bg-stone/40'}`}>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="max-w-3xl space-y-2">
                <div
                  className={`text-xs text-brass ${
                    isEngineer ? 'font-mono uppercase' : 'label-sc text-sm'
                  }`}
                >
                  {isStory
                    ? 'Portfolio Answer'
                    : `Executive Synthesis · ${executiveAnswer.modelUsed}`}
                </div>
                <p className={`text-[18px] leading-relaxed ${textPrimary}`}>
                  {executiveAnswer.executiveAnswer}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className={`label-sc text-xs ${textMuted}`}>
                  {isStory ? 'Estimated Savings' : 'Simulated Cost Avoidance'}
                </div>
                <div className={`mt-1 text-4xl text-sage ${numClass}`}>
                  <CountUpNumber value={executiveAnswer.estimatedAvoidedCostEur} prefix="€" />
                </div>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t ${dividerColor} text-base`}
            >
              <div className="space-y-2">
                <h3 className={`label-sc text-sm ${textPrimary}`}>
                  {isStory ? 'What Happened' : 'Observed & Verified Facts'}
                </h3>
                <ul className={`space-y-2 ${textBody} list-disc list-inside text-base`}>
                  {executiveAnswer.observedFacts.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className={`label-sc text-sm ${textPrimary}`}>
                  {isStory ? 'Shared Patterns' : 'Graph Correlations (Dataset-Derived)'}
                </h3>
                <ul className={`space-y-2 ${textBody} list-disc list-inside text-base`}>
                  {executiveAnswer.graphCorrelations.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="label-sc text-sm text-ochre">
                  {isStory ? 'Early Warnings to Check' : 'Preventive Hypotheses (Unconfirmed)'}
                </h3>
                <ul className={`space-y-2 ${textBody} text-base`}>
                  {executiveAnswer.hypotheses.map((h, idx) => (
                    <li key={idx} className="leading-relaxed">
                      <span>{h.statement}</span>{' '}
                      <span
                        className={`${
                          isEngineer ? 'font-mono text-xs' : 'text-sm'
                        } text-ochre tabular-nums`}
                      >
                        ({h.confidencePct}% confidence)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              className={`pt-5 border-t ${dividerColor} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}
            >
              <div className={`text-base ${textPrimary}`}>
                <span className="font-medium">
                  {isStory ? 'Suggested Next Step: ' : 'Recommended Intervention: '}
                </span>
                <span className={textBody}>{executiveAnswer.recommendedIntervention}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenKnowledgeGraph()}
                  className={`px-4 py-2.5 rounded-[14px] border border-brass text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isEngineer
                      ? 'text-brass hover:bg-brass/10'
                      : 'bg-linen text-ink hover:bg-stone'
                  }`}
                >
                  Inspect Graph
                </button>
                <button
                  type="button"
                  onClick={() => onOpenClusterInPredictive(executiveAnswer.linkedClusterId)}
                  className={`px-4 py-2.5 rounded-[14px] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isEngineer
                      ? 'bg-brass text-night hover:bg-brass-light font-mono font-semibold'
                      : 'bg-ink hover:bg-ink/88 text-ivory'
                  }`}
                >
                  Review Preventive Campaign
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Operating Pillars (Plain English in Story View, Technical in Engineer View) */}
      <section className={`${cardSurface} overflow-hidden`}>
        <div
          className={`px-6 py-4 border-b ${dividerColor} flex flex-wrap items-center justify-between gap-2`}
        >
          <span className="label-sc text-sm text-brass">
            {isStory
              ? 'How Arbio Keeps Every Home Calm'
              : 'Operating Framework · Value by Design × Secure by Design × Adopted by Design'}
          </span>
          <span className={`text-sm ${textMuted}`}>
            {isStory
              ? 'Every resolved stay strengthens the whole portfolio.'
              : 'Every incident reinforces value, trusted boundaries, daily adoption, and portfolio learning'}
          </span>
        </div>
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x ${divideXColor}`}
        >
          {pillars.map((pillar) => (
            <div key={pillar.index} className="p-6 space-y-2.5">
              <div className={`font-display text-lg font-medium ${textPrimary}`}>
                {pillar.index}
              </div>
              <p className={`text-base leading-relaxed ${textMuted}`}>{pillar.body}</p>
              <div
                className={`pt-1 text-sm tabular-nums ${pillar.tone} ${
                  isEngineer ? 'font-mono text-xs' : 'font-medium'
                }`}
              >
                {pillar.metric}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. North Star Metric: Verified Problem Resolution Rate */}
      {resolutionAnalytics && (
        <section className={`${cardSurface} overflow-hidden`}>
          <div
            className={`px-6 py-4 border-b ${dividerColor} flex flex-wrap items-center justify-between gap-3`}
          >
            <span className="label-sc text-sm text-brass">
              {isStory
                ? 'Care Outcomes · Open · Resolve · Learn · Prevent'
                : 'North Star Metric · Open. Resolve. Learn. Prevent.'}
            </span>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className={textMuted}>{resolutionAnalytics.datasetDisclaimer}</span>
              {onOpenTechnicianWorkspace && (
                <button
                  type="button"
                  onClick={onOpenTechnicianWorkspace}
                  className="font-medium text-brass hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Technician Workspace →
                </button>
              )}
            </div>
          </div>

          <div
            className={`grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x ${divideXColor}`}
          >
            <div className="p-6">
              <div className={`label-sc text-xs ${textMuted}`}>Verified Resolution</div>
              <div className={`mt-2 text-[44px] leading-none text-sage ${numClass}`}>
                <CountUpNumber
                  value={resolutionAnalytics.northStar.verifiedProblemResolutionRatePct}
                  suffix="%"
                />
              </div>
              <div
                className={`mt-2 text-sm tabular-nums ${textMuted} ${
                  isEngineer ? 'font-mono text-xs' : ''
                }`}
              >
                {resolutionAnalytics.northStar.verifiedClosedCount}/
                {resolutionAnalytics.northStar.totalIncidentsCount} verified closed
              </div>
            </div>

            <div className="p-6">
              <div className={`label-sc text-xs ${textMuted}`}>First-Time Fix</div>
              <div className={`mt-2 text-4xl leading-none ${textPrimary} ${numClass}`}>
                {resolutionAnalytics.supportingMetrics.firstTimeResolutionRatePct}%
              </div>
              <div
                className={`mt-2 text-sm tabular-nums ${textMuted} ${
                  isEngineer ? 'font-mono text-xs' : ''
                }`}
              >
                Reopen rate {resolutionAnalytics.supportingMetrics.reopenedIncidentRatePct}%
              </div>
            </div>

            <div className="p-6">
              <div className={`label-sc text-xs ${textMuted}`}>Guest Confirmed</div>
              <div className={`mt-2 text-4xl leading-none text-brass ${numClass}`}>
                {resolutionAnalytics.supportingMetrics.customerConfirmationRatePct}%
              </div>
              <div
                className={`mt-2 text-sm tabular-nums ${textMuted} ${
                  isEngineer ? 'font-mono text-xs' : ''
                }`}
              >
                First reply {resolutionAnalytics.supportingMetrics.timeToFirstResponseSec}s
              </div>
            </div>

            <div className="p-6">
              <div className={`label-sc text-xs ${textMuted}`}>Memory Reuse</div>
              <div className={`mt-2 text-4xl leading-none ${textPrimary} ${numClass}`}>
                {resolutionAnalytics.supportingMetrics.knowledgeReuseRatePct}%
              </div>
              <div
                className={`mt-2 text-sm tabular-nums ${textMuted} ${
                  isEngineer ? 'font-mono text-xs' : ''
                }`}
              >
                Repeat baseline {resolutionAnalytics.supportingMetrics.preventableRecurrenceRatePct}%
              </div>
            </div>

            <div className="p-6">
              <div className={`label-sc text-xs ${textMuted}`}>Field Work Orders</div>
              <div className={`mt-2 text-4xl leading-none ${textPrimary} ${numClass}`}>
                {resolutionAnalytics.workOrderSummary.total}
              </div>
              <div
                className={`mt-2 text-sm tabular-nums ${textMuted} ${
                  isEngineer ? 'font-mono text-xs' : ''
                }`}
              >
                {resolutionAnalytics.workOrderSummary.completed} completed ·{' '}
                {resolutionAnalytics.workOrderSummary.assigned +
                  resolutionAnalytics.workOrderSummary.accepted +
                  resolutionAnalytics.workOrderSummary.inProgress}{' '}
                open
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Business Value Hero Metrics */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${cardSurface} divide-y sm:divide-y-0 sm:divide-x ${divideXColor} overflow-hidden`}
      >
        <div className="p-6">
          <div className={`label-sc text-xs ${textMuted}`}>Historical Recurring Spend</div>
          <div className={`mt-2 text-4xl text-terracotta ${numClass}`}>
            <CountUpNumber value={analytics.historicalRecurringSpendEur} prefix="€" />
          </div>
          <div className={`mt-2 text-sm ${textMuted}`}>
            {analytics.historicalIncidentsCount} past Berlin incidents
          </div>
        </div>

        <div className="p-6">
          <div className={`label-sc text-xs ${textMuted}`}>Preventive Avoidance</div>
          <div className={`mt-2 text-4xl text-sage ${numClass}`}>
            <CountUpNumber value={analytics.simulatedPreventiveSavingsEur} prefix="€" />
          </div>
          <div className={`mt-2 text-sm ${textMuted}`}>
            {clusters.length} equipment clusters · +€{analytics.totalMeasuredSavingsEur} live saved
          </div>
        </div>

        <div className="p-6">
          <div className={`label-sc text-xs ${textMuted}`}>Resolution Speed Gain</div>
          <div className={`mt-2 text-4xl ${textPrimary} ${numClass}`}>
            <CountUpNumber value={analytics.resolutionImprovementPct} suffix="%" />
          </div>
          <div className={`mt-2 text-sm ${textMuted}`}>
            {analytics.baselineResolutionMinutes}m baseline → {analytics.avgResolutionMinutes}m avg
          </div>
        </div>

        <div className="p-6">
          <div className={`label-sc text-xs ${textMuted}`}>Revenue Protected</div>
          <div className={`mt-2 text-4xl text-brass ${numClass}`}>
            <CountUpNumber value={analytics.revenueProtectedEur} prefix="€" />
          </div>
          <div className={`mt-2 text-sm ${textMuted}`}>
            Smoobu · Apaleo · Hostaway · Mews ({graph.stats.properties} units)
          </div>
        </div>
      </div>

      {/* 5. Two-Column Split: Featured Portfolio Pattern + Live Incident Scenarios */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {leadCluster && (
          <section
            className={`lg:col-span-7 ${cardSurface} flex flex-col justify-between overflow-hidden`}
          >
            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm text-ochre font-medium">
                    <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span className="label-sc">
                      {isStory ? 'Early Warning Detected' : 'Portfolio-Level Insight · Preventive Hypothesis'}
                    </span>
                  </div>
                  <h2 className={`mt-2 font-display text-2xl font-normal ${textPrimary}`}>
                    {leadCluster.equipmentModel} ({leadCluster.batchTag})
                  </h2>
                  <p className={`mt-1 text-sm ${textMuted}`}>
                    Supplier: {leadCluster.supplierName} · Confidence{' '}
                    <span className={`${isEngineer ? 'font-mono' : ''} tabular-nums`}>
                      {Math.round(leadCluster.confidenceScore * 100)}%
                    </span>
                  </p>
                </div>
                <span className={`text-lg text-sage whitespace-nowrap shrink-0 ${numClass}`}>
                  €{leadCluster.estimatedAvoidedCostEur} avoidable
                </span>
              </div>

              <div
                className={`grid grid-cols-3 gap-4 py-4 border-y ${dividerColor}`}
              >
                <div>
                  <div className={`label-sc text-xs ${textMuted}`}>Shared Equipment</div>
                  <div className={`mt-1 text-2xl ${textPrimary} ${numClass}`}>
                    {leadCluster.totalPropertiesSharingModel} units
                  </div>
                </div>
                <div>
                  <div className={`label-sc text-xs ${textMuted}`}>Past Failures</div>
                  <div className={`mt-1 text-2xl text-terracotta ${numClass}`}>
                    {leadCluster.propertiesWithVerifiedFailures.length} units
                  </div>
                </div>
                <div>
                  <div className={`label-sc text-xs ${textMuted}`}>Check Ahead</div>
                  <div className={`mt-1 text-2xl text-ochre ${numClass}`}>
                    {leadCluster.atRiskUnaffectedProperties.length} unaffected
                  </div>
                </div>
              </div>

              <p className={`text-[18px] leading-relaxed ${textBody}`}>
                {leadCluster.recommendedAction}
              </p>

              <div className={`text-sm ${textMuted}`}>
                Upcoming check-ins at risk:{' '}
                <span className={`${isEngineer ? 'font-mono text-xs' : ''} ${textPrimary}`}>
                  {leadCluster.atRiskUnaffectedProperties
                    .map((u) => `${u.propertyCode} (Check-in ${u.nextCheckIn})`)
                    .join(' · ')}
                </span>
              </div>
            </div>

            <div
              className={`px-6 py-4 border-t ${dividerColor} ${subtleSurface} border-x-0 border-b-0 flex flex-wrap items-center justify-between gap-3`}
            >
              <button
                type="button"
                onClick={() => onOpenKnowledgeGraph(leadCluster.equipmentModel)}
                className="inline-flex items-center gap-2 text-sm font-medium text-brass hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <GitBranch className="w-4 h-4" strokeWidth={1.5} />
                <span>Explore Equipment in Knowledge Graph</span>
              </button>

              <div>
                {leadCluster.campaignStatus === 'pending' ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onApproveCampaign(leadCluster.id)}
                    className={`px-4 py-2.5 rounded-[14px] text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 ${
                      isEngineer
                        ? 'bg-brass text-night hover:bg-brass-light font-mono font-semibold'
                        : 'bg-ink hover:bg-ink/88 text-ivory'
                    }`}
                  >
                    Approve Preventive Inspection (€{leadCluster.estimatedPreventiveCostEur})
                  </button>
                ) : (
                  <span
                    className={`text-sm font-medium ${
                      leadCluster.campaignStatus === 'approved' ? 'text-sage' : textMuted
                    }`}
                  >
                    Campaign{' '}
                    {leadCluster.campaignStatus === 'approved'
                      ? `Approved (${leadCluster.campaignTicketId})`
                      : 'Deferred'}
                  </span>
                )}
              </div>
            </div>
          </section>
        )}

        <section
          className={`lg:col-span-5 ${cardSurface} flex flex-col justify-between overflow-hidden`}
        >
          <div className="p-6 sm:p-7 space-y-4">
            <div>
              <div className="label-sc text-xs text-brass">Live Proof</div>
              <h2 className={`mt-1 font-display text-2xl font-normal ${textPrimary}`}>
                {isStory ? 'Try a Live Guest Situation' : 'Live Autonomous Operations Proof'}
              </h2>
            </div>
            <p className={`text-base leading-relaxed ${textMuted}`}>
              {isStory
                ? 'Launch a real guest message with photo or voice to watch Arbio diagnose the fault, guide the fix, and remember the lesson.'
                : 'Trigger a real multimodal guest incident (photo + voice + text) to watch Arbio resolve it, correlate it against the graph, and write verified learning back to Cognee Cloud.'}
            </p>

            <div className={`divide-y ${divideXColor} pt-1`}>
              {scenarios.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onLaunchScenario(sc)}
                  className={`w-full py-3.5 flex items-center justify-between gap-3 text-left px-3 -mx-3 rounded-[14px] transition-colors cursor-pointer group ${
                    isEngineer ? 'hover:bg-night' : 'hover:bg-stone/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-base font-medium group-hover:text-brass transition-colors ${textPrimary}`}
                    >
                      {sc.label}
                    </div>
                    <p className={`text-sm truncate mt-0.5 ${textMuted}`}>{sc.shortTitle}</p>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 group-hover:text-brass transition-colors ${textMuted}`}
                    strokeWidth={1.5}
                  />
                </button>
              ))}
            </div>
          </div>

          <div
            className={`px-6 py-4 border-t ${dividerColor} ${subtleSurface} border-x-0 border-b-0 flex items-center justify-between gap-3 text-sm`}
          >
            <span className={textMuted}>Onboarding new apartments?</span>
            <button
              type="button"
              onClick={onOpenGapScanner}
              className="font-medium text-brass hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Scan Handover &amp; Gaps</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
