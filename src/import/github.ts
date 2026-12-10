import { parse } from 'yaml';
import { matchToolIds } from '../data/tools';
import { ImportError, ImportedPipeline, ImportedStage, ImportedTask } from './types';
import {
  buildLede,
  clip,
  dedupeNotes,
  fileStem,
  isRecord,
  joinParts,
  oneLine,
  programName,
  SHELL_NOTE,
} from './text';

/**
 * GitHub Actions has jobs, not stages. Jobs with no unmet `needs`
 * run together, so each of those waves becomes one diagram stage.
 * A wave with one job uses that job's steps as tasks. A wave with
 * several jobs uses the jobs as tasks.
 */
export function parseGitHubActions(content: string, filename: string): ImportedPipeline {
  let doc: unknown;
  try {
    doc = parse(content, { merge: true });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unknown error';
    throw new ImportError(`Could not parse this workflow (${detail}).`);
  }
  if (!isRecord(doc) || !isRecord(doc.jobs)) {
    throw new ImportError('This workflow has no jobs.');
  }

  const jobEntries = Object.entries(doc.jobs).filter((entry): entry is [string, Record<string, unknown>] =>
    isRecord(entry[1])
  );
  if (jobEntries.length === 0) {
    throw new ImportError('This workflow has no jobs.');
  }

  const jobs = new Map(jobEntries);
  const notes: string[] = [];
  const order = jobEntries.map(([id]) => id);
  const waves = jobWaves(order, jobs, notes);

  const stages: ImportedStage[] = waves.map((wave) => waveToStage(wave, jobs, notes));
  const workflowName =
    typeof doc.name === 'string' && doc.name.trim() ? oneLine(doc.name) : fileStem(filename);
  const triggers = summarizeTriggers(doc.on);

  return {
    format: 'github',
    name: workflowName,
    lede: buildLede(filename, triggers, dedupeNotes(notes)),
    stages,
    notes: dedupeNotes(notes),
  };
}

function jobWaves(
  order: string[],
  jobs: Map<string, Record<string, unknown>>,
  notes: string[]
): string[][] {
  const remaining = new Set(order);
  const placed = new Set<string>();
  const waves: string[][] = [];
  const known = new Set(order);

  const needsOf = (id: string): string[] => {
    const needs = asNeeds(jobs.get(id)?.needs);
    for (const need of needs) {
      if (!known.has(need)) {
        notes.push(`Job ${id} needs ${need}, which is not in this file.`);
      }
    }
    return needs;
  };

  while (remaining.size > 0) {
    const ready = order.filter(
      (id) =>
        remaining.has(id) &&
        needsOf(id).every((need) => placed.has(need) || !remaining.has(need))
    );
    if (ready.length === 0) {
      const stuck = order.filter((id) => remaining.has(id));
      notes.push(
        `${stuck.join(' and ')} depend on each other, so they were drawn in one stage.`
      );
      waves.push(stuck);
      break;
    }
    waves.push(ready);
    for (const id of ready) {
      remaining.delete(id);
      placed.add(id);
    }
  }

  return waves;
}

function waveToStage(
  wave: string[],
  jobs: Map<string, Record<string, unknown>>,
  notes: string[]
): ImportedStage {
  const names = wave.map((id) => jobDisplayName(id, jobs.get(id) ?? {}));
  const title = waveTitle(names);
  const listed = names.join(' · ');

  if (wave.length === 1) {
    const id = wave[0];
    const job = jobs.get(id) ?? {};
    return {
      title,
      description: singleJobDescription(job, title === names[0] ? '' : names[0]),
      tasks: tasksForJob(id, job, notes),
    };
  }

  const description =
    title === listed ? 'These jobs run together.' : `Together: ${names.join(', ')}.`;
  return {
    title,
    description,
    tasks: wave.map((id) => jobAsTask(id, jobs.get(id) ?? {}, notes)),
  };
}

function tasksForJob(
  id: string,
  job: Record<string, unknown>,
  notes: string[]
): ImportedTask[] {
  const uses = typeof job.uses === 'string' ? job.uses.trim() : '';
  if (uses) {
    notes.push(`Unresolved workflow: ${uses}. It was not fetched.`);
    return [{ title: workflowLabel(uses), description: uses }];
  }

  const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
  if (steps.length === 0) {
    return [{ title: jobDisplayName(id, job), description: 'No steps.' }];
  }
  return steps.map((step) => stepToTask(step));
}

