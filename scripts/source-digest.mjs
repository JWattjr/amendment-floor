import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractPath = join(root, 'contracts', 'amendment_floor.py');
const distRoot = join(root, 'dist');

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  }));
  return nested.flat();
}

const files = [contractPath, ...(await listFiles(distRoot))]
  .map((path) => ({ path, relativePath: relative(root, path).split(sep).join('/') }))
  .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
const hash = createHash('sha256');
for (const entry of files) {
  const bytes = await readFile(entry.path);
  hash.update(`${entry.relativePath}\0${bytes.byteLength}\0`);
  hash.update(bytes);
  hash.update('\0');
}

console.log(JSON.stringify({
  algorithm: 'SHA-256',
  sourceRevision: `sha256:${hash.digest('hex')}`,
  files: files.map((entry) => entry.relativePath),
}, null, 2));
