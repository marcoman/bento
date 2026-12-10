import { describe, expect, it } from 'vitest';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';

const GITLAB = `
include:
  - local: ci/security.yml
  - project: platform/ci
    file: /templates/scan.yml

stages:
  - build
  - test
  - deploy

.build:
  image: node:20
  script:
    - npm ci

compile:
  extends: .build
  stage: build
  script:
    - npm run build

unit:
  stage: test
  script:
    - npm test
  needs: [compile]

ship:
  stage: deploy
  when: manual
  environment: production
  script:
    - ./deploy.sh
`;

describe('GitLab CI import', () => {
  const pipeline = importPipeline(GITLAB, '.gitlab-ci.yml');

  it('keeps GitLab stage order and turns jobs into tasks', () => {
    expect(pipeline.name).toBe('GitLab CI');
    expect(pipeline.stages.map((stage) => stage.title)).toEqual(['build', 'test', 'deploy']);
    expect(pipeline.stages[0].tasks[0].title).toBe('compile');
    expect(pipeline.stages[0].tasks[0].description).toContain('Shell script.');
    expect(pipeline.stages[0].tasks[0].description).not.toContain('npm run build');
    expect(pipeline.stages[0].tasks[0].description).toContain('node:20');
    expect(pipeline.stages[1].tasks[0].description).toContain('needs compile');
  });

  it('puts a manual stage behind a gate on the previous stage', () => {
    const diagram = importedToDiagram(pipeline);
    expect(diagram.stages[1].gateAfter).toMatchObject({
      type: 'manual',
      label: 'ship',
    });
    expect(diagram.stages[2].tasks[0].description).toContain('Manual');
    expect(diagram.stages.every((stage) => stage.capabilities.length === 0)).toBe(true);
  });

  it('lists includes and does not fetch them', () => {
    expect(pipeline.notes.join(' ')).toContain('ci/security.yml');
    expect(pipeline.notes.join(' ')).toContain('platform/ci');
    expect(pipeline.lede).toContain('was not fetched');
  });

  it('resolves a YAML merge key in the same file', () => {
    const merged = importPipeline(
      `
stages: [test]
.base: &base
  image: node:20
unit:
  <<: *base
  stage: test
  script: npm test
`,
      '.gitlab-ci.yml'
    );
    expect(merged.stages[0].tasks[0].description).toContain('node:20');
    expect(merged.stages[0].tasks[0].description).toContain('Shell script.');
    expect(merged.stages[0].tasks[0].description).not.toContain('npm test');
  });

  it('uses the default stage list when stages: is omitted', () => {
    const loose = importPipeline(
      `
compile:
  stage: build
  script: make
check:
  script: make test
`,
      'child.gitlab-ci.yml'
    );
    expect(loose.stages.map((stage) => stage.title)).toEqual(['build', 'test']);
    expect(loose.stages[1].tasks[0].title).toBe('check');
  });
});
