import { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { UnifiedInboxController } from '../hooks/useUnifiedInbox';
import { CountUpNumber } from './LuxuryConciergePrimitives';
import { ProductDelightView } from './ProductDelightView';
import { SharedStayTimelineCard } from './SharedStayTimelineCard';
import { ViewModeSwitch } from './ViewModeContext';

const OWNER_CARE_PHOTO = '/src/assets/images/owner_care_proof_apartment_1795941144427.jpg';

interface OwnerUnifiedViewProps {
  inbox: UnifiedInboxController;
  onSwitchTab: (tab: 'guest' | 'team' | 'owner') => void;
}

export function OwnerUnifiedView({ inbox, onSwitchTab }: OwnerUnifiedViewProps) {
  const [subView, setSubView] = useState<'yield' | 'care_proof'>('yield');

  const overview = inbox.overview;
  const selectedStay = inbox.selectedStay;

  if (inbox.isLoading || !overview || !selectedStay) {
    return (
      <div className="max-w-7xl mx-auto py-20 text-center text-[18px] text-[#1C1B19]/60">
        Preparing your Owner Portfolio...
      </div>
    );
  }

  const metrics = overview.portfolioMetrics;
  const providerPrevention = overview.learningLoop.filter(
    (item) => item.kind === 'provider_pattern_prevented' || item.kind === 'issue_resolved'
  );

  return (
    <div className="max-w-7xl mx-auto space-y-8 luxury-enter">
      {/* Editorial Owner Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#1C1B19]/8">
        <div className="space-y-2 max-w-2xl">
          <div className="label-sc text-sm text-[#B08D57]">
            Arbio Owner Portfolio · Peace of Mind &amp; Yield
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-normal tracking-tight text-[#1C1B19] leading-[1.12]">
            Homes cared for. Value quietly compounded.
          </h1>
          <p className="text-[18px] leading-relaxed text-[#1C1B19]/70">
            See every euro earned through thoughtful extras, protected through swift care, and saved through direct returning guests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ViewModeSwitch compact />
          <div className="inline-flex items-center p-1.5 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[16px] text-sm font-medium">
          <button
            type="button"
            onClick={() => setSubView('yield')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'yield'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Yield &amp; Stays
          </button>
          <button
            type="button"
            onClick={() => setSubView('care_proof')}
            className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors ${
              subView === 'care_proof'
                ? 'bg-[#1C1B19] text-[#F7F4EF]'
                : 'text-[#1C1B19]/65 hover:text-[#1C1B19]'
            }`}
          >
            Monthly Care Proof
          </button>
          </div>
        </div>
      </div>

      {subView === 'care_proof' ? (
        <ProductDelightView initialTab="owner" embedded />
      ) : (
        <div className="space-y-8">
          {/* ONE HERO ELEMENT: Full-Bleed Care Proof Photography + >=56px Fraunces Net Value */}
          <section className="rounded-[20px] overflow-hidden border border-[#1C1B19]/8 bg-[#FBF9F5]">
            <div className="relative min-h-[260px] sm:min-h-[300px] flex flex-col justify-end">
              <img
                src={OWNER_CARE_PHOTO}
                alt="Inspected Berlin apartment care proof"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(28,27,25,0.18) 0%, rgba(28,27,25,0.68) 60%, rgba(28,27,25,0.9) 100%)',
                }}
              />
              <div className="relative z-10 p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8 text-[#F7F4EF]">
                <div className="space-y-2 max-w-xl">
                  <div className="label-sc text-sm text-[#B08D57]">
                    Asset Stewardship · Berlin Portfolio
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-normal leading-tight">
                    {metrics.recurringIssuesPreventedCount} recurring provider faults prevented before arrival.
                  </h2>
                  <p className="text-[18px] text-[#F7F4EF]/80">
                    Average guest delight sits at {metrics.averageDelightScore.toFixed(1)} out of 10 with transparent, capped recovery gestures.
                  </p>
                </div>

                <div className="lg:text-right shrink-0">
                  <div className="label-sc text-sm text-[#F7F4EF]/70">
                    Portfolio Net Value Created
                  </div>
                  <div className="font-display text-[56px] sm:text-[64px] leading-none font-normal text-[#F7F4EF] mt-2">
                    <CountUpNumber value={metrics.totalNetValueCreatedEur} prefix="+€" />
                  </div>
                  <div className="mt-2 text-sm text-[#B08D57] tabular-nums">
                    €{metrics.totalOtaCommissionSavedEur} saved in OTA commissions
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet 3-Column Metric Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#1C1B19]/8 bg-[#FBF9F5]">
              <div className="p-6">
                <div className="label-sc text-xs text-[#1C1B19]/55">Revenue Generated</div>
                <div className="mt-2 font-display text-4xl font-normal text-[#7A9A82]">
                  <CountUpNumber value={metrics.totalRevenueGeneratedEur} prefix="+€" />
                </div>
                <div className="mt-1 text-base text-[#1C1B19]/65">
                  Early check-ins, extensions, and direct rebookings
                </div>
              </div>
              <div className="p-6">
                <div className="label-sc text-xs text-[#1C1B19]/55">Revenue Protected</div>
                <div className="mt-2 font-display text-4xl font-normal text-[#B08D57]">
                  <CountUpNumber value={metrics.totalRevenueProtectedEur} prefix="+€" />
                </div>
                <div className="mt-1 text-base text-[#1C1B19]/65">
                  Refunds avoided through sub-60-minute recovery
                </div>
              </div>
              <div className="p-6">
                <div className="label-sc text-xs text-[#1C1B19]/55">Recovery Spend</div>
                <div className="mt-2 font-display text-4xl font-normal text-[#C99A4B]">
                  {metrics.totalRecoveryCostEur > 0 ? `-€${metrics.totalRecoveryCostEur}` : '€0'}
                </div>
                <div className="mt-1 text-base text-[#1C1B19]/65">
                  Every gesture above €25 requires human approval
                </div>
              </div>
            </div>
          </section>

          {/* 2-Column Stay-by-Stay Yield + Prevented Issues */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 bg-[#FBF9F5] border border-[#1C1B19]/8 rounded-[20px] overflow-hidden">
              <div className="px-6 py-5 border-b border-[#1C1B19]/8">
                <div className="label-sc text-xs text-[#B08D57]">Shared Stay Ledger</div>
                <h2 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
                  Stay-by-Stay Yield Breakdown
                </h2>
              </div>

              <div className="divide-y divide-[#1C1B19]/8">
                {overview.stays.map((stay) => {
                  const isSelected = stay.stayId === selectedStay.stayId;
                  const nv = stay.netStayValue;
                  return (
                    <button
                      key={stay.stayId}
                      type="button"
                      onClick={() => inbox.setSelectedStayId(stay.stayId)}
                      className={`w-full text-left px-6 py-5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#EFEAE2]/75' : 'bg-[#FBF9F5] hover:bg-[#F7F4EF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-display text-xl font-medium text-[#1C1B19]">
                            {stay.propertyName}{' '}
                            <span className="font-sans text-sm font-normal text-[#1C1B19]/55">
                              · {stay.apartmentCode}
                            </span>
                          </div>
                          <div className="mt-1 text-base text-[#1C1B19]/65">
                            {stay.guestName} · {stay.checkInDate} → {stay.checkOutDate} · Delight{' '}
                            {stay.delightScore.toFixed(1)}/10
                          </div>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="font-display text-2xl text-[#7A9A82]">
                            {nv.netValueCreatedEur >= 0
                              ? `+€${nv.netValueCreatedEur}`
                              : `-€${Math.abs(nv.netValueCreatedEur)}`}
                          </div>
                          <div className="text-sm text-[#1C1B19]/55">
                            Gen +€{nv.revenueGeneratedEur} · Prot +€{nv.revenueProtectedEur}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Prevented Issues & Stewardship */}
            <div className="lg:col-span-5 bg-[#EFEAE2] border border-[#1C1B19]/8 rounded-[20px] p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <div className="label-sc text-xs text-[#B08D57]">Preventive Care</div>
                  <h2 className="mt-1 font-display text-2xl font-normal text-[#1C1B19]">
                    Issues Stopped Early
                  </h2>
                </div>

                <div className="space-y-3">
                  {providerPrevention.slice(0, 3).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 rounded-[16px] bg-[#FBF9F5] border border-[#1C1B19]/8 space-y-1.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-lg font-medium text-[#1C1B19]">
                          {rec.title}
                        </span>
                        <span className="text-sm font-medium text-[#7A9A82] shrink-0">
                          {rec.impactLabel}
                        </span>
                      </div>
                      <p className="text-base text-[#1C1B19]/70 leading-relaxed">{rec.insight}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#1C1B19]/10 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-2 text-[#7A9A82] font-medium">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                  <span>All gestures capped &amp; transparent</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSubView('care_proof')}
                  className="font-medium text-[#1C1B19] hover:text-[#B08D57] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Monthly Digest</span>
                  <ArrowRight className="w-4 h-4 text-[#B08D57]" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>

          <SharedStayTimelineCard
            stay={selectedStay}
            perspective="owner"
            onSwitchToTab={onSwitchTab}
          />

          <div className="p-5 rounded-[20px] bg-[#FBF9F5] border border-[#1C1B19]/8 flex flex-wrap items-center justify-between gap-3 text-base text-[#1C1B19]/75">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#7A9A82]" strokeWidth={1.5} />
              <span>
                Every recovery gesture above €25 requires host approval and appears in the shared stay ledger.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab('team')}
              className="font-medium text-[#B08D57] hover:text-[#1C1B19] cursor-pointer"
            >
              Review live approvals in Team →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
