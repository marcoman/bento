import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';
import { ImportError, PipelineFormat } from '../src/import/types';

const referenceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../reference'
);

interface DrawnExpect {
  format: PipelineFormat;
  stages: { title: string; tasks: number }[];
  notes: string[];
}

/**
 * Stage titles and task counts locked from the pinned upstream files.
 * A change here means the importer started reading a real pipeline differently.
 */
const drawn: Record<string, DrawnExpect> = {
  'apache-arrow/github/archery.yml': {
    format: 'github',
    stages: [{ title: 'Archery Unittests and Crossbow Check Config', tasks: 8 }],
    notes: [],
  },
  'apache-beam/github/beam_PreCommit_Python.yml': {
    format: 'github',
    stages: [{ title: '${{ matrix.job_name }} (${{ matrix.python_version }})', tasks: 7 }],
    notes: [],
  },
  'apache-camel/jenkins/Jenkinsfile': {
    format: 'jenkins',
    stages: [
      { title: 'Provision alt-arch nodes', tasks: 1 },
      { title: 'BuildAndTest', tasks: 7 },
    ],
    notes: [
      'Post actions were left off the diagram.',
      'A matrix was drawn once, not expanded.',
    ],
  },
  'apache-commons-lang/github/maven.yml': {
    format: 'github',
    stages: [{ title: 'build', tasks: 4 }],
    notes: [],
  },
  'apache-drill/github/ci.yml': {
    format: 'github',
    stages: [
      {
        title: 'Main Build (java ${{ matrix.java }}, shard ${{ matrix.shard }})',
        tasks: 2,
      },
    ],
    notes: [],
  },
  'apache-kafka/github/build.yml': {
    format: 'github',
    stages: [
      { title: 'Configure Workflow', tasks: 3 },
      { title: 'Load Test Catalog', tasks: 2 },
      { title: 'API Checker Java 25', tasks: 2 },
      { title: 'Collate Test Catalog', tasks: 2 },
      { title: 'Update Test Catalog', tasks: 4 },
    ],
    notes: [],
  },
  'apache-kafka/github/ci.yml': {
    format: 'github',
    stages: [{ title: 'build', tasks: 1 }],
    notes: ['Unresolved workflow: ./.github/workflows/build.yml. It was not fetched.'],
  },
  'apache-maven/jenkins/Jenkinsfile': {
    format: 'jenkins',
    stages: [{ title: 'Build / Test - JDK17', tasks: 3 }],
    notes: [],
  },
  'apache-yetus/gitlab/.gitlab-ci.yml': {
    format: 'gitlab',
    stages: [{ title: 'test', tasks: 1 }],
    notes: [],
  },
  'apache-zookeeper/jenkins/Jenkinsfile': {
    format: 'jenkins',
    stages: [{ title: 'Prepare', tasks: 2 }],
    notes: [
      'Post actions were left off the diagram.',
      'A matrix was drawn once, not expanded.',
    ],
  },
  'gitlab-terraform-images/gitlab/.gitlab-ci.yml': {
    format: 'gitlab',
    stages: [
      { title: 'test', tasks: 2 },
      { title: 'build', tasks: 1 },
      { title: 'deploy', tasks: 2 },
    ],
    notes: [],
  },
};

/** Famous files whose shape we record, and which the importer refuses on purpose. */
const refused: Record<string, RegExp> = {
  'gitlab-runner/gitlab/.gitlab-ci.yml': /has no jobs/,
  'jenkinsci-jenkins/jenkins/Jenkinsfile': /no declarative pipeline/,
};

function referencePipelines(): string[] {
  const found: string[] = [];
  for (const project of fs.readdirSync(referenceRoot)) {
    const projectDir = path.join(referenceRoot, project);
    if (!fs.statSync(projectDir).isDirectory()) continue;
    for (const system of ['github', 'gitlab', 'jenkins']) {
      const systemDir = path.join(projectDir, system);
      if (!fs.existsSync(systemDir)) continue;
      for (const name of fs.readdirSync(systemDir)) {
        const full = path.join(systemDir, name);
        if (!fs.statSync(full).isFile()) continue;
        found.push(path.relative(referenceRoot, full).split(path.sep).join('/'));
      }
    }
  }
  return found.sort();
}

describe('reference pipelines', () => {
  const files = referencePipelines();

  it('has an expectation for every pinned example', () => {
    const known = [...Object.keys(drawn), ...Object.keys(refused)].sort();
    expect(files).toEqual(known);
  });

  it.each(Object.entries(drawn))('%s keeps its stage shape', (relativePath, expected) => {
    const text = fs.readFileSync(path.join(referenceRoot, relativePath), 'utf8');
    const pipeline = importPipeline(text, relativePath);
    expect(pipeline.format).toBe(expected.format);
    expect(
      pipeline.stages.map((stage) => ({ title: stage.title, tasks: stage.tasks.length }))
    ).toEqual(expected.stages);
    expect(pipeline.notes).toEqual(expected.notes);
    const diagram = importedToDiagram(pipeline);
    expect(diagram.stages.every((stage) => stage.capabilities.length === 0)).toBe(true);
    expect(
      diagram.stages.every((stage) => stage.tasks.every((task) => task.capabilities.length === 0))
    ).toBe(true);
  });

  it.each(Object.entries(refused))('%s is refused', (relativePath, pattern) => {
    const text = fs.readFileSync(path.join(referenceRoot, relativePath), 'utf8');
    expect(() => importPipeline(text, relativePath)).toThrow(ImportError);
    expect(() => importPipeline(text, relativePath)).toThrow(pattern);
  });
});
