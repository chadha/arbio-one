import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  MessageSquare,
  Phone,
  Send,
  Smartphone,
  Thermometer,
  Wifi,
} from 'lucide-react';
import type { InboxChannel } from '../../shared/inboxTypes';
import type { LiveOntologyDemoController } from '../hooks/useLiveOntologyDemo';
import type { UnifiedInboxController } from '../hooks/useUnifiedInbox';
import { GuestJourneyView } from './GuestJourneyView';
import { GuestPhoneSimulatorView } from './GuestPhoneSimulatorView';
import { BrassJourneyLine, GuestMoodMonogram } from './LuxuryConciergePrimitives';
import { SharedStayTimelineCard } from './SharedStayTimelineCard';
import { ViewModeSwitch } from './ViewModeContext';

const ARRIVAL_PHOTO = '/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg';

const GUEST_QUICK_PROMPTS: Array<{
  laneLabel: string;
  channel: InboxChannel;
  text: string;
}> = [
  {
    laneLabel: 'Info',
    channel: 'whatsapp',
    text: "What's the Wi-Fi password and where can we park?",
  },
  {
    laneLabel: 'Request',
    channel: 'whatsapp',
    text: 'Can we arrive early around 11:00?',
  },
  {
    laneLabel: 'Request · DE',
    channel: 'sms',
    text: 'Können wir morgen später um 13:00 Uhr auschecken?',
  },
  {
    laneLabel: 'Problem',
    channel: 'whatsapp',
    text: "The heating isn't working and the apartment is getting cold.",
  },
  {
    laneLabel: 'Urgent Care',
    channel: 'email',
    text: 'This is completely unacceptable — I am angry and want a refund right now.',
  },
];

interface GuestExperienceUnifiedViewProps {
  inbox: UnifiedInboxController;
  liveDemo: LiveOntologyDemoController;
  preferredSubView?: 'phone' | 'concierge';
  onSwitchTab: (tab: 'guest' | 'team' | 'owner') => void;
  onOpenLiveTrace: () => void;
  disputeFallbackSlot: React.ReactNode;
}

