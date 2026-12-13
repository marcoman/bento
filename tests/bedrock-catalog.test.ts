import { describe, expect, it } from 'vitest';
import {
  BEDROCK_MODELS,
  bedrockModelId,
  bedrockPickerValue,
  stripThinking,
} from '../src/chat/bedrockCatalog';

describe('bedrock catalog', () => {
  it('accepts only the curated picker values', () => {
    for (const model of BEDROCK_MODELS) {
      expect(bedrockModelId(bedrockPickerValue(model.id))).toBe(model.id);
    }
    expect(bedrockModelId('qwen.qwen3-32b-v1:0')).toBeNull();
    expect(bedrockModelId('bedrock:anthropic.claude-opus')).toBeNull();
    expect(bedrockModelId('llama3.2')).toBeNull();
  });

  it('drops a Qwen think block and keeps the answer', () => {
    const raw = '<think>planning the stages</think>\n{"reply":"ok"}';
    expect(stripThinking(raw)).toBe('{"reply":"ok"}');
  });
});
