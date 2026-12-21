import { describe, expect, it } from 'vitest';
import { mergeRecent, type RecentEntry } from '../src/ui/recents';

describe('mergeRecent', () => {
  it('puts the newest first and caps at eight', () => {
    let list: RecentEntry[] = [];
    for (let i = 0; i < 10; i += 1) {
      list = mergeRecent(list, {
        libraryId: `diagram-${i}`,
        scope: 'mine',
        title: `Title ${i}`,
        fileName: `file-${i}.bento.json`,
        savedAt: `2026-01-${String((i % 9) + 1).padStart(2, '0')}T00:00:00.000Z`,
      });
    }
    expect(list).toHaveLength(8);
    expect(list[0]?.fileName).toBe('file-9.bento.json');
    expect(list[7]?.fileName).toBe('file-2.bento.json');
  });

  it('dedupes by scope + libraryId and keeps the new pointer', () => {
    const first = mergeRecent([], {
      libraryId: 'fox',
      scope: 'mine',
      title: 'old',
      fileName: 'fox.bento.json',
      id: 'old-id',
    });
    const next = mergeRecent(first, {
      libraryId: 'fox',
      scope: 'mine',
      title: 'new',
      fileName: 'fox.bento.json',
      id: 'new-id',
    });
    expect(next).toHaveLength(1);
    expect(next[0]?.id).toBe('new-id');
    expect(next[0]?.title).toBe('new');
  });

  it('keeps mine and shared pointers for the same library id separate', () => {
    const mine = mergeRecent([], {
      libraryId: 'fox',
      scope: 'mine',
      title: 'Mine',
      fileName: 'fox.bento.json',
    });
    const both = mergeRecent(mine, {
      libraryId: 'fox',
      scope: 'shared',
      title: 'Shared',
      fileName: 'fox.bento.json',
    });
    expect(both).toHaveLength(2);
  });
});
