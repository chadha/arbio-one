import { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, Plus, RotateCcw } from 'lucide-react';
import type {
  AnalyticsSummary,
  AuditEvent,
  Building,
  CognitiveMemoryStatus,
  DemoScenario,
  EvalSuiteSummary,
  EvidenceAttachment,
  ExecutiveQueryResponse,
  Incident,
  KnowledgeRecord,
  OnboardingGapScanResult,
  OperationalGraphSnapshot,
  OwnerCopilotResponse,
  PmsPlatform,
  PreventiveRecommendation,
  Property,
  PropertyCommercialMetrics,
  ProviderStatus,
  RecurrenceCluster,
  Reservation,
  ResolutionAnalyticsSummary,
  Team,
  Technician,
  Ticket,
  TribalMemoryCard,
  WorkOrder,
} from '../shared/types';
import { ArbioOnePlaybookView } from './components/ArbioOnePlaybookView';
import { CommandCenterView } from './components/CommandCenterView';
import { ConflictExperienceView } from './components/ConflictExperienceView';
import { ConflictOperationsCockpitView } from './components/ConflictOperationsCockpitView';
import { EvaluationLabView } from './components/EvaluationLabView';
import { useFirebase } from './components/FirebaseProvider';
import { GuestChannelPanel } from './components/GuestChannelPanel';
import { IntelligencePanel } from './components/IntelligencePanel';
import { KnowledgeGraphView } from './components/KnowledgeGraphView';
import { OntologyFactoryView } from './components/OntologyFactoryView';
import { OperationsPanel } from './components/OperationsPanel';
import { OwnerIntelligenceView } from './components/OwnerIntelligenceView';
import { PortfolioAnalyticsView } from './components/PortfolioAnalyticsView';
import { PredictiveIntelligenceView } from './components/PredictiveIntelligenceView';
import { GuestExperienceUnifiedView } from './components/GuestExperienceUnifiedView';
import { TeamInboxCockpitView } from './components/TeamInboxCockpitView';
import { OwnerUnifiedView } from './components/OwnerUnifiedView';
import { Sidebar, type WorkspaceView } from './components/Sidebar';
import { TechnicianWorkspaceView } from './components/TechnicianWorkspaceView';
import { ViewModeProvider, ViewModeSwitch, useViewMode } from './components/ViewModeContext';
import { syncAuditEventToFirestore } from './firebase';
import { useConflictEngine } from './hooks/useConflictEngine';
import { useLiveOntologyDemo } from './hooks/useLiveOntologyDemo';
import { useUnifiedInbox } from './hooks/useUnifiedInbox';
import { MemoryService } from './services/MemoryService';

interface BootstrapPayload {
  providers: ProviderStatus[];
  cognitiveMemory: CognitiveMemoryStatus;
  buildings: Building[];
  teams: Team[];
  properties: Property[];
  reservations: Reservation[];
  technicians: Technician[];
  tribalMemory: TribalMemoryCard[];
  incidents: Incident[];
  workOrders: WorkOrder[];
  knowledgeRecords: KnowledgeRecord[];
  preventiveRecommendations: PreventiveRecommendation[];
  auditEvents: AuditEvent[];
  preventiveTickets: Ticket[];
  scenarios: DemoScenario[];
  graph: OperationalGraphSnapshot;
  clusters: RecurrenceCluster[];
  commercialMetrics: PropertyCommercialMetrics[];
  evalSummary: EvalSuiteSummary;
  analytics: AnalyticsSummary;
  resolutionAnalytics: ResolutionAnalyticsSummary;
}

const VIEW_BREADCRUMBS: Record<WorkspaceView, string> = {
  command: 'Intelligence Command Center',
  desk: 'Incident Intelligence',
  technician: 'Technician Workspace',
  graph: 'Operational Knowledge Graph',
  predictive: 'Predictive Intelligence',
  owner: 'Owner & Commercial Intelligence',
  ops: 'Operations & Learning',
};

type RoleTab = 'guest' | 'team' | 'owner' | 'intelligence';
type IntelligenceSubView = 'evaluation' | 'ontology' | 'playbook' | 'platform';

interface ResolvedRoute {
  roleTab: RoleTab;
  intelligenceSub: IntelligenceSubView;
}

function resolveRouteFromPath(pathname: string): ResolvedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/guest' || clean === '/experience') {
    return { roleTab: 'guest', intelligenceSub: 'evaluation' };
  }
  if (clean === '/owner' || clean === '/delight') {
    return { roleTab: 'owner', intelligenceSub: 'evaluation' };
  }
  if (clean === '/evaluation' || clean === '/intelligence') {
    return { roleTab: 'intelligence', intelligenceSub: 'evaluation' };
  }
  if (clean === '/ontology') {
    return { roleTab: 'intelligence', intelligenceSub: 'ontology' };
  }
  if (clean === '/playbook') {
    return { roleTab: 'intelligence', intelligenceSub: 'playbook' };
  }
  if (clean === '/platform') {
    return { roleTab: 'intelligence', intelligenceSub: 'platform' };
  }
  if (clean === '/team' || clean === '/operations') {
    return { roleTab: 'team', intelligenceSub: 'evaluation' };
  }
  // Default landing opens the unified Team Inbox Cockpit (with Sophia 3-min demo & 4-lane inbox)
  return { roleTab: 'team', intelligenceSub: 'evaluation' };
}

export default function App() {
  return (
    <ViewModeProvider initialMode="story">
      <AppShell />
    </ViewModeProvider>
  );
}

