import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  InboxChannel,
  ReplyCardDraft,
  UnifiedInboxOverviewPayload,
  UnifiedStayRecord,
} from '../../shared/inboxTypes';
import type { Incident } from '../../shared/types';
import {
  evaluateStayBasicExpectations,
  filterRenderableRevenueCards,
  guardDraftResponse,
  isRevenueOrUpsellCard,
  type DraftResponseGuardResult,
  type FixDelightEarnMiddlewareResult,
} from '../middleware/fixDelightEarnMiddleware';

export interface FixDelightEarnMiddlewareInput {
  stay?: UnifiedStayRecord | null;
  activeIncident?: Incident | null;
  incidents?: Incident[];
  propertyId?: string;
  reservationId?: string;
  guestName?: string;
  apartmentCode?: string;
  draftText?: string;
  actionCards?: ReplyCardDraft[];
  /** Optional map of critical operational status flags; every flag must be 'resolved' to unlock Earn cards */
  criticalStatusFlags?: Record<string, string>;
}

export interface FixDelightEarnMiddlewareOutput {
  gate: FixDelightEarnMiddlewareResult;
  draftGuard: DraftResponseGuardResult;
  allCriticalFlagsResolved: boolean;
  unresolvedCriticalFlags: string[];
  canRenderRevenueActionCards: boolean;
  visibleActionCards: ReplyCardDraft[];
  blockedActionCards: Array<{ card: ReplyCardDraft; reason: string }>;
}

/**
 * Fix → Delight → Earn middleware for Unified Inbox & GuestChannelPanel response drafting.
 * Inspects the stay object, operational incidents, and critical status flags to identify any
 * active 'Basic' expectation failures and blocks revenue/upsell action cards (and upsell draft copy)
 * until all critical status flags are marked as 'resolved'.
 */
export function fixDelightEarnMiddleware(
  input: FixDelightEarnMiddlewareInput
): FixDelightEarnMiddlewareOutput {
  const {
    stay = null,
    activeIncident = null,
    incidents = [],
    propertyId,
    reservationId,
    guestName,
    apartmentCode,
    draftText = '',
    actionCards,
    criticalStatusFlags,
  } = input;

  const baseGate = evaluateStayBasicExpectations({
    stay,
    activeIncident,
    incidents,
    propertyId,
    reservationId,
    draftText,
  });

  // Verify every explicit critical status flag is strictly marked 'resolved'
  const unresolvedCriticalFlags: string[] = [...baseGate.basicFailures];
  if (criticalStatusFlags) {
    for (const [flagName, statusValue] of Object.entries(criticalStatusFlags)) {
      if (statusValue.trim().toLowerCase() !== 'resolved') {
        const flagIssue = `Critical status flag "${flagName}" is "${statusValue}" (must be "resolved")`;
        if (!unresolvedCriticalFlags.includes(flagIssue)) {
          unresolvedCriticalFlags.push(flagIssue);
        }
      }
    }
  }

  const allCriticalFlagsResolved = unresolvedCriticalFlags.length === 0;
  const gate: FixDelightEarnMiddlewareResult = allCriticalFlagsResolved
    ? baseGate
    : {
        phase: 'fix',
        hasBasicExpectationFailure: true,
        basicFailures: unresolvedCriticalFlags,
        allowDelighter: false,
        canRenderRevenueActionCards: false,
        suppressionReason:
          baseGate.suppressionReason ||
          `Fix → Delight → Earn blocked revenue & upsell cards: ${unresolvedCriticalFlags[0]}.`,
      };

  const canRenderRevenueActionCards =
    allCriticalFlagsResolved && gate.canRenderRevenueActionCards;

  const draftGuard = guardDraftResponse({
    draftText,
    guestName: guestName ?? stay?.guestName,
    apartmentCode: apartmentCode ?? stay?.apartmentCode,
    gate,
  });

  const candidateCards = actionCards ?? stay?.replyCards ?? [];
  const visibleActionCards: ReplyCardDraft[] = [];
  const blockedActionCards: Array<{ card: ReplyCardDraft; reason: string }> = [];

  for (const card of candidateCards) {
    if (!isRevenueOrUpsellCard(card)) {
      visibleActionCards.push(card);
      continue;
    }
    const cardPaused =
      card.status === 'paused_for_basic_fix' ||
      card.offer?.status === 'paused_for_basic_fix';
    if (!canRenderRevenueActionCards || cardPaused) {
      blockedActionCards.push({
        card,
        reason:
          gate.suppressionReason ||
          card.offersSuppressedReason ||
          'Revenue/upsell action card blocked until all Basic expectations and critical flags are resolved.',
      });
    } else {
      visibleActionCards.push(card);
    }
  }

  return {
    gate,
    draftGuard,
    allCriticalFlagsResolved,
    unresolvedCriticalFlags,
    canRenderRevenueActionCards,
    visibleActionCards,
    blockedActionCards,
  };
}

