// Bundle main / preload / renderer with esbuild and copy static renderer files.
// Type checking is done by `tsc --noEmit` in the npm `build` script before this runs.
import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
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
  ['src/duel/duel.ts', 'duel/duel.js'],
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
  ['src/duel/duel.html', 'duel/duel.html'],
  ['src/duel/duel.css', 'duel/duel.css'],
  ['src/duel/duel-lp.css', 'duel/duel-lp.css'],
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
  if (from.endsWith('.css')) {
    const res = await build({
      entryPoints: [src(from)],
      write: false,
      bundle: true,
      minify: true,
      logLevel: 'silent',
    });
    const issues = [...res.errors, ...res.warnings];
    if (issues.length > 0) {
      for (const issue of issues) {
        const loc = issue.location ? `${from}:${issue.location.line}:${issue.location.column}` : from;
        console.error(`[css-check] ${loc}: ${issue.text}`);
      }
      throw new Error(`CSS validation failed for ${from} (${issues.length} issue(s))`);
    }
    const cssText = res.outputFiles?.[0]?.text;
    if (typeof cssText !== 'string') {
      throw new Error(`CSS minify produced no output for ${from}`);
    }
    await writeFile(out(to), cssText, 'utf8');
    continue;
  }
  await cp(src(from), out(to));
}
