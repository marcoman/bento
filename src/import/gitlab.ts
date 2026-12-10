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
  SHELL_NOTE,
} from './text';

const RESERVED = new Set([
  'stages',
  'include',
  'variables',
  'workflow',
  'default',
  'image',
  'services',
  'cache',
  'before_script',
  'after_script',
  'spec',
]);

const DEFAULT_STAGE_ORDER = ['.pre', 'build', 'test', 'deploy', '.post'];

/**
 * GitLab stages stay in file order. Jobs in a stage become tasks.
 * `extends` is resolved only when the template is in this same file.
 * `include` is named and left alone.
 */
export function parseGitLabCI(content: string, filename: string): ImportedPipeline {
  let doc: unknown;
  try {
    doc = parse(content, { merge: true });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unknown error';
    throw new ImportError(`Could not parse this GitLab CI file (${detail}).`);
  }
  if (!isRecord(doc)) {
    throw new ImportError('This GitLab CI file is not a mapping.');
  }

  const notes: string[] = [];
  for (const ref of includeRefs(doc.include)) {
    notes.push(`Unresolved include: ${ref}. It was not fetched.`);
  }

  const rawJobs = new Map<string, Record<string, unknown>>();
  for (const [key, value] of Object.entries(doc)) {
    if (RESERVED.has(key) || !isRecord(value)) continue;
    rawJobs.set(key, value);
  }

  const visible = [...rawJobs.entries()].filter(([key]) => !key.startsWith('.'));
  if (visible.length === 0) {
    const extra = notes.length > 0 ? ` ${notes.join(' ')}` : '';
    throw new ImportError(`This GitLab CI file has no jobs.${extra}`);
  }

  const resolved = new Map<string, Record<string, unknown>>();
  for (const [name] of visible) {
    resolved.set(name, resolveExtends(name, rawJobs, notes, new Set()));
  }

  const declared = stageOrder(doc.stages);
  const used = new Set<string>();
  for (const job of resolved.values()) {
    used.add(jobStage(job, declared));
  }
  const ordered = [
    ...declared.filter((stage) => used.has(stage)),
    ...[...used].filter((stage) => !declared.includes(stage)),
  ];

  const stages: ImportedStage[] = ordered.map((stageName) => {
    const jobs = [...resolved.entries()].filter(([, job]) => jobStage(job, declared) === stageName);
    const allManual = jobs.every(([, job]) => job.when === 'manual');
    const tasks = jobs.map(([name, job]) => jobToTask(name, job, notes));
    const gateLabel =
      jobs.length === 1 ? jobs[0][0] : `${stageName} approval`;
    return {
      title: stageName,
      description: '',
      tasks,
      gateBefore: allManual
        ? { type: 'manual' as const, label: clip(gateLabel, 40) }
        : null,
    };
  });

  const stem = fileStem(filename);
  const name = stem === '.gitlab-ci' ? 'GitLab CI' : stem;
  return {
    format: 'gitlab',
    name,
    lede: buildLede(filename, '', dedupeNotes(notes)),
    stages,
    notes: dedupeNotes(notes),
  };
}

function stageOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_STAGE_ORDER];
  const names = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return names.length > 0 ? names : [...DEFAULT_STAGE_ORDER];
}

function jobStage(job: Record<string, unknown>, declared: string[]): string {
  if (typeof job.stage === 'string' && job.stage.trim()) return job.stage.trim();
  if (declared.includes('test')) return 'test';
  return declared[0] ?? 'test';
}

function resolveExtends(
  name: string,
  jobs: Map<string, Record<string, unknown>>,
  notes: string[],
  seen: Set<string>
): Record<string, unknown> {
  const raw = jobs.get(name);
  if (!raw || seen.has(name)) return {};
  const nextSeen = new Set(seen);
  nextSeen.add(name);

  let merged: Record<string, unknown> = {};
  for (const base of asStrings(raw.extends)) {
    if (!jobs.has(base)) {
      notes.push(`Unresolved extends: ${base}.`);
      continue;
    }
    merged = { ...merged, ...resolveExtends(base, jobs, notes, nextSeen) };
  }
  const own = { ...raw };
  delete own.extends;
  return { ...merged, ...own };
}

function jobToTask(
  name: string,
  job: Record<string, unknown>,
  notes: string[]
): ImportedTask {
  const bits: string[] = [];
  if (job.when === 'manual') bits.push('Manual');
  else if (job.when === 'delayed') bits.push('Delayed');
  else if (job.when === 'never') bits.push('Never runs');

  if (scriptText(job.script)) bits.push(SHELL_NOTE);
  else if (job.trigger !== undefined) {
    bits.push('Triggers a child pipeline');
    const ref = triggerRef(job.trigger);
    if (ref) notes.push(`Unresolved child pipeline: ${ref}. It was not fetched.`);
  }

  if (typeof job.image === 'string' && job.image.trim()) bits.push(job.image.trim());
  const env = environmentName(job.environment);
  if (env) bits.push(`environment ${env}`);
  const needs = asNeeds(job.needs);
  if (needs.length > 0) bits.push(`needs ${needs.join(', ')}`);
  if (job.rules !== undefined) bits.push('Has rules');
  if (job.parallel !== undefined) bits.push('Parallel, drawn once');

  const script = scriptText(job.script);
  const image = typeof job.image === 'string' ? job.image : '';
  const toolIds = matchToolIds([name, script, image], script ? ['shell'] : []);

  return {
    title: name,
    description: joinParts(bits),
    ...(toolIds.length > 0 ? { toolIds } : {}),
  };
}

function scriptText(value: unknown): string {
  if (typeof value === 'string') return oneLine(value);
  if (!Array.isArray(value)) return '';
  const lines = value
    .map((item) => (typeof item === 'string' ? oneLine(item) : ''))
    .filter(Boolean);
  return lines.join(' · ');
}

function environmentName(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (isRecord(value) && typeof value.name === 'string') return value.name.trim();
  return '';
}

function asNeeds(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  const needs: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) needs.push(item.trim());
    else if (isRecord(item) && typeof item.job === 'string') needs.push(item.job.trim());
  }
  return needs;
}

function asStrings(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

function includeRefs(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.map(includeRef).filter(Boolean);
}

function includeRef(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (!isRecord(value)) return '';
  if (typeof value.local === 'string') return value.local.trim();
  if (typeof value.template === 'string') return `template ${value.template.trim()}`;
  if (typeof value.component === 'string') return `component ${value.component.trim()}`;
  if (typeof value.remote === 'string') return value.remote.trim();
  if (typeof value.project === 'string') {
    const file = asStrings(value.file).join(', ');
    return file ? `${value.project.trim()} (${file})` : value.project.trim();
  }
  return 'an include';
}

function triggerRef(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (!isRecord(value)) return '';
  if (typeof value.include === 'string') return value.include.trim();
  if (typeof value.project === 'string') return value.project.trim();
  if (typeof value.strategy === 'string') return '';
  return '';
}
