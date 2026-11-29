import { useEffect, useState } from 'react';
import type { PipelineStageName } from '../../shared/livePipelineTypes';

export const PLAIN_STAGE_VERBS: Record<
  PipelineStageName,
  { verb: string; caption: string }
> = {
  INGEST: { verb: 'Listen', caption: 'Receive the guest’s message and language' },
  EXTRACT: { verb: 'Understand', caption: 'Read what is needed and how urgent it feels' },
  GROUND: { verb: 'Connect', caption: 'Match the guest, booking, apartment, and device' },
  VALIDATE: { verb: 'Check', caption: 'Verify booking rules and hospitality safeguards' },
  EVIDENCE: { verb: 'Prove', caption: 'Look up verified records before speaking' },
  DECIDE: { verb: 'Decide', caption: 'Choose the calmest fix before any extra offer' },
  ACT_REPLY: { verb: 'Help', caption: 'Take action and reply clearly in one message' },
  LEARN: { verb: 'Remember', caption: 'Store the lesson so future stays feel effortless' },
};

/**
 * Custom thin-line hospitality SVG icon set (1.5px stroke, ink or brass).
 */
export function StageLineIcon({
  stage,
  className = 'w-5 h-5',
  tone = 'ink',
}: {
  stage: PipelineStageName;
  className?: string;
  tone?: 'ink' | 'brass' | 'ivory' | 'sage' | 'ochre' | 'terracotta';
}) {
  const strokeMap = {
    ink: '#1C1B19',
    brass: '#B08D57',
    ivory: '#F7F4EF',
    sage: '#7A9A82',
    ochre: '#C99A4B',
    terracotta: '#B5533C',
  };
  const stroke = strokeMap[tone];

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {stage === 'INGEST' && (
        <>
          <path d="M5 12a7 7 0 0 1 14 0" />
          <path d="M8.5 12a3.5 3.5 0 0 1 7 0" />
          <circle cx="12" cy="14" r="1.25" />
          <path d="M12 15.5V19" />
        </>
      )}
      {stage === 'EXTRACT' && (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 7v5l3.5 2" />
          <circle cx="12" cy="12" r="1" />
        </>
      )}
      {stage === 'GROUND' && (
        <>
          <circle cx="6.5" cy="7.5" r="2.5" />
          <circle cx="17.5" cy="7.5" r="2.5" />
          <circle cx="12" cy="17.5" r="2.5" />
          <path d="M8.7 8.8L10.8 15.2" />
          <path d="M15.3 8.8L13.2 15.2" />
          <path d="M9 7.5h6" />
        </>
      )}
      {stage === 'VALIDATE' && (
        <>
          <path d="M12 3.5L19 6.5v5.5c0 4.2-3 7.2-7 8.5-4-1.3-7-4.3-7-8.5V6.5L12 3.5z" />
          <path d="M9 12.2l2.1 2.1L15.4 10" />
        </>
      )}
      {stage === 'EVIDENCE' && (
        <>
          <rect x="4.5" y="4" width="15" height="16" rx="2.5" />
          <path d="M8 9h8" />
          <path d="M8 13h5" />
          <circle cx="15.5" cy="14.5" r="1.5" />
        </>
      )}
      {stage === 'DECIDE' && (
        <>
          <path d="M12 4v16" />
          <path d="M6 8h12" />
          <path d="M6 8l-2.5 5h5L6 8z" />
          <path d="M18 8l-2.5 5h5L18 8z" />
          <path d="M9 20h6" />
        </>
      )}
      {stage === 'ACT_REPLY' && (
        <>
          <path d="M5 17h14" />
          <path d="M6.5 17a5.5 5.5 0 0 1 11 0" />
          <path d="M12 11.5V8.5" />
          <path d="M10 8.5h4" />
        </>
      )}
      {stage === 'LEARN' && (
        <>
          <path d="M6.5 4.5h11v15l-5.5-3.5L6.5 19.5v-15z" />
          <path d="M12 8.5v4" />
          <path d="M10 10.5h4" />
        </>
      )}
    </svg>
  );
}

/**
 * Smooth ease-out count-up number for hero hospitality figures.
 * Respects prefers-reduced-motion automatically.
 */