export type SophiaDemoBeat =
  | 'reset'
  | 'beat1_early_checkin'
  | 'beat2_heating_recovery'
  | 'beat3_checkout_rebook';

export type PendingReplyCardItem = ReplyCardDraft & {
  guestName: string;
  propertyName: string;
};

export interface UnifiedInboxController {
  overview: UnifiedInboxOverviewPayload | null;
  selectedStayId: string;
  selectedStay: UnifiedStayRecord | null;
  setSelectedStayId: (stayId: string) => void;
  selectedStayGate: FixDelightEarnMiddlewareResult | null;
  canRenderRevenueActionCards: boolean;
  visiblePendingReplyCards: PendingReplyCardItem[];
  suppressedRevenueCards: Array<{ card: PendingReplyCardItem; reason: string }>;
  getStayGate: (stayId: string) => FixDelightEarnMiddlewareResult | null;
  applyFixDelightEarnMiddleware: (
    input: Omit<FixDelightEarnMiddlewareInput, 'incidents'>
  ) => FixDelightEarnMiddlewareOutput;
  canRenderOfferCard: (stay: UnifiedStayRecord, card: ReplyCardDraft) => boolean;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  sendGuestMessage: (input: {
    stayId: string;
    channel: InboxChannel;
    text: string;
  }) => Promise<boolean>;
  decideReplyCard: (
    replyCardId: string,
    decision: 'approve' | 'reject',
    opts?: { approvedBy?: string; autoGuestAccept?: boolean }
  ) => Promise<boolean>;
  recordOfferOutcome: (
    stayId: string,
    offerId: string,
    outcome: 'accepted' | 'declined'
  ) => Promise<boolean>;
  resolveProblem: (
    stayId: string,
    opts?: { resolutionMinutes?: number; recoveryCostEur?: number; protectedEur?: number }
  ) => Promise<boolean>;
  runSophiaBeat: (beat: SophiaDemoBeat) => Promise<boolean>;
  resetInbox: () => Promise<boolean>;
}

