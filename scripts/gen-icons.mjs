// Generate tray / app icons from assets/pig-side.svg.
// Outputs: assets/tray.png (32x32) and build/icon.ico + build/icon.png (512x512).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(import.meta.dirname, '..');
const svg = await readFile(path.join(root, 'assets/pig-side.svg'));

function render(size) {
  return sharp(svg, { density: 384 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

await mkdir(path.join(root, 'build'), { recursive: true });
await mkdir(path.join(root, 'assets'), { recursive: true });

await writeFile(path.join(root, 'assets/tray.png'), await render(32));
await writeFile(path.join(root, 'build/icon.png'), await render(512));

const icoSources = await Promise.all([16, 24, 32, 48, 64, 128, 256].map(render));
await writeFile(path.join(root, 'build/icon.ico'), await pngToIco(icoSources));

console.log('icons written: assets/tray.png, build/icon.png, build/icon.ico');
