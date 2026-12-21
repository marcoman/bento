import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isIconName, storedIconName } from '../server/icons';
import {
  adoptSharedDiagram,
  isLibraryId,
  listLibrary,
  shareLibraryDiagram,
} from '../server/library';
import { migrateLegacyWorkspace } from '../server/workspace';
import { libraryMonogram, templateLibraryTitle } from '../src/ui/library';
import { storedIconName as clientStoredIconName } from '../src/ui/icons';
import fs from 'node:fs';

const savedDir = process.env.BENTO_DATA_DIR;
let tempDir = '';

afterEach(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  tempDir = '';
  if (savedDir === undefined) delete process.env.BENTO_DATA_DIR;
  else process.env.BENTO_DATA_DIR = savedDir;
});

function writeUsers(users: { id: string; username: string; role: 'admin' | 'user' }[]): void {
  fs.writeFileSync(
    path.join(tempDir, 'users.json'),
    JSON.stringify(
      users.map((user) => ({
        ...user,
        passwordHash: 'x',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })),
      null,
      2
    )
  );
}

function writeDiagram(dir: string, id: string, title: string, logoFile?: string): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${id}.bento.json`),
    JSON.stringify({
      eyebrow: 'Northwind',
      title,
      lede: 'From referral to paid claim.',
      logoFile,
      accountTeam: { ae: 'Ada', se: 'Sam', csm: '' },
      stages: [{ id: 'a' }, { id: 'b' }],
    })
  );
}

describe('diagram library', () => {
  it('builds a monogram from the title, then the eyebrow', () => {
    expect(libraryMonogram('Northwind Pipeline', 'LaunchDarkly')).toBe('NP');
    expect(libraryMonogram('', 'Acme')).toBe('AC');
  });

  it('prefixes a pipeline template name for the library card', () => {
    expect(templateLibraryTitle('Minimal 3-Stage Flow')).toBe('Template: Minimal 3-Stage Flow');
  });

  it('accepts a plain library id and rejects a path', () => {
    expect(isLibraryId('northwind-ab12cd')).toBe(true);
    expect(isLibraryId('../users')).toBe(false);
    expect(isLibraryId('a/b')).toBe(false);
  });

  it('stores icon names as a safe file name', () => {
    expect(storedIconName('Acme Logo.PNG')).toBe('acme-logo.png');
    expect(clientStoredIconName('Acme Logo.PNG')).toBe('acme-logo.png');
    expect(isIconName('acme-logo.png')).toBe(true);
    expect(isIconName('../acme.png')).toBe(false);
  });

  it('lists title-block metadata from one user library', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'bento-library-'));
    process.env.BENTO_DATA_DIR = tempDir;
    writeUsers([{ id: 'user_aaa', username: 'marco', role: 'admin' }]);
    writeDiagram(path.join(tempDir, 'users', 'user_aaa', 'library'), 'northwind-ab12cd', 'Claims intake');

    const items = listLibrary('mine', 'user_aaa');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'northwind-ab12cd',
      eyebrow: 'Northwind',
      title: 'Claims intake',
      lede: 'From referral to paid claim.',
      stageCount: 2,
      accountTeam: { ae: 'Ada', se: 'Sam', csm: '' },
    });
    expect(listLibrary('mine', 'user_bbb')).toEqual([]);
  });

  it('moves a legacy library into the admin workspace', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'bento-library-'));
    process.env.BENTO_DATA_DIR = tempDir;
    writeUsers([{ id: 'user_aaa', username: 'marco', role: 'admin' }]);
    writeDiagram(path.join(tempDir, 'library'), 'legacy-ab12cd', 'Legacy diagram');
    fs.writeFileSync(path.join(tempDir, 'ui.json'), '{"collapsed":["tools"]}\n');

    migrateLegacyWorkspace();

    expect(listLibrary('mine', 'user_aaa').map((item) => item.id)).toEqual(['legacy-ab12cd']);
    expect(fs.existsSync(path.join(tempDir, 'library'))).toBe(false);
    expect(fs.readFileSync(path.join(tempDir, 'users', 'user_aaa', 'ui.json'), 'utf8')).toContain(
      'tools'
    );
  });

  it('shares a diagram and its icon, then lets another user adopt a copy', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'bento-library-'));
    process.env.BENTO_DATA_DIR = tempDir;
    writeUsers([
      { id: 'user_aaa', username: 'marco', role: 'admin' },
      { id: 'user_bbb', username: 'lee', role: 'user' },
    ]);
    const library = path.join(tempDir, 'users', 'user_aaa', 'library');
    const icons = path.join(tempDir, 'users', 'user_aaa', 'icons');
    writeDiagram(library, 'acme-ab12cd', 'Acme pipeline', 'acme.png');
    fs.mkdirSync(icons, { recursive: true });
    fs.writeFileSync(path.join(icons, 'acme.png'), 'png-bytes');

    const shared = shareLibraryDiagram('user_aaa', 'acme-ab12cd');
    expect(shared?.id).toBe('acme-ab12cd');
    expect(listLibrary('shared', 'user_bbb')).toHaveLength(1);
    expect(fs.readFileSync(path.join(tempDir, 'shared', 'icons', 'acme.png'), 'utf8')).toBe(
      'png-bytes'
    );

    const adopted = adoptSharedDiagram('user_bbb', 'acme-ab12cd');
    expect(adopted?.title).toBe('Acme pipeline');
    expect(listLibrary('mine', 'user_bbb')).toHaveLength(1);
    expect(
      fs.readFileSync(path.join(tempDir, 'users', 'user_bbb', 'icons', 'acme.png'), 'utf8')
    ).toBe('png-bytes');
    expect(listLibrary('mine', 'user_aaa')).toHaveLength(1);
  });
});
