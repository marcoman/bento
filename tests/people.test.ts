import { describe, expect, it } from 'vitest';
import { Person } from '../src/types';
import { resolvePersonEntry } from '../src/ui/people';

const PEOPLE: Person[] = [
  { id: 'person-engineer', label: 'Engineer' },
  { id: 'person-qa', label: 'QA' },
];

describe('Return in an owner field', () => {
  it('ignores a blank name', () => {
    expect(resolvePersonEntry('   ', PEOPLE)).toBeNull();
  });

  it('snaps to the roster spelling', () => {
    expect(resolvePersonEntry('  engineer ', PEOPLE)).toEqual({
      label: 'Engineer',
      add: false,
    });
  });

  it('adds a new name, joined names included', () => {
    expect(resolvePersonEntry(' Engineering & Platform ', PEOPLE)).toEqual({
      label: 'Engineering & Platform',
      add: true,
    });
  });
});
