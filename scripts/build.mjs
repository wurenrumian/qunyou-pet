// Bundle main / preload / renderer with esbuild and copy static renderer files.
// Type checking is done by `tsc --noEmit` in the npm `build` script before this runs.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const src = (rel) => path.join(root, rel);
const out = (rel) => path.join(dist, rel);

await rm(dist, { recursive: true, force: true });

const shared = {
  bundle: true,
  logLevel: 'info',
  sourcemap: false,
  minify: true,
  target: 'es2022',
};

const nodeBundles = [
  ['src/main/main.ts', 'main/main.js'],
  ['src/preload/preload.ts', 'preload/preload.js'],
  ['src/preload/panel.ts', 'preload/panel.js'],
  ['src/preload/effects.ts', 'preload/effects.js'],
  ['src/preload/lockscreen.ts', 'preload/lockscreen.js'],
];

const browserBundles = [
  ['src/renderer/renderer.ts', 'renderer/renderer.js'],
  ['src/panel/panel.ts', 'panel/panel.js'],
  ['src/overlay/overlay.ts', 'overlay/overlay.js'],
  ['src/lockscreen/lockscreen.ts', 'lockscreen/lockscreen.js'],
];

const staticFiles = [
  ['src/renderer/index.html', 'renderer/index.html'],
  ['src/renderer/style.css', 'renderer/style.css'],
  ['src/panel/panel.html', 'panel/panel.html'],
  ['src/panel/panel.css', 'panel/panel.css'],
  ['src/overlay/overlay.html', 'overlay/overlay.html'],
  ['src/overlay/overlay.css', 'overlay/overlay.css'],
  ['src/lockscreen/lockscreen.html', 'lockscreen/lockscreen.html'],
  ['src/lockscreen/lockscreen.css', 'lockscreen/lockscreen.css'],
];

await Promise.all([
  ...nodeBundles.map(([entry, outfile]) =>
    build({
      ...shared,
      entryPoints: [src(entry)],
      outfile: out(outfile),
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
    }),
  ),
  ...browserBundles.map(([entry, outfile]) =>
    build({
      ...shared,
      entryPoints: [src(entry)],
      outfile: out(outfile),
      platform: 'browser',
      format: 'iife',
    }),
  ),
]);

for (const [from, to] of staticFiles) {
  await mkdir(path.dirname(out(to)), { recursive: true });
  await cp(src(from), out(to));
}
