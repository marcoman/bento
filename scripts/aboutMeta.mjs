import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENERATED_DIR = path.join(ROOT, 'src', 'generated');
const GENERATED_FILE = path.join(GENERATED_DIR, 'about.json');

function git(args) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

/** Version from package.json. This is the release number shown in About. */
export function packageVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.0.0';
}

/** Collect package version, short SHA, dirty flag, and the last 10 commit subjects. */
export function collectAboutMeta() {
  const version = packageVersion();
  try {
    const commit = git(['rev-parse', '--short', 'HEAD']);
    const dirty = git(['status', '--porcelain']).length > 0;
    const log = git([
      'log',
      '-10',
      '--pretty=format:%h\t%ad\t%s',
      '--date=short',
    ]);
    const commits = log
      ? log.split('\n').map((line) => {
          const [hash, date, ...rest] = line.split('\t');
          return { hash, date, subject: rest.join('\t') };
        })
      : [];
    return { version, commit, dirty, commits };
  } catch {
    return null;
  }
}

/** Write src/generated/about.json when git is available. Returns the meta used. */
export function writeAboutMeta(fallback) {
  const collected = collectAboutMeta();
  const meta = collected ?? { ...fallback, version: packageVersion() };
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  fs.writeFileSync(GENERATED_FILE, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  return meta;
}
