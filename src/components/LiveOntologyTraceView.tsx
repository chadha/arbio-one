import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import type { PipelineRunTrace, RdfTriple } from '../../shared/livePipelineTypes';
import type { LiveOntologyDemoController } from '../hooks/useLiveOntologyDemo';
import {
  BrassJourneyLine,
  BrassResolutionSeal,
  CountUpNumber,
  GuestMoodMonogram,
  HospitalityHonoursBar,
  PLAIN_STAGE_VERBS,
  StageLineIcon,
  type ApartmentHealthItem,
  type GuestMoodTone,
  type JourneyStationName,
} from './LuxuryConciergePrimitives';
import { ViewModeSwitch, useViewMode } from './ViewModeContext';

const HERO_APARTMENT_PHOTO = '/src/assets/images/luxury_berlin_apartment_hero_1795947726918.jpg';

const QUICK_STAGE_TRIGGERS = [
  {
    id: 'uc1',
    label: 'Heating · DE',
    guestId: 'guest-sophia',
    text: 'Die Heizung funktioniert nicht, es ist eiskalt',
  },
  {
    id: 'uc1-follow',
    label: 'Still Cold · Dispatch',
    guestId: 'guest-sophia',
    text: 'Reset gemacht, aber es bleibt immer noch eiskalt.',
    mediaUrl: '/src/assets/images/incident_boiler_f28_1795890611896.jpg',
  },
  {
    id: 'uc1-warm',
    label: 'Warm Again · Resolved',
    guestId: 'guest-sophia',
    text: 'Danke, die Heizung funktioniert wieder und es wird warm!',
  },
  {
    id: 'uc2',
    label: 'Double Charge · €412',
    guestId: 'guest-marcus',
    text: 'I was charged twice for my booking',
  },
  {
    id: 'uc3',
    label: 'Door Code Fails',
    guestId: 'guest-sophia',
    text: "The door code doesn't work",
  },
  {
    id: 'uc4',
    label: 'Apt 204 Cleaning',
    guestId: 'owner-lena',
    text: 'Apartment 204 was not cleaned today and the next guest arrives at 15:00.',
  },
  {
    id: 'uc5',
    label: 'Parking Question',
    guestId: 'guest-sophia',
    text: 'Where can I park?',
  },
];

/**
 * Engineer View (Sapphire Caseback) RDF Knowledge Graph drawn in thin brass lines
 * on the #121212 Night canvas with JetBrains Mono labels.
 */
