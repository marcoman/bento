import type { PovSubState } from '../types';

export const POV_SUBSTATES: readonly { id: PovSubState; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'incomplete', label: 'Incomplete' },
  { id: 'deferred', label: 'Deferred' },
];

export const POV_SUBSTATE_LABEL: ReadonlyMap<PovSubState, string> = new Map(
  POV_SUBSTATES.map((s) => [s.id, s.label])
);

/**
 * Map a raw value (from the UI, a patch op, or a model) to a POV sub-state.
 * Accepts the set's own ids plus common variants. Returns null when unknown.
 */
export function normalizePovSubState(raw: unknown): PovSubState | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
  switch (val) {
    case 'planned':
    case 'plan':
    case 'discussed':
      return 'planned';
    case 'in-progress':
    case 'progress':
    case 'underway':
      return 'in-progress';
    case 'completed':
    case 'complete':
    case 'success':
    case 'done':
      return 'completed';
    case 'incomplete':
    case 'not-complete':
      return 'incomplete';
    case 'deferred':
    case 'defer':
      return 'deferred';
    default:
      return null;
  }
}
