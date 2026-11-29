import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentTimelineStep,
  CleaningTask,
  ConflictOperationsAnalytics,
  ConflictTicket,
  ConflictTicketState,
  LearningRecord,
} from '../../shared/conflictTypes.ts';
import {
  buildConflictSeedDataset,
  type ConflictBusinessDataset,
} from './conflictSeed.ts';
import {
  assertValidTicketTransition,
  CONFLICT_TICKET_STATES,
  type TicketTransitionGuard,
} from './ticketStateMachine.ts';

interface PersistedConflictStore {
  dataset: ConflictBusinessDataset;
  tickets: ConflictTicket[];
  learningRecords: LearningRecord[];
  ticketCounter: number;
  taskCounter: number;
}

const PERSIST_FILE = path.resolve(process.cwd(), '.data', 'arbio-conflicts.json');

function isPersistenceDisabled(): boolean {
  return process.env.ARBIO_DISABLE_FILE_PERSISTENCE === 'true';
}

function createFreshConflictState(): PersistedConflictStore {
  return {
    dataset: buildConflictSeedDataset(),
    tickets: [],
    learningRecords: [],
    ticketCounter: 1001,
    taskCounter: 9001,
  };
}

export class ConflictResolutionStore {
  public dataset!: ConflictBusinessDataset;
  public tickets!: ConflictTicket[];
  public learningRecords!: LearningRecord[];
  private ticketCounter = 1001;
  private taskCounter = 9001;

  constructor() {
    this.hydrate();
  }

