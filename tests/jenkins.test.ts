import { describe, expect, it } from 'vitest';
import { importPipeline } from '../src/import/importPipeline';
import { importedToDiagram } from '../src/import/toDiagram';
import { ImportError } from '../src/import/types';

const JENKINS = `
@Library('shared-lib') _

pipeline {
  agent any
  stages {
    stage('Build') {
      steps {
        sh 'npm ci'
        sh 'echo {not a block}'
        // generated later
        dir('web') {
          sh 'npm run build'
        }
      }
    }
    stage('Test') {
      parallel {
        stage('Unit') {
          steps { sh 'npm test' }
        }
        stage('Lint') {
          steps { sh 'npm run lint' }
        }
      }
    }
    stage('Deploy') {
      agent { docker { image 'node:20' } }
      when { branch 'main' }
      input { message 'Deploy to production?' }
      steps {
        sh './deploy.sh'
      }
    }
  }
  post {
    always { echo 'done' }
  }
}
`;

describe('Jenkinsfile import', () => {
  const pipeline = importPipeline(JENKINS, 'Jenkinsfile');

  it('turns declarative stages into diagram stages and steps into tasks', () => {
    expect(pipeline.name).toBe('Jenkinsfile');
    expect(pipeline.stages.map((stage) => stage.title)).toEqual(['Build', 'Test', 'Deploy']);
    expect(pipeline.stages[0].tasks.map((task) => task.title)).toEqual(['npm', 'echo', 'npm']);
    expect(pipeline.stages[0].tasks[0].description).toBe('Shell script.');
    expect(pipeline.stages[0].tasks[1].description).toBe('Shell script.');
    expect(pipeline.stages[0].tasks[2].description).toContain('web');
    expect(pipeline.stages[0].tasks[2].description).toContain('Shell script.');
  });

  it('draws parallel branches as tasks of the parent stage', () => {
    expect(pipeline.stages[1].tasks.map((task) => task.title)).toEqual(['Unit', 'Lint']);
    expect(pipeline.stages[1].tasks[0].description).toBe('Shell script.');
  });

  it('records the input as a manual gate and keeps the when clause', () => {
    expect(pipeline.stages[2].description).toContain('When branch is main');
    expect(pipeline.stages[2].description).toContain('Image node:20');
    const diagram = importedToDiagram(pipeline);
    expect(diagram.stages[1].gateAfter).toMatchObject({
      type: 'manual',
      label: 'Deploy to product…',
    });
    expect(diagram.eyebrow).toBe('Jenkins');
    expect(diagram.stages.every((stage) => stage.capabilities.length === 0)).toBe(true);
  });

  it('names shared libraries and post blocks without drawing them', () => {
    expect(pipeline.notes.join(' ')).toContain('shared-lib');
    expect(pipeline.notes.join(' ')).toContain('Post actions');
    expect(pipeline.stages[0].tasks.map((task) => task.title)).not.toContain('done');
  });

  it('refuses a scripted Jenkinsfile', () => {
    expect(() =>
      importPipeline("node {\n  stage('Build') {\n    sh 'make'\n  }\n}\n", 'Jenkinsfile')
    ).toThrow(ImportError);
  });

  it('flattens nested sequential stages', () => {
    const nested = importPipeline(
      `
pipeline {
  agent none
  stages {
    stage('Deploy') {
      stages {
        stage('EU') { steps { sh './deploy eu' } }
        stage('US') { steps { sh './deploy us' } }
      }
    }
  }
}
`,
      'Jenkinsfile'
    );
    expect(nested.stages.map((stage) => stage.title)).toEqual(['Deploy / EU', 'Deploy / US']);
    expect(nested.stages[0].tasks[0].title).toBe('./deploy');
    expect(nested.stages[0].tasks[0].description).toBe('Shell script.');
  });
});