export function GuestExperienceUnifiedView({
  inbox,
  liveDemo,
  preferredSubView = 'phone',
  onSwitchTab,
  onOpenLiveTrace,
  disputeFallbackSlot,
}: GuestExperienceUnifiedViewProps) {
  const [subView, setSubView] = useState<'phone' | 'concierge' | 'journey' | 'trustgate'>(
    preferredSubView
  );
  const [channel, setChannel] = useState<InboxChannel>('whatsapp');
  const [draft, setDraft] = useState<string>('');
  const [copiedWifi, setCopiedWifi] = useState<boolean>(false);

  const stay = inbox.selectedStay;
  const stays = inbox.overview?.stays ?? [];

  if (inbox.isLoading || !stay) {
    return (
      <div className="max-w-6xl mx-auto py-20 text-center text-[18px] text-[#1C1B19]/60">
        Preparing your stay welcome...
      </div>
    );
  }

  const actionableOffers = stay.replyCards.filter(
    (card) =>
      card.status === 'sent' &&
      card.offer &&
      card.offer.status === 'approved_sent_to_guest' &&
      !card.offer.isCost &&
      inbox.canRenderOfferCard(stay, card)
  );

  const pendingOpsReplyCount = inbox.visiblePendingReplyCards.filter(
    (c) => c.stayId === stay.stayId
  ).length;

  const hasOpenProblem = Boolean(stay.openProblem && stay.openProblem.status !== 'resolved');

  const handleSend = async (textToSend?: string, overrideChannel?: InboxChannel) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean) return;
    const ok = await inbox.sendGuestMessage({
      stayId: stay.stayId,
      channel: overrideChannel ?? channel,
      text: clean,
    });
    if (ok && !textToSend) {
      setDraft('');
    }
  };

  const handleCopyWifi = async () => {
    try {
      await navigator.clipboard.writeText(stay.wifiPassword);
      setCopiedWifi(true);
      setTimeout(() => setCopiedWifi(false), 1800);
    } catch {
      setCopiedWifi(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 luxury-enter">
      {/* Editorial Guest Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#1C1B19]/8">
        <div className="space-y-2 max-w-2xl">
          <div className="label-sc text-sm text-[#B08D57]">
            Arbio Guest Residence · Welcome Home
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-normal tracking-tight text-[#1C1B19] leading-[1.12]">
            One calm host from arrival to farewell.
          </h1>
          <p className="text-[18px] leading-relaxed text-[#1C1B19]/70">
            Answers arrive in seconds, comfort is restored before anything else, and thoughtful extras appear only when your stay is effortless.
          </p>
        </div>

        {/* Clean Segmented Switcher + Shared Story · Product · Engineer Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <ViewModeSwitch compact />
          <div className="inline-flex flex-wrap items-center p-1.5 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[16px] text-sm font-medium">
          <button
            type="button"
            onClick={() => setSubView('phone')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'phone'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Guest Concierge
          </button>
          <button
            type="button"
            onClick={() => setSubView('concierge')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'concierge'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Apartment Guide
          </button>
          <button
            type="button"
            onClick={() => setSubView('journey')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'journey'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Stay Journey
          </button>
          <button
            type="button"
            onClick={() => setSubView('trustgate')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'trustgate'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Key &amp; TrustGate
          </button>
          </div>
        </div>
      </div>

      {subView === 'phone' ? (
        <GuestPhoneSimulatorView demo={liveDemo} onOpenLiveTrace={onOpenLiveTrace} />
      ) : subView === 'journey' ? (
        <GuestJourneyView onOpenOperationsCockpit={() => onSwitchTab('team')} />
      ) : subView === 'trustgate' ? (
        <div>{disputeFallbackSlot}</div>
      ) : (
        <div className="space-y-8">
          {/* Shared Stay Selector */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[20px] px-6 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="label-sc text-xs text-[#1C1B19]/55 mr-1">Active Stay</span>
              {stays.map((item) => {
                const selected = item.stayId === stay.stayId;
                return (
                  <button
                    key={item.stayId}
                    type="button"
                    onClick={() => inbox.setSelectedStayId(item.stayId)}
                    className={`px-4 py-2 rounded-[12px] text-sm font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1C1B19] text-[#F7F4EF]'
                        : 'bg-[#FBF9F5] border border-[#1C1B19]/8 text-[#1C1B19]/75 hover:border-[#B08D57]'
                    }`}
                  >
                    {item.guestName} · {item.apartmentCode}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onSwitchTab('team')}
              className="text-sm font-medium text-[#1C1B19] hover:text-[#B08D57] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Inspect in Team Desk</span>
              <ArrowRight className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
            </button>
          </div>

          {inbox.error && (
            <div className="px-5 py-4 rounded-[16px] bg-[#B5533C]/10 border border-[#B5533C]/30 text-base text-[#B5533C]">
              {inbox.error}
            </div>
          )}

          {/* Main 2-column Guest Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Warm Photographic Residence Card */}
            <div className="lg:col-span-5 bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden flex flex-col">
              <div className="relative h-56 w-full">
                <img
                  src={ARRIVAL_PHOTO}
                  alt={stay.propertyName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(28,27,25,0.12) 0%, rgba(28,27,25,0.82) 100%)',
                  }}
                />
                <div className="absolute bottom-5 left-6 right-6 text-[#F7F4EF] space-y-2">
                  <div className="label-sc text-xs text-[#B08D57]">
                    {stay.city} · {stay.bookingCode}
                  </div>
                  <div className="font-display text-2xl font-normal leading-tight">
                    {stay.propertyName}
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-6 flex-1">
                <GuestMoodMonogram
                  guestName={stay.guestName}
                  mood={hasOpenProblem ? 'ochre' : 'sage'}
                  size={56}
                />

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-[16px] bg-[#F7F4EF] border border-[#1C1B19]/8">
                    <div className="label-sc text-xs text-[#1C1B19]/50">Check-in</div>
                    <div className="mt-1 font-display text-xl text-[#1C1B19]">
                      {stay.checkInWindow}
                    </div>
                    <div className="mt-0.5 text-sm text-[#7A9A82]">
                      Ready by {stay.cleanedByTime}
                    </div>
                  </div>
                  <div className="p-4 rounded-[16px] bg-[#F7F4EF] border border-[#1C1B19]/8">
                    <div className="label-sc text-xs text-[#1C1B19]/50">Check-out</div>
                    <div className="mt-1 font-display text-xl text-[#1C1B19]">
                      {stay.checkOutWindow}
                    </div>
                    <div className="mt-0.5 text-sm text-[#1C1B19]/60">{stay.partyLabel}</div>
                  </div>
                </div>

                {/* Essential Home Comforts */}
                <div className="divide-y divide-[#1C1B19]/8 text-base">
                  <div className="flex items-center justify-between py-3">
                    <span className="inline-flex items-center gap-2.5 text-[#1C1B19]/70">
                      <KeyRound className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                      <span>Door Access</span>
                    </span>
                    <span className="font-medium text-[#7A9A82]">
                      {stay.smartLockReady ? 'Ready' : 'Preparing'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-3">
                    <span className="inline-flex items-center gap-2.5 text-[#1C1B19]/70">
                      <Thermometer className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                      <span>Apartment Warmth</span>
                    </span>
                    <span
                      className="font-medium tabular-nums"
                      style={{ color: hasOpenProblem ? '#B5533C' : '#1C1B19' }}
                    >
                      {stay.heatingTempC.toFixed(1)}°C
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-3">
                    <span className="inline-flex items-center gap-2.5 text-[#1C1B19]/70">
                      <Wifi className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                      <span>{stay.wifiNetwork}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyWifi}
                      className="inline-flex items-center gap-1.5 font-medium text-[#1C1B19] hover:text-[#B08D57] cursor-pointer"
                    >
                      <span>{stay.wifiPassword}</span>
                      {copiedWifi ? (
                        <Check className="w-4 h-4 text-[#7A9A82]" strokeWidth={1.5} />
                      ) : (
                        <Copy className="w-4 h-4 text-[#1C1B19]/45" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-base text-[#1C1B19]/65 leading-relaxed">
                  <span className="font-medium text-[#1C1B19]">Parking: </span>
                  {stay.parkingNote}
                </div>

                {hasOpenProblem ? (
                  <div className="p-4 rounded-[16px] bg-[#B5533C]/8 border border-[#B5533C]/30 text-base text-[#B5533C] flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <div>
                      <div className="font-medium text-[#1C1B19]">Priority Care Active</div>
                      <p className="mt-0.5 text-sm text-[#1C1B19]/75">
                        {stay.openProblem!.title}. Paid extras remain paused until you feel comfortable.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-[16px] bg-[#7A9A82]/10 border border-[#7A9A82]/30 text-base text-[#1C1B19] flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-[#7A9A82] shrink-0 mt-0.5" strokeWidth={1.5} />
                    <div>
                      <div className="font-medium">Everything Ready</div>
                      <p className="mt-0.5 text-sm text-[#1C1B19]/70">
                        Ask a question, arrange early arrival, or let us know if anything feels off.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Multi-Channel Concierge Conversation */}
            <div className="lg:col-span-7 bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] flex flex-col overflow-hidden">
              <div className="px-6 py-5 border-b border-[#1C1B19]/8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="label-sc text-xs text-[#B08D57]">Direct Host Line</div>
                    <h2 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
                      Message Arbio · {stay.guestName}
                    </h2>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[14px] text-sm">
                    {(
                      [
                        { id: 'whatsapp', label: 'WhatsApp', Icon: MessageSquare },
                        { id: 'sms', label: 'SMS', Icon: Smartphone },
                        { id: 'voice', label: 'Voice', Icon: Phone },
                        { id: 'email', label: 'Email', Icon: Mail },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setChannel(id)}
                        className={`px-3 py-1.5 rounded-[10px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          channel === id
                            ? 'bg-[#FBF9F5] text-[#1C1B19] font-medium'
                            : 'text-[#1C1B19]/60 hover:text-[#1C1B19]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-[#B08D57]" strokeWidth={1.5} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <BrassJourneyLine
                  activeStation="Staying"
                  proactiveMessageCount={Math.max(2, Math.min(5, stay.messages.length))}
                  problemState={hasOpenProblem ? 'open' : 'resolved'}
                  problemLabel={stay.openProblem?.title}
                />
              </div>

              {/* Conversation Thread */}
              <div className="p-6 flex-1 space-y-4 max-h-[380px] overflow-y-auto bg-[#F7F4EF]">
                {stay.messages.map((m) => {
                  const isGuest = m.sender === 'guest';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isGuest ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-[18px] px-5 py-3.5 text-[18px] leading-relaxed border ${
                          isGuest
                            ? 'bg-[#EFEAE2] text-[#1C1B19] border-[#1C1B19]/8'
                            : 'bg-[#FBF9F5] text-[#1C1B19] border-[#B08D57]/25'
                        }`}
                      >
                        <div className="label-sc text-xs text-[#1C1B19]/50 mb-1">
                          {m.senderName} · {m.channel}
                        </div>
                        <div>{m.text}</div>
                      </div>
                    </div>
                  );
                })}

                {actionableOffers.map((card) => (
                  <div
                    key={card.id}
                    className="p-5 rounded-[18px] bg-[#FBF9F5] border border-[#B08D57]/45 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="label-sc text-sm text-[#B08D57]">
                        Optional Hospitality Extra · {card.offer!.label}
                      </span>
                      <span className="font-display text-2xl text-[#1C1B19] tabular-nums">
                        €{card.offer!.amountEur}
                      </span>
                    </div>
                    <p className="text-[18px] text-[#1C1B19]/75">{card.draftText}</p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={inbox.isMutating}
                        onClick={() =>
                          void inbox.recordOfferOutcome(stay.stayId, card.offer!.id, 'accepted')
                        }
                        className="px-5 py-2.5 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 text-[#F7F4EF] text-sm font-medium cursor-pointer"
                      >
                        Accept · €{card.offer!.amountEur}
                      </button>
                      <button
                        type="button"
                        disabled={inbox.isMutating}
                        onClick={() =>
                          void inbox.recordOfferOutcome(stay.stayId, card.offer!.id, 'declined')
                        }
                        className="px-4 py-2.5 rounded-[14px] border border-[#1C1B19]/12 text-[#1C1B19]/70 text-sm font-medium cursor-pointer"
                      >
                        No thank you
                      </button>
                    </div>
                  </div>
                ))}

                {pendingOpsReplyCount > 0 && (
                  <div className="p-4 rounded-[16px] bg-[#EFEAE2] border border-[#1C1B19]/8 text-base text-[#1C1B19]/80 flex items-center justify-between gap-3">
                    <span>
                      Arbio drafted a reply ({pendingOpsReplyCount} awaiting host confirmation).
                    </span>
                    <button
                      type="button"
                      onClick={() => onSwitchTab('team')}
                      className="font-medium text-[#B08D57] hover:text-[#1C1B19] shrink-0 cursor-pointer"
                    >
                      Review in Team →
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Prompts & Composer */}
              <div className="p-5 border-t border-[#1C1B19]/8 bg-[#FBF9F5] space-y-4">
                <div className="flex flex-wrap gap-2">
                  {GUEST_QUICK_PROMPTS.map((preset) => (
                    <button
                      key={preset.laneLabel}
                      type="button"
                      disabled={inbox.isMutating}
                      onClick={() => {
                        setChannel(preset.channel);
                        void handleSend(preset.text, preset.channel);
                      }}
                      className="px-3.5 py-2 rounded-[12px] border border-[#1C1B19]/10 bg-[#F7F4EF] hover:border-[#B08D57] text-sm text-[#1C1B19]/80 cursor-pointer transition-colors"
                    >
                      <span className="text-[#B08D57] font-medium">{preset.laneLabel}:</span>{' '}
                      {preset.text.slice(0, 30)}
                      {preset.text.length > 30 ? '…' : ''}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="flex items-center gap-3"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Write as ${stay.guestName}...`}
                    className="flex-1 px-4 py-3 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/10 text-[18px] text-[#1C1B19] placeholder:text-[#1C1B19]/40 focus:outline-none focus:border-[#B08D57]"
                  />
                  <button
                    type="submit"
                    disabled={inbox.isMutating || !draft.trim()}
                    className="px-5 py-3 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 disabled:opacity-40 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          <SharedStayTimelineCard
            stay={stay}
            perspective="guest"
            onSwitchToTab={onSwitchTab}
          />
        </div>
      )}
    </div>
  );
}
