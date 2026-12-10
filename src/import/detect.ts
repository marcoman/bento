import { parse } from 'yaml';
import { ImportError, PipelineFormat } from './types';
import { isRecord } from './text';

const GITLAB_RESERVED = new Set([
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

/**
 * Classify a path inside a checkout. Random YAML is not a pipeline
 * unless it sits in the conventional place.
 */
export function classifyPipelinePath(relativePath: string): PipelineFormat | null {
  const norm = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
  const base = norm.split('/').pop() ?? '';
  if (base === '.gitlab-ci.yml' || base === '.gitlab-ci.yaml') return 'gitlab';
  if (base === 'Jenkinsfile' || base.startsWith('Jenkinsfile.')) return 'jenkins';
  if (/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i.test(norm)) return 'github';
  return null;
}

export function detectFormat(filename: string, content: string): PipelineFormat {
  const byPath = classifyPipelinePath(filename);
  if (byPath === 'gitlab' || byPath === 'jenkins') return byPath;
  if (byPath === 'github') return 'github';

  const source = content.replace(/^\uFEFF/, '');
  if (/\bpipeline\s*\{/.test(source) || /Jenkinsfile/i.test(filename)) return 'jenkins';

  let doc: unknown;
  try {
    doc = parse(source, { merge: true });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unknown error';
    throw new ImportError(`Could not parse this file as YAML (${detail}).`);
  }

  if (!isRecord(doc)) {
    throw new ImportError('This file is not a pipeline definition.');
  }

  if (isGitHubWorkflow(doc)) return 'github';
  if (isGitLabCI(doc)) return 'gitlab';
  if ('jobs' in doc) return 'github';

  throw new ImportError(
    'Could not tell whether this is GitHub Actions, GitLab CI, or a Jenkinsfile.'
  );
}

function isGitHubWorkflow(doc: Record<string, unknown>): boolean {
  if (!isRecord(doc.jobs)) return false;
  if ('on' in doc || 'permissions' in doc || 'concurrency' in doc) return true;
  return Object.values(doc.jobs).some(
    (job) => isRecord(job) && ('runs-on' in job || 'steps' in job || 'uses' in job)
  );
}

function isGitLabCI(doc: Record<string, unknown>): boolean {
  if ('stages' in doc || 'include' in doc) return true;
  return Object.entries(doc).some(([key, value]) => {
    if (GITLAB_RESERVED.has(key) || key.startsWith('.')) return false;
    return isRecord(value) && ('script' in value || 'stage' in value || 'trigger' in value);
  });
}
