// Bundle main / preload / renderer with esbuild and copy static renderer files.
// Type checking is done by `tsc --noEmit` in the npm `build` script before this runs.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });

const shared = {
  bundle: true,
  logLevel: 'info',
  sourcemap: false,
  minify: false,
  target: 'es2022',
};

await Promise.all([
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/main/main.ts')],
    outfile: path.join(dist, 'main/main.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/preload/preload.ts')],
    outfile: path.join(dist, 'preload/preload.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/renderer/renderer.ts')],
    outfile: path.join(dist, 'renderer/renderer.js'),
    platform: 'browser',
    format: 'iife',
  }),
]);

await mkdir(path.join(dist, 'renderer'), { recursive: true });
await cp(path.join(root, 'src/renderer/index.html'), path.join(dist, 'renderer/index.html'));
await cp(path.join(root, 'src/renderer/style.css'), path.join(dist, 'renderer/style.css'));
