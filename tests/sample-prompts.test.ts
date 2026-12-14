import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_PROMPTS } from '../src/data/samplePrompts';

describe('sample prompts', () => {
  it('keeps the chat prompt beside each new reference', () => {
    const pinned = SAMPLE_PROMPTS.filter((prompt) => prompt.reference);
    expect(pinned.map((prompt) => prompt.reference).sort()).toEqual([
      'debarpan-ci-cd',
      'gitlab-auto-devops',
      'naveed-cicd-pipeline',
      'tydukes-coding-style-guide',
    ]);
    for (const prompt of pinned) {
      const file = path.resolve('reference', prompt.reference ?? '', 'PROMPT');
      expect(fs.readFileSync(file, 'utf8').trim()).toBe(prompt.text.trim());
    }
  });
});
