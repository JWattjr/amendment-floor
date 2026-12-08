import { cp, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'frontend');
const output = path.join(root, 'dist');
const relativeOutput = path.relative(root, output);
if (relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  throw new Error(`Refusing to remove build output outside the project: ${output}`);
}
await stat(path.join(source, 'vendor', 'genlayer.js'));
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
console.log(`Built static application in ${output}`);
