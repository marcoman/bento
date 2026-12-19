import { afterEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { getDataDir } from '../server/dataDir';
import { getLogDir } from '../server/logDir';

const saved = {
  data: process.env.BENTO_DATA_DIR,
  logs: process.env.BENTO_LOG_DIR,
};

afterEach(() => {
  if (saved.data === undefined) delete process.env.BENTO_DATA_DIR;
  else process.env.BENTO_DATA_DIR = saved.data;
  if (saved.logs === undefined) delete process.env.BENTO_LOG_DIR;
  else process.env.BENTO_LOG_DIR = saved.logs;
});

describe('service paths', () => {
  it('defaults data and logs beside the working directory', () => {
    delete process.env.BENTO_DATA_DIR;
    delete process.env.BENTO_LOG_DIR;
    expect(getDataDir()).toBe(path.resolve('.bento'));
    expect(getLogDir()).toBe(path.resolve('logs'));
  });

  it('honors the install paths', () => {
    process.env.BENTO_DATA_DIR = '/opt/bento/data';
    process.env.BENTO_LOG_DIR = '/opt/bento/logs';
    expect(getDataDir()).toBe('/opt/bento/data');
    expect(getLogDir()).toBe('/opt/bento/logs');
  });
});
