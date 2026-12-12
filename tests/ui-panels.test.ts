import { describe, expect, it } from 'vitest';
import { collapsedAfterToggle, parseUiState, serializeUiState } from '../src/ui/panels';

describe('drawer ui state', () => {
  it('starts open when the file is missing or nonsense', () => {
    expect(parseUiState(null).collapsed).toEqual([]);
    expect(parseUiState({ collapsed: ['not-a-panel', 4] }).collapsed).toEqual([]);
  });

  it('keeps known sections and writes them back in a stable order', () => {
    const state = parseUiState({ collapsed: ['tools', 'diagram-header', 'tools'] });
    expect(state.collapsed).toEqual(['diagram-header', 'tools']);
    expect(serializeUiState(state)).toBe(
      `${JSON.stringify({ collapsed: ['diagram-header', 'tools'] }, null, 2)}\n`
    );
  });

  it('shuts the other headings on the same tab when one is selected', () => {
    const openPeople = collapsedAfterToggle([], 'people');
    expect(openPeople).toEqual(['diagram-header', 'feedback-loops', 'tag-library']);

    const onlyTasks = collapsedAfterToggle(openPeople, 'tasks');
    expect(onlyTasks).toEqual([
      'diagram-header',
      'feedback-loops',
      'tag-library',
      'stage-details',
      'capabilities',
      'tools',
    ]);
  });

  it('shuts a heading when it is the only one open and it is clicked again', () => {
    const onlyPeople = ['diagram-header', 'feedback-loops', 'tag-library'] as const;
    expect(collapsedAfterToggle(onlyPeople, 'people')).toEqual([
      'diagram-header',
      'feedback-loops',
      'tag-library',
      'people',
    ]);
  });
});
