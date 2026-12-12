import { describe, expect, it } from 'vitest';
import { formatElapsed } from '../src/chat/duration';

describe('LLM elapsed time', () => {
  it('keeps short calls in seconds', () => {
    expect(formatElapsed(12400)).toBe('12.4s');
    expect(formatElapsed(0)).toBe('0.0s');
  });

  it('turns a long call into minutes and seconds', () => {
    expect(formatElapsed(352700)).toBe('5m 52.7s');
  });

  it('rolls a rounded 60 seconds into the next minute', () => {
    expect(formatElapsed(59996)).toBe('1m 0.0s');
  });
});
