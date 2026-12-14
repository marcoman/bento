import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOOLS, matchToolIds, stageToolIds } from '../src/data/tools';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';
import { parseDiagramJson } from '../src/utils/export';

const ICONS = path.resolve('reference/icons');

describe('tool catalog', () => {
  it('has thirty-two marks and a file for each', () => {
    expect(TOOLS).toHaveLength(32);
    for (const tool of TOOLS) {
      const file = path.join(ICONS, tool.file);
      expect(fs.existsSync(file), tool.file).toBe(true);
      expect(fs.readFileSync(file, 'utf8').startsWith('<svg')).toBe(true);
    }
  });
});

describe('matchToolIds', () => {
  it('reads a maven command as shell, maven, and java', () => {
    expect(matchToolIds(['./mvnw -B verify'], ['shell'])).toEqual(['shell', 'maven', 'java']);
  });

  it('reads npm as npm and node', () => {
    expect(matchToolIds(['npm test'])).toEqual(['npm', 'node']);
  });

  it('does not treat GitHub as Git, or Go? as Go', () => {
    expect(matchToolIds(['github.ref', 'Approval first: Go?'])).toEqual(['github']);
    expect(matchToolIds(['go test'])).toEqual(['go']);
  });

  it('keeps Azure DevOps off the Azure cloud mark', () => {
    expect(matchToolIds(['azure-devops'])).toEqual(['azure-devops']);
    expect(matchToolIds(['az login'])).toEqual(['azure']);
  });

  it('adds helm and kubernetes together', () => {
    expect(matchToolIds(['helm upgrade'])).toEqual(['kubernetes', 'helm']);
  });

  it('does not read javascript as Java', () => {
    expect(matchToolIds(['javascript'])).toEqual([]);
  });
});

describe('imported stage tools', () => {
  it('stamps the pipeline and the tools a named shell step hid', () => {
    const pipeline = importPipeline(
      `
name: Test
on: push
jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Unit test
        run: npm test
      - run: ./mvnw -B verify
`,
      'unit.yml'
    );
    const diagram = importedToDiagram(pipeline);
    expect(diagram.stages[0].toolIds).toEqual([
      'github',
      'shell',
      'git',
      'maven',
      'npm',
      'java',
      'node',
    ]);
  });

  it('stamps GitLab from the script and the image', () => {
    const pipeline = importPipeline(
      `
stages: [test]
unit:
  stage: test
  image: python:3.12
  script:
    - pytest
`,
      '.gitlab-ci.yml'
    );
    expect(stageToolIds([], [], 'gitlab')).toEqual(['gitlab']);
    expect(importedToDiagram(pipeline).stages[0].toolIds).toEqual(['gitlab', 'shell', 'python']);
  });
});

describe('diagram file', () => {
  it('keeps the logo file name and known tools, and drops the pixels', () => {
    const parsed = parseDiagramJson(
      JSON.stringify({
        stages: [
          {
            id: 's',
            title: 'Build',
            description: '',
            owner: '',
            beneficiary: '',
            tasks: [],
            capabilities: [],
            toolIds: ['maven', 'not-a-tool', 'java'],
          },
        ],
        logoFile: 'acme.svg',
        logoDataUrl: 'data:image/png;base64,abc',
      })
    );
    expect(parsed.logoFile).toBe('acme.svg');
    expect(parsed.stages[0].toolIds).toEqual(['maven', 'java']);
    expect(JSON.stringify(parsed)).not.toContain('base64');
  });
});
