// Generate tray / app icons from assets/pig-side.svg.
// Outputs: assets/tray.png (32x32) and build/icon.ico + build/icon.png (512x512).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(import.meta.dirname, '..');
const svg = await readFile(path.join(root, 'assets/pig-side.svg'));
const svgText = svg.toString('utf8');

function render(size) {
  return sharp(svg, { density: 384 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

// Tray icon: pale pig alone disappears on light taskbars at 16px. Put the pig on a
// deep-sage rounded badge with a cream rim and a warm glow so it reads on both light
// and dark Windows taskbars. Source pig-side.svg stays untouched.
const pigInner = svgText
  .replace(/^\uFEFF/, '')
  .replace(/<\?xml[^>]*\?>/g, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/^[\s\S]*?<svg[^>]*>/i, '')
  .replace(/<\/svg>\s*$/i, '')
  .replaceAll('#FFD2B1', '#FFE2C8')
  .replaceAll('#FFA8A7', '#FFB4B0')
  .replaceAll('#FF7D86', '#FF7784')
  .replaceAll('#E6508F', '#F2528F');

const traySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="badge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#59764f" />
      <stop offset="0.55" stop-color="#3a5338" />
      <stop offset="1" stop-color="#27392a" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="58%">
      <stop offset="0" stop-color="#ffd7a3" stop-opacity="0.32" />
      <stop offset="1" stop-color="#ffd7a3" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect x="1.5" y="1.5" width="61" height="61" rx="16" fill="url(#badge)" stroke="#f8ecd7" stroke-width="2.4" />
  <rect x="4.2" y="4.2" width="55.6" height="55.6" rx="13.4" fill="url(#glow)" />
  <ellipse cx="32" cy="54.5" rx="15.5" ry="4" fill="#142016" opacity="0.42" />
  <g transform="translate(6.5 6.5) scale(0.3984375)">${pigInner}</g>
</svg>`;

function renderTray(size) {
  return sharp(Buffer.from(traySvg), { density: 384 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

await mkdir(path.join(root, 'build'), { recursive: true });
await mkdir(path.join(root, 'assets'), { recursive: true });

await writeFile(path.join(root, 'assets/tray.png'), await renderTray(64));
await writeFile(path.join(root, 'build/icon.png'), await render(512));

const icoSources = await Promise.all([16, 24, 32, 48, 64, 128, 256].map(render));
await writeFile(path.join(root, 'build/icon.ico'), await pngToIco(icoSources));

console.log('icons written: assets/tray.png, build/icon.png, build/icon.ico');
