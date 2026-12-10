import { detectFormat } from './detect';
import { parseGitHubActions } from './github';
import { parseGitLabCI } from './gitlab';
import { parseJenkinsfile } from './jenkins';
import { ImportedPipeline, PipelineFormat } from './types';

export function importPipeline(content: string, filename: string): ImportedPipeline {
  const format: PipelineFormat = detectFormat(filename, content);
  if (format === 'github') return parseGitHubActions(content, filename);
  if (format === 'gitlab') return parseGitLabCI(content, filename);
  return parseJenkinsfile(content, filename);
}
