import type { ConflictTicketState } from '../../shared/conflictTypes.ts';

export const CONFLICT_TICKET_STATES: readonly ConflictTicketState[] = [
  'Submitted',
  'Investigating',
  'EvidencePending',
  'RecommendationReady',
  'AwaitingApproval',
  'Approved',
  'Rejected',
  'Executing',
  'Resolved',
  'ExecutionFailed',
  'Learning',
  'Closed',
] as const;

/**
 * Deterministic finite state machine matching Section 7 of the specification.
 * AI agents recommend next actions, but only this transition table governs ticket state.
 */
export const ALLOWED_TICKET_TRANSITIONS: Record<
  ConflictTicketState,
  readonly ConflictTicketState[]
> = {
  Submitted: ['Investigating'],
  Investigating: ['EvidencePending', 'RecommendationReady'],
  EvidencePending: ['Investigating'],
  RecommendationReady: ['AwaitingApproval'],
  AwaitingApproval: ['Approved', 'Rejected', 'EvidencePending'],
  Approved: ['Executing'],
  Rejected: ['Closed', 'Investigating'],
  Executing: ['Resolved', 'ExecutionFailed'],
  ExecutionFailed: ['Executing'],
  Resolved: ['Learning'],
  Learning: ['Closed'],
  Closed: [],
};

export interface TicketTransitionGuard {
  hasManagerApproval?: boolean;
  allRequiredActionsExecuted?: boolean;
  learningRecorded?: boolean;
}

export class TicketStateTransitionError extends Error {
  public readonly from: ConflictTicketState;
  public readonly to: ConflictTicketState;

  constructor(from: ConflictTicketState, to: ConflictTicketState, message: string) {
    super(message);
    this.name = 'TicketStateTransitionError';
    this.from = from;
    this.to = to;
  }
}

export function canTransitionTicketState(
  from: ConflictTicketState,
  to: ConflictTicketState
): boolean {
  return ALLOWED_TICKET_TRANSITIONS[from].includes(to);
}

export function assertValidTicketTransition(
  from: ConflictTicketState,
  to: ConflictTicketState,
  guard: TicketTransitionGuard = {}
): void {
  if (!canTransitionTicketState(from, to)) {
    throw new TicketStateTransitionError(
      from,
      to,
      `Illegal ticket state transition from "${from}" to "${to}". Allowed targets: [${ALLOWED_TICKET_TRANSITIONS[from].join(', ') || 'none (terminal)'}].`
    );
  }

  if (to === 'Executing' && from === 'Approved' && guard.hasManagerApproval === false) {
    throw new TicketStateTransitionError(
      from,
      to,
      'Governance guard failed: Controlled execution requires an explicit manager ApprovalRecord.'
    );
  }

  if (to === 'Resolved' && guard.allRequiredActionsExecuted === false) {
    throw new TicketStateTransitionError(
      from,
      to,
      'Execution guard failed: Cannot mark ticket Resolved until authorized actions finish.'
    );
  }

  if (to === 'Closed' && from === 'Learning' && guard.learningRecorded === false) {
    throw new TicketStateTransitionError(
      from,
      to,
      'Learning guard failed: LearningRecord must be persisted before closing the ticket.'
    );
  }
}
