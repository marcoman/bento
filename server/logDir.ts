import path from 'node:path';

/** Root for server log files. Default: `logs` beside the process working directory. */
export function getLogDir(): string {
  const raw = (process.env.BENTO_LOG_DIR || '').trim();
  return path.resolve(raw || 'logs');
}
