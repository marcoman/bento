export type ZoomShortcutAction = 'in' | 'out' | 'fitWidth' | 'fitScreen';

/** Modifier label for menu hints: ⌘ on Apple, Ctrl elsewhere. */
export function zoomModLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl';
  return /Mac|iPhone|iPad/.test(navigator.platform) ||
    /Mac/.test(navigator.userAgent)
    ? '⌘'
    : 'Ctrl';
}

export function zoomShortcutLabels(): Record<ZoomShortcutAction, string> {
  const mod = zoomModLabel();
  return {
    in: `${mod}+`,
    out: `${mod}−`,
    fitWidth: `${mod}0`,
    fitScreen: `${mod}1`,
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as Partial<HTMLElement> & { tagName?: string };
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (typeof el.closest === 'function') {
    return Boolean(
      el.closest('input, textarea, select, [contenteditable="true"]')
    );
  }
  return false;
}

/**
 * Conventional diagram/browser-style zoom:
 * Ctrl/Cmd + → in, − → out, 0 → fit width, 1 → fit screen.
 * Returns null when the event should be left alone.
 *
 * Prefer event.code (+ key fallbacks). JIS layouts put "+" on Semicolon.
 */
export function zoomShortcutAction(
  event: KeyboardEvent
): ZoomShortcutAction | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  if (isEditableTarget(event.target)) return null;

  const { code, key, shiftKey } = event;

  const zoomIn =
    code === 'Equal' ||
    code === 'NumpadAdd' ||
    (shiftKey && (code === 'Semicolon' || code === 'Minus')) ||
    key === '+' ||
    key === '=';
  if (zoomIn) return 'in';

  const zoomOut =
    code === 'NumpadSubtract' ||
    (code === 'Minus' && !shiftKey) ||
    (key === '-' && !shiftKey);
  if (zoomOut) return 'out';

  if (
    !shiftKey &&
    (code === 'Digit0' || code === 'Numpad0' || key === '0')
  ) {
    return 'fitWidth';
  }

  if (
    !shiftKey &&
    (code === 'Digit1' || code === 'Numpad1' || key === '1')
  ) {
    return 'fitScreen';
  }

  return null;
}
