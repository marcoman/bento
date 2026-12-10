import { describe, expect, it } from 'vitest';
import { classifyPipelinePath, detectFormat } from '../src/import/detect';
import { ImportError } from '../src/import/types';

describe('classifyPipelinePath', () => {
  it('recognizes conventional CI paths and ignores the rest', () => {
    expect(classifyPipelinePath('.github/workflows/ci.yml')).toBe('github');
    expect(classifyPipelinePath('app/.github/workflows/release.yaml')).toBe('github');
    expect(classifyPipelinePath('.gitlab-ci.yml')).toBe('gitlab');
    expect(classifyPipelinePath('services/api/.gitlab-ci.yaml')).toBe('gitlab');
    expect(classifyPipelinePath('Jenkinsfile')).toBe('jenkins');
    expect(classifyPipelinePath('deploy/Jenkinsfile.prod')).toBe('jenkins');
    expect(classifyPipelinePath('README.md')).toBeNull();
    expect(classifyPipelinePath('src/app.yml')).toBeNull();
    expect(classifyPipelinePath('JenkinsfileOld')).toBeNull();
  });
});

describe('detectFormat', () => {
  it('sniffs a GitHub workflow that was uploaded without its folder', () => {
    const yaml = `
name: CI
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
`;
    expect(detectFormat('ci.yml', yaml)).toBe('github');
  });

  it('sniffs GitLab CI from a script job', () => {
    const yaml = `
unit:
  script:
    - npm test
`;
    expect(detectFormat('pipeline.yml', yaml)).toBe('gitlab');
  });

  it('treats a Jenkinsfile name as Jenkins even when it is scripted', () => {
    expect(detectFormat('Jenkinsfile', "node { stage('Build') { sh 'make' } }\n")).toBe('jenkins');
  });

  it('refuses a file that is none of the three', () => {
    expect(() => detectFormat('notes.txt', 'hello')).toThrow(ImportError);
  });
});
