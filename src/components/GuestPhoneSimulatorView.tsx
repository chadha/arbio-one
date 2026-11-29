import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, Check, RotateCcw, Send } from 'lucide-react';
import type { LiveOntologyDemoController } from '../hooks/useLiveOntologyDemo';
import {
  BrassJourneyLine,
  BrassResolutionSeal,
  GuestMoodMonogram,
  PLAIN_STAGE_VERBS,
  StageLineIcon,
  type GuestMoodTone,
} from './LuxuryConciergePrimitives';

const THERMOSTAT_PHOTO = '/src/assets/images/incident_boiler_f28_1795890611896.jpg';
const ARRIVAL_HERO_PHOTO = '/src/assets/images/luxury_berlin_apartment_hero_1795947726918.jpg';

interface GuestPreset {
  id: string;
  tag: string;
  guestId: string;
  text: string;
  mediaUrl?: string;
}

const STAGE_DEMO_PRESETS: GuestPreset[] = [
  {
    id: 'uc1-start',
    tag: 'Heating · German',
    guestId: 'guest-sophia',
    text: 'Die Heizung funktioniert nicht, es ist eiskalt',
  },
  {
    id: 'uc1-photo',
    tag: 'Thermostat Photo · Dispatch',
    guestId: 'guest-sophia',
    text: 'Ich habe den Reset gemacht und schicke ein Foto vom Thermostat — es ist immer noch kalt.',
    mediaUrl: THERMOSTAT_PHOTO,
  },
  {
    id: 'uc1-fixed',
    tag: 'Warm Again · Resolved',
    guestId: 'guest-sophia',
    text: 'Danke, die Heizung funktioniert wieder und es wird warm!',
  },
  {
    id: 'uc2-dup',
    tag: 'Double Charge · €412',
    guestId: 'guest-marcus',
    text: 'I was charged twice for my booking',
  },
  {
    id: 'uc3-lock',
    tag: 'Door Code Fails',
    guestId: 'guest-sophia',
    text: "The door code doesn't work",
  },
  {
    id: 'uc3-third',
    tag: 'Third Lock Attempt',
    guestId: 'guest-sophia',
    text: "The backup PIN still doesn't open the door, third attempt failed.",
  },
  {
    id: 'uc4-clean',
    tag: 'Apt 204 Not Cleaned',
    guestId: 'owner-lena',
    text: 'Apartment 204 was not cleaned today and the next guest arrives at 15:00.',
  },
  {
    id: 'uc5-park',
    tag: 'Parking Info',
    guestId: 'guest-sophia',
    text: 'Where can I park?',
  },
  {
    id: 'uc5-wifi',
    tag: 'Wi-Fi Password',
    guestId: 'guest-sophia',
    text: "What's the Wi-Fi password?",
  },
];

interface GuestPhoneSimulatorViewProps {
  demo: LiveOntologyDemoController;
  onOpenLiveTrace: () => void;
}

