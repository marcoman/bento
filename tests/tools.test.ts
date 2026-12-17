import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOOLS, matchToolIds, stageToolIds, toolIconPath, toolsForPicker } from '../src/data/tools';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';
import { parseDiagramJson } from '../src/utils/export';

const ICONS = path.resolve('reference/icons');

describe('tool catalog', () => {
  it('has a file for each mark', () => {
    expect(TOOLS).toHaveLength(59);
    for (const tool of TOOLS) {
      if (tool.file.endsWith('.png')) {
        const file = path.resolve('public/icons', tool.file);
        expect(fs.existsSync(file), tool.file).toBe(true);
        expect(toolIconPath(tool)).toBe(`/icons/${tool.file}`);
        continue;
      }
      const file = path.join(ICONS, tool.file);
      expect(fs.existsSync(file), tool.file).toBe(true);
      expect(fs.readFileSync(file, 'utf8').startsWith('<svg')).toBe(true);
    }
    expect(toolIconPath(TOOLS.find((tool) => tool.id === 'launchdarkly')!)).toBe(
      '/icons/osmo.png'
    );
  });
});

describe('toolsForPicker', () => {
  it('lists tools by name', () => {
    const names = toolsForPicker('').map((tool) => tool.name);
    const sorted = [...names].sort((a, b) =>
      a.replace(/^[^a-z0-9]+/i, '').localeCompare(b.replace(/^[^a-z0-9]+/i, ''), undefined, {
        sensitivity: 'base',
      })
    );
    expect(names).toEqual(sorted);
    expect(names.indexOf('Git')).toBeLessThan(names.indexOf('GitHub'));
    expect(names.indexOf('.NET')).toBeLessThan(names.indexOf('Node.js'));
  });

  it('narrows by name or id and leaves the card order alone', () => {
    expect(toolsForPicker('java').map((tool) => tool.id)).toEqual(['java']);
    expect(toolsForPicker('azure').map((tool) => tool.id)).toEqual(['azure', 'azure-devops']);
    expect(toolsForPicker('dotnet').map((tool) => tool.id)).toEqual(['dotnet']);
    expect(toolsForPicker('no-such-tool')).toEqual([]);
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

  it('reads the new languages and leaves bash on Shell', () => {
    expect(matchToolIds(['swift test'])).toEqual(['swift']);
    expect(matchToolIds(['kotlinc app.kt'])).toEqual(['kotlin']);
    expect(matchToolIds(['curl elasticsearch:9200'])).toEqual(['elasticsearch']);
    expect(matchToolIds(['datadog-ci junit upload'])).toEqual(['datadog']);
    expect(matchToolIds(['optimizely flag'])).toEqual(['optimizely']);
    expect(matchToolIds(['bash script'])).toEqual(['shell']);
    expect(matchToolIds(['elastic beanstalk'])).toEqual([]);
  });

  it('reads the wider catalog without grabbing nearby words', () => {
    expect(matchToolIds(['sbt test'])).toEqual(['scala']);
    expect(matchToolIds(['scalable rollout'])).toEqual([]);
    expect(matchToolIds(['psql "$DATABASE_URL"'])).toEqual(['postgres']);
    expect(matchToolIds(['flux bootstrap'])).toEqual(['flux']);
    expect(matchToolIds(['in flux'])).toEqual([]);
    expect(matchToolIds(['composer install'])).toEqual(['php']);
    expect(matchToolIds(['slack notify'])).toEqual(['slack']);
    expect(matchToolIds(['jira issue KEY-1'])).toEqual(['jira']);
    expect(matchToolIds(['uses: launchdarkly/find-code-refs@v2'])).toEqual(['launchdarkly']);
    expect(matchToolIds(['ld config'])).toEqual([]);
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
    expect(parsed.people).toEqual([]);
    expect(parsed.accountTeam).toEqual({ ae: '', se: '', csm: '' });
    expect(JSON.stringify(parsed)).not.toContain('base64');
  });

  it('keeps roster names and drops a blank one', () => {
    const parsed = parseDiagramJson(
      JSON.stringify({
        stages: [],
        people: [
          { id: 'person-qa', label: 'QA' },
          { id: 'person-blank', label: '   ' },
          { label: 'SRE' },
        ],
      })
    );
    expect(parsed.people.map((person) => person.label)).toEqual(['QA', 'SRE']);
    expect(parsed.people[1]?.id).toBe('person-2');
  });

  it('keeps one name for each account role and drops anything else', () => {
    const parsed = parseDiagramJson(
      JSON.stringify({
        stages: [],
        accountTeam: { ae: ' Ada Lovelace ', se: '  ', csm: 4 },
      })
    );
    expect(parsed.accountTeam).toEqual({ ae: 'Ada Lovelace', se: '', csm: '' });
  });
});
