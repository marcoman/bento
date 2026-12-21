import { describe, expect, it } from 'vitest';
import { zoomShortcutAction } from '../src/ui/zoomShortcuts';

function keyEvent(
  partial: Partial<KeyboardEvent> &
    Pick<KeyboardEvent, 'code' | 'key'> & { ctrlKey?: boolean; metaKey?: boolean }
): KeyboardEvent {
  return {
    altKey: false,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    target: null,
    ...partial,
  } as KeyboardEvent;
}

describe('zoomShortcutAction', () => {
  it('maps Ctrl/Cmd + − 0 1', () => {
    expect(
      zoomShortcutAction(keyEvent({ code: 'Equal', key: '=', ctrlKey: true }))
    ).toBe('in');
    expect(
      zoomShortcutAction(
        keyEvent({ code: 'Equal', key: '+', ctrlKey: true, shiftKey: true })
      )
    ).toBe('in');
    expect(
      zoomShortcutAction(keyEvent({ code: 'Minus', key: '-', metaKey: true }))
    ).toBe('out');
    expect(
      zoomShortcutAction(keyEvent({ code: 'Digit0', key: '0', ctrlKey: true }))
    ).toBe('fitWidth');
    expect(
      zoomShortcutAction(keyEvent({ code: 'Digit1', key: '1', ctrlKey: true }))
    ).toBe('fitScreen');
  });

  it('ignores keys without a modifier or in editable fields', () => {
    expect(zoomShortcutAction(keyEvent({ code: 'Equal', key: '=' }))).toBeNull();

    expect(
      zoomShortcutAction(
        keyEvent({
          code: 'Equal',
          key: '=',
          ctrlKey: true,
          target: { tagName: 'INPUT' } as unknown as EventTarget,
        })
      )
    ).toBeNull();
  });
});