export function CountUpNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setDisplay(value);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    const startVal = display;
    const delta = value - startVal;
    if (Math.abs(delta) < 0.001) {
      setDisplay(value);
      return;
    }

    const duration = 520;
    const startedAt = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      // Ease-out cubic (no bounce)
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + delta * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export type GuestMoodTone = 'terracotta' | 'ochre' | 'sage';

/**
 * Calm ring around the guest's initial monogram that transitions smoothly
 * terracotta (#B5533C) -> ochre (#C99A4B) -> sage (#7A9A82) as sentiment improves.
 */
export function GuestMoodMonogram({
  guestName,
  mood,
  size = 64,
  dark = false,
  showCaption = true,
}: {
  guestName: string;
  mood: GuestMoodTone;
  size?: number;
  dark?: boolean;
  showCaption?: boolean;
}) {
  const initials = guestName
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const ringColor =
    mood === 'terracotta'
      ? '#B5533C'
      : mood === 'ochre'
        ? '#C99A4B'
        : '#7A9A82';

  const moodLabel =
    mood === 'terracotta'
      ? 'Needs care'
      : mood === 'ochre'
        ? 'Being tended'
        : 'At ease';

  const radius = size / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const progress = mood === 'terracotta' ? 0.34 : mood === 'ochre' ? 0.68 : 1;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="inline-flex items-center gap-4">
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="absolute inset-0 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={dark ? 'rgba(247,244,239,0.12)' : 'rgba(28,27,25,0.08)'}
            strokeWidth="1.5"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke 550ms cubic-bezier(0.22, 1, 0.36, 1), stroke-dashoffset 550ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </svg>
        <div
          className={`flex items-center justify-center rounded-full font-display font-medium select-none ${
            dark
              ? 'bg-night-surface text-ivory'
              : 'bg-stone text-ink'
          }`}
          style={{
            width: size - 12,
            height: size - 12,
            fontSize: Math.max(16, Math.round(size * 0.32)),
          }}
        >
          {initials || 'G'}
        </div>
      </div>

      {showCaption && (
        <div>
          <div
            className={`font-display text-lg font-medium leading-tight ${
              dark ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
            }`}
          >
            {guestName}
          </div>
          <div
            className="label-sc text-sm mt-0.5 transition-colors duration-500"
            style={{ color: ringColor }}
          >
            {moodLabel}
          </div>
        </div>
      )}
    </div>
  );
}

const JOURNEY_STATIONS = [
  'Booked',
  'Arriving',
  'Home',
  'Staying',
  'Leaving',
  'Returning',
] as const;

export type JourneyStationName = (typeof JOURNEY_STATIONS)[number];

/**
 * Fine brass journey line across 6 hospitality stations.
 * - Delivered proactive messages = small brass dots on the line
 * - Open problem = thin line-drawn cloud above the active station
 * - Resolved problem = cloud dissolves into a soft brass glow
 */