function SapphireBrassKnowledgeGraph({ triples }: { triples: RdfTriple[] }) {
  const layout = useMemo(() => {
    const nodeMap = new Map<string, { id: string; type: RdfTriple['subjectType'] }>();
    for (const t of triples) {
      if (!nodeMap.has(t.subject)) nodeMap.set(t.subject, { id: t.subject, type: t.subjectType });
      if (!nodeMap.has(t.object)) nodeMap.set(t.object, { id: t.object, type: t.objectType });
    }
    const nodes = Array.from(nodeMap.values());
    const cols = Math.min(3, Math.max(2, Math.ceil(nodes.length / 2)));
    const xGap = 230;
    const yGap = 92;
    const positioned = nodes.map((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        ...n,
        x: 120 + col * xGap,
        y: 48 + row * yGap,
      };
    });
    const posById = new Map(positioned.map((n) => [n.id, n]));
    const rows = Math.max(1, Math.ceil(nodes.length / cols));
    return {
      nodes: positioned,
      posById,
      width: Math.max(560, cols * xGap + 40),
      height: Math.max(140, rows * yGap + 34),
    };
  }, [triples]);

  if (triples.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-[16px] border border-brass/25 bg-night p-3">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="w-full h-auto min-w-[480px]"
        role="img"
        aria-label="Live grounded RDF triples graph in brass"
      >
        <defs>
          <marker
            id="brass-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#B08D57" />
          </marker>
        </defs>

        {triples.map((t, idx) => {
          const from = layout.posById.get(t.subject);
          const to = layout.posById.get(t.object);
          if (!from || !to) return null;
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2 - 6;
          return (
            <g key={`${t.subject}-${t.predicate}-${t.object}-${idx}`}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="#B08D57"
                strokeOpacity="0.65"
                strokeWidth="1.25"
                markerEnd="url(#brass-arrow)"
              />
              <rect
                x={midX - 46}
                y={midY - 9}
                width="92"
                height="16"
                rx="4"
                fill="#121212"
                stroke="#B08D57"
                strokeOpacity="0.35"
                strokeWidth="0.9"
              />
              <text
                x={midX}
                y={midY + 2}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="'JetBrains Mono', monospace"
                fill="#B08D57"
              >
                {t.predicate}
              </text>
            </g>
          );
        })}

        {layout.nodes.map((node) => {
          const shortLabel = node.id.length > 26 ? `${node.id.slice(0, 24)}…` : node.id;
          return (
            <g key={node.id} transform={`translate(${node.x - 90}, ${node.y - 20})`}>
              <rect
                width="180"
                height="40"
                rx="8"
                fill="var(--night-surface)"
                stroke="#B08D57"
                strokeOpacity="0.7"
                strokeWidth="1.2"
              />
              <text
                x="90"
                y="15"
                textAnchor="middle"
                fontSize="8.5"
                fontFamily="'JetBrains Mono', monospace"
                letterSpacing="0.08em"
                fill="#B08D57"
              >
                {node.type.toUpperCase()}
              </text>
              <text
                x="90"
                y="29"
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="'JetBrains Mono', monospace"
                fill="#F7F4EF"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function deriveGuestMood(
  upsellsPaused: boolean,
  hasPendingApproval: boolean,
  activeTrace: PipelineRunTrace | null
): GuestMoodTone {
  if (hasPendingApproval) return 'terracotta';
  if (upsellsPaused) {
    if (activeTrace && activeTrace.lane === 'problem') return 'ochre';
    return 'terracotta';
  }
  return 'sage';
}

function deriveJourneyStation(activeTrace: PipelineRunTrace | null): JourneyStationName {
  if (!activeTrace) return 'Staying';
  if (activeTrace.useCase.includes('UC3')) return 'Arriving';
  if (activeTrace.useCase.includes('UC4')) return 'Home';
  if (activeTrace.useCase.includes('UC2')) return 'Leaving';
  return 'Staying';
}

function formatTimeToFix(activeTrace: PipelineRunTrace | null, avgResolutionMin: number): string {
  if (!activeTrace) return 'Ready to assist immediately';
  if (activeTrace.lane === 'info') {
    const sec = Math.max(0.4, activeTrace.firstReplyMs / 1000);
    return `Answered in ${sec.toFixed(1)} seconds`;
  }
  if (avgResolutionMin > 0) {
    return `Tended in ${avgResolutionMin} minutes · First reply ${(activeTrace.firstReplyMs / 1000).toFixed(1)}s`;
  }
  return `First reply in ${(activeTrace.firstReplyMs / 1000).toFixed(1)} seconds`;
}

interface LiveOntologyTraceViewProps {
  demo: LiveOntologyDemoController;
  onOpenGuestPhone: () => void;
}

export function LiveOntologyTraceView({
  demo,
  onOpenGuestPhone,
}: LiveOntologyTraceViewProps) {
  const { isEngineer, setMode } = useViewMode();
  const [expandedStage, setExpandedStage] = useState<string | null>(null);
  const [quickDraft, setQuickDraft] = useState<string>('');

  const snapshot = demo.snapshot;
  if (demo.isLoading || !snapshot) {
    return (
      <div className="py-20 text-center text-[18px] text-[#1C1B19]/60">
        Preparing the concierge desk...
      </div>
    );
  }

  const activeConv =
    snapshot.conversations.find((c) => c.id === demo.activeConversationId) ??
    snapshot.conversations[0];

  const activeTrace: PipelineRunTrace | null =
    snapshot.traces.find((t) => t.id === demo.activeTraceId) ??
    snapshot.traces.find((t) => t.conversationId === activeConv?.id) ??
    snapshot.traces[0] ??
    null;

  const pendingApprovals = snapshot.approvals.filter((a) => a.status === 'pending');
  const convPendingApprovals = pendingApprovals.filter(
    (a) => a.conversationId === activeConv.id
  );
  const kpis = snapshot.kpis;

  const guestMood = deriveGuestMood(
    activeConv.upsellsPaused,
    convPendingApprovals.length > 0,
    activeTrace
  );
  const activeStation = deriveJourneyStation(activeTrace);
  const problemState: 'none' | 'open' | 'resolved' = activeConv.upsellsPaused
    ? 'open'
    : activeTrace
      ? 'resolved'
      : 'none';
  const isResolvedInOneConversation =
    Boolean(activeTrace) && !activeConv.upsellsPaused && convPendingApprovals.length === 0;

  // Dynamic apartment health rings for Team Hospitality Honours
  const ber108Conv = snapshot.conversations.find((c) => c.propertyId === 'ber-108');
  const ber204Conv = snapshot.conversations.find((c) => c.propertyId === 'ber-204');
  const apartmentsHealth: ApartmentHealthItem[] = [
    {
      id: 'ber-108',
      code: 'BER-108',
      name: 'Kreuzberg Loft',
      healthPct: ber108Conv?.upsellsPaused ? 74 : 98,
      tone: ber108Conv?.upsellsPaused ? 'ochre' : 'sage',
      statusLabel: ber108Conv?.upsellsPaused ? 'Tending' : 'Calm',
    },
    {
      id: 'ber-204',
      code: 'BER-204',
      name: 'Mitte Courtyard',
      healthPct: ber204Conv?.upsellsPaused ? 68 : 96,
      tone: ber204Conv?.upsellsPaused ? 'terracotta' : 'sage',
      statusLabel: ber204Conv?.upsellsPaused ? 'Act now' : 'Ready',
    },
  ];

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !quickDraft.trim()) return;
    const text = quickDraft.trim();
    setQuickDraft('');
    await demo.sendSimulatorMessage({ guestId: activeConv.guestId, text });
  };

  return (
    <div className="space-y-8 luxury-enter">
      {/* Shared Story · Product · Engineer Perspective Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <ViewModeSwitch />
          <span className="label-sc text-xs text-ink/55">
            {isEngineer ? 'Sapphire Caseback · Night Telemetry' : 'Watch Face · Calm Hospitality'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenGuestPhone}
            className="px-4 py-2.5 rounded-[14px] bg-[#FBF9F5] border border-[#1C1B19]/10 hover:border-[#B08D57] text-sm font-medium text-[#1C1B19] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
            <span>Open Guest Phone</span>
          </button>
          <button
            type="button"
            onClick={() => void demo.resetLiveDemo()}
            className="px-4 py-2.5 rounded-[14px] bg-transparent border border-[#1C1B19]/10 hover:border-[#1C1B19]/25 text-sm font-medium text-[#1C1B19]/75 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
            <span>Reset Stay</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* STORY VIEW — THE WATCH FACE (Calm Ivory & Warm Stone)             */}
      {/* ================================================================= */}
      {!isEngineer ? (
        <div className="space-y-8">
          {/* ONE HERO ELEMENT: Full-Bleed Warm Apartment Card + Hero Metric + Guest Mood + Journey */}
          <section className="rounded-[20px] overflow-hidden border border-[#1C1B19]/8 bg-[#FBF9F5]">
            <div className="relative min-h-[260px] sm:min-h-[300px] flex flex-col justify-end">
              <img
                src={HERO_APARTMENT_PHOTO}
                alt={activeConv.propertyName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(28,27,25,0.18) 0%, rgba(28,27,25,0.62) 60%, rgba(28,27,25,0.88) 100%)',
                }}
              />

              <div className="relative z-10 p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8 text-[#F7F4EF]">
                <div className="space-y-4 max-w-2xl">
                  <div className="label-sc text-sm text-[#B08D57]">
                    {activeConv.propertyName} · {activeConv.bookingId}
                  </div>
                  <GuestMoodMonogram
                    guestName={activeConv.guestName}
                    mood={guestMood}
                    size={64}
                    dark
                  />
                  <p className="text-[18px] leading-relaxed text-[#F7F4EF]/85">
                    {activeConv.upsellsPaused
                      ? 'An active stay issue is being tended first. Paid extras remain quietly paused until comfort returns.'
                      : 'The apartment is calm and ready. Every question, request, and care moment is handled in one thread.'}
                  </p>
                </div>

                {/* Hero Number (>= 56px Fraunces) */}
                <div className="lg:text-right shrink-0">
                  <div className="label-sc text-sm text-[#F7F4EF]/70">Net Stay Value</div>
                  <div className="font-display text-[56px] sm:text-[64px] leading-none font-normal text-[#F7F4EF] mt-2 tracking-tight">
                    <CountUpNumber
                      value={kpis.netStayValueEur}
                      prefix="€"
                      className="text-[#F7F4EF]"
                    />
                  </div>
                  <div className="mt-2 text-sm text-[#B08D57] tabular-nums">
                    {kpis.firstContactResolutionPct}% resolved in one conversation
                    {kpis.avgFirstReplyMs > 0
                      ? ` · First reply ${(kpis.avgFirstReplyMs / 1000).toFixed(1)}s`
                      : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* Embedded Fine Brass Journey Line + Resolution Seal */}
            <div className="p-6 sm:p-8 bg-[#FBF9F5] space-y-6">
              <BrassJourneyLine
                activeStation={activeStation}
                proactiveMessageCount={Math.max(2, Math.min(5, activeConv.messages.length))}
                problemState={problemState}
                problemLabel={
                  activeTrace
                    ? `Tending: ${activeTrace.decisionSummary}`
                    : 'Tending an active care moment'
                }
              />

              {isResolvedInOneConversation && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#1C1B19]/8">
                  <BrassResolutionSeal
                    timeToFixLabel={formatTimeToFix(activeTrace, kpis.avgResolutionMinutes)}
                  />
                  <div className="text-[18px] text-[#1C1B19]/75 max-w-xl">
                    {activeTrace?.decisionSummary}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Team-Only Hospitality Honours: Embossed Seals + Thin Apartment Health Rings */}
          <HospitalityHonoursBar
            unaskedStreak={12 + Math.max(0, kpis.totalTracesRun - 1)}
            savesThisWeek={9 + kpis.anticipationMissesLogged}
            apartments={apartmentsHealth}
          />

          {/* Quiet Trigger Strip (Fire Any Live Scenario) */}
          <section className="p-6 rounded-[20px] bg-[#EFEAE2] border border-[#1C1B19]/8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="label-sc text-sm text-[#1C1B19]/65">
                Live Guest Moments · Send Through One Concierge Pipeline
              </span>
              <span className="text-sm text-[#1C1B19]/60">
                {snapshot.twilioStatus.configured
                  ? 'WhatsApp Live Connected'
                  : 'Concierge Live Stream Ready'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {QUICK_STAGE_TRIGGERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={demo.isSending}
                  onClick={() =>
                    void demo.sendSimulatorMessage({
                      guestId: item.guestId,
                      text: item.text,
                      mediaUrl: item.mediaUrl,
                    })
                  }
                  className="px-4 py-2 rounded-[14px] bg-[#FBF9F5] border border-[#1C1B19]/10 hover:border-[#B08D57] hover:text-[#1C1B19] disabled:opacity-45 text-sm font-medium text-[#1C1B19]/85 transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {demo.error && (
            <div className="px-5 py-4 rounded-[20px] bg-[#B5533C]/10 border border-[#B5533C]/30 text-base text-[#B5533C]">
              {demo.error}
            </div>
          )}

          {/* Split Stage: Left Calm Conversation & Approvals | Right 8 Plain-Verb Steps */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            {/* LEFT (5 cols): Conversation + Human Care Approvals */}
            <div className="xl:col-span-5 space-y-6">
              {pendingApprovals.length > 0 && (
                <div className="space-y-4">
                  <div className="label-sc text-sm text-[#B5533C]">
                    Human Confirmation Needed ({pendingApprovals.length})
                  </div>
                  {pendingApprovals.map((apr) => (
                    <div
                      key={apr.id}
                      className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#B08D57]/55 space-y-4 luxury-enter"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="label-sc text-xs text-[#B08D57]">
                            Host Safeguard · {apr.bookingId}
                          </div>
                          <h3 className="mt-1 font-display text-2xl font-medium text-[#1C1B19]">
                            {apr.title}
                          </h3>
                        </div>
                        {apr.amountEur > 0 && (
                          <div className="font-display text-2xl text-[#B5533C] tabular-nums shrink-0">
                            €{apr.amountEur.toFixed(2)}
                          </div>
                        )}
                      </div>
                      <p className="text-[18px] leading-relaxed text-[#1C1B19]/75">
                        {apr.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={demo.isDeciding}
                          onClick={() => void demo.decideApproval(apr.id, 'approve', 'Ops Lead')}
                          className="px-5 py-3 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 disabled:opacity-45 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Check className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                          <span>
                            {apr.actionType === 'refund_duplicate_payment'
                              ? `Approve €${apr.amountEur.toFixed(2)} Refund`
                              : apr.actionType === 'human_escalation'
                                ? 'Confirm Personal Call'
                                : 'Approve & Send'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={demo.isDeciding}
                          onClick={() => void demo.decideApproval(apr.id, 'reject', 'Ops Lead')}
                          className="px-4 py-3 rounded-[14px] border border-[#1C1B19]/12 bg-transparent hover:bg-[#EFEAE2] text-sm text-[#1C1B19]/75 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" strokeWidth={1.5} />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Guest Conversation Card */}
              <div className="rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 overflow-hidden flex flex-col">
                <div className="px-6 py-5 border-b border-[#1C1B19]/8 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="label-sc text-xs text-[#B08D57]">Guest Conversation</div>
                    <h2 className="mt-1 font-display text-2xl font-medium text-[#1C1B19]">
                      {activeConv.guestName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {snapshot.conversations.map((conv) => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => {
                          demo.setActiveConversationId(conv.id);
                          const convTrace = snapshot.traces.find(
                            (t) => t.conversationId === conv.id
                          );
                          if (convTrace) demo.setActiveTraceId(convTrace.id);
                        }}
                        className={`px-3 py-1.5 rounded-[12px] text-sm transition-colors cursor-pointer ${
                          conv.id === activeConv.id
                            ? 'bg-[#1C1B19] text-[#F7F4EF]'
                            : 'bg-[#EFEAE2] text-[#1C1B19]/70 hover:text-[#1C1B19]'
                        }`}
                      >
                        {conv.guestName.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Messages */}
                <div className="p-6 space-y-4 h-[460px] overflow-y-auto bg-[#F7F4EF]">
                  {activeConv.messages.map((msg) => {
                    const isGuest = msg.sender === 'guest';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isGuest ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[90%] rounded-[18px] px-5 py-3.5 text-[18px] leading-relaxed border ${
                            isGuest
                              ? 'bg-[#EFEAE2] border-[#1C1B19]/8 text-[#1C1B19]'
                              : 'bg-[#FBF9F5] border-[#B08D57]/25 text-[#1C1B19]'
                          }`}
                        >
                          <div className="label-sc text-xs text-[#1C1B19]/50 mb-1.5">
                            {msg.senderName}
                          </div>
                          {msg.mediaUrl && (
                            <img
                              src={msg.mediaUrl}
                              alt="Stay photo"
                              referrerPolicy="no-referrer"
                              className="mb-3 w-full max-h-44 object-cover rounded-[12px] border border-[#1C1B19]/8"
                            />
                          )}
                          <div className="whitespace-pre-line">{msg.text}</div>
                        </div>
                      </div>
                    );
                  })}

                  {demo.isSending && (
                    <div className="max-w-[80%] rounded-[18px] px-5 py-3.5 border border-[#B08D57]/35 brass-shimmer">
                      <div className="label-sc text-xs text-[#B08D57]">
                        Arbio is listening and checking the stay record...
                      </div>
                    </div>
                  )}
                </div>

                {/* Composer */}
                <form
                  onSubmit={(e) => void handleQuickSend(e)}
                  className="p-4 bg-[#FBF9F5] border-t border-[#1C1B19]/8 flex items-center gap-3"
                >
                  <input
                    type="text"
                    value={quickDraft}
                    onChange={(e) => setQuickDraft(e.target.value)}
                    placeholder={`Write as ${activeConv.guestName.split(' ')[0]}...`}
                    className="flex-1 px-4 py-3 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/10 text-[18px] text-[#1C1B19] placeholder:text-[#1C1B19]/40 focus:outline-none focus:border-[#B08D57]"
                  />
                  <button
                    type="submit"
                    disabled={demo.isSending || !quickDraft.trim()}
                    className="px-5 py-3 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 disabled:opacity-40 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </div>

            {/* RIGHT (7 cols): Calm 8-Verb Hospitality Pipeline (Story View — zero jargon) */}
            <div className="xl:col-span-7 space-y-6">
              <div className="rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 overflow-hidden">
                <div className="px-6 py-6 border-b border-[#1C1B19]/8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="label-sc text-sm text-[#B08D57]">
                      How Arbio Cared for This Message
                    </div>
                    <h2 className="mt-1 font-display text-3xl font-normal text-[#1C1B19] leading-snug">
                      {activeTrace
                        ? `“${activeTrace.inputMessage}”`
                        : 'Waiting for the next guest note'}
                    </h2>
                  </div>
                  {activeTrace && (
                    <div className="text-right shrink-0">
                      <div className="label-sc text-xs text-[#1C1B19]/50">First Reply</div>
                      <div className="font-display text-2xl text-[#B08D57] tabular-nums">
                        {(activeTrace.firstReplyMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                  )}
                </div>

                {/* 8 Plain-Verb Steps illuminating in calm sequence */}
                {!activeTrace ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-[18px] text-[#1C1B19]/70 max-w-lg mx-auto">
                      Choose any guest moment above or send a note from the Guest Phone to watch all eight hospitality steps light up in order.
                    </p>
                  </div>
                ) : (
                  <div className="p-6 space-y-3">
                    {activeTrace.stages.map((st, idx) => {
                      const verbMeta = PLAIN_STAGE_VERBS[st.stage];
                      const tone =
                        st.status === 'warning'
                          ? 'ochre'
                          : st.status === 'failed'
                            ? 'terracotta'
                            : 'brass';
                      const statusColor =
                        st.status === 'warning'
                          ? '#C99A4B'
                          : st.status === 'failed'
                            ? '#B5533C'
                            : '#7A9A82';
                      return (
                        <div
                          key={st.stage}
                          className={`p-4 sm:p-5 rounded-[16px] border transition-all duration-500 luxury-enter flex items-start gap-4 ${
                            demo.isSending
                              ? 'brass-shimmer border-[#B08D57]/30'
                              : st.status === 'warning'
                                ? 'bg-[#F7F4EF] border-[#C99A4B]/40'
                                : 'bg-[#F7F4EF]/70 border-[#1C1B19]/8'
                          }`}
                          style={{ animationDelay: `${idx * 55}ms` }}
                        >
                          <div className="w-11 h-11 rounded-full bg-[#FBF9F5] border border-[#1C1B19]/10 flex items-center justify-center shrink-0">
                            <StageLineIcon stage={st.stage} tone={tone} className="w-5 h-5" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-3">
                                <span className="font-display text-xl font-medium text-[#1C1B19]">
                                  {verbMeta.verb}
                                </span>
                                <span className="label-sc text-xs text-[#1C1B19]/45">
                                  Step {idx + 1}
                                </span>
                              </div>
                              <span
                                className="label-sc text-xs"
                                style={{ color: statusColor }}
                              >
                                {st.status === 'warning'
                                  ? 'Paused for host review'
                                  : st.status === 'failed'
                                    ? 'Needs care'
                                    : 'Complete'}
                              </span>
                            </div>
                            <p className="mt-1 text-[18px] leading-relaxed text-[#1C1B19]/78">
                              {st.summary}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Subtle prompt to turn the watch over */}
                <div className="px-6 py-4 bg-[#EFEAE2]/70 border-t border-[#1C1B19]/8 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm text-[#1C1B19]/65">
                    Want to inspect the RDF triples, SHACL checks, and SPARQL evidence behind these eight steps?
                  </span>
                  <button
                    type="button"
                    onClick={() => setMode('engineer')}
                    className="label-sc text-sm text-[#B08D57] hover:text-[#1C1B19] transition-colors cursor-pointer"
                  >
                    Turn to Sapphire Caseback →
                  </button>
                </div>
              </div>

              {/* Quiet Memory Ledger (What Arbio Remembered) */}
              <section className="rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="label-sc text-sm text-[#B08D57]">Remembered for Next Time</div>
                    <h3 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
                      House Memory
                    </h3>
                  </div>
                  <span className="text-sm text-[#1C1B19]/55 tabular-nums">
                    {snapshot.memory.length} lessons kept
                  </span>
                </div>

                <div className="divide-y divide-[#1C1B19]/8">
                  {snapshot.memory.slice(0, 4).map((m) => (
                    <div key={m.id} className="py-4 first:pt-1 last:pb-0 space-y-1">
                      <div className="font-display text-lg font-medium text-[#1C1B19]">
                        {m.title}
                      </div>
                      <p className="text-[18px] leading-relaxed text-[#1C1B19]/72">{m.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        /* ================================================================= */
        /* ENGINEER VIEW — THE SAPPHIRE CASEBACK ("Night" Theme #121212)     */
        /* ================================================================= */
        <div className="rounded-[20px] bg-[#121212] text-[#F7F4EF] border border-[#B08D57]/25 p-6 sm:p-8 space-y-8 luxury-enter">
          {/* Caseback Top Movement Header */}
          <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#F7F4EF]/10">
            <div className="space-y-2">
              <div className="label-sc text-sm text-[#B08D57]">
                Sapphire Caseback · Live Movement Telemetry
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F7F4EF]">
                Exact Same Stay Object — Ontology &amp; Rules View
              </h2>
              <p className="font-mono text-xs text-[#F7F4EF]/60">
                SSE_STREAM={demo.streamConnected ? 'LIVE' : 'RECONNECTING'} · TWILIO_WHATSAPP=
                {snapshot.twilioStatus.configured ? 'CONNECTED' : 'SIMULATOR_FALLBACK'} · MODEL=
                {snapshot.twilioStatus.geminiConfigured ? 'GEMINI_4_LOW' : 'STRUCTURED_EXTRACTOR'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs tabular-nums">
              <div className="px-4 py-3 rounded-[14px] bg-night-surface border border-ivory/10">
                <div className="text-ivory/50">FIRST_REPLY</div>
                <div className="mt-1 text-lg text-brass">
                  {kpis.avgFirstReplyMs > 0 ? `${kpis.avgFirstReplyMs}ms` : '—'}
                </div>
              </div>
              <div className="px-4 py-3 rounded-[14px] bg-night-surface border border-ivory/10">
                <div className="text-ivory/50">FCR_RATE</div>
                <div className="mt-1 text-lg text-sage">
                  {kpis.firstContactResolutionPct}%
                </div>
              </div>
              <div className="px-4 py-3 rounded-[14px] bg-night-surface border border-ivory/10">
                <div className="text-ivory/50">TRACES_RUN</div>
                <div className="mt-1 text-lg text-ivory">{kpis.totalTracesRun}</div>
              </div>
              <div className="px-4 py-3 rounded-[14px] bg-night-surface border border-ivory/10">
                <div className="text-ivory/50">NET_STAY_EUR</div>
                <div className="mt-1 text-lg text-brass">
                  €{kpis.netStayValueEur.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* 1-Tap Trigger Strip in Night Palette */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#B08D57] mr-1">INJECT_EVENT:</span>
            {QUICK_STAGE_TRIGGERS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={demo.isSending}
                onClick={() =>
                  void demo.sendSimulatorMessage({
                    guestId: item.guestId,
                    text: item.text,
                    mediaUrl: item.mediaUrl,
                  })
                }
                className="px-3 py-1.5 rounded-[10px] bg-night-surface border border-ivory/12 hover:border-brass text-xs font-mono text-ivory/85 transition-colors cursor-pointer disabled:opacity-45"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT (5 cols): Night Conversation + Policy Gates */}
            <div className="xl:col-span-5 space-y-5">
              {pendingApprovals.length > 0 && (
                <div className="space-y-3">
                  <div className="font-mono text-xs text-[#B5533C]">
                    POLICY_GATES_OPEN ({pendingApprovals.length})
                  </div>
                  {pendingApprovals.map((apr) => (
                    <div
                      key={apr.id}
                      className="p-4 rounded-[16px] bg-night-surface border border-brass/50 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs text-[#B08D57]">
                            {apr.policyId} · {apr.bookingId}
                          </div>
                          <div className="mt-0.5 text-base font-medium text-[#F7F4EF]">
                            {apr.title}
                          </div>
                        </div>
                        {apr.amountEur > 0 && (
                          <span className="font-mono text-base text-[#B5533C] tabular-nums">
                            €{apr.amountEur.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#F7F4EF]/75 leading-relaxed">
                        {apr.description}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={demo.isDeciding}
                          onClick={() => void demo.decideApproval(apr.id, 'approve', 'Ops Lead')}
                          className="px-4 py-2 rounded-[12px] bg-brass hover:bg-brass-light text-night text-xs font-mono font-semibold cursor-pointer"
                        >
                          APPROVE_ACTION
                        </button>
                        <button
                          type="button"
                          disabled={demo.isDeciding}
                          onClick={() => void demo.decideApproval(apr.id, 'reject', 'Ops Lead')}
                          className="px-3 py-2 rounded-[12px] border border-[#F7F4EF]/15 text-xs font-mono text-[#F7F4EF]/75 hover:text-[#F7F4EF] cursor-pointer"
                        >
                          DECLINE
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Night Thread Panel */}
              <div className="rounded-[18px] bg-night-surface border border-ivory/10 overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F7F4EF]/10 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-[#B08D57]">
                      {activeConv.bookingId} · {activeConv.guestPhone}
                    </div>
                    <div className="text-base font-medium text-[#F7F4EF]">
                      {activeConv.guestName} · {activeConv.propertyId.toUpperCase()}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs ${
                      activeConv.upsellsPaused ? 'text-[#B5533C]' : 'text-[#7A9A82]'
                    }`}
                  >
                    {activeConv.upsellsPaused ? 'UPSELLS_PAUSED' : 'DELIGHT_READY'}
                  </span>
                </div>

                <div className="px-4 py-2.5 border-b border-[#F7F4EF]/10 flex items-center gap-2 overflow-x-auto">
                  {snapshot.conversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        demo.setActiveConversationId(conv.id);
                        const convTrace = snapshot.traces.find(
                          (t) => t.conversationId === conv.id
                        );
                        if (convTrace) demo.setActiveTraceId(convTrace.id);
                      }}
                      className={`px-3 py-1 rounded-[10px] font-mono text-xs whitespace-nowrap cursor-pointer ${
                        conv.id === activeConv.id
                          ? 'bg-[#B08D57] text-[#121212] font-semibold'
                          : 'bg-[#121212] text-[#F7F4EF]/65 border border-[#F7F4EF]/10'
                      }`}
                    >
                      {conv.guestName.split(' ')[0]} · {conv.propertyId.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div className="p-4 space-y-3 h-[420px] overflow-y-auto bg-night">
                  {activeConv.messages.map((msg) => {
                    const isGuest = msg.sender === 'guest';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isGuest ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[90%] rounded-[14px] px-4 py-2.5 text-sm leading-relaxed border ${
                            isGuest
                              ? 'bg-night-surface border-brass/35 text-ivory'
                              : 'bg-night-surface border-ivory/12 text-ivory/90'
                          }`}
                        >
                          <div className="font-mono text-[11px] text-[#B08D57] mb-1">
                            {msg.senderName} · {msg.channel.toUpperCase()}
                          </div>
                          {msg.mediaUrl && (
                            <img
                              src={msg.mediaUrl}
                              alt="Stay evidence"
                              referrerPolicy="no-referrer"
                              className="mb-2 w-full max-h-36 object-cover rounded-[10px] border border-[#F7F4EF]/10"
                            />
                          )}
                          <div className="whitespace-pre-line">{msg.text}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => void handleQuickSend(e)}
                  className="p-3 bg-night-surface border-t border-ivory/10 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={quickDraft}
                    onChange={(e) => setQuickDraft(e.target.value)}
                    placeholder={`Simulate message from ${activeConv.guestName.split(' ')[0]}...`}
                    className="flex-1 px-3.5 py-2 rounded-[12px] bg-night border border-ivory/15 font-mono text-xs text-ivory placeholder:text-ivory/35 focus:outline-none focus:border-brass"
                  />
                  <button
                    type="submit"
                    disabled={demo.isSending || !quickDraft.trim()}
                    className="px-4 py-2 rounded-[12px] bg-brass hover:bg-brass-light disabled:opacity-40 text-night font-mono text-xs font-semibold cursor-pointer"
                  >
                    SEND
                  </button>
                </form>
              </div>
            </div>

            {/* RIGHT (7 cols): Night 8-Stage Pipeline + Brass RDF Graph + SHACL + SPARQL + JSON */}
            <div className="xl:col-span-7 space-y-5">
              {!activeTrace ? (
                <div className="p-10 rounded-[18px] bg-night-surface border border-ivory/10 text-center font-mono text-sm text-ivory/60">
                  Awaiting live guest message trace. Select an INJECT_EVENT above to execute the 8-stage pipeline.
                </div>
              ) : (
                <div className="rounded-[18px] bg-night-surface border border-ivory/10 overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#F7F4EF]/10 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs text-[#B08D57]">
                        {activeTrace.useCase} · LANE={activeTrace.lane.toUpperCase()} · LANG=
                        {activeTrace.language.toUpperCase()} ·{' '}
                        {activeTrace.extractorSource === 'gemini_live'
                          ? 'GEMINI_4_LOW'
                          : 'STRUCTURED_FALLBACK'}
                      </div>
                      <div className="mt-1 font-display text-lg text-[#F7F4EF]">
                        “{activeTrace.inputMessage}”
                      </div>
                    </div>
                    <div className="font-mono text-xs text-right tabular-nums">
                      <div className="text-[#7A9A82]">FIRST_REPLY {activeTrace.firstReplyMs}ms</div>
                      <div className="text-[#F7F4EF]/55">TOTAL {activeTrace.totalDurationMs}ms</div>
                    </div>
                  </div>

                  {snapshot.traces.length > 1 && (
                    <div className="px-5 py-2.5 border-b border-[#F7F4EF]/10 flex items-center gap-2 overflow-x-auto font-mono text-xs">
                      <span className="text-[#F7F4EF]/45 shrink-0">TRACES:</span>
                      {snapshot.traces.slice(0, 6).map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => {
                            demo.setActiveTraceId(tr.id);
                            demo.setActiveConversationId(tr.conversationId);
                          }}
                          className={`px-2.5 py-1 rounded-[8px] whitespace-nowrap cursor-pointer ${
                            tr.id === activeTrace.id
                              ? 'bg-[#B08D57] text-[#121212] font-semibold'
                              : 'bg-[#121212] text-[#F7F4EF]/65 border border-[#F7F4EF]/10'
                          }`}
                        >
                          {tr.useCase} ({tr.language.toUpperCase()})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="divide-y divide-[#F7F4EF]/8">
                    {activeTrace.stages.map((st) => {
                      const isOpen = expandedStage === `${activeTrace.id}-${st.stage}`;
                      const verb = PLAIN_STAGE_VERBS[st.stage].verb;
                      const iconTone =
                        st.status === 'warning'
                          ? 'ochre'
                          : st.status === 'failed'
                            ? 'terracotta'
                            : 'brass';

                      return (
                        <div key={st.stage} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStage(isOpen ? null : `${activeTrace.id}-${st.stage}`)
                              }
                              className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                            >
                              <div className="mt-0.5 shrink-0">
                                <StageLineIcon stage={st.stage} tone={iconTone} className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-[#B08D57]">
                                    {verb.toUpperCase()} · {st.label}
                                  </span>
                                  <span className="text-sm text-[#F7F4EF]/85">{st.summary}</span>
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-xs text-[#F7F4EF]/55 tabular-nums">
                                {st.durationMs}ms
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStage(isOpen ? null : `${activeTrace.id}-${st.stage}`)
                                }
                                className="p-1 text-[#F7F4EF]/55 hover:text-[#B08D57] cursor-pointer"
                                aria-label={`Inspect JSON for ${st.label}`}
                              >
                                {isOpen ? (
                                  <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
                                ) : (
                                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Stage 3: Thin Brass RDF Triples Graph */}
                          {st.stage === 'GROUND' && activeTrace.triples.length > 0 && (
                            <div className="pl-7 space-y-2">
                              <div className="font-mono text-[11px] text-[#B08D57]">
                                RDF_TRIPLES_GRAPH ({activeTrace.triples.length} edges)
                              </div>
                              <SapphireBrassKnowledgeGraph triples={activeTrace.triples} />
                            </div>
                          )}

                          {/* Stage 4: SHACL Checks in muted sage / terracotta */}
                          {st.stage === 'VALIDATE' && activeTrace.shaclChecks.length > 0 && (
                            <div className="pl-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {activeTrace.shaclChecks.map((chk) => (
                                <div
                                  key={chk.shapeId}
                                  className={`p-3 rounded-[12px] border font-mono text-xs ${
                                    chk.passed
                                      ? 'bg-[#7A9A82]/10 border-[#7A9A82]/35 text-[#F7F4EF]'
                                      : 'bg-[#B5533C]/12 border-[#B5533C]/45 text-[#F7F4EF]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold">{chk.label}</span>
                                    <span
                                      style={{
                                        color: chk.passed ? '#7A9A82' : '#B5533C',
                                      }}
                                    >
                                      {chk.passed ? 'PASS' : 'GATE'}
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-[#F7F4EF]/70 font-sans">
                                    {chk.detail}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Stage 5: SPARQL Query + Result Table */}
                          {st.stage === 'EVIDENCE' && activeTrace.evidence && (
                            <div className="pl-7 space-y-2.5">
                              <div className="font-mono text-[11px] text-[#B08D57]">
                                SPARQL_EVIDENCE · {activeTrace.evidence.queryName}
                              </div>
                              <pre className="p-3.5 rounded-[12px] bg-night border border-ivory/10 text-ivory/90 text-[11px] font-mono overflow-x-auto leading-relaxed">
                                {activeTrace.evidence.sparqlQuery}
                              </pre>
                              {activeTrace.evidence.rows.length > 0 && (
                                <div className="overflow-x-auto rounded-[12px] border border-ivory/10">
                                  <table className="w-full text-left border-collapse font-mono text-xs">
                                    <thead>
                                      <tr className="bg-night border-b border-ivory/10 text-brass">
                                        {Object.keys(activeTrace.evidence.rows[0]).map((col) => (
                                          <th key={col} className="px-3 py-2 font-medium">
                                            {col}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-ivory/8">
                                      {activeTrace.evidence.rows.map((row, rIdx) => (
                                        <tr key={rIdx} className="bg-night-surface">
                                          {Object.values(row).map((val, cIdx) => (
                                            <td
                                              key={cIdx}
                                              className="px-3 py-2 text-[#F7F4EF]/90 tabular-nums"
                                            >
                                              {String(val)}
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Expandable JetBrains Mono JSON */}
                          {isOpen && (
                            <pre className="ml-7 p-3.5 rounded-[12px] bg-night border border-brass/25 text-[11px] font-mono text-ivory/85 overflow-x-auto">
                              {JSON.stringify(st.data, null, 2)}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Stage 8 Memory Log (Engineer) */}
              <div className="rounded-[18px] bg-night-surface border border-ivory/10 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="text-[#B08D57]">STAGE_8_COGNEE_MEMORY</span>
                  <span className="text-[#F7F4EF]/55 tabular-nums">
                    {snapshot.memory.length} records · {kpis.anticipationMissesLogged} anticipation misses
                  </span>
                </div>
                <div className="divide-y divide-[#F7F4EF]/8 max-h-56 overflow-y-auto">
                  {snapshot.memory.slice(0, 6).map((m) => (
                    <div key={m.id} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#F7F4EF]">{m.title}</span>
                        <span className="font-mono text-[11px] text-[#B08D57]">
                          {m.cogneeSynced ? 'COGNEE_SYNCED' : 'LOCAL_STORE'}
                        </span>
                      </div>
                      <p className="text-[#F7F4EF]/65">{m.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
