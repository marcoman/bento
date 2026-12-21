/**
 * Prefer the saved model when it is still in the live list.
 * Otherwise take the first available model (or '').
 * Persistence lives in /api/settings (chatModel) — not localStorage.
 */
export function resolveChatModel(
  availableIds: readonly string[],
  preferred: string | null
): string {
  if (preferred && availableIds.includes(preferred)) return preferred;
  return availableIds[0] ?? '';
}
