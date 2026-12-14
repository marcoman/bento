/**
 * Anthropic models this app will call.
 *
 * Curated for cloud speed without Opus: Haiku for latency, Sonnet for quality.
 * The account can see a larger catalog; this list is the picker set that a live
 * Messages call has already answered.
 */

export interface AnthropicModel {
  id: string;
  label: string;
}

export const ANTHROPIC_MODELS: readonly AnthropicModel[] = [
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
];

const ANTHROPIC_PREFIX = 'anthropic:';

/** Picker value for a catalog model. The browser sends this, never a raw API id. */
export function anthropicPickerValue(modelId: string): string {
  return `${ANTHROPIC_PREFIX}${modelId}`;
}

/** Catalog id behind a picker value, or null when the value is not a known Anthropic model. */
export function anthropicModelId(pickerValue: string): string | null {
  if (!pickerValue.startsWith(ANTHROPIC_PREFIX)) return null;
  const id = pickerValue.slice(ANTHROPIC_PREFIX.length);
  return ANTHROPIC_MODELS.some((model) => model.id === id) ? id : null;
}
