import { CAPABILITY_MAP } from './capabilities';
import { CapabilityId, PovProgress } from '../types';

/** Drawer order. Stalled sits with In Progress because they share a color. */
export const POV_PROGRESS_OPTIONS: readonly { id: PovProgress; label: string }[] = [
  { id: 'not-started', label: 'Not Started' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'stalled', label: 'Stalled' },
  { id: 'completed', label: 'Completed' },
];

/** Chip text. Title case, with a space after the colon. */
export function povProgressLabel(progress: PovProgress): string {
  const option = POV_PROGRESS_OPTIONS.find((item) => item.id === progress);
  return `POV: ${option?.label ?? 'Not Started'}`;
}

/**
 * Accept the stored id and a few phrases a person would actually say.
 * Anything else is not a progress value.
 */
export function normalizePovProgress(raw: unknown): PovProgress | null {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[\s_]+/g, '-') : '';
  if (val === 'not-started' || val === 'notstarted') return 'not-started';
  if (val === 'in-progress' || val === 'inprogress' || val === 'started') return 'in-progress';
  if (val === 'stalled' || val === 'stuck') return 'stalled';
  if (val === 'completed' || val === 'complete' || val === 'done') return 'completed';
  return null;
}

/** A POV with no classifier yet is Not Started. */
export function resolvePovProgress(raw: unknown): PovProgress {
  return normalizePovProgress(raw) ?? 'not-started';
}

/** Drop unknown keys and anything that is not a real classifier. */
export function cleanCapabilityPov(
  value: unknown
): Partial<Record<CapabilityId, PovProgress>> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Partial<Record<CapabilityId, PovProgress>> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!(key in CAPABILITY_MAP)) continue;
    const progress = normalizePovProgress(raw);
    if (progress) out[key as CapabilityId] = progress;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Completed is its own green. Not Started is gray. The other two are the in-flight amber. */
export function povProgressTone(progress: PovProgress): 'neutral' | 'flight' | 'done' {
  if (progress === 'completed') return 'done';
  if (progress === 'not-started') return 'neutral';
  return 'flight';
}