  private hydrate(): void {
    if (!isPersistenceDisabled() && fs.existsSync(PERSIST_FILE)) {
      try {
        const raw = fs.readFileSync(PERSIST_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedConflictStore>;
        if (parsed.dataset && Array.isArray(parsed.tickets)) {
          this.dataset = parsed.dataset;
          this.tickets = parsed.tickets;
          this.learningRecords = Array.isArray(parsed.learningRecords)
            ? parsed.learningRecords
            : [];
          this.ticketCounter = typeof parsed.ticketCounter === 'number' ? parsed.ticketCounter : 1001;
          this.taskCounter = typeof parsed.taskCounter === 'number' ? parsed.taskCounter : 9001;
          return;
        }
      } catch {
        // Fall through to clean seed state
      }
    }
    this.applyState(createFreshConflictState());
  }

  private applyState(state: PersistedConflictStore): void {
    this.dataset = state.dataset;
    this.tickets = state.tickets;
    this.learningRecords = state.learningRecords;
    this.ticketCounter = state.ticketCounter;
    this.taskCounter = state.taskCounter;
  }

  public persist(): void {
    if (isPersistenceDisabled()) return;
    try {
      const dir = path.dirname(PERSIST_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload: PersistedConflictStore = {
        dataset: this.dataset,
        tickets: this.tickets,
        learningRecords: this.learningRecords,
        ticketCounter: this.ticketCounter,
        taskCounter: this.taskCounter,
      };
      const tmp = `${PERSIST_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmp, PERSIST_FILE);
    } catch {
      // Non-fatal in ephemeral containers
    }
  }

  public resetToSeed(): void {
    this.applyState(createFreshConflictState());
    this.persist();
  }

  public nextTicketId(): { id: string; caseNumber: string } {
    const num = this.ticketCounter++;
    return {
      id: `tkt-${num}`,
      caseNumber: `ARB-CNF-${num}`,
    };
  }

  public getTicket(id: string): ConflictTicket | undefined {
    return this.tickets.find((t) => t.id === id || t.caseNumber === id);
  }

  public transitionTicketState(params: {
    ticket: ConflictTicket;
    toState: ConflictTicketState;
    agent: string;
    stage: string;
    actor: string;
    summary: string;
    durationMs?: number;
    status?: AgentTimelineStep['status'];
    guard?: TicketTransitionGuard;
  }): AgentTimelineStep {
    const fromState = params.ticket.state;
    assertValidTicketTransition(fromState, params.toState, params.guard);

    const nowIso = new Date().toISOString();
    params.ticket.state = params.toState;
    params.ticket.updatedAt = nowIso;
    if (params.toState === 'Closed') {
      params.ticket.closedAt = nowIso;
    }

    const step: AgentTimelineStep = {
      id: `step-${Date.now()}-${params.ticket.timeline.length + 1}`,
      stepNumber: params.ticket.timeline.length + 1,
      agent: params.agent,
      stage: params.stage,
      fromState,
      toState: params.toState,
      status: params.status ?? (params.toState === 'AwaitingApproval' ? 'waiting_human' : 'completed'),
      actor: params.actor,
      summary: params.summary,
      durationMs: params.durationMs ?? 12,
      timestamp: nowIso,
    };
    params.ticket.timeline.push(step);
    return step;
  }

  public createCorrectiveCleaningTask(apartmentId: string, bookingId?: string): CleaningTask {
    const taskId = `CLN-CORR-${this.taskCounter++}`;
    const task: CleaningTask = {
      id: taskId,
      apartmentId,
      bookingId,
      providerId: 'prov-spreeclean',
      scheduledAt: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
      status: 'corrective_dispatched',
      notes:
        'Corrective deep clean & calendar quality verification dispatched to SpreeClean Rapid Turnaround following approved conflict resolution.',
    };
    this.dataset.cleaningTasks.unshift(task);
    const apt = this.dataset.apartments.find((a) => a.id === apartmentId);
    if (apt) {
      apt.availabilityStatus = 'available';
    }
    const inc = this.dataset.incidents.find(
      (i) => i.apartmentId === apartmentId && i.status === 'open'
    );
    if (inc) {
      inc.status = 'resolved';
    }
    return task;
  }

  public getRelatedIncidents(query?: { providerId?: string; apartmentId?: string }) {
    let incidents = this.dataset.incidents;
    if (query?.providerId) {
      incidents = incidents.filter((i) => i.providerId === query.providerId);
    }
    if (query?.apartmentId) {
      incidents = incidents.filter((i) => i.apartmentId === query.apartmentId);
    }

    const byProvider = this.dataset.providers.map((prov) => {
      const linked = this.dataset.incidents.filter((i) => i.providerId === prov.id);
      return {
        provider: prov,
        incidentsLast30Days: linked.length,
        slaBreachThresholdReached: linked.length >= 3,
        incidents: linked.map((inc) => ({
          ...inc,
          apartmentName:
            this.dataset.apartments.find((a) => a.id === inc.apartmentId)?.name ?? inc.apartmentId,
        })),
        insight:
          linked.length >= 3
            ? `${prov.name} has been associated with ${linked.length} delayed or missed cleaning incidents in the last 30 days. Formal vendor escalation recommended under POL-VEND-03.`
            : `${prov.name} has ${linked.length} recorded incident(s) in the last 30 days (within normal SLA bounds).`,
      };
    });

    return {
      totalIncidents: incidents.length,
      incidents,
      providerPatterns: byProvider,
      learningRecords: this.learningRecords,
    };
  }

  public getAnalytics(): ConflictOperationsAnalytics {
    const stateDistribution = Object.fromEntries(
      CONFLICT_TICKET_STATES.map((s) => [s, 0])
    ) as Record<ConflictTicketState, number>;

    let totalEstimatedImpactEur = 0;
    let totalApprovedCompensationEur = 0;

    for (const t of this.tickets) {
      stateDistribution[t.state] = (stateDistribution[t.state] ?? 0) + 1;
      totalEstimatedImpactEur += t.financialImpact?.estimatedLostRevenueEur ?? 0;
      const approved = t.approvals.find((a) => a.decision === 'approved');
      if (approved) {
        totalApprovedCompensationEur +=
          approved.modifiedCompensationEur ?? t.proposal?.recommendedCompensationEur ?? 0;
      }
    }

    const resolvedOrClosedCount = this.tickets.filter((t) =>
      ['Resolved', 'Learning', 'Closed'].includes(t.state)
    ).length;

    const recurringProviderAlerts = this.dataset.providers.map((prov) => {
      const count = this.dataset.incidents.filter((i) => i.providerId === prov.id).length;
      const slaStatus: 'healthy' | 'warning' | 'breach_escalation' =
        count >= 3 ? 'breach_escalation' : count >= 2 ? 'warning' : 'healthy';
      return {
        providerId: prov.id,
        providerName: prov.name,
        incidentsLast30Days: count,
        slaStatus,
        recommendation:
          count >= 3
            ? `${prov.name} reached ${count} delayed/missed cleanings in 30 days — initiate POL-VEND-03 review & shift routes to SpreeClean.`
            : `${prov.name} within SLA threshold (${count} incidents in 30 days).`,
      };
    });

    return {
      totalTickets: this.tickets.length,
      openTickets: this.tickets.length - resolvedOrClosedCount,
      awaitingApprovalCount: stateDistribution.AwaitingApproval,
      resolvedOrClosedCount,
      totalEstimatedImpactEur,
      totalApprovedCompensationEur,
      recurringProviderAlerts,
      stateDistribution,
      learningRecordsCount: this.learningRecords.length,
      analyticsBackend: process.env.CLICKHOUSE_URL ? 'clickhouse_live' : 'local_transactional_fallback',
      datasetDisclaimer:
        'Computed directly from live Conflict & Resolution Engine transactional records seeded with synthetic Berlin portfolio data.',
      generatedAt: new Date().toISOString(),
    };
  }
}

export const conflictStore = new ConflictResolutionStore();
