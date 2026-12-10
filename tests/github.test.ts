import { describe, expect, it } from 'vitest';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';

const WORKFLOW = `
name: CI
on:
  push:
    branches: [main]
  pull_request:
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm run lint
  build:
    name: Build app
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Unit test
        run: npm test
  deploy:
    needs: [build, lint]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - name: Ship
        run: ./deploy.sh
  release:
    needs: deploy
    uses: org/shared/.github/workflows/release.yml@v1
`;

describe('GitHub Actions import', () => {
  const pipeline = importPipeline(WORKFLOW, '.github/workflows/ci.yml');

  it('draws parallel jobs as one stage and later jobs as later stages', () => {
    expect(pipeline.format).toBe('github');
    expect(pipeline.name).toBe('CI');
    expect(pipeline.stages.map((stage) => stage.title)).toEqual([
      'lint · Build app',
      'deploy',
      'release',
    ]);
  });

  it('uses jobs as tasks when a wave has several, and steps when it has one', () => {
    expect(pipeline.stages[0].tasks.map((task) => task.title)).toEqual(['lint', 'Build app']);
    expect(pipeline.stages[0].description).toContain('run together');
    expect(pipeline.stages[1].tasks.map((task) => task.title)).toEqual(['Ship']);
    expect(pipeline.stages[1].description).toContain('environment production');
    expect(pipeline.stages[1].description).toContain('ubuntu-latest');
  });

  it('names a reusable workflow and does not pretend to have fetched it', () => {
    expect(pipeline.stages[2].tasks[0].description).toContain('org/shared/.github/workflows/release.yml@v1');
    expect(pipeline.notes.join(' ')).toContain('Unresolved workflow');
    expect(pipeline.lede).toContain('was not fetched');
  });

  it('names an unnamed run by its program and notes that it is a shell script', () => {
    const lone = importPipeline(
      `
name: Test
on: push
jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - run: sudo -E ./mvnw -B verify
      - name: Publish
        run: npm publish
`,
      'unit.yml'
    );
    expect(lone.stages[0].tasks.map((task) => task.title)).toEqual(['./mvnw', 'Publish']);
    expect(lone.stages[0].tasks.every((task) => task.description === 'Shell script.')).toBe(true);
  });

  it('leaves LaunchDarkly capabilities empty', () => {
    const diagram = importedToDiagram(pipeline);
    expect(diagram.eyebrow).toBe('GitHub Actions');
    expect(diagram.stages.every((stage) => stage.capabilities.length === 0)).toBe(true);
    expect(diagram.stages.every((stage) => stage.tasks.every((task) => task.capabilities.length === 0))).toBe(
      true
    );
  });

  it('keeps a cycle in one stage instead of looping forever', () => {
    const cycled = importPipeline(
      `
name: Loop
on: push
jobs:
  a:
    needs: b
    runs-on: ubuntu-latest
    steps:
      - run: echo a
  b:
    needs: a
    runs-on: ubuntu-latest
    steps:
      - run: echo b
`,
      'loop.yml'
    );
    expect(cycled.stages).toHaveLength(1);
    expect(cycled.notes.join(' ')).toContain('depend on each other');
  });
});