export function useUnifiedInbox(
  defaultStayId = 'stay-sophia-berlin',
  operationalIncidents: Incident[] = []
): UnifiedInboxController {
  const [overview, setOverview] = useState<UnifiedInboxOverviewPayload | null>(null);
  const [selectedStayId, setSelectedStayId] = useState<string>(defaultStayId);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/v1/inbox/overview');
      if (!res.ok) {
        throw new Error(`Unable to load inbox overview (${res.status})`);
      }
      const data = (await res.json()) as UnifiedInboxOverviewPayload;
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Arbio Inbox API.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const staysById = useMemo(() => {
    const map = new Map<string, UnifiedStayRecord>();
    for (const stay of overview?.stays ?? []) {
      map.set(stay.stayId, stay);
    }
    return map;
  }, [overview]);

  const selectedStay =
    staysById.get(selectedStayId) ?? overview?.stays[0] ?? null;

  const applyFixDelightEarnMiddleware = useCallback(
    (input: Omit<FixDelightEarnMiddlewareInput, 'incidents'>): FixDelightEarnMiddlewareOutput =>
      fixDelightEarnMiddleware({
        ...input,
        incidents: operationalIncidents,
      }),
    [operationalIncidents]
  );

  const getStayGate = useCallback(
    (stayId: string): FixDelightEarnMiddlewareResult | null => {
      const stay = staysById.get(stayId);
      if (!stay) return null;
      return applyFixDelightEarnMiddleware({ stay }).gate;
    },
    [staysById, applyFixDelightEarnMiddleware]
  );

  const selectedStayGate = useMemo(
    () => (selectedStay ? applyFixDelightEarnMiddleware({ stay: selectedStay }).gate : null),
    [selectedStay, applyFixDelightEarnMiddleware]
  );

  const canRenderRevenueActionCards = Boolean(selectedStayGate?.canRenderRevenueActionCards);

  const { visiblePendingReplyCards, suppressedRevenueCards } = useMemo(() => {
    const pending = overview?.pendingReplyCards ?? [];
    const filtered = filterRenderableRevenueCards({
      cards: pending,
      staysById,
      incidents: operationalIncidents,
    });
    return {
      visiblePendingReplyCards: filtered.allowedCards,
      suppressedRevenueCards: filtered.suppressedCards,
    };
  }, [overview, staysById, operationalIncidents]);

  const canRenderOfferCard = useCallback(
    (stay: UnifiedStayRecord, card: ReplyCardDraft): boolean => {
      const result = applyFixDelightEarnMiddleware({
        stay,
        actionCards: [card],
      });
      return result.visibleActionCards.length === 1;
    },
    [applyFixDelightEarnMiddleware]
  );

  const runMutation = useCallback(
    async (url: string, body?: Record<string, unknown>): Promise<boolean> => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        });
        const payload = (await res.json()) as {
          overview?: UnifiedInboxOverviewPayload;
          message?: string;
        };
        if (!res.ok) {
          throw new Error(payload.message || `Action failed (${res.status})`);
        }
        if (payload.overview) {
          setOverview(payload.overview);
        } else {
          await refresh();
        }
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Action could not be completed.');
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [refresh]
  );

  const sendGuestMessage = useCallback(
    async (input: { stayId: string; channel: InboxChannel; text: string }) => {
      return runMutation('/api/v1/inbox/messages', input);
    },
    [runMutation]
  );

  const decideReplyCard = useCallback(
    async (
      replyCardId: string,
      decision: 'approve' | 'reject',
      opts?: { approvedBy?: string; autoGuestAccept?: boolean }
    ) => {
      // Client-side Fix-Delight-Earn middleware guard before approving any revenue/upsell action
      if (decision === 'approve' && overview) {
        for (const stay of overview.stays) {
          const card = stay.replyCards.find((rc) => rc.id === replyCardId);
          if (card && isRevenueOrUpsellCard(card)) {
            const gate = evaluateStayBasicExpectations({
              stay,
              incidents: operationalIncidents,
            });
            if (!gate.canRenderRevenueActionCards) {
              setError(
                gate.suppressionReason ||
                  'Fix → Delight → Earn blocked revenue action while a Basic issue is open.'
              );
              return false;
            }
          }
        }
      }

      return runMutation(`/api/v1/inbox/reply-cards/${encodeURIComponent(replyCardId)}/decide`, {
        decision,
        approvedBy: opts?.approvedBy ?? 'Hannah K. (Ops Lead)',
        autoGuestAccept: opts?.autoGuestAccept ?? false,
      });
    },
    [overview, operationalIncidents, runMutation]
  );

  const recordOfferOutcome = useCallback(
    async (stayId: string, offerId: string, outcome: 'accepted' | 'declined') => {
      // Client-side Fix-Delight-Earn middleware guard before accepting any paid upsell
      if (outcome === 'accepted') {
        const stay = staysById.get(stayId);
        const card = stay?.replyCards.find((rc) => rc.offer?.id === offerId);
        if (stay && card && isRevenueOrUpsellCard(card)) {
          const gate = evaluateStayBasicExpectations({
            stay,
            incidents: operationalIncidents,
          });
          if (!gate.canRenderRevenueActionCards) {
            setError(
              gate.suppressionReason ||
                'Fix → Delight → Earn blocked offer acceptance while a Basic issue is open.'
            );
            return false;
          }
        }
      }

      return runMutation(
        `/api/v1/inbox/stays/${encodeURIComponent(stayId)}/offers/${encodeURIComponent(offerId)}/outcome`,
        { outcome }
      );
    },
    [staysById, operationalIncidents, runMutation]
  );

  const resolveProblem = useCallback(
    async (
      stayId: string,
      opts?: { resolutionMinutes?: number; recoveryCostEur?: number; protectedEur?: number }
    ) => {
      return runMutation(
        `/api/v1/inbox/stays/${encodeURIComponent(stayId)}/problem/resolve`,
        opts ?? {}
      );
    },
    [runMutation]
  );

  const runSophiaBeat = useCallback(
    async (beat: SophiaDemoBeat) => {
      setSelectedStayId('stay-sophia-berlin');
      return runMutation('/api/v1/inbox/demo/sophia/beat', { beat });
    },
    [runMutation]
  );

  const resetInbox = useCallback(async () => {
    setSelectedStayId('stay-sophia-berlin');
    return runMutation('/api/v1/inbox/demo/reset');
  }, [runMutation]);

  return {
    overview,
    selectedStayId,
    selectedStay,
    setSelectedStayId,
    selectedStayGate,
    canRenderRevenueActionCards,
    visiblePendingReplyCards,
    suppressedRevenueCards,
    getStayGate,
    applyFixDelightEarnMiddleware,
    canRenderOfferCard,
    isLoading,
    isMutating,
    error,
    refresh,
    sendGuestMessage,
    decideReplyCard,
    recordOfferOutcome,
    resolveProblem,
    runSophiaBeat,
    resetInbox,
  };
}
