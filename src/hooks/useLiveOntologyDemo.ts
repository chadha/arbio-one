import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveDemoStateSnapshot,
  LiveEvalSuiteReport,
  PipelineRunTrace,
} from '../../shared/livePipelineTypes';

export interface LiveOntologyDemoController {
  snapshot: LiveDemoStateSnapshot | null;
  activeConversationId: string;
  setActiveConversationId: (id: string) => void;
  activeTraceId: string | null;
  setActiveTraceId: (id: string | null) => void;
  isLoading: boolean;
  isSending: boolean;
  isDeciding: boolean;
  streamConnected: boolean;
  error: string | null;
  sendSimulatorMessage: (input: {
    guestId: string;
    text: string;
    mediaUrl?: string;
  }) => Promise<PipelineRunTrace | null>;
  decideApproval: (
    actionId: string,
    decision: 'approve' | 'reject',
    actorName?: string
  ) => Promise<boolean>;
  resetLiveDemo: () => Promise<boolean>;
  runEvalSuite: (useGemini?: boolean) => Promise<LiveEvalSuiteReport | null>;
}

export function useLiveOntologyDemo(): LiveOntologyDemoController {
  const [snapshot, setSnapshot] = useState<LiveDemoStateSnapshot | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string>('conv-sophia');
  const [activeTraceId, setActiveTraceId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isDeciding, setIsDeciding] = useState<boolean>(false);
  const [streamConnected, setStreamConnected] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const loadSnapshot = useCallback(async (attempt = 0): Promise<void> => {
    try {
      const res = await fetch('/api/v1/live-demo/state');
      if (res.status === 429 || !res.ok) {
        if (attempt < 2) {
          setTimeout(() => {
            void loadSnapshot(attempt + 1);
          }, 1500 * (attempt + 1));
        }
        return;
      }
      const data = (await res.json()) as LiveDemoStateSnapshot;
      setSnapshot(data);
      setError(null);
      if (data.traces[0]) {
        setActiveTraceId((prev) => prev ?? data.traces[0].id);
      }
    } catch {
      if (attempt < 2) {
        setTimeout(() => {
          void loadSnapshot(attempt + 1);
        }, 1500 * (attempt + 1));
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();

    const es = new EventSource('/api/v1/live-demo/stream');
    esRef.current = es;

    es.onopen = () => {
      setStreamConnected(true);
    };

    es.onerror = () => {
      setStreamConnected(false);
    };

    es.addEventListener('init', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as LiveDemoStateSnapshot;
        setSnapshot(data);
        setError(null);
        setIsLoading(false);
        setStreamConnected(true);
        if (data.traces[0]) {
          setActiveTraceId((prev) => prev ?? data.traces[0].id);
        }
      } catch {
        // ignore malformed frame
      }
    });

    es.addEventListener('trace:started', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          trace: PipelineRunTrace;
          conversation: LiveDemoStateSnapshot['conversations'][number];
        };
        setActiveTraceId(payload.trace.id);
        setActiveConversationId(payload.trace.conversationId);
        setSnapshot((prev) => {
          if (!prev) return prev;
          const existsTrace = prev.traces.some((t) => t.id === payload.trace.id);
          const nextTraces = existsTrace
            ? prev.traces.map((t) => (t.id === payload.trace.id ? payload.trace : t))
            : [payload.trace, ...prev.traces].slice(0, 30);
          const nextConvs = prev.conversations.map((c) =>
            c.id === payload.conversation.id ? payload.conversation : c
          );
          return { ...prev, traces: nextTraces, conversations: nextConvs };
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('stage:updated', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          traceId: string;
          trace: PipelineRunTrace;
        };
        setActiveTraceId(payload.traceId);
        setSnapshot((prev) => {
          if (!prev) return prev;
          const exists = prev.traces.some((t) => t.id === payload.traceId);
          const nextTraces = exists
            ? prev.traces.map((t) => (t.id === payload.traceId ? payload.trace : t))
            : [payload.trace, ...prev.traces].slice(0, 30);
          return { ...prev, traces: nextTraces };
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('trace:completed', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          trace: PipelineRunTrace;
          snapshot: LiveDemoStateSnapshot;
        };
        setSnapshot(payload.snapshot);
        setActiveTraceId(payload.trace.id);
        setActiveConversationId(payload.trace.conversationId);
      } catch {
        // ignore
      }
    });

    es.addEventListener('approval:decided', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          snapshot: LiveDemoStateSnapshot;
        };
        setSnapshot(payload.snapshot);
      } catch {
        // ignore
      }
    });

    es.addEventListener('state:reset', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as LiveDemoStateSnapshot;
        setSnapshot(data);
        setActiveTraceId(null);
        setActiveConversationId('conv-sophia');
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [loadSnapshot]);

  const sendSimulatorMessage = useCallback(
    async (input: { guestId: string; text: string; mediaUrl?: string }) => {
      setIsSending(true);
      setError(null);
      try {
        const res = await fetch('/api/v1/live-demo/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const json = (await res.json()) as {
          trace?: PipelineRunTrace;
          snapshot?: LiveDemoStateSnapshot;
          message?: string;
        };
        if (!res.ok || !json.trace) {
          throw new Error(json.message || `Pipeline error (${res.status})`);
        }
        if (json.snapshot) setSnapshot(json.snapshot);
        setActiveTraceId(json.trace.id);
        setActiveConversationId(json.trace.conversationId);
        return json.trace;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send guest message.');
        return null;
      } finally {
        setIsSending(false);
      }
    },
    []
  );

  const decideApproval = useCallback(
    async (actionId: string, decision: 'approve' | 'reject', actorName?: string) => {
      setIsDeciding(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/live-demo/approvals/${actionId}/decide`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, actorName }),
        });
        const json = (await res.json()) as {
          snapshot?: LiveDemoStateSnapshot;
          message?: string;
        };
        if (!res.ok) {
          throw new Error(json.message || `Approval failed (${res.status})`);
        }
        if (json.snapshot) setSnapshot(json.snapshot);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Approval action failed.');
        return false;
      } finally {
        setIsDeciding(false);
      }
    },
    []
  );

  const resetLiveDemo = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/v1/live-demo/reset', { method: 'POST' });
      const json = (await res.json()) as { snapshot?: LiveDemoStateSnapshot };
      if (!res.ok) throw new Error(`Reset failed (${res.status})`);
      if (json.snapshot) setSnapshot(json.snapshot);
      setActiveTraceId(null);
      setActiveConversationId('conv-sophia');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset live demo data.');
      return false;
    }
  }, []);

  const runEvalSuite = useCallback(async (useGemini = false) => {
    try {
      const res = await fetch('/api/v1/live-demo/eval/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useGemini }),
      });
      if (!res.ok) throw new Error(`Live test suite failed (${res.status})`);
      return (await res.json()) as LiveEvalSuiteReport;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live test suite error.');
      return null;
    }
  }, []);

  return {
    snapshot,
    activeConversationId,
    setActiveConversationId,
    activeTraceId,
    setActiveTraceId,
    isLoading,
    isSending,
    isDeciding,
    streamConnected,
    error,
    sendSimulatorMessage,
    decideApproval,
    resetLiveDemo,
    runEvalSuite,
  };
}
