import { readFileSync } from 'node:fs';

/** The version of this package, read from its package.json (the nearest one above this module named create-exponentialcms). */
function packageVersion(): string {
  let dir = new URL('./', import.meta.url);
  for (let depth = 0; depth < 4; depth++) {
    try {
      const pkg = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8')) as { name?: string; version?: string };
      if (pkg.name === 'create-exponentialcms' && typeof pkg.version === 'string') return pkg.version;
    } catch {
      // no package.json at this level: one up
    }
    dir = new URL('../', dir);
  }
  throw new Error('create-exponentialcms: cannot find its package.json');
}

/**
 * The version of create-exponentialcms, read from its package.json, so a release changes the version in one place.
 */
export const VERSION: string = packageVersion();
