export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function clip(value: string, max: number): string {
  const line = oneLine(value);
  if (line.length <= max) return line;
  return `${line.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export const SHELL_NOTE = 'Shell script.';

const SHELL_WRAPPERS = new Set(['sudo', 'command', 'time', 'exec', 'nohup', 'env']);

/**
 * The program a shell step runs, without its arguments.
 * `sudo -E ./mvnw verify` becomes `./mvnw`. `mvn -B test` becomes `mvn`.
 */
export function programName(command: string): string {
  const tokens = firstLine(command).split(/\s+/).filter(Boolean);
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    const assignment = /^[A-Za-z_][A-Za-z0-9_]*=/.test(token);
    if (SHELL_WRAPPERS.has(token) || token.startsWith('-') || assignment) {
      index += 1;
      continue;
    }
    break;
  }
  const token = tokens[index];
  if (!token) return '';
  if (token.startsWith('./') || token.startsWith('../')) return token;
  return token.split(/[/\\]/).pop() || token;
}

export function firstLine(value: string): string {
  const line = value
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean);
  return line ?? '';
}

export function joinParts(parts: Array<string | undefined>, max = 180): string {
  const text = parts
    .map((part) => (part ? oneLine(part) : ''))
    .filter(Boolean)
    .join(' · ');
  return clip(text, max);
}

export function fileStem(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  return base.replace(/\.ya?ml$/i, '') || base || 'pipeline';
}

export function buildLede(filename: string, detail: string, notes: string[]): string {
  const parts = [`Imported from ${filename}.`];
  if (detail.trim()) parts.push(detail.trim());
  if (notes.length > 0) parts.push(notes.join(' '));
  return clip(parts.join(' '), 460);
}

export function dedupeNotes(notes: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const note of notes) {
    const trimmed = note.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}
