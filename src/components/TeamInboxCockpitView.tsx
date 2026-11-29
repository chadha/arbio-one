import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Mail,
  MessageSquare,
  Phone,
  Play,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import type { InboxChannel, MessageLane, ReplyCardDraft } from '../../shared/inboxTypes';
import type { LiveOntologyDemoController } from '../hooks/useLiveOntologyDemo';
import type { SophiaDemoBeat, UnifiedInboxController } from '../hooks/useUnifiedInbox';
import { LiveOntologyTraceView } from './LiveOntologyTraceView';
import { CountUpNumber } from './LuxuryConciergePrimitives';
import { SharedStayTimelineCard } from './SharedStayTimelineCard';

interface TeamInboxCockpitViewProps {
  inbox: UnifiedInboxController;
  liveDemo: LiveOntologyDemoController;
  preferredSubView?: 'live_trace' | 'inbox';
  onSwitchTab: (tab: 'guest' | 'team' | 'owner') => void;
  onOpenGuestPhone: () => void;
  operationsConflictSlot: React.ReactNode;
}

const LANE_TABS: Array<{ id: 'all' | MessageLane; label: string }> = [
  { id: 'all', label: 'All Lanes' },
  { id: 'info', label: 'Info' },
  { id: 'request', label: 'Request' },
  { id: 'problem', label: 'Problem' },
  { id: 'emotion_risk', label: 'Emotion & Risk' },
];

const SOPHIA_BEATS: Array<{
  beat: SophiaDemoBeat;
  stepNum: number;
  title: string;
  impact: string;
}> = [
  {
    beat: 'beat1_early_checkin',
    stepNum: 1,
    title: 'Early Check-in Request',
    impact: '+€25 generated',
  },
  {
    beat: 'beat2_heating_recovery',
    stepNum: 2,
    title: 'Evening Heating Fault (40m Fix)',
    impact: 'Offers paused · -€24 gesture · +€140 protected',
  },
  {
    beat: 'beat3_checkout_rebook',
    stepNum: 3,
    title: 'Checkout & Direct Rebook',
    impact: '+€380 · €57 OTA saved · 9.3/10',
  },
];

function ChannelBadge({ channel }: { channel: InboxChannel }) {
  const Icon =
    channel === 'whatsapp'
      ? MessageSquare
      : channel === 'sms'
        ? Smartphone
        : channel === 'voice'
          ? Phone
          : Mail;
  const label =
    channel === 'whatsapp'
      ? 'WhatsApp'
      : channel === 'sms'
        ? 'SMS'
        : channel === 'voice'
          ? 'Voice'
          : 'Email';
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-[#1C1B19]/65">
      <Icon className="w-3.5 h-3.5 text-[#B08D57]" strokeWidth={1.5} />
      <span>{label}</span>
    </span>
  );
}

function laneLabel(lane: MessageLane): string {
  switch (lane) {
    case 'info':
      return 'Info';
    case 'request':
      return 'Request';
    case 'problem':
      return 'Problem';
    case 'emotion_risk':
      return 'Emotion & Risk';
  }
}

