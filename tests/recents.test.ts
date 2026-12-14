import { describe, expect, it } from 'vitest';
import { mergeRecent, type RecentEntry } from '../src/ui/recents';
import type { Diagram } from '../src/types';
import { emptyAccountTeam } from '../src/types';

function stubDiagram(title: string): Diagram {
  return {
    schemaVersion: 1,
    id: `diagram-${title}`,
    eyebrow: 'LaunchDarkly',
    title,
    lede: '',
    accountTeam: emptyAccountTeam(),
    feedbackLoopCaption: '',
    feedbackLoops: [],
    tags: [],
    people: [],
    stages: [],
    options: {
      showPeople: false,
      showCitations: false,
      showFeedbackLoop: false,
      stagesPerRow: null,
      enabledPillars: {
        'feature-management': true,
        'agent-management': true,
        'release-autopilot': true,
      },
    },
  };
}

describe('mergeRecent', () => {
  it('puts the newest first and caps at eight', () => {
    let list: RecentEntry[] = [];
    for (let i = 0; i < 10; i += 1) {
      list = mergeRecent(list, {
        name: `file-${i}.bento.json`,
        diagram: stubDiagram(`t${i}`),
        savedAt: `2026-01-0${(i % 9) + 1}T00:00:00.000Z`,
      });
    }
    expect(list).toHaveLength(8);
    expect(list[0]?.name).toBe('file-9.bento.json');
    expect(list[7]?.name).toBe('file-2.bento.json');
  });

  it('dedupes by name case-insensitively and keeps the new snapshot', () => {
    const first = mergeRecent([], {
      name: 'Fox.bento.json',
      diagram: stubDiagram('old'),
      id: 'old-id',
    });
    const next = mergeRecent(first, {
      name: 'fox.bento.json',
      diagram: stubDiagram('new'),
      id: 'new-id',
    });
    expect(next).toHaveLength(1);
    expect(next[0]?.id).toBe('new-id');
    expect(next[0]?.diagram.title).toBe('new');
  });
});
