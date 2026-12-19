import { describe, expect, it } from 'vitest';
import { ABOUT, aboutVersionLabel } from '../src/data/about';

describe('about metadata', () => {
  it('exposes a commit and up to ten changelog entries', () => {
    expect(ABOUT.version.length).toBeGreaterThan(0);
    expect(ABOUT.commit.length).toBeGreaterThan(0);
    expect(Array.isArray(ABOUT.commits)).toBe(true);
    expect(ABOUT.commits.length).toBeGreaterThan(0);
    expect(ABOUT.commits.length).toBeLessThanOrEqual(10);
    for (const entry of ABOUT.commits) {
      expect(entry.hash.length).toBeGreaterThan(0);
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.subject.length).toBeGreaterThan(0);
    }
  });

  it('labels a dirty tree with a -dirty suffix', () => {
    expect(aboutVersionLabel({ commit: 'abc1234', dirty: false, commits: [] })).toBe(
      'abc1234'
    );
    expect(aboutVersionLabel({ commit: 'abc1234', dirty: true, commits: [] })).toBe(
      'abc1234-dirty'
    );
  });
});