function AppShell() {
  const { isEngineer } = useViewMode();
  const { user, signIn, signOut } = useFirebase();
  const conflictEngine = useConflictEngine();
  const liveDemo = useLiveOntologyDemo();
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const unifiedInbox = useUnifiedInbox('stay-sophia-berlin', data?.incidents ?? []);
  const initialRoute = resolveRouteFromPath(window.location.pathname);
  const [roleTab, setRoleTab] = useState<RoleTab>(initialRoute.roleTab);
  const [intelligenceSub, setIntelligenceSub] = useState<IntelligenceSubView>(
    initialRoute.intelligenceSub
  );
  const [guestPreferredSubView, setGuestPreferredSubView] = useState<'phone' | 'concierge'>('phone');
  const [teamPreferredSubView, setTeamPreferredSubView] = useState<'live_trace' | 'inbox'>('live_trace');
  const [selectedConflictTicketId, setSelectedConflictTicketId] = useState<string | null>(null);
  const [experiencePrefill, setExperiencePrefill] = useState<{
    engine: 'guest' | 'owner';
    message: string;
    nonce: number;
  } | null>(null);

  const navigateRoleTab = useCallback(
    (nextTab: RoleTab, opts?: { intelligenceSub?: IntelligenceSubView; ticketId?: string }) => {
      const nextSub = opts?.intelligenceSub ?? intelligenceSub;
      const targetPath =
        nextTab === 'guest'
          ? '/guest'
          : nextTab === 'team'
            ? '/team'
            : nextTab === 'owner'
              ? '/owner'
              : nextSub === 'ontology'
                ? '/ontology'
                : nextSub === 'playbook'
                  ? '/playbook'
                  : nextSub === 'platform'
                    ? '/platform'
                    : '/evaluation';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setRoleTab(nextTab);
      if (opts?.intelligenceSub) {
        setIntelligenceSub(opts.intelligenceSub);
      }
      if (opts?.ticketId) {
        setSelectedConflictTicketId(opts.ticketId);
      }
    },
    [intelligenceSub]
  );

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveRouteFromPath(window.location.pathname);
      setRoleTab(resolved.roleTab);
      setIntelligenceSub(resolved.intelligenceSub);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<WorkspaceView>('command');
  const [opsInitialTab, setOpsInitialTab] = useState<
    'workorders' | 'gapscanner' | 'memory' | 'analytics' | undefined
  >(undefined);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [isComposerMode, setIsComposerMode] = useState<boolean>(true);
  const [graphFocusText, setGraphFocusText] = useState<string | undefined>(undefined);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('');
  const [draftPropertyId, setDraftPropertyId] = useState<string>('');
  const [draftReservationId, setDraftReservationId] = useState<string>('');
  const [draftMessage, setDraftMessage] = useState<string>('');
  const [draftImageUrl, setDraftImageUrl] = useState<string>('');
  const [draftImageDataUrl, setDraftImageDataUrl] = useState<string | null>(null);

  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [memorySyncNotice, setMemorySyncNotice] = useState<string | null>(null);

  const [isQueryingExecutive, setIsQueryingExecutive] = useState<boolean>(false);
  const [executiveAnswer, setExecutiveAnswer] = useState<ExecutiveQueryResponse | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) {
        throw new Error(`Failed to initialize workspace (${res.status})`);
      }
      const payload = (await res.json()) as BootstrapPayload;
      setData(payload);

      if (payload.scenarios.length > 0 && !selectedScenarioId) {
        const first = payload.scenarios[0];
        setSelectedScenarioId(first.id);
        setDraftPropertyId(first.propertyId);
        setDraftReservationId(first.reservationId);
        setDraftMessage(first.initialMessage);
        setDraftImageUrl(first.imageUrl);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Arbio Intelligence server.');
    }
  }, [selectedScenarioId]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const applyPatch = (patch: {
    incident?: Incident;
    workOrders?: WorkOrder[];
    auditEvents?: AuditEvent[];
    analytics?: AnalyticsSummary;
    resolutionAnalytics?: ResolutionAnalyticsSummary;
    tribalMemory?: TribalMemoryCard[];
    graph?: OperationalGraphSnapshot;
    clusters?: RecurrenceCluster[];
    preventiveTickets?: Ticket[];
    providers?: ProviderStatus[];
    cognitiveMemory?: CognitiveMemoryStatus;
  }) => {
    setData((prev) => {
      if (!prev) return prev;
      let incidents = prev.incidents;
      if (patch.incident) {
        const exists = prev.incidents.some((i) => i.id === patch.incident!.id);
        incidents = exists
          ? prev.incidents.map((i) => (i.id === patch.incident!.id ? patch.incident! : i))
          : [patch.incident, ...prev.incidents];
      }
      return {
        ...prev,
        incidents,
        workOrders: patch.workOrders ?? prev.workOrders,
        auditEvents: patch.auditEvents ?? prev.auditEvents,
        analytics: patch.analytics ?? prev.analytics,
        resolutionAnalytics: patch.resolutionAnalytics ?? prev.resolutionAnalytics,
        tribalMemory: patch.tribalMemory ?? prev.tribalMemory,
        graph: patch.graph ?? prev.graph,
        clusters: patch.clusters ?? prev.clusters,
        preventiveTickets: patch.preventiveTickets ?? prev.preventiveTickets,
        providers: patch.providers ?? prev.providers,
        cognitiveMemory: patch.cognitiveMemory ?? prev.cognitiveMemory,
      };
    });
  };

  const handleSelectScenario = (scenario: DemoScenario) => {
    setSelectedScenarioId(scenario.id);
    setDraftPropertyId(scenario.propertyId);
    setDraftReservationId(scenario.reservationId);
    setDraftMessage(scenario.initialMessage);
    setDraftImageUrl(scenario.imageUrl);
    setDraftImageDataUrl(null);
    setActionError(null);
  };

  const handleLaunchScenario = (scenario: DemoScenario) => {
    handleSelectScenario(scenario);
    setIsComposerMode(true);
    setSelectedIncidentId(null);
    setActiveView('desk');
  };

  const handleStartNewIncident = () => {
    setActiveView('desk');
    setIsComposerMode(true);
    setSelectedIncidentId(null);
    setActionError(null);
    setMemorySyncNotice(null);
  };

  const handleSelectIncident = (incidentId: string) => {
    setSelectedIncidentId(incidentId);
    setIsComposerMode(false);
    setActionError(null);
    setMemorySyncNotice(null);
  };

  const handleRunExecutiveQuery = async (question: string) => {
    setIsQueryingExecutive(true);
    setQueryError(null);
    try {
      const res = await fetch('/api/intelligence/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const json = (await res.json()) as {
        answer?: ExecutiveQueryResponse;
        providers?: ProviderStatus[];
        analytics?: AnalyticsSummary;
        error?: string;
      };
      if (!res.ok || !json.answer) {
        throw new Error(json.error || 'Portfolio query failed.');
      }
      setExecutiveAnswer(json.answer);
      applyPatch({ providers: json.providers, analytics: json.analytics });
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Unable to query portfolio brain.');
    } finally {
      setIsQueryingExecutive(false);
    }
  };

  const handleCampaignDecision = async (clusterId: string, decision: 'approve' | 'reject') => {
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/predictive/${clusterId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = (await res.json()) as {
        clusters?: RecurrenceCluster[];
        preventiveTickets?: Ticket[];
        graph?: OperationalGraphSnapshot;
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Failed to update preventive campaign.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Campaign update failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitNewIncident = async () => {
    if (!draftPropertyId || !draftMessage.trim()) return;
    setIsBusy(true);
    setActionError(null);
    setMemorySyncNotice(null);

    try {
      const res = await fetch('/api/incidents/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: draftPropertyId,
          reservationId: draftReservationId || undefined,
          guestMessage: draftMessage.trim(),
          imageUrl: draftImageDataUrl ? undefined : draftImageUrl || undefined,
          imageDataUrl: draftImageDataUrl || undefined,
          channel: draftImageDataUrl || draftImageUrl ? 'photo' : 'chat',
        }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        graph?: OperationalGraphSnapshot;
        clusters?: RecurrenceCluster[];
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        cognitiveMemory?: CognitiveMemoryStatus;
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Triage request failed.');
      }
      applyPatch(json);
      setSelectedIncidentId(json.incident.id);
      setIsComposerMode(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to run Gemini triage.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendFollowUp = async (message: string, channel: 'chat' | 'voice' = 'chat') => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${selectedIncidentId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, channel }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        graph?: OperationalGraphSnapshot;
        clusters?: RecurrenceCluster[];
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        cognitiveMemory?: CognitiveMemoryStatus;
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Reply processing failed.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleApproveDispatch = async (incidentId?: string) => {
    const id = incidentId ?? selectedIncidentId;
    if (!id) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${id}/approve-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Ops Copilot approved dispatch and authorized field vendor SLA.',
        }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        graph?: OperationalGraphSnapshot;
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Dispatch approval failed.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Dispatch approval failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRejectDispatch = async () => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${selectedIncidentId}/reject-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason:
            'Human Ops Copilot rejected immediate dispatch to complete remote guest verification first.',
        }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Dispatch override failed.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Dispatch override failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitFeedback = async (
    rating: 'helpful' | 'needs_adjustment',
    role: 'ops_copilot' | 'technician'
  ) => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    try {
      const res = await fetch(`/api/incidents/${selectedIncidentId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, role }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
      };
      if (res.ok && json.incident) {
        applyPatch(json);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleTriggerHandoff = async (incidentId?: string) => {
    const id = incidentId ?? selectedIncidentId;
    if (!id) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${id}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason:
            'Primary technician missed 5-min ACK window; auto-reassigned to backup Berlin specialist.',
        }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        graph?: OperationalGraphSnapshot;
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Ownership handoff failed.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ownership handoff failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${selectedIncidentId}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          note: 'Guest confirmed issue fully resolved and apartment comfort restored.',
        }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        graph?: OperationalGraphSnapshot;
        clusters?: RecurrenceCluster[];
        analytics?: AnalyticsSummary;
        providers?: ProviderStatus[];
        cognitiveMemory?: CognitiveMemoryStatus;
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Could not resolve incident.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not resolve incident.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDraftMemory = async () => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/incidents/${selectedIncidentId}/draft-memory`, {
        method: 'POST',
      });
      const json = (await res.json()) as {
        incident?: Incident;
        providers?: ProviderStatus[];
        error?: string;
      };
      if (!res.ok || !json.incident) {
        throw new Error(json.error || 'Could not draft tribal memory card.');
      }
      applyPatch(json);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to draft memory card.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCommitMemory = async (
    card: Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'>
  ) => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const result = await MemoryService.mapResolutionToMemory(selectedIncidentId, card);
      applyPatch({
        incident: result.incident,
        tribalMemory: result.tribalMemory,
        graph: result.graph,
        analytics: result.analytics,
        providers: result.providers,
        cognitiveMemory: result.cognitiveMemory,
      });

      const mem = result.cognitiveMemory;
      setMemorySyncNotice(
        result.card.syncedToCognee && mem.connected
          ? `Synced to ${mem.engine} (${mem.datasetName} · ${mem.syncedPlaybooks}/${mem.totalPlaybooks} playbooks · ${mem.graphNodesLinked} nodes).`
          : result.syncMessage ||
              `Stored in ${mem.engine} (${mem.verifiedOutcomesMapped} outcomes mapped).`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to commit memory.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportDataset = async (jsonText: string) => {
    const parsed = JSON.parse(jsonText);
    const res = await fetch('/api/dataset/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    });
    const json = (await res.json()) as {
      properties?: Property[];
      reservations?: Reservation[];
      technicians?: Technician[];
      tribalMemory?: TribalMemoryCard[];
      graph?: OperationalGraphSnapshot;
      clusters?: RecurrenceCluster[];
      analytics?: AnalyticsSummary;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || 'Dataset import failed.');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            properties: json.properties ?? prev.properties,
            reservations: json.reservations ?? prev.reservations,
            technicians: json.technicians ?? prev.technicians,
            tribalMemory: json.tribalMemory ?? prev.tribalMemory,
            graph: json.graph ?? prev.graph,
            clusters: json.clusters ?? prev.clusters,
            analytics: json.analytics ?? prev.analytics,
          }
        : prev
    );
  };

  const handleScanOnboardingGaps = async (payload: {
    rawNotes: string;
    pmsPlatform: PmsPlatform;
    imageUrl?: string;
    imageDataUrl?: string;
  }): Promise<OnboardingGapScanResult> => {
    const res = await fetch('/api/onboarding/scan-gaps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as {
      scan?: OnboardingGapScanResult;
      providers?: ProviderStatus[];
      analytics?: AnalyticsSummary;
      error?: string;
    };
    if (!res.ok || !json.scan) {
      throw new Error(json.error || 'Handover gap scan failed.');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            providers: json.providers ?? prev.providers,
            analytics: json.analytics ?? prev.analytics,
          }
        : prev
    );
    return json.scan;
  };

  const handleCommitOnboardedUnit = async (scan: OnboardingGapScanResult) => {
    const res = await fetch('/api/onboarding/commit-unit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scan }),
    });
    const json = (await res.json()) as {
      properties?: Property[];
      tribalMemory?: TribalMemoryCard[];
      graph?: OperationalGraphSnapshot;
      clusters?: RecurrenceCluster[];
      analytics?: AnalyticsSummary;
      providers?: ProviderStatus[];
      cognitiveMemory?: CognitiveMemoryStatus;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || 'Failed to commit onboarded unit.');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            properties: json.properties ?? prev.properties,
            tribalMemory: json.tribalMemory ?? prev.tribalMemory,
            graph: json.graph ?? prev.graph,
            clusters: json.clusters ?? prev.clusters,
            analytics: json.analytics ?? prev.analytics,
            providers: json.providers ?? prev.providers,
            cognitiveMemory: json.cognitiveMemory ?? prev.cognitiveMemory,
          }
        : prev
    );
  };

  const handleAskOwnerCopilot = async (
    propertyId: string,
    question: string
  ): Promise<OwnerCopilotResponse> => {
    const res = await fetch('/api/owner/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, question }),
    });
    const json = (await res.json()) as {
      ownerAnswer?: OwnerCopilotResponse;
      commercialMetrics?: PropertyCommercialMetrics[];
      providers?: ProviderStatus[];
      analytics?: AnalyticsSummary;
      error?: string;
    };
    if (!res.ok || !json.ownerAnswer) {
      throw new Error(json.error || 'Owner commercial query failed.');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            commercialMetrics: json.commercialMetrics ?? prev.commercialMetrics,
            providers: json.providers ?? prev.providers,
            analytics: json.analytics ?? prev.analytics,
          }
        : prev
    );
    return json.ownerAnswer;
  };

  const handleRunEvals = async () => {
    const res = await fetch('/api/evals/run', { method: 'POST' });
    const json = (await res.json()) as { evalSummary?: EvalSuiteSummary };
    if (res.ok && json.evalSummary) {
      setData((prev) => (prev ? { ...prev, evalSummary: json.evalSummary! } : prev));
    }
  };

  const handleVerifyResolution = async (confirmed: boolean, feedback?: string) => {
    if (!selectedIncidentId) return;
    setIsBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/v1/incidents/${selectedIncidentId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed, feedback }),
      });
      const json = (await res.json()) as {
        incident?: Incident;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.message || json.error || 'Verification failed.');
      }
      if (user?.emailVerified && json.incident) {
        void syncAuditEventToFirestore({
          id: `aud-ver-${Date.now()}`,
          incidentId: json.incident.id,
          action: confirmed ? 'customer_verified_closed' : 'customer_reopened',
          actorRole: 'customer',
          detail: feedback || (confirmed ? 'Customer confirmed resolution.' : 'Customer reopened incident.'),
        }).catch(() => {});
      }
      await loadBootstrap();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to process verification.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateWorkOrder = async (
    workOrderId: string,
    payload: {
      status?: WorkOrder['status'];
      diagnosisNotes?: string;
      note?: string;
      partsUsed?: string[];
      actionsTaken?: string[];
      checklistItemId?: string;
      checklistCompleted?: boolean;
      rejectionReason?: string;
      repairUnsuccessful?: boolean;
    }
  ) => {
    setIsBusy(true);
    try {
      const res = await fetch(`/api/v1/work-orders/${workOrderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Arbio-Role': 'technician',
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.message || json.error || 'Work order update failed.');
      }
      await loadBootstrap();
    } finally {
      setIsBusy(false);
    }
  };

  const handleUploadWorkOrderEvidence = async (
    workOrderId: string,
    payload: {
      kind: EvidenceAttachment['kind'];
      label: string;
      valueOrUrl: string;
      uploadedBy: string;
    }
  ) => {
    setIsBusy(true);
    try {
      const res = await fetch(`/api/v1/work-orders/${workOrderId}/evidence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Arbio-Role': 'technician',
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.message || json.error || 'Evidence upload failed.');
      }
      await loadBootstrap();
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetDemoData = async () => {
    setIsBusy(true);
    try {
      await fetch('/api/v1/demo/reset', { method: 'POST' });
      setSelectedIncidentId(null);
      setIsComposerMode(true);
      setExecutiveAnswer(null);
      await loadBootstrap();
    } finally {
      setIsBusy(false);
    }
  };

  const isFullPlatformWorkspace = roleTab === 'intelligence' && intelligenceSub === 'platform';

  const activeIncident =
    data && selectedIncidentId
      ? data.incidents.find((i) => i.id === selectedIncidentId) ?? null
      : null;

  const activeProperty =
    data && activeIncident
      ? data.properties.find((p) => p.id === activeIncident.propertyId)
      : undefined;
  const activeReservation =
    data && activeIncident
      ? data.reservations.find((r) => r.id === activeIncident.reservationId)
      : undefined;

  // One shared App Layout across EVERY route (Guest | Team | Owner | Intelligence | /platform)
  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isFullPlatformWorkspace && isEngineer
          ? 'bg-night text-ivory'
          : 'bg-ivory text-ink'
      }`}
    >
      {/* Shared Top Bar Contract: Wordmark | 4 Role Tabs | Reset Demo */}
      <header
        className={`h-16 px-6 sm:px-8 backdrop-blur-sm border-b flex items-center justify-between gap-6 shrink-0 sticky top-0 z-30 transition-colors ${
          isFullPlatformWorkspace && isEngineer
            ? 'bg-night/95 border-ivory/10'
            : 'bg-ivory/95 border-ink/8'
        }`}
      >
        <button
          type="button"
          onClick={() => navigateRoleTab('team')}
          className={`font-display text-2xl font-normal tracking-tight whitespace-nowrap shrink-0 cursor-pointer flex items-baseline gap-2 ${
            isFullPlatformWorkspace && isEngineer ? 'text-ivory' : 'text-ink'
          }`}
        >
          <span>Arbio</span>
          <span className="text-brass italic font-light">One</span>
        </button>

        <nav className="flex items-center gap-6 sm:gap-9 text-base font-medium overflow-x-auto">
          {(
            [
              { id: 'guest', label: 'Guest' },
              { id: 'team', label: 'Team' },
              { id: 'owner', label: 'Owner' },
              { id: 'intelligence', label: 'Intelligence' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                tab.id === 'intelligence' && isFullPlatformWorkspace
                  ? navigateRoleTab('intelligence', { intelligenceSub: 'evaluation' })
                  : navigateRoleTab(tab.id)
              }
              className={`py-5 border-b-[1.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                roleTab === tab.id
                  ? isFullPlatformWorkspace && isEngineer
                    ? 'border-brass text-ivory'
                    : 'border-brass text-ink'
                  : isFullPlatformWorkspace && isEngineer
                    ? 'border-transparent text-ivory/55 hover:text-ivory'
                    : 'border-transparent text-ink/55 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={
              isBusy ||
              conflictEngine.isMutating ||
              unifiedInbox.isMutating ||
              liveDemo.isSending
            }
            onClick={async () => {
              setSelectedConflictTicketId(null);
              await Promise.all([
                unifiedInbox.resetInbox(),
                conflictEngine.resetConflicts(),
                liveDemo.resetLiveDemo(),
                handleResetDemoData(),
              ]);
            }}
            className={`px-4 py-2 rounded-[14px] border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isFullPlatformWorkspace && isEngineer
                ? 'border-ivory/15 bg-night-surface hover:border-brass text-ivory/85'
                : 'border-ink/10 bg-linen hover:border-brass text-ink/80'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-brass" strokeWidth={1.5} />
            <span>Reset Demo</span>
          </button>
        </div>
      </header>

      {/* Route Body */}
      {!isFullPlatformWorkspace ? (
        <main className="flex-1 px-5 py-8 md:px-10 md:py-10 min-w-0">
          {roleTab === 'guest' ? (
            <GuestExperienceUnifiedView
              inbox={unifiedInbox}
              liveDemo={liveDemo}
              preferredSubView={guestPreferredSubView}
              onSwitchTab={(tab) => navigateRoleTab(tab)}
              onOpenLiveTrace={() => {
                setTeamPreferredSubView('live_trace');
                navigateRoleTab('team');
              }}
              disputeFallbackSlot={
                conflictEngine.isLoading ? (
                  <div className="max-w-md mx-auto py-16 text-center text-base text-ink/60">
                    Loading Arbio TrustGate &amp; Dispute Engine...
                  </div>
                ) : (
                  <ConflictExperienceView
                    context={conflictEngine.context}
                    tickets={conflictEngine.tickets}
                    selectedTicketId={selectedConflictTicketId}
                    onSelectTicket={setSelectedConflictTicketId}
                    isMutating={conflictEngine.isMutating}
                    error={conflictEngine.error}
                    onSubmitComplaint={conflictEngine.submitComplaint}
                    onSendFollowUp={conflictEngine.sendFollowUpMessage}
                    onOpenOperationsCockpit={(id) => navigateRoleTab('team', { ticketId: id })}
                    onInitiateTrustGate={conflictEngine.initiateTrustGateVerification}
                    onTriggerVoiceFallback={conflictEngine.triggerTrustGateVoiceFallback}
                    onCheckTrustGateOtp={conflictEngine.checkTrustGateOtp}
                    prefillDraft={experiencePrefill}
                  />
                )
              }
            />
          ) : roleTab === 'team' ? (
            <TeamInboxCockpitView
              inbox={unifiedInbox}
              liveDemo={liveDemo}
              preferredSubView={teamPreferredSubView}
              onSwitchTab={(tab) => navigateRoleTab(tab)}
              onOpenGuestPhone={() => {
                setGuestPreferredSubView('phone');
                navigateRoleTab('guest');
              }}
              operationsConflictSlot={
                conflictEngine.isLoading ? (
                  <div className="max-w-md mx-auto py-16 text-center text-base text-ink/60">
                    Loading Operations Conflict &amp; Approval Cockpit...
                  </div>
                ) : (
                  <ConflictOperationsCockpitView
                    context={conflictEngine.context}
                    tickets={conflictEngine.tickets}
                    analytics={conflictEngine.analytics}
                    learningRecords={conflictEngine.learningRecords}
                    selectedTicketId={selectedConflictTicketId}
                    onSelectTicket={setSelectedConflictTicketId}
                    isMutating={conflictEngine.isMutating}
                    error={conflictEngine.error}
                    onApproveTicket={conflictEngine.approveTicket}
                    onRejectOrRequestEvidence={conflictEngine.rejectOrRequestEvidence}
                    onExecuteTicket={conflictEngine.executeTicket}
                    onOpenCustomerExperience={(id) => navigateRoleTab('guest', { ticketId: id })}
                    onInitiateTrustGate={conflictEngine.initiateTrustGateVerification}
                    onTriggerVoiceFallback={conflictEngine.triggerTrustGateVoiceFallback}
                    onCheckTrustGateOtp={conflictEngine.checkTrustGateOtp}
                    onApproveTrustGate={conflictEngine.approveTrustGateCase}
                    onExecuteTrustGate={conflictEngine.executeTrustGateCase}
                  />
                )
              }
            />
          ) : roleTab === 'owner' ? (
            <OwnerUnifiedView
              inbox={unifiedInbox}
              onSwitchTab={(tab) => navigateRoleTab(tab)}
            />
          ) : (
            <div className="max-w-7xl mx-auto space-y-8 luxury-enter">
              {/* Intelligence Sub-Navigation */}
              <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-ink/8">
                <div className="space-y-1.5">
                  <div className="label-sc text-sm text-brass">
                    Arbio Intelligence · Governance &amp; Knowledge Graph
                  </div>
                  <h1 className="font-display text-4xl font-normal text-ink leading-tight">
                    Evaluation Lab, Ontology Factory &amp; Playbook
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <ViewModeSwitch compact />
                  <div className="inline-flex flex-wrap items-center p-1.5 bg-stone border border-ink/8 rounded-[16px] text-sm font-medium">
                    {(
                      [
                        { id: 'evaluation', label: 'Evaluation Lab' },
                        { id: 'ontology', label: 'Ontology Factory' },
                        { id: 'playbook', label: 'Playbook' },
                        { id: 'platform', label: 'Platform' },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => navigateRoleTab('intelligence', { intelligenceSub: sub.id })}
                        className={`px-4 py-2 rounded-[12px] cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          intelligenceSub === sub.id
                            ? 'bg-ink text-ivory'
                            : 'text-ink/65 hover:text-ink'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {intelligenceSub === 'ontology' ? (
                <OntologyFactoryView />
              ) : intelligenceSub === 'playbook' ? (
                <ArbioOnePlaybookView
                  onTestScenarioInExperience={({ engine, message }) => {
                    setExperiencePrefill({ engine, message, nonce: Date.now() });
                    navigateRoleTab('guest');
                  }}
                />
              ) : (
                <EvaluationLabView />
              )}
            </div>
          )}
        </main>
      ) : loadError ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full bg-linen border border-ink/8 rounded-[20px] p-8 space-y-4">
            <h1 className="font-display text-2xl font-normal text-ink">
              Workspace Unavailable
            </h1>
            <p className="text-base text-terracotta">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoadError(null);
                void loadBootstrap();
              }}
              className="px-5 py-2.5 rounded-[14px] bg-ink text-ivory text-sm font-medium cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        </div>
      ) : !data ? (
        <div className="flex-1 flex items-center justify-center text-[18px] text-ink/60">
          Preparing Arbio Platform workspace...
        </div>
      ) : (
        /* /platform Workspace inside the exact same shared App shell */
        <div className="flex-1 flex flex-col lg:flex-row min-w-0">
          <Sidebar
            activeView={activeView}
            onSelectView={setActiveView}
            incidents={data.incidents}
            properties={data.properties}
            selectedIncidentId={selectedIncidentId}
            onSelectIncident={handleSelectIncident}
            clustersCount={data.clusters.filter((c) => c.campaignStatus === 'pending').length}
            ownerRiskCount={
              data.commercialMetrics.filter((m) => m.ownerRetentionStatus === 'at_risk').length
            }
            tribalMemoryCount={data.tribalMemory.length}
            openWorkOrdersCount={
              (data.workOrders ?? []).filter((w) => w.status !== 'completed').length
            }
          />

          <div className="flex-1 flex flex-col min-w-0">
            {/* Clean non-overlapping Platform Workspace Toolbar (safe at 1024px & 1280px) */}
            <div
              className={`px-6 py-4 border-b flex flex-wrap items-center justify-between gap-4 shrink-0 ${
                isEngineer
                  ? 'bg-night-surface/80 border-ivory/10'
                  : 'bg-ivory border-ink/8'
              }`}
            >
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span
                  className={`whitespace-nowrap shrink-0 ${
                    isEngineer ? 'text-ivory/55' : 'text-ink/55'
                  }`}
                >
                  Arbio Berlin
                </span>
                <span
                  className={isEngineer ? 'text-ivory/25' : 'text-ink/25'}
                  aria-hidden="true"
                >
                  /
                </span>
                <span
                  className={`font-medium truncate ${
                    isEngineer ? 'text-ivory' : 'text-ink'
                  }`}
                >
                  {VIEW_BREADCRUMBS[activeView]}
                </span>
                {activeView === 'desk' && activeIncident && !isComposerMode && (
                  <>
                    <span
                      className={isEngineer ? 'text-ivory/25' : 'text-ink/25'}
                      aria-hidden="true"
                    >
                      /
                    </span>
                    <span
                      className={`${
                        isEngineer ? 'font-mono text-xs text-brass' : 'text-sm text-ink/65'
                      } truncate`}
                    >
                      {activeIncident.id}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <ViewModeSwitch compact dark={isEngineer} />

                {user ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className={`px-3.5 py-2 rounded-[14px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      isEngineer
                        ? 'border-ivory/15 bg-night text-ivory/80 hover:border-brass'
                        : 'border-ink/10 bg-linen text-ink/80 hover:border-brass'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5 text-brass" strokeWidth={1.5} />
                    <span className="hidden xl:inline max-w-[120px] truncate">
                      {user.displayName || user.email}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signIn()}
                    className={`px-3.5 py-2 rounded-[14px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      isEngineer
                        ? 'border-ivory/15 bg-night text-ivory/80 hover:border-brass'
                        : 'border-ink/10 bg-linen text-ink/80 hover:border-brass'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5 text-brass" strokeWidth={1.5} />
                    <span>Sign In</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStartNewIncident}
                  className={`px-4 py-2 rounded-[14px] text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    isEngineer
                      ? 'bg-brass hover:bg-brass-light text-night font-mono font-semibold'
                      : 'bg-ink hover:bg-ink/88 text-ivory'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>New Incident</span>
                </button>
              </div>
            </div>

            <main className="flex-1 p-6 md:p-8 min-w-0">
              {activeView === 'command' && (
                <CommandCenterView
                  analytics={data.analytics}
                  resolutionAnalytics={data.resolutionAnalytics}
                  clusters={data.clusters}
                  graph={data.graph}
                  incidents={data.incidents}
                  scenarios={data.scenarios}
                  isQuerying={isQueryingExecutive}
                  executiveAnswer={executiveAnswer}
                  queryError={queryError}
                  onRunExecutiveQuery={handleRunExecutiveQuery}
                  onOpenClusterInPredictive={() => setActiveView('predictive')}
                  onOpenKnowledgeGraph={(focus) => {
                    setGraphFocusText(focus);
                    setActiveView('graph');
                  }}
                  onLaunchScenario={handleLaunchScenario}
                  onApproveCampaign={(id) => handleCampaignDecision(id, 'approve')}
                  onOpenGapScanner={() => {
                    setOpsInitialTab('gapscanner');
                    setActiveView('ops');
                  }}
                  onOpenTechnicianWorkspace={() => setActiveView('technician')}
                  isBusy={isBusy}
                />
              )}

              {activeView === 'technician' && (
                <TechnicianWorkspaceView
                  workOrders={data.workOrders ?? []}
                  technicians={data.technicians}
                  isBusy={isBusy}
                  onUpdateWorkOrder={handleUpdateWorkOrder}
                  onUploadEvidence={handleUploadWorkOrderEvidence}
                  onOpenIncident={(id) => {
                    handleSelectIncident(id);
                    setActiveView('desk');
                  }}
                />
              )}

              {activeView === 'desk' && (
                <div className="space-y-6">
                  {!isComposerMode && activeIncident && (
                    <div
                      className={`rounded-[20px] border px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm ${
                        isEngineer
                          ? 'bg-night-surface border-ivory/10'
                          : 'bg-linen border-ink/8'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="font-medium text-sage">
                          01. Value: Diagnosed ({activeIncident.diagnosis?.detectedErrorCode ?? 'Active'})
                        </span>
                        <span
                          className={isEngineer ? 'text-ivory/25' : 'text-ink/25'}
                          aria-hidden="true"
                        >
                          →
                        </span>
                        <span className="font-medium text-brass">
                          02. Trust: Policy &amp; Isolation Verified
                        </span>
                        <span
                          className={isEngineer ? 'text-ivory/25' : 'text-ink/25'}
                          aria-hidden="true"
                        >
                          →
                        </span>
                        <span
                          className={`font-medium ${
                            activeIncident.ticket || activeIncident.status === 'resolved'
                              ? 'text-sage'
                              : isEngineer
                                ? 'text-ivory/60'
                                : 'text-ink/60'
                          }`}
                        >
                          03. Adoption:{' '}
                          {activeIncident.status === 'resolved'
                            ? 'Verified Fixed'
                            : activeIncident.ticket
                              ? `Dispatched (${activeIncident.ticket.ownerName})`
                              : 'Guest Guided'}
                        </span>
                        <span
                          className={isEngineer ? 'text-ivory/25' : 'text-ink/25'}
                          aria-hidden="true"
                        >
                          →
                        </span>
                        <span
                          className={`font-medium ${
                            activeIncident.memoryCommittedId || activeIncident.outcomeMappedToMemory
                              ? 'text-sage'
                              : isEngineer
                                ? 'text-ivory/60'
                                : 'text-ink/60'
                          }`}
                        >
                          04. House Memory:{' '}
                          {activeIncident.memoryCommittedId
                            ? 'Playbook & Outcome Synced'
                            : activeIncident.outcomeMappedToMemory
                              ? 'Verified Outcome Mapped'
                              : 'Ready to Map'}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-4">
                      <GuestChannelPanel
                        incidents={data.incidents}
                        activeIncident={activeIncident}
                        matchedStay={
                          unifiedInbox.overview?.stays.find(
                            (s) =>
                              s.propertyId ===
                              (isComposerMode ? draftPropertyId : activeIncident?.propertyId)
                          ) ?? unifiedInbox.selectedStay
                        }
                        isComposerMode={isComposerMode}
                        scenarios={data.scenarios}
                        properties={data.properties}
                        reservations={data.reservations}
                        selectedScenarioId={selectedScenarioId}
                        draftPropertyId={draftPropertyId}
                        draftMessage={draftMessage}
                        draftImageUrl={draftImageUrl}
                        draftImageDataUrl={draftImageDataUrl}
                        isSubmitting={isBusy}
                        errorMessage={actionError}
                        onSelectScenario={handleSelectScenario}
                        onChangePropertyId={(pid) => {
                          setDraftPropertyId(pid);
                          const matchingRes = data.reservations.find((r) => r.propertyId === pid);
                          setDraftReservationId(matchingRes?.id ?? '');
                        }}
                        onChangeDraftMessage={setDraftMessage}
                        onUploadImageDataUrl={setDraftImageDataUrl}
                        onSubmitNewIncident={handleSubmitNewIncident}
                        onSendFollowUp={handleSendFollowUp}
                        onVerifyResolution={handleVerifyResolution}
                      />
                    </div>

                    <div className="lg:col-span-4">
                      <IntelligencePanel
                        incident={isComposerMode ? null : activeIncident}
                        property={activeProperty}
                        reservation={activeReservation}
                        cognitiveMemory={data.cognitiveMemory}
                        isBusy={isBusy}
                        onApproveDispatch={() => handleApproveDispatch()}
                        onRejectDispatch={handleRejectDispatch}
                        onInspectPortfolioCluster={() => setActiveView('predictive')}
                      />
                    </div>

                    <div className="lg:col-span-4">
                      <OperationsPanel
                        incident={isComposerMode ? null : activeIncident}
                        property={activeProperty}
                        reservation={activeReservation}
                        cognitiveMemory={data.cognitiveMemory}
                        isBusy={isBusy}
                        memorySyncNotice={memorySyncNotice}
                        onEscalateManual={() => handleApproveDispatch()}
                        onTriggerDynamicHandoff={() => handleTriggerHandoff()}
                        onMarkResolved={handleMarkResolved}
                        onDraftMemory={handleDraftMemory}
                        onCommitMemory={handleCommitMemory}
                        onSubmitFeedback={handleSubmitFeedback}
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeView === 'graph' && (
                <KnowledgeGraphView graph={data.graph} initialFocusText={graphFocusText} />
              )}

              {activeView === 'predictive' && (
                <PredictiveIntelligenceView
                  clusters={data.clusters}
                  isBusy={isBusy}
                  onCampaignDecision={handleCampaignDecision}
                  onInspectInGraph={(equipmentModel) => {
                    setGraphFocusText(equipmentModel);
                    setActiveView('graph');
                  }}
                />
              )}

              {activeView === 'owner' && (
                <OwnerIntelligenceView
                  metrics={data.commercialMetrics}
                  onAskOwnerCopilot={handleAskOwnerCopilot}
                />
              )}

              {activeView === 'ops' && (
                <PortfolioAnalyticsView
                  analytics={data.analytics}
                  providers={data.providers}
                  properties={data.properties}
                  reservations={data.reservations}
                  incidents={data.incidents}
                  preventiveTickets={data.preventiveTickets}
                  tribalMemory={data.tribalMemory}
                  evalSummary={data.evalSummary}
                  isBusy={isBusy}
                  onOpenIncident={(id) => {
                    handleSelectIncident(id);
                    setActiveView('desk');
                  }}
                  onTriggerHandoff={(id) => handleTriggerHandoff(id)}
                  onCreateNew={handleStartNewIncident}
                  onImportDataset={handleImportDataset}
                  onScanOnboardingGaps={handleScanOnboardingGaps}
                  onCommitOnboardedUnit={handleCommitOnboardedUnit}
                  onRunEvals={handleRunEvals}
                  initialTab={opsInitialTab}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
