/**
 * Bedrock models this app will call.
 *
 * The account can see a much larger catalog. This list is the small set that
 * answered a live Converse call: fast, on-demand, and cheap enough for chat.
 * Claude Haiku is available once Anthropic's use-case form is approved; it
 * stays off this list until a call succeeds.
 */

export interface BedrockModel {
  id: string;
  label: string;
}

export const BEDROCK_MODELS: readonly BedrockModel[] = [
  { id: 'qwen.qwen3-32b-v1:0', label: 'Qwen3 32B' },
  { id: 'qwen.qwen3-coder-30b-a3b-v1:0', label: 'Qwen3 Coder 30B' },
];

const BEDROCK_PREFIX = 'bedrock:';

/** Picker value for a catalog model. The browser sends this, never a raw AWS id. */
export function bedrockPickerValue(modelId: string): string {
  return `${BEDROCK_PREFIX}${modelId}`;
}

/** Catalog id behind a picker value, or null when the value is not a known Bedrock model. */
export function bedrockModelId(pickerValue: string): string | null {
  if (!pickerValue.startsWith(BEDROCK_PREFIX)) return null;
  const id = pickerValue.slice(BEDROCK_PREFIX.length);
  return BEDROCK_MODELS.some((model) => model.id === id) ? id : null;
}

/** Qwen3 sometimes wraps the JSON answer in a think block. Drop that before parsing. */
export function stripThinking(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}
