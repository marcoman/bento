import { describe, expect, it } from 'vitest';
import { PIPELINE_TEMPLATES, STAGE_TEMPLATES, TASK_TEMPLATES } from '../src/data/library';

function titles(tasks: { title: string }[]): string[] {
  return tasks.map((task) => task.title);
}

describe('reference pipeline tasks', () => {
  const reference = PIPELINE_TEMPLATES.find((template) => template.id === 'cicd-reference');
  const code = reference?.diagram.stages.find((stage) => stage.id === 'stage-code');
  const build = reference?.diagram.stages.find((stage) => stage.id === 'stage-build');

  it('puts specification, implementation, and the pull request on Code', () => {
    expect(titles(code?.tasks ?? [])).toEqual([
      'Specify the change',
      'Write code',
      'Open pull request',
    ]);
  });

  it('puts automated tests and an AppSec scan on Build/Test', () => {
    expect(titles(build?.tasks ?? [])).toEqual([
      'Automated tests',
      'AppSec scan',
      'Build immutable artifact',
    ]);
  });

  it('offers the same tasks from the stage and task libraries', () => {
    const codeStage = STAGE_TEMPLATES.find((template) => template.id === 'st-code');
    const buildStage = STAGE_TEMPLATES.find((template) => template.id === 'st-build');
    const library = titles(TASK_TEMPLATES.map((template) => template.task));

    expect(titles(codeStage?.stage.tasks ?? [])).toEqual([
      'Specify the change',
      'Write code',
      'Open pull request',
    ]);
    expect(titles(buildStage?.stage.tasks ?? [])).toEqual(['Automated tests', 'AppSec scan']);
    for (const title of [
      'Specify the change',
      'Write code',
      'Open pull request',
      'Automated tests',
      'AppSec scan',
    ]) {
      expect(library).toContain(title);
    }
  });
});