export function TeamInboxCockpitView({
  inbox,
  liveDemo,
  preferredSubView = 'live_trace',
  onSwitchTab,
  onOpenGuestPhone,
  operationsConflictSlot,
}: TeamInboxCockpitViewProps) {
  const [subView, setSubView] = useState<'live_trace' | 'inbox' | 'disputes'>(preferredSubView);
  const [laneFilter, setLaneFilter] = useState<'all' | MessageLane>('all');

  const overview = inbox.overview;
  const selectedStay = inbox.selectedStay;

  const filteredMessages = useMemo(() => {
    if (!overview) return [];
    const items = overview.stays.flatMap((stay) =>
      stay.messages
        .filter((m) => m.sender === 'guest')
        .map((msg) => ({
          msg,
          stay,
          card: stay.replyCards.find((c) => c.messageId === msg.id),
        }))
    );
    const filtered =
      laneFilter === 'all' ? items : items.filter((item) => item.msg.lane === laneFilter);
    return filtered.sort((a, b) => b.msg.timestamp.localeCompare(a.msg.timestamp));
  }, [overview, laneFilter]);

  if (inbox.isLoading || !overview || !selectedStay) {
    return (
      <div className="max-w-7xl mx-auto py-20 text-center text-[18px] text-[#1C1B19]/60">
        Preparing Team Concierge Desk...
      </div>
    );
  }

  const sophiaStay = overview.stays.find((s) => s.stayId === 'stay-sophia-berlin');
  const sophiaBeat = sophiaStay?.demoBeatIndex ?? 0;
  const metrics = overview.portfolioMetrics;

  const renderReplyCard = (
    card: ReplyCardDraft & { guestName?: string; propertyName?: string },
    stayId: string,
    guestName: string,
    propertyName: string
  ) => {
    const isPending = card.status === 'awaiting_approval';
    const isMoneyOffer = Boolean(card.offer && !card.offer.isCost);

    return (
      <div
        key={card.id}
        className={`p-6 rounded-[20px] border bg-[#FBF9F5] space-y-4 ${
          isPending ? 'border-[#B08D57]/45' : 'border-[#1C1B19]/8'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[#1C1B19]/60">
            <button
              type="button"
              onClick={() => inbox.setSelectedStayId(stayId)}
              className="font-display text-lg font-medium text-[#1C1B19] hover:text-[#B08D57] transition-colors cursor-pointer"
            >
              {guestName}
            </button>
            <span>·</span>
            <span>{propertyName}</span>
            <span>·</span>
            <ChannelBadge channel={card.channel} />
            <span>·</span>
            <span className="text-[#1C1B19]/80">{laneLabel(card.lane)}</span>
          </div>

          <span
            className="label-sc text-xs"
            style={{
              color:
                card.rulePhase === 'fix'
                  ? '#B5533C'
                  : card.rulePhase === 'earn'
                    ? '#7A9A82'
                    : '#B08D57',
            }}
          >
            {card.rulePhase === 'fix'
              ? '1 · Fix First'
              : card.rulePhase === 'delight'
                ? '2 · Delight'
                : '3 · Earn'}
          </span>
        </div>

        <div className="p-5 rounded-[16px] bg-[#F7F4EF] border border-[#1C1B19]/8 text-[18px] text-[#1C1B19] leading-relaxed">
          {card.draftText}
        </div>

        <div className="text-base text-[#1C1B19]/75 flex items-start gap-2.5">
          {card.lane === 'emotion_risk' ? (
            <ShieldAlert className="w-4 h-4 text-[#C99A4B] shrink-0 mt-1" strokeWidth={1.5} />
          ) : card.lane === 'problem' ? (
            <Wrench className="w-4 h-4 text-[#B5533C] shrink-0 mt-1" strokeWidth={1.5} />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#7A9A82] shrink-0 mt-1" strokeWidth={1.5} />
          )}
          <div>
            <span className="font-medium text-[#1C1B19]">Why: </span>
            <span>{card.whyLine}</span>
          </div>
        </div>

        {card.offersSuppressedReason && (
          <div className="text-base text-[#B5533C] bg-[#B5533C]/8 border border-[#B5533C]/25 rounded-[14px] px-4 py-3">
            {card.offersSuppressedReason}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#1C1B19]/55">
          {card.groundedFacts.map((fact, idx) => (
            <span key={fact}>
              {idx > 0 ? '· ' : ''}
              {fact}
            </span>
          ))}
        </div>

        <div className="pt-4 border-t border-[#1C1B19]/8 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#1C1B19]/70 tabular-nums">
            {card.offer ? (
              <span>
                <span className="font-medium text-[#1C1B19]">{card.offer.label}</span>
                {' · '}
                <span
                  className="font-semibold"
                  style={{ color: card.offer.isCost ? '#C99A4B' : '#7A9A82' }}
                >
                  {card.offer.isCost ? `-€${card.offer.amountEur}` : `+€${card.offer.amountEur}`}
                </span>
                {card.offer.otaCommissionSavedEur > 0 && (
                  <span className="text-[#7A9A82]">
                    {' '}
                    · €{card.offer.otaCommissionSavedEur} OTA fee saved
                  </span>
                )}
              </span>
            ) : card.handoffToHuman ? (
              <span className="text-[#C99A4B] font-medium">
                Personal host handoff · Paid offers paused
              </span>
            ) : (
              <span>No charge</span>
            )}
          </div>

          {isPending ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={inbox.isMutating}
                onClick={() => void inbox.decideReplyCard(card.id, 'approve')}
                className="px-4 py-2.5 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                <span>{card.handoffToHuman ? 'Take Over & Send' : 'Approve & Send'}</span>
              </button>
              {isMoneyOffer && (
                <button
                  type="button"
                  disabled={inbox.isMutating}
                  onClick={() =>
                    void inbox.decideReplyCard(card.id, 'approve', { autoGuestAccept: true })
                  }
                  className="px-4 py-2.5 rounded-[14px] border border-[#B08D57] bg-[#FBF9F5] hover:bg-[#EFEAE2] text-[#1C1B19] text-sm font-medium cursor-pointer"
                >
                  Approve &amp; Confirm Guest Accept
                </button>
              )}
              <button
                type="button"
                disabled={inbox.isMutating}
                onClick={() => void inbox.decideReplyCard(card.id, 'reject')}
                className="px-3.5 py-2.5 rounded-[14px] border border-[#1C1B19]/12 bg-transparent hover:bg-[#EFEAE2] text-[#1C1B19]/70 text-sm font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
                <span>Decline</span>
              </button>
            </div>
          ) : card.status === 'paused_for_basic_fix' ? (
            <span className="text-sm font-medium text-[#B5533C] inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
              <span>Paused while Basic fix is open</span>
            </span>
          ) : (
            <span className="text-sm font-medium text-[#7A9A82] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              <span>
                {card.status === 'rejected'
                  ? 'Declined'
                  : card.offer?.status === 'guest_accepted'
                    ? 'Sent & accepted by guest'
                    : card.offer?.status === 'guest_declined'
                      ? 'Sent · declined by guest'
                      : `Sent (${card.approvedBy ?? 'Auto'})`}
              </span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 luxury-enter">
      {/* Editorial Team Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#1C1B19]/8">
        <div className="space-y-2 max-w-2xl">
          <div className="label-sc text-sm text-[#B08D57]">
            Arbio Concierge Desk · Fix · Delight · Earn
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-normal tracking-tight text-[#1C1B19] leading-[1.12]">
            {overview.headline}
          </h1>
          <p className="text-[18px] leading-relaxed text-[#1C1B19]/70">
            Calm hospitality on the surface; verifiable rules underneath. Paid extras pause automatically whenever a guest needs care.
          </p>
        </div>

        {/* Clean Segmented Sub-View Switcher */}
        <div className="inline-flex flex-wrap items-center p-1.5 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[16px] text-sm font-medium">
          <button
            type="button"
            onClick={() => setSubView('live_trace')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'live_trace'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Watch Face &amp; Trace
          </button>
          <button
            type="button"
            onClick={() => setSubView('inbox')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'inbox'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Guest Inbox ({inbox.visiblePendingReplyCards.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('disputes')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'disputes'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Disputes &amp; TrustGate
          </button>
        </div>
      </div>

      {subView === 'live_trace' ? (
        <LiveOntologyTraceView demo={liveDemo} onOpenGuestPhone={onOpenGuestPhone} />
      ) : subView === 'disputes' ? (
        <div>{operationsConflictSlot}</div>
      ) : (
        <div className="space-y-8">
          {/* Principle Trio: Fix -> Delight -> Earn */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 space-y-2">
              <div className="label-sc text-sm text-[#B5533C]">1 · Fix First</div>
              <p className="text-[18px] leading-relaxed text-[#1C1B19]/75">
                If anything essential falters—heating, lock, hot water—resolve it immediately while every paid offer pauses.
              </p>
            </div>
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 space-y-2">
              <div className="label-sc text-sm text-[#B08D57]">2 · Delight</div>
              <p className="text-[18px] leading-relaxed text-[#1C1B19]/75">
                Once the home feels right, deliver a thoughtful, grounded note in the guest&apos;s own language.
              </p>
            </div>
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 space-y-2">
              <div className="label-sc text-sm text-[#7A9A82]">3 · Earn</div>
              <p className="text-[18px] leading-relaxed text-[#1C1B19]/75">
                Only when timing fits, offer early check-in, late checkout, or a direct return stay.
              </p>
            </div>
          </div>

          {/* Sophia 3-Minute Demo Story */}
          <section className="p-6 rounded-[20px] bg-[#EFEAE2] border border-[#1C1B19]/8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="label-sc text-sm text-[#B08D57]">
                  Guided Stay Story · Sophia in Berlin Mitte
                </div>
                <p className="mt-1 text-[18px] text-[#1C1B19]/75">
                  Walk through one stay from early check-in, through a 40-minute heating recovery, to direct rebooking.
                </p>
              </div>
              <button
                type="button"
                disabled={inbox.isMutating}
                onClick={() => void inbox.runSophiaBeat('reset')}
                className="px-4 py-2.5 rounded-[14px] border border-[#1C1B19]/10 bg-[#FBF9F5] hover:border-[#B08D57] text-sm font-medium text-[#1C1B19] inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                <span>Reset Sophia</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SOPHIA_BEATS.map((item) => {
                const completed = sophiaBeat >= item.stepNum;
                const isNext = sophiaBeat === item.stepNum - 1;
                return (
                  <button
                    key={item.beat}
                    type="button"
                    disabled={inbox.isMutating}
                    onClick={() => void inbox.runSophiaBeat(item.beat)}
                    className={`p-5 rounded-[16px] border text-left transition-all cursor-pointer ${
                      completed
                        ? 'bg-[#FBF9F5] border-[#7A9A82]/50'
                        : isNext
                          ? 'bg-[#1C1B19] border-[#1C1B19] text-[#F7F4EF]'
                          : 'bg-[#FBF9F5]/80 border-[#1C1B19]/8 hover:border-[#B08D57]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="label-sc text-xs"
                        style={{
                          color: completed ? '#7A9A82' : isNext ? '#B08D57' : 'rgba(28,27,25,0.55)',
                        }}
                      >
                        Beat {item.stepNum}
                      </span>
                      {completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#7A9A82]" strokeWidth={1.5} />
                      ) : (
                        <Play
                          className={`w-4 h-4 ${isNext ? 'text-[#B08D57]' : 'text-[#1C1B19]/45'}`}
                          strokeWidth={1.5}
                        />
                      )}
                    </div>
                    <div
                      className={`mt-2 font-display text-xl font-medium ${
                        isNext ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div
                      className={`mt-1 text-sm tabular-nums ${
                        isNext ? 'text-[#F7F4EF]/75' : 'text-[#1C1B19]/65'
                      }`}
                    >
                      {item.impact}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Portfolio Value Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8">
              <div className="label-sc text-xs text-[#1C1B19]/55">Revenue Generated</div>
              <div className="mt-2 font-display text-4xl font-normal text-[#7A9A82]">
                <CountUpNumber value={metrics.totalRevenueGeneratedEur} prefix="+€" />
              </div>
              <div className="mt-1 text-sm text-[#1C1B19]/55">Extras &amp; direct rebooks</div>
            </div>
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8">
              <div className="label-sc text-xs text-[#1C1B19]/55">Revenue Protected</div>
              <div className="mt-2 font-display text-4xl font-normal text-[#B08D57]">
                <CountUpNumber value={metrics.totalRevenueProtectedEur} prefix="+€" />
              </div>
              <div className="mt-1 text-sm text-[#1C1B19]/55">Avoided refunds</div>
            </div>
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8">
              <div className="label-sc text-xs text-[#1C1B19]/55">Recovery Gestures</div>
              <div className="mt-2 font-display text-4xl font-normal text-[#C99A4B]">
                {metrics.totalRecoveryCostEur > 0 ? `-€${metrics.totalRecoveryCostEur}` : '€0'}
              </div>
              <div className="mt-1 text-sm text-[#1C1B19]/55">Capped local gestures</div>
            </div>
            <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#B08D57]/35">
              <div className="label-sc text-xs text-[#B08D57]">Net Value Created</div>
              <div className="mt-2 font-display text-4xl font-normal text-[#1C1B19]">
                <CountUpNumber value={metrics.totalNetValueCreatedEur} prefix="+€" />
              </div>
              <div className="mt-1 text-sm text-[#7A9A82] tabular-nums">
                Avg Delight {metrics.averageDelightScore.toFixed(1)}/10
              </div>
            </div>
          </div>

          {inbox.error && (
            <div className="px-5 py-4 rounded-[16px] bg-[#B5533C]/10 border border-[#B5533C]/30 text-base text-[#B5533C]">
              {inbox.error}
            </div>
          )}

          {/* Main 2-column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left (5 cols): Active Stays + 4-Lane Feed */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#1C1B19]/8 flex items-center justify-between">
                  <span className="label-sc text-sm text-[#B08D57]">Active Stays</span>
                  <span className="text-sm text-[#1C1B19]/55">{overview.stays.length} stays</span>
                </div>
                <div className="divide-y divide-[#1C1B19]/8">
                  {overview.stays.map((stay) => {
                    const isSelected = stay.stayId === selectedStay.stayId;
                    const pendingCount = stay.replyCards.filter(
                      (c) => c.status === 'awaiting_approval'
                    ).length;
                    return (
                      <button
                        key={stay.stayId}
                        type="button"
                        onClick={() => inbox.setSelectedStayId(stay.stayId)}
                        className={`w-full text-left px-6 py-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-[#EFEAE2]/75' : 'bg-[#FBF9F5] hover:bg-[#F7F4EF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-display text-lg font-medium text-[#1C1B19]">
                            {stay.guestName}
                            <span className="ml-2 font-sans text-sm font-normal text-[#1C1B19]/55">
                              {stay.apartmentCode}
                            </span>
                          </div>
                          <div className="text-base font-medium tabular-nums text-[#7A9A82]">
                            {stay.netStayValue.netValueCreatedEur >= 0
                              ? `+€${stay.netStayValue.netValueCreatedEur}`
                              : `-€${Math.abs(stay.netStayValue.netValueCreatedEur)}`}
                          </div>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-[#1C1B19]/60">
                          <span>
                            {stay.propertyName} · Delight {stay.delightScore.toFixed(1)}/10
                          </span>
                          {stay.openProblem && stay.openProblem.status !== 'resolved' ? (
                            <span className="text-[#B5533C] font-medium">Fix active</span>
                          ) : pendingCount > 0 ? (
                            <span className="text-[#B08D57] font-medium">
                              {pendingCount} awaiting review
                            </span>
                          ) : (
                            <span className="text-[#7A9A82]">Calm</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#1C1B19]/8 space-y-3">
                  <div className="label-sc text-sm text-[#B08D57]">4-Lane Inbound Feed</div>
                  <div className="flex flex-wrap gap-2">
                    {LANE_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLaneFilter(tab.id)}
                        className={`px-3.5 py-1.5 rounded-[12px] text-sm font-medium cursor-pointer transition-colors ${
                          laneFilter === tab.id
                            ? 'bg-[#1C1B19] text-[#F7F4EF]'
                            : 'bg-[#EFEAE2] text-[#1C1B19]/70 hover:text-[#1C1B19]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-[#1C1B19]/8 max-h-96 overflow-y-auto">
                  {filteredMessages.length === 0 ? (
                    <div className="p-6 text-base text-[#1C1B19]/60">
                      No messages in this lane yet.
                    </div>
                  ) : (
                    filteredMessages.map(({ msg, stay, card }) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => inbox.setSelectedStayId(stay.stayId)}
                        className={`w-full text-left px-6 py-4 transition-colors cursor-pointer ${
                          stay.stayId === selectedStay.stayId
                            ? 'bg-[#EFEAE2]/70'
                            : 'bg-[#FBF9F5] hover:bg-[#F7F4EF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-sm text-[#1C1B19]/60">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#1C1B19]">{stay.guestName}</span>
                            <span>·</span>
                            <ChannelBadge channel={msg.channel} />
                          </div>
                          {card?.status === 'awaiting_approval' && (
                            <span className="label-sc text-xs text-[#B08D57]">Review</span>
                          )}
                        </div>
                        <p className="mt-1.5 text-base text-[#1C1B19]/80 line-clamp-2">
                          {msg.text}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Right (7 cols): Drafted Reply Cards */}
            <div className="lg:col-span-7 space-y-5">
              {selectedStay.openProblem && selectedStay.openProblem.status !== 'resolved' && (
                <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#B5533C]/40 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 text-[#B5533C]">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-1" strokeWidth={1.5} />
                    <div>
                      <div className="font-display text-xl font-medium text-[#1C1B19]">
                        Open Basic Care Moment · {selectedStay.guestName}
                      </div>
                      <p className="mt-1 text-base text-[#1C1B19]/75">
                        {selectedStay.openProblem.title} — Paid offers remain paused until resolved.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={inbox.isMutating}
                    onClick={() =>
                      void inbox.resolveProblem(selectedStay.stayId, {
                        resolutionMinutes: 40,
                        recoveryCostEur: 24,
                        protectedEur: 140,
                      })
                    }
                    className="px-5 py-3 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 text-[#F7F4EF] text-sm font-medium cursor-pointer shrink-0"
                  >
                    Mark Fixed (40m) &amp; Draft €24 Gesture
                  </button>
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-sc text-sm text-[#B08D57]">
                    One Calm Voice · Awaiting Approval ({inbox.visiblePendingReplyCards.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('guest')}
                    className="text-sm font-medium text-[#1C1B19] hover:text-[#B08D57] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Send guest note</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>

                {inbox.suppressedRevenueCards.length > 0 && (
                  <div className="px-5 py-4 rounded-[16px] bg-[#B5533C]/8 border border-[#B5533C]/30 text-base text-[#B5533C] flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <div>
                      <span className="font-semibold">
                        {inbox.suppressedRevenueCards.length} revenue offer
                        {inbox.suppressedRevenueCards.length > 1 ? 's' : ''} quietly held back by
                        Fix → Delight → Earn:
                      </span>{' '}
                      <span>{inbox.suppressedRevenueCards[0].reason}</span>
                    </div>
                  </div>
                )}

                {inbox.visiblePendingReplyCards.length === 0 ? (
                  <div className="p-6 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 text-[18px] text-[#1C1B19]/65">
                    Every eligible reply has been reviewed. Trigger a Sophia beat above or write from the Guest view to test a new draft.
                  </div>
                ) : (
                  inbox.visiblePendingReplyCards.map((card) =>
                    renderReplyCard(card, card.stayId, card.guestName, card.propertyName)
                  )
                )}
              </div>

              {selectedStay.replyCards.some((c) => c.status !== 'awaiting_approval') && (
                <div className="space-y-4 pt-2">
                  <div className="label-sc text-sm text-[#1C1B19]/55">
                    Recent Sent Replies · {selectedStay.guestName}
                  </div>
                  {selectedStay.replyCards
                    .filter((c) => c.status !== 'awaiting_approval')
                    .slice(-2)
                    .reverse()
                    .map((card) =>
                      renderReplyCard(
                        card,
                        selectedStay.stayId,
                        selectedStay.guestName,
                        selectedStay.propertyName
                      )
                    )}
                </div>
              )}
            </div>
          </div>

          <SharedStayTimelineCard
            stay={selectedStay}
            perspective="team"
            onSwitchToTab={onSwitchTab}
          />

          {/* House Learning Ledger */}
          <section className="bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden">
            <div className="px-6 py-5 border-b border-[#1C1B19]/8 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="label-sc text-xs text-[#B08D57]">Closed Learning Loop</div>
                <h2 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
                  House Memory &amp; Prevented Recurrence
                </h2>
              </div>
              <span className="text-sm text-[#1C1B19]/55 tabular-nums">
                {overview.learningLoop.length} recorded lessons ·{' '}
                {metrics.recurringIssuesPreventedCount} issues prevented
              </span>
            </div>

            <div className="divide-y divide-[#1C1B19]/8">
              {overview.learningLoop.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="px-6 py-4 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1 max-w-3xl">
                    <div className="font-display text-lg font-medium text-[#1C1B19]">
                      {item.title}
                      <span className="ml-2 font-sans text-sm font-normal text-[#1C1B19]/55">
                        · {item.propertyName}
                      </span>
                    </div>
                    <p className="text-[18px] text-[#1C1B19]/72 leading-relaxed">{item.insight}</p>
                  </div>
                  <div className="text-base font-medium text-[#7A9A82] tabular-nums shrink-0">
                    {item.impactLabel}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
