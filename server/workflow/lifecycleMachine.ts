import type {
  IncidentStatus,
  LifecycleTransitionEntry,
  ResolutionLifecycleState,
} from '../../shared/types.js';

export const RESOLUTION_LIFECYCLE_STATES: readonly ResolutionLifecycleState[] = [
  'Delegated',
  'Understood',
  'Investigating',
  'Coordinating',
  'InProgress',
  'AwaitingVerification',
  'Resolved',
  'Learning',
  'PreventionAnalysis',
  'Closed',
  'HumanEscalation',
] as const;

export const ALLOWED_LIFECYCLE_TRANSITIONS: Record<
  ResolutionLifecycleState,
  readonly ResolutionLifecycleState[]
> = {
  Delegated: ['Understood'],
  Understood: ['Investigating'],
  Investigating: ['Coordinating', 'HumanEscalation'],
  Coordinating: ['InProgress', 'AwaitingVerification', 'HumanEscalation'],
  InProgress: ['AwaitingVerification', 'HumanEscalation'],
  HumanEscalation: ['Coordinating', 'InProgress'],
  AwaitingVerification: ['Resolved', 'InProgress'],
  Resolved: ['Learning'],
  Learning: ['PreventionAnalysis'],
  PreventionAnalysis: ['Closed'],
  Closed: [],
};

export interface TransitionGuardContext {
  customerConfirmed?: boolean;
  hasCompletionEvidence?: boolean;
  autonomousResolution?: boolean;
  learningCompleted?: boolean;
  preventionAnalyzed?: boolean;
}

export class LifecycleTransitionError extends Error {
  public readonly from: ResolutionLifecycleState;
  public readonly to: ResolutionLifecycleState;

  constructor(from: ResolutionLifecycleState, to: ResolutionLifecycleState, message: string) {
    super(message);
    this.name = 'LifecycleTransitionError';
    this.from = from;
    this.to = to;
  }
}

export function canTransitionLifecycle(
  from: ResolutionLifecycleState,
  to: ResolutionLifecycleState
): boolean {
  return ALLOWED_LIFECYCLE_TRANSITIONS[from].includes(to);
}

/**
 * Deterministic finite state machine transition validator.
 * The AI / LLM may recommend next actions, but ONLY this validator may advance incident state.
 */
export function assertValidLifecycleTransition(
  from: ResolutionLifecycleState,
  to: ResolutionLifecycleState,
  ctx: TransitionGuardContext = {}
): void {
  if (!canTransitionLifecycle(from, to)) {
    throw new LifecycleTransitionError(
      from,
      to,
      `Illegal lifecycle transition from "${from}" to "${to}". Allowed next states: [${ALLOWED_LIFECYCLE_TRANSITIONS[from].join(', ') || 'none (terminal)'}].`
    );
  }

  if (to === 'Resolved') {
    if (!ctx.customerConfirmed) {
      throw new LifecycleTransitionError(
        from,
        to,
        'Closure guard failed: Incident cannot transition to "Resolved" without explicit customer confirmation.'
      );
    }
    if (!ctx.autonomousResolution && !ctx.hasCompletionEvidence) {
      throw new LifecycleTransitionError(
        from,
        to,
        'Closure guard failed: Field-repaired incident requires technician completion evidence before transitioning to "Resolved".'
      );
    }
  }

  if (to === 'Closed') {
    if (!ctx.customerConfirmed) {
      throw new LifecycleTransitionError(
        from,
        to,
        'Closure guard failed: Incident cannot be Closed without verified customer confirmation.'
      );
    }
    if (ctx.learningCompleted === false) {
      throw new LifecycleTransitionError(
        from,
        to,
        'Closure guard failed: Organizational learning must complete before closing the incident.'
      );
    }
    if (ctx.preventionAnalyzed === false) {
      throw new LifecycleTransitionError(
        from,
        to,
        'Closure guard failed: Prevention analysis must complete before closing the incident.'
      );
    }
  }
}

export function createLifecycleEntry(params: {
  from: ResolutionLifecycleState | null;
  to: ResolutionLifecycleState;
  actor: string;
  reason: string;
}): LifecycleTransitionEntry {
  return {
    from: params.from,
    to: params.to,
    actor: params.actor,
    reason: params.reason,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Synchronizes the 11-state resolution lifecycle with the legacy IncidentStatus
 * so existing Command Center and Desk views stay backward-compatible.
 */
export function mapLifecycleToLegacyStatus(
  state: ResolutionLifecycleState,
  hasWorkOrder: boolean
): IncidentStatus {
  switch (state) {
    case 'Delegated':
      return 'intake';
    case 'Understood':
    case 'Investigating':
      return 'triaged';
    case 'Coordinating':
      return hasWorkOrder ? 'escalated' : 'self_fix_guided';
    case 'HumanEscalation':
      return 'awaiting_approval';
    case 'InProgress':
      return hasWorkOrder ? 'escalated' : 'self_fix_guided';
    case 'AwaitingVerification':
      return hasWorkOrder ? 'escalated' : 'self_fix_guided';
    case 'Resolved':
    case 'Learning':
    case 'PreventionAnalysis':
    case 'Closed':
      return 'resolved';
  }
}
