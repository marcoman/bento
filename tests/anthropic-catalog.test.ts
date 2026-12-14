import { describe, expect, it } from 'vitest';
import {
  ANTHROPIC_MODELS,
  anthropicModelId,
  anthropicPickerValue,
} from '../src/chat/anthropicCatalog';

describe('anthropic catalog', () => {
  it('accepts only the curated picker values', () => {
    for (const model of ANTHROPIC_MODELS) {
      expect(anthropicModelId(anthropicPickerValue(model.id))).toBe(model.id);
    }
    expect(anthropicModelId('claude-haiku-5-5')).toBeNull();
    expect(anthropicModelId('anthropic:claude-opus-5-5')).toBeNull();
    expect(anthropicModelId('bedrock:qwen.qwen3-32b-v1:0')).toBeNull();
    expect(anthropicModelId('llama3.2')).toBeNull();
  });
});