export function GuestPhoneSimulatorView({
  demo,
  onOpenLiveTrace,
}: GuestPhoneSimulatorViewProps) {
  const [draft, setDraft] = useState<string>('');
  const [attachPhoto, setAttachPhoto] = useState<boolean>(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const snapshot = demo.snapshot;
  const conversations = snapshot?.conversations ?? [];
  const activeConv =
    conversations.find((c) => c.id === demo.activeConversationId) ?? conversations[0] ?? null;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length]);

  if (demo.isLoading || !snapshot || !activeConv) {
    return (
      <div className="py-20 text-center text-[18px] text-[#1C1B19]/60">
        Opening your Arbio concierge...
      </div>
    );
  }

  const handleSend = async (override?: { guestId: string; text: string; mediaUrl?: string }) => {
    const guestId = override?.guestId ?? activeConv.guestId;
    const text = (override?.text ?? draft).trim();
    const mediaUrl = override?.mediaUrl ?? (attachPhoto ? THERMOSTAT_PHOTO : undefined);
    if (!text) return;

    const targetConv = conversations.find((c) => c.guestId === guestId);
    if (targetConv) {
      demo.setActiveConversationId(targetConv.id);
    }

    const trace = await demo.sendSimulatorMessage({ guestId, text, mediaUrl });
    if (trace && !override) {
      setDraft('');
      setAttachPhoto(false);
    }
  };

  const latestTrace = snapshot.traces.find((t) => t.conversationId === activeConv.id);
  const pendingForConv = snapshot.approvals.some(
    (a) => a.status === 'pending' && a.conversationId === activeConv.id
  );
  const guestMood: GuestMoodTone = pendingForConv
    ? 'terracotta'
    : activeConv.upsellsPaused
      ? 'ochre'
      : 'sage';
  const problemState: 'none' | 'open' | 'resolved' = activeConv.upsellsPaused
    ? 'open'
    : latestTrace
      ? 'resolved'
      : 'none';
  const isResolved = Boolean(latestTrace) && !activeConv.upsellsPaused && !pendingForConv;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start luxury-enter">
      {/* Left (5 cols): Five-Star Digital Concierge Guest Phone */}
      <div className="lg:col-span-5 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 overflow-hidden flex flex-col">
        {/* Warm Photographic Apartment Header */}
        <div className="relative h-44 flex flex-col justify-end p-5 text-[#F7F4EF]">
          <img
            src={ARRIVAL_HERO_PHOTO}
            alt={activeConv.propertyName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(28,27,25,0.2) 0%, rgba(28,27,25,0.82) 100%)',
            }}
          />
          <div className="relative z-10 flex items-end justify-between gap-3">
            <GuestMoodMonogram
              guestName={activeConv.guestName}
              mood={guestMood}
              size={52}
              dark
            />
            <div className="text-right">
              <div className="label-sc text-xs text-[#B08D57]">Arbio Concierge</div>
              <div className="text-sm text-[#F7F4EF]/85">{activeConv.bookingId}</div>
            </div>
          </div>
        </div>

        {/* Guest Thread Switcher */}
        <div className="px-4 py-3 bg-[#EFEAE2]/70 border-b border-[#1C1B19]/8 flex items-center gap-2 overflow-x-auto">
          {conversations.map((conv) => {
            const selected = conv.id === activeConv.id;
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => demo.setActiveConversationId(conv.id)}
                className={`px-3.5 py-1.5 rounded-[12px] text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#1C1B19] text-[#F7F4EF]'
                    : 'bg-[#FBF9F5] border border-[#1C1B19]/8 text-[#1C1B19]/70 hover:text-[#1C1B19]'
                }`}
              >
                {conv.guestName.split(' ')[0]}
              </button>
            );
          })}
        </div>

        {/* Calm Ivory Message Thread */}
        <div className="p-5 space-y-4 h-[440px] overflow-y-auto bg-[#F7F4EF]">
          {activeConv.messages.map((msg) => {
            const isGuest = msg.sender === 'guest';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isGuest ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-[18px] px-4 py-3 text-[18px] leading-relaxed border ${
                    isGuest
                      ? 'bg-[#EFEAE2] border-[#1C1B19]/8 text-[#1C1B19]'
                      : 'bg-[#FBF9F5] border-[#B08D57]/25 text-[#1C1B19]'
                  }`}
                >
                  <div className="label-sc text-xs text-[#1C1B19]/50 mb-1">
                    {msg.senderName}
                  </div>
                  {msg.mediaUrl && (
                    <img
                      src={msg.mediaUrl}
                      alt="Attached stay photo"
                      referrerPolicy="no-referrer"
                      className="mb-2.5 w-full max-h-40 object-cover rounded-[12px] border border-[#1C1B19]/8"
                    />
                  )}
                  <div className="whitespace-pre-line">{msg.text}</div>
                  <div className="mt-1.5 flex items-center justify-end gap-1.5 text-xs text-[#1C1B19]/45 tabular-nums">
                    <span>
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isGuest && <Check className="w-3.5 h-3.5 text-[#B08D57]" strokeWidth={1.5} />}
                  </div>
                </div>
              </div>
            );
          })}

          {demo.isSending && (
            <div className="max-w-[82%] rounded-[18px] px-4 py-3 border border-[#B08D57]/35 brass-shimmer">
              <span className="label-sc text-xs text-[#B08D57]">
                Arbio is preparing a calm reply...
              </span>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 bg-[#FBF9F5] border-t border-[#1C1B19]/8 space-y-2.5"
        >
          {attachPhoto && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-[12px] bg-[#EFEAE2] border border-[#1C1B19]/8 text-sm text-[#1C1B19]">
              <span>Attached: Thermostat display photo</span>
              <button
                type="button"
                onClick={() => setAttachPhoto(false)}
                className="text-[#B5533C] font-medium cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAttachPhoto((prev) => !prev)}
              title="Attach thermostat photo"
              className={`p-3 rounded-[14px] border transition-colors cursor-pointer ${
                attachPhoto
                  ? 'bg-[#B08D57] border-[#B08D57] text-[#F7F4EF]'
                  : 'bg-[#F7F4EF] border-[#1C1B19]/10 text-[#1C1B19]/70 hover:border-[#B08D57]'
              }`}
            >
              <Camera className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message as ${activeConv.guestName.split(' ')[0]}...`}
              className="flex-1 px-4 py-3 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/10 text-[18px] text-[#1C1B19] placeholder:text-[#1C1B19]/40 focus:outline-none focus:border-[#B08D57]"
            />
            <button
              type="submit"
              disabled={demo.isSending || !draft.trim()}
              className="px-5 py-3 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 disabled:opacity-40 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
              <span>Send</span>
            </button>
          </div>
        </form>
      </div>

      {/* Right (7 cols): Stay Journey, Resolution Seal, Quick Moments & 8-Verb Mirror */}
      <div className="lg:col-span-7 space-y-6">
        <div className="rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="label-sc text-sm text-[#B08D57]">
                One Concierge · WhatsApp &amp; In-App
              </div>
              <h2 className="font-display text-3xl font-normal text-[#1C1B19] leading-snug">
                Write in any language. Resolved in one conversation.
              </h2>
              <p className="text-[18px] leading-relaxed text-[#1C1B19]/72">
                Messages sent here travel through the exact same hospitality pipeline as real WhatsApp and appear live in the Team Watch Face.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void demo.resetLiveDemo()}
                className="px-4 py-2.5 rounded-[14px] border border-[#1C1B19]/10 hover:border-[#1C1B19]/25 text-sm font-medium text-[#1C1B19]/75 inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={onOpenLiveTrace}
                className="px-5 py-2.5 rounded-[14px] bg-[#1C1B19] hover:bg-[#1C1B19]/88 text-[#F7F4EF] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open Watch Face</span>
                <ArrowRight className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <BrassJourneyLine
            activeStation={latestTrace?.useCase.includes('UC3') ? 'Arriving' : 'Staying'}
            proactiveMessageCount={Math.max(2, Math.min(5, activeConv.messages.length))}
            problemState={problemState}
            problemLabel={latestTrace?.decisionSummary}
          />

          {isResolved && latestTrace && (
            <div className="pt-2">
              <BrassResolutionSeal
                timeToFixLabel={`First reply in ${(latestTrace.firstReplyMs / 1000).toFixed(1)} seconds`}
              />
            </div>
          )}

          {demo.error && (
            <div className="px-4 py-3 rounded-[14px] bg-[#B5533C]/10 border border-[#B5533C]/30 text-sm text-[#B5533C]">
              {demo.error}
            </div>
          )}

          {/* Calm 1-Tap Guest Scenarios */}
          <div className="space-y-3 pt-2 border-t border-[#1C1B19]/8">
            <div className="label-sc text-sm text-[#1C1B19]/60">
              Try a Guest Moment
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STAGE_DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={demo.isSending}
                  onClick={() =>
                    void handleSend({
                      guestId: preset.guestId,
                      text: preset.text,
                      mediaUrl: preset.mediaUrl,
                    })
                  }
                  className="p-4 rounded-[16px] bg-[#F7F4EF] border border-[#1C1B19]/8 hover:border-[#B08D57] disabled:opacity-45 text-left transition-colors cursor-pointer"
                >
                  <div className="label-sc text-xs text-[#B08D57]">{preset.tag}</div>
                  <div className="mt-1 text-base text-[#1C1B19] line-clamp-1">
                    {preset.text}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Plain-Verb 8-Stage Mirror (Story Language, Zero Monospace) */}
        {latestTrace && (
          <div className="rounded-[20px] bg-[#EFEAE2] border border-[#1C1B19]/8 p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="label-sc text-sm text-[#B08D57]">
                What Arbio Just Did
              </div>
              <span className="text-sm text-[#1C1B19]/65 tabular-nums">
                Replied in {(latestTrace.firstReplyMs / 1000).toFixed(1)} seconds
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {latestTrace.stages.map((st, idx) => (
                <div
                  key={st.stage}
                  className="p-3.5 rounded-[14px] bg-[#FBF9F5] border border-[#1C1B19]/8 flex items-center gap-3 luxury-enter"
                  style={{ animationDelay: `${idx * 45}ms` }}
                >
                  <StageLineIcon
                    stage={st.stage}
                    tone={st.status === 'warning' ? 'ochre' : 'brass'}
                    className="w-5 h-5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-display text-base font-medium text-[#1C1B19]">
                      {PLAIN_STAGE_VERBS[st.stage].verb}
                    </div>
                    <div
                      className="label-sc text-[11px]"
                      style={{
                        color: st.status === 'warning' ? '#C99A4B' : '#7A9A82',
                      }}
                    >
                      {st.status === 'warning' ? 'Host review' : 'Done'}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[18px] leading-relaxed text-[#1C1B19]/80">
              {latestTrace.decisionSummary}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
