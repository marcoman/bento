import { classifyPipelinePath } from './detect';
import { DiscoveredPipelineFile, PipelineFormat } from './types';

interface FsFileHandle {
  kind: 'file';
  getFile: () => Promise<File>;
}

interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  entries: () => AsyncIterable<[string, FsFileHandle | FsDirectoryHandle]>;
}

export function directoryPicker(): (() => Promise<FsDirectoryHandle>) | undefined {
  const host = window as unknown as {
    showDirectoryPicker?: () => Promise<FsDirectoryHandle>;
  };
  return host.showDirectoryPicker;
}

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  'vendor',
  '.next',
  'out',
  'target',
  '.venv',
  'venv',
  '__pycache__',
]);

const MAX_DEPTH = 6;
const MAX_FILES = 40;
const MAX_BYTES = 1_000_000;

export async function scanDirectoryHandle(
  root: FsDirectoryHandle
): Promise<DiscoveredPipelineFile[]> {
  const found: DiscoveredPipelineFile[] = [];

  const walk = async (
    dir: FsDirectoryHandle,
    prefix: string,
    depth: number
  ): Promise<void> => {
    if (depth > MAX_DEPTH || found.length >= MAX_FILES) return;
    for await (const [name, handle] of dir.entries()) {
      if (found.length >= MAX_FILES) return;
      if (handle.kind === 'directory') {
        if (SKIP_DIRS.has(name)) continue;
        if (name.startsWith('.') && name !== '.github' && name !== '.gitlab') continue;
        const next = prefix ? `${prefix}/${name}` : name;
        await walk(handle, next, depth + 1);
        continue;
      }
      const relativePath = prefix ? `${prefix}/${name}` : name;
      const format = classifyPipelinePath(relativePath);
      if (!format) continue;
      const file = await handle.getFile();
      if (file.size > MAX_BYTES) continue;
      found.push({ id: relativePath, relativePath, format, file });
    }
  };

  await walk(root, '', 0);
  found.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return found;
}

export function discoverFromFileList(files: FileList | File[]): DiscoveredPipelineFile[] {
  const found: DiscoveredPipelineFile[] = [];
  for (const file of Array.from(files)) {
    const relative = file.webkitRelativePath || file.name;
    const format: PipelineFormat | null = classifyPipelinePath(relative);
    if (!format) continue;
    if (file.size > MAX_BYTES) continue;
    found.push({
      id: relative,
      relativePath: relative,
      format,
      file,
    });
  }
  found.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return found;
}

export function formatLabel(format: PipelineFormat): string {
  if (format === 'github') return 'GitHub Actions';
  if (format === 'gitlab') return 'GitLab CI';
  return 'Jenkins';
}
