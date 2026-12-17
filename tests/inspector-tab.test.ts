import { describe, expect, it } from 'vitest';
import { InspectorTab, inspectorTabAfterStageSelect } from '../src/ui/inspector';

describe('stage click and the inspector tab', () => {
  it('opens the stage editor from Diagram and from Stage & Tasks', () => {
    expect(inspectorTabAfterStageSelect('diagram')).toBe('stage');
    expect(inspectorTabAfterStageSelect('stage')).toBe('stage');
  });

  it('stays on Library, Chat, and About', () => {
    const staying: InspectorTab[] = ['library', 'chat', 'about'];
    for (const tab of staying) {
      expect(inspectorTabAfterStageSelect(tab)).toBe(tab);
    }
  });
});
