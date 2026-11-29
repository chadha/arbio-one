import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Mail,
  MessageSquare,
  Phone,
  ShieldAlert,
  Smartphone,
  Wrench,
} from 'lucide-react';
import type {
  FixDelightEarnPhase,
  InboxChannel,
  MessageLane,
  UnifiedStayRecord,
} from '../../shared/inboxTypes';

interface SharedStayTimelineCardProps {
  stay: UnifiedStayRecord;
  perspective: 'guest' | 'team' | 'owner';
  onSwitchToTab?: (tab: 'guest' | 'team' | 'owner') => void;
}

const CHANNEL_LABEL: Record<InboxChannel, string> = {
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  voice: 'Voice',
  email: 'Email',
};

const LANE_LABEL: Record<MessageLane, string> = {
  info: 'Info',
  request: 'Request',
  problem: 'Problem',
  emotion_risk: 'Emotion & Risk',
};

const PHASE_LABEL: Record<FixDelightEarnPhase, string> = {
  fix: '1 · Fix First',
  delight: '2 · Delight',
  earn: '3 · Earn',
};

function ChannelIcon({ channel }: { channel: InboxChannel }) {
  switch (channel) {
    case 'whatsapp':
      return <MessageSquare className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />;
    case 'sms':
      return <Smartphone className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />;
    case 'voice':
      return <Phone className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />;
    case 'email':
      return <Mail className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />;
  }
}

function formatEur(value: number, signed = false): string {
  const abs = Math.abs(Math.round(value));
  if (!signed) return `€${abs}`;
  if (value > 0) return `+€${abs}`;
  if (value < 0) return `-€${abs}`;
  return '€0';
}