export function BrassJourneyLine({
  activeStation = 'Staying',
  proactiveMessageCount = 3,
  problemState = 'none',
  problemLabel,
  dark = false,
}: {
  activeStation?: JourneyStationName;
  proactiveMessageCount?: number;
  problemState?: 'none' | 'open' | 'resolved';
  problemLabel?: string;
  dark?: boolean;
}) {
  const activeIndex = Math.max(0, JOURNEY_STATIONS.indexOf(activeStation));
  const clampedDots = Math.max(1, Math.min(5, proactiveMessageCount));

  return (
    <div className="w-full py-2">
      <div className="flex items-center justify-between gap-4 mb-3">
        <span
          className={`label-sc text-sm ${
            dark ? 'text-[#F7F4EF]/70' : 'text-[#1C1B19]/60'
          }`}
        >
          Stay Journey
        </span>
        <span
          className={`text-sm ${
            problemState === 'open'
              ? 'text-[#B5533C]'
              : problemState === 'resolved'
                ? 'text-[#B08D57]'
                : dark
                  ? 'text-[#F7F4EF]/65'
                  : 'text-[#1C1B19]/60'
          }`}
        >
          {problemState === 'open'
            ? problemLabel || 'Tending an open care moment'
            : problemState === 'resolved'
              ? 'Restored to calm'
              : `${clampedDots} proactive notes delivered along the way`}
        </span>
      </div>

      <div className="relative pt-10 pb-2">
        {/* Base fine hairline track */}
        <div
          className="absolute left-4 right-4 top-[54px] h-[1.5px]"
          style={{
            backgroundColor: dark ? 'rgba(247,244,239,0.14)' : 'rgba(28,27,25,0.12)',
          }}
        />
        {/* Active brass line up to current station */}
        <div
          className="absolute left-4 top-[54px] h-[1.5px] bg-[#B08D57] transition-all duration-500 ease-out"
          style={{
            width: `calc((100% - 2rem) * ${activeIndex / (JOURNEY_STATIONS.length - 1)})`,
          }}
        />

        {/* Small brass dots for delivered proactive messages positioned along the brass line */}
        {Array.from({ length: clampedDots }).map((_, dotIdx) => {
          const ratio =
            ((dotIdx + 0.5) / Math.max(clampedDots, 1)) *
            Math.max(0.2, activeIndex / (JOURNEY_STATIONS.length - 1));
          return (
            <span
              key={dotIdx}
              title="Proactive hospitality message delivered"
              className="absolute top-[51px] w-[7px] h-[7px] rounded-full bg-[#B08D57]"
              style={{
                left: `calc(1rem + (100% - 2rem) * ${ratio.toFixed(3)} - 3.5px)`,
              }}
            />
          );
        })}

        {/* 6 Stations */}
        <div className="relative grid grid-cols-6 gap-2">
          {JOURNEY_STATIONS.map((station, idx) => {
            const isPast = idx < activeIndex;
            const isActive = idx === activeIndex;
            const showProblemCloud = isActive && problemState === 'open';
            const showResolvedGlow = isActive && problemState === 'resolved';

            return (
              <div key={station} className="flex flex-col items-center text-center relative">
                {/* Above-station atmospheric indicator: thin line cloud or soft brass glow */}
                <div className="h-9 flex items-end justify-center mb-1.5">
                  {showProblemCloud && (
                    <svg
                      viewBox="0 0 36 22"
                      fill="none"
                      stroke="#B5533C"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-9 h-6 luxury-enter"
                      aria-label="Open issue at this station"
                    >
                      <path d="M10 18h16.5a4.5 4.5 0 0 0 .8-8.9A6.5 6.5 0 0 0 14.5 6a5.5 5.5 0 0 0-5.3 4.2A4 4 0 0 0 10 18z" />
                    </svg>
                  )}
                  {showResolvedGlow && (
                    <div
                      className="w-9 h-9 rounded-full brass-glow-dissolve flex items-center justify-center"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(176,141,87,0.34) 0%, rgba(176,141,87,0.08) 55%, rgba(176,141,87,0) 75%)',
                      }}
                      aria-label="Problem resolved into calm"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#B08D57]" />
                    </div>
                  )}
                </div>

                {/* Station Node */}
                <div
                  className={`w-3.5 h-3.5 rounded-full border-[1.5px] transition-all duration-500 ${
                    isActive
                      ? 'bg-[#B08D57] border-[#B08D57] scale-110'
                      : isPast
                        ? dark
                          ? 'bg-[#121212] border-[#B08D57]'
                          : 'bg-[#F7F4EF] border-[#B08D57]'
                        : dark
                          ? 'bg-[#121212] border-[#F7F4EF]/25'
                          : 'bg-[#F7F4EF] border-[#1C1B19]/20'
                  }`}
                />

                {/* Station Label */}
                <span
                  className={`mt-2.5 label-sc text-[13px] transition-colors ${
                    isActive
                      ? 'text-[#B08D57] font-semibold'
                      : isPast
                        ? dark
                          ? 'text-[#F7F4EF]/85'
                          : 'text-[#1C1B19]/80'
                        : dark
                          ? 'text-[#F7F4EF]/40'
                          : 'text-[#1C1B19]/40'
                  }`}
                >
                  {station}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Embossed brass resolution seal that stamps in (scale 1.1 -> 1, 500ms ease-out).
 */
export function BrassResolutionSeal({
  timeToFixLabel,
  dark = false,
}: {
  timeToFixLabel: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`brass-seal-stamp inline-flex items-center gap-4 px-5 py-3.5 rounded-[20px] border ${
        dark
          ? 'bg-night-surface border-brass/45 text-ivory'
          : 'bg-linen border-brass/45 text-ink'
      }`}
    >
      <div className="w-12 h-12 rounded-full border border-[#B08D57] flex items-center justify-center shrink-0 relative">
        <div className="w-9 h-9 rounded-full border border-dashed border-[#B08D57]/60 flex items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="#B08D57"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
      </div>

      <div>
        <div className="font-display text-lg font-medium leading-snug text-[#B08D57]">
          Resolved in one conversation
        </div>
        <div
          className={`text-sm tabular-nums ${
            dark ? 'text-[#F7F4EF]/70' : 'text-[#1C1B19]/65'
          }`}
        >
          {timeToFixLabel}
        </div>
      </div>
    </div>
  );
}

export interface ApartmentHealthItem {
  id: string;
  code: string;
  name: string;
  healthPct: number;
  tone: GuestMoodTone;
  statusLabel: string;
}

/**
 * Hospitality Honours (Team only): embossed seals + thin health rings per apartment.
 */
export function HospitalityHonoursBar({
  unaskedStreak = 12,
  savesThisWeek = 9,
  apartments,
  dark = false,
}: {
  unaskedStreak?: number;
  savesThisWeek?: number;
  apartments: ApartmentHealthItem[];
  dark?: boolean;
}) {
  const strokeFor = (tone: GuestMoodTone) =>
    tone === 'sage' ? '#7A9A82' : tone === 'ochre' ? '#C99A4B' : '#B5533C';

  return (
    <section
      className={`p-6 rounded-[20px] border flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${
        dark
          ? 'bg-night-surface border-ivory/10'
          : 'bg-stone border-ink/8'
      }`}
    >
      {/* Embossed Brass Seals */}
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={`px-5 py-3 rounded-[16px] border flex items-center gap-3.5 ${
            dark
              ? 'bg-[#121212] border-[#B08D57]/35'
              : 'bg-[#F7F4EF] border-[#B08D57]/35'
          }`}
        >
          <div className="w-9 h-9 rounded-full border border-[#B08D57] flex items-center justify-center shrink-0">
            <span className="font-display text-sm font-semibold text-[#B08D57] tabular-nums">
              {unaskedStreak}
            </span>
          </div>
          <div>
            <div className="label-sc text-xs text-[#B08D57]">Hospitality Honour</div>
            <div
              className={`font-display text-base font-medium tabular-nums ${
                dark ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
              }`}
            >
              Unasked · {unaskedStreak} stays in a row
            </div>
          </div>
        </div>

        <div
          className={`px-5 py-3 rounded-[16px] border flex items-center gap-3.5 ${
            dark
              ? 'bg-[#121212] border-[#B08D57]/35'
              : 'bg-[#F7F4EF] border-[#B08D57]/35'
          }`}
        >
          <div className="w-9 h-9 rounded-full border border-[#B08D57] flex items-center justify-center shrink-0">
            <span className="font-display text-sm font-semibold text-[#B08D57] tabular-nums">
              {savesThisWeek}
            </span>
          </div>
          <div>
            <div className="label-sc text-xs text-[#B08D57]">Quiet Recovery</div>
            <div
              className={`font-display text-base font-medium tabular-nums ${
                dark ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
              }`}
            >
              Saves this week · {savesThisWeek}
            </div>
          </div>
        </div>
      </div>

      {/* Thin Health Rings per Apartment */}
      <div className="flex flex-wrap items-center gap-5">
        {apartments.map((apt) => {
          const r = 17;
          const circ = 2 * Math.PI * r;
          const offset = circ * (1 - Math.max(0.1, Math.min(1, apt.healthPct / 100)));
          const color = strokeFor(apt.tone);
          return (
            <div key={apt.id} className="inline-flex items-center gap-3">
              <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 40 40"
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="20"
                    cy="20"
                    r={r}
                    fill="none"
                    stroke={dark ? 'rgba(247,244,239,0.12)' : 'rgba(28,27,25,0.1)'}
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="20"
                    cy="20"
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={offset}
                    style={{ transition: 'stroke 500ms ease-out, stroke-dashoffset 500ms ease-out' }}
                  />
                </svg>
                <span
                  className={`absolute text-[11px] font-medium tabular-nums ${
                    dark ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
                  }`}
                >
                  {apt.healthPct}
                </span>
              </div>
              <div>
                <div
                  className={`text-sm font-medium leading-tight ${
                    dark ? 'text-[#F7F4EF]' : 'text-[#1C1B19]'
                  }`}
                >
                  {apt.code}
                </div>
                <div className="label-sc text-xs" style={{ color }}>
                  {apt.statusLabel}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