function jobAsTask(
  id: string,
  job: Record<string, unknown>,
  notes: string[]
): ImportedTask {
  const name = jobDisplayName(id, job);
  const uses = typeof job.uses === 'string' ? job.uses.trim() : '';
  if (uses) notes.push(`Unresolved workflow: ${uses}. It was not fetched.`);

  const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
  const labels = collapseShellLabels(steps.map(stepLabel).filter(Boolean));
  const description = joinParts([
    uses || undefined,
    labels.length > 0 ? labels.slice(0, 4).join(' · ') : undefined,
    labels.length > 4 ? `+${labels.length - 4} more` : undefined,
    environmentPhrase(job.environment),
    conditionPhrase(job.if),
    runsOnLabel(job['runs-on']),
  ]);
  const toolIds = matchToolIds(
    [uses],
    steps.flatMap((step) => stepToolIds(step))
  );

  return toolIds.length > 0 ? { title: name, description, toolIds } : { title: name, description };
}

function singleJobDescription(job: Record<string, unknown>, fullName: string): string {
  const matrix = isRecord(job.strategy) && job.strategy.matrix ? 'Matrix job, drawn once.' : '';
  return joinParts(
    [fullName, runsOnLabel(job['runs-on']), environmentPhrase(job.environment), conditionPhrase(job.if), matrix],
    220
  );
}

function stepToTask(step: Record<string, unknown>): ImportedTask {
  const named = typeof step.name === 'string' ? oneLine(step.name) : '';
  const uses = typeof step.uses === 'string' ? step.uses.trim() : '';
  const run = typeof step.run === 'string' ? step.run.trim() : '';

  const toolIds = stepToolIds(step);
  const withTools = (task: ImportedTask): ImportedTask =>
    toolIds.length > 0 ? { ...task, toolIds } : task;

  if (run) {
    return withTools({ title: named || programName(run) || 'shell', description: SHELL_NOTE });
  }
  if (named && uses) return withTools({ title: named, description: uses });
  if (uses) return withTools({ title: actionLabel(uses), description: uses });
  if (named) return withTools({ title: named, description: '' });
  return withTools({ title: 'Step', description: '' });
}

function stepToolIds(step: Record<string, unknown>): string[] {
  const named = typeof step.name === 'string' ? step.name : '';
  const uses = typeof step.uses === 'string' ? step.uses : '';
  const run = typeof step.run === 'string' ? step.run : '';
  return matchToolIds([named, uses, run], run ? ['shell'] : []);
}

function stepLabel(step: Record<string, unknown>): string {
  const run = typeof step.run === 'string' ? step.run.trim() : '';
  if (run) {
    const named = typeof step.name === 'string' ? oneLine(step.name) : '';
    return named || SHELL_NOTE;
  }
  if (typeof step.name === 'string' && step.name.trim()) return oneLine(step.name);
  if (typeof step.uses === 'string' && step.uses.trim()) return actionLabel(step.uses);
  return '';
}

function collapseShellLabels(labels: string[]): string[] {
  const collapsed: string[] = [];
  for (const label of labels) {
    if (label === SHELL_NOTE && collapsed[collapsed.length - 1] === SHELL_NOTE) continue;
    collapsed.push(label);
  }
  return collapsed;
}

function jobDisplayName(id: string, job: Record<string, unknown>): string {
  if (typeof job.name === 'string' && job.name.trim()) return oneLine(job.name);
  return id;
}

function waveTitle(names: string[]): string {
  if (names.length === 1) return names[0];
  const joined = names.join(' · ');
  if (joined.length <= 22) return joined;
  return names[0];
}

function actionLabel(uses: string): string {
  const leaf = uses.split('@')[0]?.split('/').pop() || uses;
  if (leaf === 'checkout') return 'Checkout';
  return leaf.replace(/-action$/, '');
}

function workflowLabel(uses: string): string {
  const leaf = uses.split('@')[0]?.split('/').pop() || 'workflow';
  return leaf.replace(/\.ya?ml$/, '') || 'workflow';
}

function runsOnLabel(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string').join(', ');
  }
  if (isRecord(value)) {
    if (Array.isArray(value.labels)) {
      return value.labels.filter((item): item is string => typeof item === 'string').join(', ');
    }
    if (typeof value.group === 'string') return value.group;
  }
  return '';
}

function environmentPhrase(value: unknown): string {
  const name = environmentName(value);
  return name ? `environment ${name}` : '';
}

function environmentName(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (isRecord(value) && typeof value.name === 'string') return value.name.trim();
  return '';
}

function conditionPhrase(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  return `if ${clip(value, 80)}`;
}

function asNeeds(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  const needs: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) needs.push(item.trim());
    else if (isRecord(item) && typeof item.id === 'string' && item.id.trim()) needs.push(item.id.trim());
  }
  return needs;
}

function summarizeTriggers(on: unknown): string {
  if (typeof on === 'string' && on.trim()) return `On ${on.trim()}.`;
  if (Array.isArray(on)) {
    const names = on.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
    return names.length > 0 ? `On ${names.join(', ')}.` : '';
  }
  if (isRecord(on)) {
    const names = Object.keys(on);
    return names.length > 0 ? `On ${names.join(', ')}.` : '';
  }
  return '';
}
