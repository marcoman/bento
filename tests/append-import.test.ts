import { describe, expect, it } from 'vitest';
import { importPipeline } from '../src/import/importPipeline';
import { appendImportedStages, importedToDiagram } from '../src/import/toDiagram';

const EXISTING = `
name: Current
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`;

const EXTRA = `
pipeline {
  agent any
  stages {
    stage('Ship') {
      input { message 'Go?' }
      steps { sh 'npm test' }
    }
    stage('Announce') {
      steps { echo 'done' }
    }
  }
}
`;

describe('appendImportedStages', () => {
  const diagram = importedToDiagram(importPipeline(EXISTING, 'current.yml'));
  const pipeline = importPipeline(EXTRA, 'Jenkinsfile');
  const appended = appendImportedStages(diagram, pipeline);

  it('keeps the current title and adds the new stages at the end', () => {
    expect(appended.title).toBe(diagram.title);
    expect(appended.lede).toBe(diagram.lede);
    expect(appended.stages.map((stage) => stage.title)).toEqual(['build', 'Ship', 'Announce']);
  });

  it('hangs a leading approval on the last stage already on the canvas', () => {
    expect(appended.stages[0].gateAfter).toMatchObject({ type: 'manual', label: 'Go?' });
    expect(appended.stages[1].description).not.toContain('Approval first');
    expect(appended.stages[1].tasks[0]).toMatchObject({
      title: 'npm',
      description: 'Shell script.',
    });
  });

  it('does not replace a gate that is already on the last stage', () => {
    const gated = {
      ...diagram,
      stages: [
        {
          ...diagram.stages[0],
          gateAfter: { type: 'manual' as const, label: 'Already', tagIds: [] },
        },
      ],
    };
    const next = appendImportedStages(gated, pipeline);
    expect(next.stages[0].gateAfter?.label).toBe('Already');
    expect(next.stages[1].description).toContain('Approval first');
  });
});
