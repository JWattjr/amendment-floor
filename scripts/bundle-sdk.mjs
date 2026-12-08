import { build } from 'esbuild';

await build({
  entryPoints: ['frontend/genlayer-entry.js'],
  outfile: 'frontend/vendor/genlayer.js',
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
});

console.log('Bundled genlayer-js into frontend/vendor/genlayer.js');
