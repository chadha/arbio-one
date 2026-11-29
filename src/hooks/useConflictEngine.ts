import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CleaningProvider,
  ConflictApartment,
  ConflictBooking,
  ConflictCustomer,
  ConflictOperationsAnalytics,
  ConflictPolicy,
  ConflictRealtimeEvent,
  ConflictTicket,
  LearningRecord,
} from '../../shared/conflictTypes';
import type { TrustGateCase, TrustGateProviderStatus } from '../../shared/trustgateTypes';

export interface ConflictContextPayload {
  customers: ConflictCustomer[];
  apartments: ConflictApartment[];
  bookings: ConflictBooking[];
  providers: CleaningProvider[];
  policies: ConflictPolicy[];
  demoPrompts: {
    ownerReference: string;
    guestDispute: string;
    guestLockout?: string;
    guestLocksmith?: string;
  };
  trustGateProvider?: TrustGateProviderStatus;
  analytics: ConflictOperationsAnalytics;
  learningRecords: LearningRecord[];
  relatedIncidents: {
    totalIncidents: number;
    providerPatterns: Array<{
      provider: CleaningProvider;
      incidentsLast30Days: number;
      slaBreachThresholdReached: boolean;
      incidents: Array<{
        id: string;
        apartmentName: string;
        title: string;
        occurredAt: string;
        status: string;
      }>;
      insight: string;
    }>;
    learningRecords: LearningRecord[];
  };
}

