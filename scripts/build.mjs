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
    entryPoints: [path.join(root, 'src/preload/panel.ts')],
    outfile: path.join(dist, 'preload/panel.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/preload/effects.ts')],
    outfile: path.join(dist, 'preload/effects.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/preload/lockscreen.ts')],
    outfile: path.join(dist, 'preload/lockscreen.js'),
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
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/panel/panel.ts')],
    outfile: path.join(dist, 'panel/panel.js'),
    platform: 'browser',
    format: 'iife',
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/overlay/overlay.ts')],
    outfile: path.join(dist, 'overlay/overlay.js'),
    platform: 'browser',
    format: 'iife',
  }),
  build({
    ...shared,
    entryPoints: [path.join(root, 'src/lockscreen/lockscreen.ts')],
    outfile: path.join(dist, 'lockscreen/lockscreen.js'),
    platform: 'browser',
    format: 'iife',
  }),
]);

await mkdir(path.join(dist, 'renderer'), { recursive: true });
await mkdir(path.join(dist, 'panel'), { recursive: true });
await mkdir(path.join(dist, 'overlay'), { recursive: true });
await mkdir(path.join(dist, 'lockscreen'), { recursive: true });
await cp(path.join(root, 'src/renderer/index.html'), path.join(dist, 'renderer/index.html'));
await cp(path.join(root, 'src/renderer/style.css'), path.join(dist, 'renderer/style.css'));
await cp(path.join(root, 'src/panel/panel.html'), path.join(dist, 'panel/panel.html'));
await cp(path.join(root, 'src/panel/panel.css'), path.join(dist, 'panel/panel.css'));
await cp(path.join(root, 'src/overlay/overlay.html'), path.join(dist, 'overlay/overlay.html'));
await cp(path.join(root, 'src/overlay/overlay.css'), path.join(dist, 'overlay/overlay.css'));
await cp(path.join(root, 'src/lockscreen/lockscreen.html'), path.join(dist, 'lockscreen/lockscreen.html'));
await cp(path.join(root, 'src/lockscreen/lockscreen.css'), path.join(dist, 'lockscreen/lockscreen.css'));
