import { describe, expect, it } from 'vitest';
import {
  cleanCapabilityPov,
  normalizePovProgress,
  povProgressLabel,
  povProgressTone,
  resolvePovProgress,
} from '../src/data/capabilityStatus';

describe('POV progress', () => {
  it('reads the chip as title case', () => {
    expect(povProgressLabel('not-started')).toBe('POV: Not Started');
    expect(povProgressLabel('in-progress')).toBe('POV: In Progress');
    expect(povProgressLabel('stalled')).toBe('POV: Stalled');
    expect(povProgressLabel('completed')).toBe('POV: Completed');
  });

  it('treats a missing classifier as Not Started', () => {
    expect(resolvePovProgress(undefined)).toBe('not-started');
    expect(normalizePovProgress('failed')).toBeNull();
  });

  it('keeps a stored classifier and drops Failed', () => {
    expect(
      cleanCapabilityPov({
        'feature-management': 'stalled',
        'release-autopilot': 'failed',
        nope: 'completed',
      })
    ).toEqual({ 'feature-management': 'stalled' });
  });

  it('shares amber for the two in-flight states', () => {
    expect(povProgressTone('not-started')).toBe('neutral');
    expect(povProgressTone('in-progress')).toBe('flight');
    expect(povProgressTone('stalled')).toBe('flight');
    expect(povProgressTone('completed')).toBe('done');
  });
});