export function useConflictEngine() {
  const [context, setContext] = useState<ConflictContextPayload | null>(null);
  const [tickets, setTickets] = useState<ConflictTicket[]>([]);
  const [analytics, setAnalytics] = useState<ConflictOperationsAnalytics | null>(null);
  const [learningRecords, setLearningRecords] = useState<LearningRecord[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const upsertTicket = useCallback((incoming: ConflictTicket) => {
    setTickets((prev) => {
      const exists = prev.some((t) => t.id === incoming.id);
      if (exists) {
        return prev.map((t) => (t.id === incoming.id ? incoming : t));
      }
      return [incoming, ...prev];
    });
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [ctxRes, tktRes] = await Promise.all([
        fetch('/api/v1/conflicts/context'),
        fetch('/api/v1/tickets'),
      ]);
      if (!ctxRes.ok || !tktRes.ok) {
        throw new Error('Unable to load Conflict & Resolution Engine state.');
      }
      const ctxJson = (await ctxRes.json()) as ConflictContextPayload;
      const tktJson = (await tktRes.json()) as {
        items: ConflictTicket[];
        analytics: ConflictOperationsAnalytics;
      };
      setContext(ctxJson);
      setTickets(tktJson.items ?? []);
      setAnalytics(tktJson.analytics ?? ctxJson.analytics);
      setLearningRecords(ctxJson.learningRecords ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conflict data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Authoritative real-time WebSocket subscription (/ws/conflicts) with auto-reconnect
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/conflicts`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!disposed) setWsConnected(true);
        };

        ws.onmessage = (evt) => {
          try {
            const payload = JSON.parse(String(evt.data)) as ConflictRealtimeEvent;
            if (payload.ticket) {
              upsertTicket(payload.ticket);
            }
            if (payload.analytics) {
              setAnalytics(payload.analytics);
            }
            if (payload.learningRecords) {
              setLearningRecords(payload.learningRecords);
            }
            if (payload.type === 'conflict:reset') {
              setTickets([]);
              void refreshAll();
            } else if (payload.type === 'ticket:executed') {
              // Refresh related incidents & learning context after closure
              void refreshAll();
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (!disposed) {
            setWsConnected(false);
            reconnectTimer = window.setTimeout(connect, 2500);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [refreshAll, upsertTicket]);

  const submitComplaint = useCallback(
    async (params: {
      complaint: string;
      customerId: string;
      apartmentId?: string;
      bookingId?: string;
      channel?: 'chat' | 'voice';
    }): Promise<ConflictTicket | null> => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch('/api/v1/tickets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Arbio-Role': 'owner',
            'Idempotency-Key': `ui-ticket-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          },
          body: JSON.stringify(params),
        });
        const json = (await res.json()) as {
          ticket?: ConflictTicket;
          analytics?: ConflictOperationsAnalytics;
          message?: string;
          error?: string;
        };
        if (!res.ok || !json.ticket) {
          throw new Error(json.message || json.error || 'Could not submit complaint.');
        }
        upsertTicket(json.ticket);
        if (json.analytics) setAnalytics(json.analytics);
        return json.ticket;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Complaint submission failed.');
        return null;
      } finally {
        setIsMutating(false);
      }
    },
    [upsertTicket]
  );

  const sendFollowUpMessage = useCallback(
    async (ticketId: string, message: string, channel: 'chat' | 'voice' = 'chat') => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/tickets/${ticketId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Arbio-Role': 'owner' },
          body: JSON.stringify({ message, channel }),
        });
        const json = (await res.json()) as {
          ticket?: ConflictTicket;
          analytics?: ConflictOperationsAnalytics;
          message?: string;
        };
        if (!res.ok || !json.ticket) {
          throw new Error(json.message || 'Follow-up message failed.');
        }
        upsertTicket(json.ticket);
        if (json.analytics) setAnalytics(json.analytics);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send follow-up.');
      } finally {
        setIsMutating(false);
      }
    },
    [upsertTicket]
  );

  const approveTicket = useCallback(
    async (ticketId: string, payload: { notes?: string; modifiedCompensationEur?: number }) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/tickets/${ticketId}/approve`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Arbio-Role': 'ops_agent',
            'X-Arbio-Actor-Name': 'Lena Vogt (Operations Manager)',
          },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as {
          ticket?: ConflictTicket;
          analytics?: ConflictOperationsAnalytics;
          message?: string;
        };
        if (!res.ok || !json.ticket) {
          throw new Error(json.message || 'Approval failed.');
        }
        upsertTicket(json.ticket);
        if (json.analytics) setAnalytics(json.analytics);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Approval request failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [upsertTicket]
  );

  const rejectOrRequestEvidence = useCallback(
    async (ticketId: string, payload: { reason: string; requestMoreEvidence: boolean }) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/tickets/${ticketId}/reject`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Arbio-Role': 'ops_agent',
            'X-Arbio-Actor-Name': 'Lena Vogt (Operations Manager)',
          },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as {
          ticket?: ConflictTicket;
          analytics?: ConflictOperationsAnalytics;
          message?: string;
        };
        if (!res.ok || !json.ticket) {
          throw new Error(json.message || 'Decision update failed.');
        }
        upsertTicket(json.ticket);
        if (json.analytics) setAnalytics(json.analytics);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to update ticket decision.');
      } finally {
        setIsMutating(false);
      }
    },
    [upsertTicket]
  );

  const executeTicket = useCallback(
    async (ticketId: string) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/tickets/${ticketId}/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Arbio-Role': 'ops_agent',
            'X-Arbio-Actor-Name': 'Lena Vogt (Operations Manager)',
            'Idempotency-Key': `exec-${ticketId}-${Date.now()}`,
          },
          body: JSON.stringify({}),
        });
        const json = (await res.json()) as {
          ticket?: ConflictTicket;
          analytics?: ConflictOperationsAnalytics;
          learningRecord?: LearningRecord;
          message?: string;
        };
        if (!res.ok || !json.ticket) {
          throw new Error(json.message || 'Execution failed.');
        }
        upsertTicket(json.ticket);
        if (json.analytics) setAnalytics(json.analytics);
        if (json.learningRecord) {
          setLearningRecords((prev) => [
            json.learningRecord!,
            ...prev.filter((r) => r.id !== json.learningRecord!.id),
          ]);
        }
        await refreshAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Execution request failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll, upsertTicket]
  );

  const initiateTrustGateVerification = useCallback(
    async (incidentId: string) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch('/api/v1/trustgate/verifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Arbio-Role': 'customer' },
          body: JSON.stringify({ incidentId }),
        });
        const json = (await res.json()) as {
          trustGateCase?: TrustGateCase;
          duplicateReused?: boolean;
          serviceUnavailable?: boolean;
          errorMessage?: string;
          sandboxTestOtpHint?: string;
          message?: string;
        };
        await refreshAll();
        if (!res.ok && !json.serviceUnavailable) {
          throw new Error(json.message || json.errorMessage || 'Unable to initiate verification.');
        }
        return {
          duplicateReused: json.duplicateReused,
          serviceUnavailable: json.serviceUnavailable,
          errorMessage: json.errorMessage,
          sandboxTestOtpHint: json.sandboxTestOtpHint,
        };
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to initiate verification.');
        return null;
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll]
  );

  const triggerTrustGateVoiceFallback = useCallback(
    async (challengeId: string) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/trustgate/verifications/${encodeURIComponent(challengeId)}/fallback-voice`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Arbio-Role': 'customer' },
          }
        );
        const json = (await res.json()) as { message?: string };
        if (!res.ok) {
          throw new Error(json.message || 'Voice fallback failed.');
        }
        await refreshAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to trigger voice fallback.');
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll]
  );

  const checkTrustGateOtp = useCallback(
    async (params: {
      challengeId: string;
      code: string;
      guestId: string;
      bookingId: string;
      incidentId: string;
      sessionId: string;
    }) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/trustgate/verifications/${encodeURIComponent(params.challengeId)}/check`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Arbio-Role': 'customer' },
            body: JSON.stringify({
              code: params.code,
              guestId: params.guestId,
              bookingId: params.bookingId,
              incidentId: params.incidentId,
              sessionId: params.sessionId,
              autoExecuteIfAuthorized: true,
            }),
          }
        );
        const json = (await res.json()) as {
          verified?: boolean;
          message?: string;
          trustGateCase?: TrustGateCase;
        };
        await refreshAll();
        return {
          verified: Boolean(json.verified),
          message:
            json.message ||
            (json.verified ? 'Identity verified.' : 'Verification could not be completed.'),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OTP verification request failed.';
        setError(msg);
        return { verified: false, message: msg };
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll]
  );

  const approveTrustGateCase = useCallback(
    async (incidentId: string, decision: 'approved' | 'denied', reason: string) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/trustgate/cases/${encodeURIComponent(incidentId)}/approve`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Arbio-Role': 'ops_agent',
              'X-Arbio-Actor-Name': 'Lena Vogt (Operations Manager)',
            },
            body: JSON.stringify({ decision, reason }),
          }
        );
        const json = (await res.json()) as { message?: string };
        if (!res.ok) {
          throw new Error(json.message || 'Unable to record TrustGate approval.');
        }
        await refreshAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Approval request failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll]
  );

  const executeTrustGateCase = useCallback(
    async (incidentId: string) => {
      setIsMutating(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/trustgate/cases/${encodeURIComponent(incidentId)}/execute`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Arbio-Role': 'ops_agent',
              'X-Arbio-Actor-Name': 'Lena Vogt (Operations Manager)',
            },
            body: JSON.stringify({}),
          }
        );
        const json = (await res.json()) as { message?: string };
        if (!res.ok) {
          throw new Error(json.message || 'Operational execution blocked.');
        }
        await refreshAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Operational execution failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [refreshAll]
  );

  const resetConflicts = useCallback(async () => {
    setIsMutating(true);
    setError(null);
    try {
      await fetch('/api/v1/conflicts/reset', {
        method: 'POST',
        headers: { 'X-Arbio-Role': 'admin' },
      });
      await refreshAll();
    } finally {
      setIsMutating(false);
    }
  }, [refreshAll]);

  return {
    context,
    tickets,
    analytics,
    learningRecords,
    wsConnected,
    isLoading,
    isMutating,
    error,
    refreshAll,
    submitComplaint,
    sendFollowUpMessage,
    approveTicket,
    rejectOrRequestEvidence,
    executeTicket,
    initiateTrustGateVerification,
    triggerTrustGateVoiceFallback,
    checkTrustGateOtp,
    approveTrustGateCase,
    executeTrustGateCase,
    resetConflicts,
  };
}
