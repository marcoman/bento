import fallback from './about.fallback.json';

export interface AboutCommit {
  hash: string;
  date: string;
  subject: string;
}

export interface AboutInfo {
  /** Release number from package.json, baked in at build time. */
  version: string;
  commit: string;
  dirty: boolean;
  commits: AboutCommit[];
}

export const ABOUT_AUTHOR = 'Marco Morales';
export const ABOUT_REPO_URL = 'https://github.com/marcoman/bento';
export const ABOUT_REPO_LABEL = 'marcoman/bento';

declare const __BENTO_ABOUT__: AboutInfo | undefined;

/** Build injects __BENTO_ABOUT__ in Vite. Tests and plain tsc use the fallback snapshot. */
export const ABOUT: AboutInfo =
  typeof __BENTO_ABOUT__ !== 'undefined' ? __BENTO_ABOUT__ : (fallback as AboutInfo);

/** Short SHA beside the release number. Dirty trees get a -dirty suffix. */
export function aboutVersionLabel(info: Pick<AboutInfo, 'commit' | 'dirty'> = ABOUT): string {
  return info.dirty ? `${info.commit}-dirty` : info.commit;
}
