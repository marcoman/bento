const MODEL_KEY = 'bento.chatModel';

/** Last chat model picker value, or null when nothing was saved. */
export function readPreferredChatModel(): string | null {
  try {
    const value = localStorage.getItem(MODEL_KEY);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/** Remember the picker value across reloads. */
export function writePreferredChatModel(modelId: string): void {
  try {
    if (!modelId.trim()) return;
    localStorage.setItem(MODEL_KEY, modelId.trim());
  } catch {
    // Private mode or quota — chat still works without persistence.
  }
}

/**
 * Prefer the saved model when it is still in the live list.
 * Otherwise take the first available model (or '').
 */
export function resolveChatModel(
  availableIds: readonly string[],
  preferred: string | null = readPreferredChatModel()
): string {
  if (preferred && availableIds.includes(preferred)) return preferred;
  return availableIds[0] ?? '';
}