export function SharedStayTimelineCard({
  stay,
  perspective,
  onSwitchToTab,
}: SharedStayTimelineCardProps) {
  const { netStayValue } = stay;
  const phaseColor =
    stay.activeRulePhase === 'fix'
      ? '#B5533C'
      : stay.activeRulePhase === 'earn'
        ? '#7A9A82'
        : '#B08D57';

  const latestScore = stay.delightScore.toFixed(1);
  const beatPreIncident =
    stay.preIncidentScore !== null && stay.delightScore > stay.preIncidentScore;

  return (
    <section className="bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden">
      {/* Shared Stay Header */}
      <div className="px-6 py-5 border-b border-[#1C1B19]/8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="label-sc text-xs text-[#B08D57]">
            {stay.bookingCode} · {stay.propertyName} · {stay.apartmentCode} · {stay.checkInDate} →{' '}
            {stay.checkOutDate}
          </div>
          <h3 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
            {stay.guestName} — Shared Stay Record
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          <div className="text-right">
            <div className="label-sc text-xs text-[#1C1B19]/50">Active Phase</div>
            <div className="font-medium mt-0.5" style={{ color: phaseColor }}>
              {PHASE_LABEL[stay.activeRulePhase]}
            </div>
          </div>

          {onSwitchToTab && (
            <div className="flex items-center gap-3 pl-4 border-l border-[#1C1B19]/10">
              {perspective !== 'guest' && (
                <button
                  type="button"
                  onClick={() => onSwitchToTab('guest')}
                  className="text-sm font-medium text-[#1C1B19]/75 hover:text-[#B08D57] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Guest</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
              {perspective !== 'team' && (
                <button
                  type="button"
                  onClick={() => onSwitchToTab('team')}
                  className="text-sm font-medium text-[#1C1B19]/75 hover:text-[#B08D57] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Team</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
              {perspective !== 'owner' && (
                <button
                  type="button"
                  onClick={() => onSwitchToTab('owner')}
                  className="text-sm font-medium text-[#1C1B19]/75 hover:text-[#B08D57] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Owner</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main 2-column grid: Net Stay Value + Delight Score Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#1C1B19]/8">
        {/* Net Stay Value */}
        <div className="lg:col-span-6 p-6 lg:border-r border-b lg:border-b-0 border-[#1C1B19]/8">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="label-sc text-xs text-[#1C1B19]/55">Net Stay Value</div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-display text-4xl font-normal text-[#1C1B19] tabular-nums">
                  {formatEur(netStayValue.netValueCreatedEur, true)}
                </span>
                <span className="text-sm text-[#7A9A82]">net value created</span>
              </div>
            </div>
            <div className="text-right text-sm text-[#1C1B19]/60 tabular-nums">
              <div>Base booking: {formatEur(netStayValue.baseBookingEur)}</div>
              {netStayValue.otaCommissionSavedEur > 0 && (
                <div className="text-[#7A9A82] mt-0.5">
                  OTA fee saved: {formatEur(netStayValue.otaCommissionSavedEur)}
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/8">
              <div className="label-sc text-[11px] text-[#1C1B19]/55">Generated</div>
              <div className="mt-1 font-display text-2xl text-[#7A9A82] tabular-nums">
                {formatEur(netStayValue.revenueGeneratedEur, true)}
              </div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/8">
              <div className="label-sc text-[11px] text-[#1C1B19]/55">Protected</div>
              <div className="mt-1 font-display text-2xl text-[#B08D57] tabular-nums">
                {formatEur(netStayValue.revenueProtectedEur, true)}
              </div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F7F4EF] border border-[#1C1B19]/8">
              <div className="label-sc text-[11px] text-[#1C1B19]/55">Gestures</div>
              <div className="mt-1 font-display text-2xl text-[#C99A4B] tabular-nums">
                {netStayValue.recoveryCostEur > 0
                  ? `-€${Math.round(netStayValue.recoveryCostEur)}`
                  : '€0'}
              </div>
            </div>
          </div>

          <div className="mt-5">
            <div className="label-sc text-xs text-[#1C1B19]/55 mb-2">Value Ledger</div>
            {netStayValue.events.length === 0 ? (
              <p className="text-base text-[#1C1B19]/60">
                No paid extras, protected refunds, or gestures recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#1C1B19]/8 border-t border-[#1C1B19]/8">
                {netStayValue.events.map((ev) => {
                  const isCost = ev.type === 'recovery_cost';
                  const isProtected = ev.type === 'revenue_protected';
                  return (
                    <li
                      key={ev.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-base"
                    >
                      <div className="min-w-0">
                        <span className="text-[#1C1B19]">{ev.label}</span>
                        {ev.otaCommissionSavedEur ? (
                          <span className="ml-2 text-sm text-[#7A9A82]">
                            · €{ev.otaCommissionSavedEur} OTA saved
                          </span>
                        ) : null}
                      </div>
                      <span
                        className="font-medium tabular-nums shrink-0"
                        style={{
                          color: isCost ? '#C99A4B' : isProtected ? '#B08D57' : '#7A9A82',
                        }}
                      >
                        {isCost ? `-€${ev.amountEur}` : `+€${ev.amountEur}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Delight Score Curve in Brass */}
        <div className="lg:col-span-6 p-6 flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="label-sc text-xs text-[#1C1B19]/55">
                Delight Trajectory
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-display text-4xl font-normal text-[#1C1B19] tabular-nums">
                  {latestScore}
                  <span className="text-base text-[#1C1B19]/45"> / 10</span>
                </span>
                {beatPreIncident && stay.preIncidentScore !== null && (
                  <span className="text-sm text-[#7A9A82]">
                    Above {stay.preIncidentScore.toFixed(1)} pre-incident
                  </span>
                )}
              </div>
            </div>
            {stay.openProblem && stay.openProblem.status !== 'resolved' ? (
              <span className="text-sm text-[#B5533C] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                <span>Offers paused</span>
              </span>
            ) : (
              <span className="text-sm text-[#7A9A82] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                <span>Calm &amp; ready</span>
              </span>
            )}
          </div>

          <div className="mt-4 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={stay.scoreHistory}
                margin={{ top: 8, right: 12, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={`delightFill-${stay.stayId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B08D57" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#B08D57" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(28,27,25,0.08)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: 'rgba(28,27,25,0.55)' }}
                  axisLine={{ stroke: 'rgba(28,27,25,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[4, 10]}
                  ticks={[4, 6, 8, 10]}
                  tick={{ fontSize: 12, fill: 'rgba(28,27,25,0.55)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: '13px',
                    borderRadius: '14px',
                    border: '1px solid rgba(28,27,25,0.1)',
                    backgroundColor: '#FBF9F5',
                    color: '#1C1B19',
                  }}
                />
                {stay.preIncidentScore !== null && (
                  <ReferenceLine
                    y={stay.preIncidentScore}
                    stroke="#B08D57"
                    strokeDasharray="4 4"
                    label={{
                      value: `Before ${stay.preIncidentScore.toFixed(1)}`,
                      position: 'insideTopRight',
                      fill: '#B08D57',
                      fontSize: 11,
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#B08D57"
                  strokeWidth={2}
                  fill={`url(#delightFill-${stay.stayId})`}
                  dot={{ r: 3.5, fill: '#B08D57', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 text-sm text-[#1C1B19]/65">
            {stay.scoreHistory[stay.scoreHistory.length - 1]?.note}
          </div>
        </div>
      </div>

      {/* Shared Chronological Timeline */}
      <div className="p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <span className="label-sc text-sm text-[#B08D57]">
            Shared Stay Timeline ({stay.messages.length} notes)
          </span>
          <span className="text-sm text-[#1C1B19]/55">Synced across Guest · Team · Owner</span>
        </div>

        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {stay.messages.map((msg) => {
            const linkedCard = msg.replyCardId
              ? stay.replyCards.find((c) => c.id === msg.replyCardId)
              : undefined;
            const isGuest = msg.sender === 'guest';
            const isSystem = msg.sender === 'system';

            return (
              <div
                key={msg.id}
                className={`p-4 rounded-[16px] border ${
                  isGuest
                    ? 'bg-[#EFEAE2]/70 border-[#1C1B19]/8'
                    : isSystem
                      ? 'bg-[#7A9A82]/10 border-[#7A9A82]/25'
                      : 'bg-[#F7F4EF] border-[#1C1B19]/8'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#1C1B19]/60">
                  <div className="flex items-center gap-2 font-medium text-[#1C1B19]">
                    <ChannelIcon channel={msg.channel} />
                    <span>{msg.senderName}</span>
                    <span className="text-[#1C1B19]/30">·</span>
                    <span className="font-normal text-[#1C1B19]/60">
                      {CHANNEL_LABEL[msg.channel]}
                    </span>
                    {msg.lane && (
                      <>
                        <span className="text-[#1C1B19]/30">·</span>
                        <span className="text-[#1C1B19]/75">{LANE_LABEL[msg.lane]}</span>
                      </>
                    )}
                    {msg.rulePhase && (
                      <>
                        <span className="text-[#1C1B19]/30">·</span>
                        <span className="text-[#B08D57]">{PHASE_LABEL[msg.rulePhase]}</span>
                      </>
                    )}
                  </div>
                  <span className="tabular-nums text-[#1C1B19]/45">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="mt-1.5 text-[18px] text-[#1C1B19] leading-relaxed">{msg.text}</p>

                {linkedCard && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#1C1B19]/8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#1C1B19]/65">
                    <span className="inline-flex items-center gap-1.5">
                      {linkedCard.lane === 'problem' ? (
                        <Wrench className="w-3.5 h-3.5 text-[#B5533C]" strokeWidth={1.5} />
                      ) : linkedCard.lane === 'emotion_risk' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#C99A4B]" strokeWidth={1.5} />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#7A9A82]" strokeWidth={1.5} />
                      )}
                      <span>Why: {linkedCard.whyLine}</span>
                    </span>
                    {linkedCard.approvedBy && (
                      <span className="text-[#7A9A82]">· Confirmed by {linkedCard.approvedBy}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
