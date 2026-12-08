import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

function findApiAndMonorepoRoots(startDir: string = __dirname): {
  apiRoot: string;
  monorepoRoot: string;
} {
  let cursor = resolve(startDir);
  for (let i = 0; i < 6; i += 1) {
    if (
      existsSync(join(cursor, 'package.json')) &&
      existsSync(join(cursor, 'prisma', 'schema.prisma'))
    ) {
      return {
        apiRoot: cursor,
        monorepoRoot: resolve(cursor, '../..'),
      };
    }
    const parent = dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  const fallbackApiRoot = resolve(startDir, '../..');
  return {
    apiRoot: fallbackApiRoot,
    monorepoRoot: resolve(fallbackApiRoot, '../..'),
  };
}

export function getDefaultEnvFilePaths(startDir: string = __dirname): string[] {
  const { apiRoot, monorepoRoot } = findApiAndMonorepoRoots(startDir);
  return Array.from(new Set([join(apiRoot, '.env'), join(monorepoRoot, '.env')]));
}

export function parseEnvContent(content: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const normalizedLine = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = normalizedLine.indexOf('=');
    if (eqIdx <= 0) {
      continue;
    }
    const key = normalizedLine.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }
    let val = normalizedLine.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }
  return parsed;
}

/**
 * Loads `apps/api/.env` then monorepo root `.env` into `process.env`
 * without ever overriding variables already defined in the runtime shell.
 */
export function loadEnvFiles(
  filePaths: string[] = getDefaultEnvFilePaths(),
  targetEnv: Record<string, string | undefined> = process.env,
): string[] {
  const loadedFiles: string[] = [];
  for (const filePath of filePaths) {
    if (!existsSync(filePath)) {
      continue;
    }
    const entries = parseEnvContent(readFileSync(filePath, 'utf8'));
    for (const [key, value] of Object.entries(entries)) {
      const current = targetEnv[key];
      if (current === undefined || current === '') {
        targetEnv[key] = value;
      }
    }
    loadedFiles.push(filePath);
  }
  return loadedFiles;
}

if (process.env.NODE_ENV !== 'test') {
  loadEnvFiles();
}
