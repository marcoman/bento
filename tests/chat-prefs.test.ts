import { describe, expect, it } from 'vitest';
import { resolveChatModel } from '../src/ui/chatPrefs';

describe('resolveChatModel', () => {
  it('keeps the preferred model when it is still listed', () => {
    expect(
      resolveChatModel(['ollama:a', 'anthropic:claude-haiku-5-5'], 'anthropic:claude-haiku-5-5')
    ).toBe('anthropic:claude-haiku-5-5');
  });

  it('falls back to the first listed model when the preferred one is gone', () => {
    expect(resolveChatModel(['ollama:a', 'ollama:b'], 'anthropic:missing')).toBe('ollama:a');
    expect(resolveChatModel([], 'anthropic:missing')).toBe('');
  });
});
