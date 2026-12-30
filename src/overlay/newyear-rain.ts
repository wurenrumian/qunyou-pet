/**
 * Festive red-envelope (红包) and gold-ingot (金元宝) rain shown in the effects overlay
 * exclusively while 《恭喜发财》 is actively playing.
 *
 * Uses a single fullscreen 2D canvas with 3x supersampled offscreen-baked metallic/silk sprites
 * (zero blob URLs, zero per-frame shadowBlur, zero DOM churn) plus 3-layer parallax physics,
 * gentle wind drift, 3D tumble sheen, drifting gold foil confetti, and specular metal glints.
 * Pointer-events remain `none` throughout; stopping zeroes canvas backing memory cleanly.
 */

export interface NewYearRainController {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

type SpriteKind = 'envelopeFu' | 'envelopeCoin' | 'ingotClassic' | 'ingotWarm';

interface SpriteSheet {
  envelopeFu: HTMLCanvasElement;
  envelopeCoin: HTMLCanvasElement;
  ingotClassic: HTMLCanvasElement;
  ingotWarm: HTMLCanvasElement;
  envelopeSheen: HTMLCanvasElement;
  starGlint: HTMLCanvasElement;
}

interface RainParticle {
  kind: SpriteKind;
  isIngot: boolean;
  /** 0 = far background, 1 = close foreground */
  depth: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseScale: number;
  alpha: number;
  rot: number;
  rotAmp: number;
  rotFreq: number;
  rotPhase: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  flipPhase: number;
  flipSpeed: number;
  glintPhase: number;
  glintSpeed: number;
}

interface FoilParticle {
  depth: number;
  x: number;
  y: number;
  vy: number;
  sizeW: number;
  sizeH: number;
  rot: number;
  rotSpeed: number;
  flipPhase: number;
  flipSpeed: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  warmTone: number;
}

// Logical sprite sizes (in CSS px at scale = 1), padded inside offscreen canvas for baked shadow.
const ENVELOPE_W = 40;
const ENVELOPE_H = 52;
const ENVELOPE_PAD = 8;

const INGOT_W = 54;
const INGOT_H = 38;
const INGOT_PAD = 8;

const BAKE_SCALE = 3;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Bake a tactile satin-red + embossed gold-foil red envelope (红包) at 3x supersampling.
 */
function bakeRedEnvelopeSprite(variant: 'fu' | 'coin'): HTMLCanvasElement {
  const totalW = ENVELOPE_W + ENVELOPE_PAD * 2;
  const totalH = ENVELOPE_H + ENVELOPE_PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = totalW * BAKE_SCALE;
  canvas.height = totalH * BAKE_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(BAKE_SCALE, BAKE_SCALE);
  ctx.translate(ENVELOPE_PAD, ENVELOPE_PAD);

  const w = ENVELOPE_W;
  const h = ENVELOPE_H;

  // 1. Soft baked drop shadow so runtime drawImage stays shadow-free and 60fps.
  ctx.save();
  ctx.shadowColor = 'rgba(54, 6, 12, 0.36)';
  ctx.shadowBlur = 5.5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.4;
  roundedRectPath(ctx, 1, 1, w - 2, h - 2, 5.2);
  ctx.fillStyle = '#c41622';
  ctx.fill();
  ctx.restore();

  // 2. Main satin crimson paper body with rich directional sheen.
  ctx.save();
  roundedRectPath(ctx, 1, 1, w - 2, h - 2, 5.2);
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(0, 0, w, h);
  bodyGrad.addColorStop(0, '#ee2e36');
  bodyGrad.addColorStop(0.32, '#d81a26');
  bodyGrad.addColorStop(0.72, '#b8101c');
  bodyGrad.addColorStop(1, '#8c0914');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal silk-brocade sheen bands across the lower pocket.
  const silkGrad = ctx.createLinearGradient(w * 0.1, h * 0.25, w * 0.9, h * 0.85);
  silkGrad.addColorStop(0, 'rgba(255, 214, 150, 0.0)');
  silkGrad.addColorStop(0.38, 'rgba(255, 224, 165, 0.11)');
  silkGrad.addColorStop(0.52, 'rgba(255, 245, 210, 0.16)');
  silkGrad.addColorStop(0.68, 'rgba(255, 214, 150, 0.03)');
  silkGrad.addColorStop(1, 'rgba(80, 4, 10, 0.18)');
  ctx.fillStyle = silkGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle diamond brocade watermark lattice in the lower body.
  ctx.strokeStyle = 'rgba(255, 212, 128, 0.09)';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  for (let offset = -h; offset < w + h; offset += 8.5) {
    ctx.moveTo(offset, h * 0.36);
    ctx.lineTo(offset + h * 0.64, h);
    ctx.moveTo(offset, h * 0.36);
    ctx.lineTo(offset - h * 0.64, h);
  }
  ctx.stroke();

  // Bottom warm vignette for paper depth.
  const bottomShade = ctx.createLinearGradient(0, h * 0.68, 0, h);
  bottomShade.addColorStop(0, 'rgba(70, 4, 10, 0)');
  bottomShade.addColorStop(1, 'rgba(56, 3, 8, 0.28)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  // 3. Embossed gold-foil double frame with classic corner accents.
  const goldStroke = ctx.createLinearGradient(4, 4, w - 4, h - 4);
  goldStroke.addColorStop(0, '#fff2b0');
  goldStroke.addColorStop(0.28, '#f6c343');
  goldStroke.addColorStop(0.55, '#d68c14');
  goldStroke.addColorStop(0.8, '#ffe07d');
  goldStroke.addColorStop(1, '#c47b0c');

  roundedRectPath(ctx, 4.4, 4.4, w - 8.8, h - 8.8, 3.2);
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 1.05;
  ctx.stroke();

  roundedRectPath(ctx, 6.4, 6.4, w - 12.8, h - 12.8, 2.0);
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.42)';
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // Delicate bottom auspicious cloud-bar accent.
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h - 8.6);
  ctx.lineTo(w * 0.72, h - 8.6);
  ctx.stroke();
  ctx.fillStyle = '#ffe58f';
  ctx.beginPath();
  ctx.arc(w * 0.5, h - 8.6, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // 4. Curved top flap drop-shadow onto the pocket body.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 7.6);
  ctx.quadraticCurveTo(w * 0.5, 25.4, w, 7.6);
  ctx.lineTo(w, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.shadowColor = 'rgba(62, 4, 10, 0.48)';
  ctx.shadowBlur = 3.2;
  ctx.shadowOffsetY = 1.8;

  const flapGrad = ctx.createLinearGradient(0, 0, w * 0.85, 22);
  flapGrad.addColorStop(0, '#f74345');
  flapGrad.addColorStop(0.45, '#e2232c');
  flapGrad.addColorStop(1, '#ba121d');
  ctx.fillStyle = flapGrad;
  ctx.fill();
  ctx.restore();

  // Gold foil piping along the flap curve + bright upper highlight edge.
  ctx.beginPath();
  ctx.moveTo(1.2, 7.8);
  ctx.quadraticCurveTo(w * 0.5, 25.2, w - 1.2, 7.8);
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(3.5, 8.6);
  ctx.quadraticCurveTo(w * 0.5, 24.0, w - 3.5, 8.6);
  ctx.strokeStyle = 'rgba(255, 251, 224, 0.72)';
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // Subtle top bevel highlight along the paper card edge.
  roundedRectPath(ctx, 1.5, 1.5, w - 3, h - 3, 4.7);
  ctx.strokeStyle = 'rgba(255, 198, 178, 0.34)';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  ctx.restore();

  // Outer crisp crimson rim.
  roundedRectPath(ctx, 1, 1, w - 2, h - 2, 5.2);
  ctx.strokeStyle = '#750912';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // 5. Central embossed gold-foil seal medallion.
  const cx = w * 0.5;
  const cy = 20.6;
  const r = 7.6;

  ctx.save();
  ctx.shadowColor = 'rgba(66, 6, 12, 0.42)';
  ctx.shadowBlur = 2.8;
  ctx.shadowOffsetY = 1.3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const sealGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  sealGrad.addColorStop(0, '#fff9ce');
  sealGrad.addColorStop(0.24, '#ffd966');
  sealGrad.addColorStop(0.55, '#e8a51c');
  sealGrad.addColorStop(0.82, '#b96d08');
  sealGrad.addColorStop(1, '#f7c948');
  ctx.fillStyle = sealGrad;
  ctx.fill();
  ctx.restore();

  // Medallion outer bronze rim & inner specular ring.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#8f4d04';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 250, 220, 0.82)';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  if (variant === 'fu') {
    // Embossed crimson "福" character inside the gold medallion.
    ctx.save();
    ctx.font = '700 9.6px "KaiTi", "STKaiti", "Songti SC", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 248, 210, 0.65)';
    ctx.fillText('福', cx + 0.3, cy + 0.75);
    ctx.fillStyle = '#a80d18';
    ctx.fillText('福', cx, cy + 0.45);
    ctx.restore();
  } else {
    // Classic embossed square-hole lucky coin motif.
    ctx.save();
    ctx.strokeStyle = '#9c5206';
    ctx.lineWidth = 0.7;
    ctx.fillStyle = '#b9121e';
    roundedRectPath(ctx, cx - 2.3, cy - 2.3, 4.6, 4.6, 0.6);
    ctx.fill();
    ctx.stroke();

    // Four cardinal embossed gold dots around the square hole.
    ctx.fillStyle = '#fff5bd';
    const d = 4.4;
    for (const [dx, dy] of [
      [0, -d],
      [d, 0],
      [0, d],
      [-d, 0],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Tiny specular catchlight on top-left of medallion.
  ctx.beginPath();
  ctx.arc(cx - 2.8, cy - 3.0, 1.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 240, 0.72)';
  ctx.fill();

  return canvas;
}

/**
 * Bake a sculptural 24K metallic gold ingot (金元宝) with specular bands, AO crevice,
 * bevelled boat rim, and warm bounce light at 3x supersampling.
 */
function bakeGoldIngotSprite(warmVariant: boolean): HTMLCanvasElement {
  const totalW = INGOT_W + INGOT_PAD * 2;
  const totalH = INGOT_H + INGOT_PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = totalW * BAKE_SCALE;
  canvas.height = totalH * BAKE_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(BAKE_SCALE, BAKE_SCALE);
  ctx.translate(INGOT_PAD, INGOT_PAD);

  const w = INGOT_W;
  const h = INGOT_H;
  const cx = w * 0.5;

  // Color palette shifts slightly between bright 24K bullion and warm imperial gold.
  const hiCore = warmVariant ? '#fff9d6' : '#ffffef';
  const hiLight = warmVariant ? '#ffe57a' : '#fff0a3';
  const midGold = warmVariant ? '#f2ab18' : '#f8be24';
  const richAmber = warmVariant ? '#c97106' : '#d27f08';
  const deepBronze = warmVariant ? '#7a3b02' : '#854503';
  const rimStroke = warmVariant ? '#723702' : '#7f4304';

  const drawBoatPath = () => {
    ctx.beginPath();
    ctx.moveTo(2.4, 14.2);
    // Swooping concave top saddle between the upturned boat wings
    ctx.bezierCurveTo(10.6, 20.8, 18.2, 22.0, cx, 22.0);
    ctx.bezierCurveTo(w - 18.2, 22.0, w - 10.6, 20.8, w - 2.4, 14.2);
    // Rounded sculptural right cheek down to heavy base
    ctx.bezierCurveTo(w - 0.6, 22.6, w - 6.6, 33.4, cx + 11.4, 34.8);
    // Subtle flat-curved stable bullion bottom
    ctx.bezierCurveTo(cx + 5.2, 35.6, cx - 5.2, 35.6, cx - 11.4, 34.8);
    // Left cheek sweeping back to upturned tip
    ctx.bezierCurveTo(6.6, 33.4, 0.6, 22.6, 2.4, 14.2);
    ctx.closePath();
  };

  // 1. Soft baked shadow under the entire ingot silhouette.
  ctx.save();
  ctx.shadowColor = 'rgba(72, 32, 2, 0.34)';
  ctx.shadowBlur = 5.2;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.4;
  drawBoatPath();
  ctx.fillStyle = midGold;
  ctx.fill();
  ctx.restore();

  // 2. Inner concave trough behind the central dome (gives 3D bowl depth).
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(3.4, 14.2);
  ctx.bezierCurveTo(11.5, 10.6, w - 11.5, 10.6, w - 3.4, 14.2);
  ctx.bezierCurveTo(w - 11.2, 21.8, 11.2, 21.8, 3.4, 14.2);
  ctx.closePath();
  const troughGrad = ctx.createLinearGradient(0, 10, 0, 22);
  troughGrad.addColorStop(0, '#c87708');
  troughGrad.addColorStop(0.55, '#8e4c04');
  troughGrad.addColorStop(1, '#5e2e02');
  ctx.fillStyle = troughGrad;
  ctx.fill();
  ctx.restore();

  // 3. Sculpted central gold dome (元宝心) sitting nestled in the trough.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, 13.8, 12.6, 8.8, 0, 0, Math.PI * 2);
  const domeGrad = ctx.createRadialGradient(cx - 4.4, 9.8, 1.2, cx, 14.2, 13.6);
  domeGrad.addColorStop(0, hiCore);
  domeGrad.addColorStop(0.24, hiLight);
  domeGrad.addColorStop(0.56, midGold);
  domeGrad.addColorStop(0.84, richAmber);
  domeGrad.addColorStop(1, deepBronze);
  ctx.fillStyle = domeGrad;
  ctx.fill();

  // Specular crescent reflection on the upper-left shoulder of the dome.
  ctx.beginPath();
  ctx.ellipse(cx - 3.2, 9.6, 5.4, 2.2, -0.22, 0, Math.PI * 2);
  const domeSpec = ctx.createLinearGradient(cx - 8, 7.5, cx + 2, 11.8);
  domeSpec.addColorStop(0, 'rgba(255, 255, 245, 0.92)');
  domeSpec.addColorStop(0.65, 'rgba(255, 248, 200, 0.42)');
  domeSpec.addColorStop(1, 'rgba(255, 248, 200, 0)');
  ctx.fillStyle = domeSpec;
  ctx.fill();

  // Warm rim highlight on the right dome edge.
  ctx.beginPath();
  ctx.arc(cx, 13.8, 11.2, -0.55, 0.25);
  ctx.strokeStyle = 'rgba(255, 240, 175, 0.55)';
  ctx.lineWidth = 1.0;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Crisp metallic outline for the dome.
  ctx.beginPath();
  ctx.ellipse(cx, 13.8, 12.6, 8.8, 0, Math.PI * 1.02, Math.PI * 1.98);
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 1.05;
  ctx.stroke();
  ctx.restore();

  // 4. Main sculpted boat body with multi-stop anisotropic metallic gradient.
  ctx.save();
  drawBoatPath();
  ctx.clip();

  // Primary metallic reflection bands (bright -> specular -> rich gold -> shadow -> warm bounce).
  const bodyGrad = ctx.createLinearGradient(2, 13, w - 4, 36);
  bodyGrad.addColorStop(0.0, hiLight);
  bodyGrad.addColorStop(0.16, hiCore);
  bodyGrad.addColorStop(0.32, midGold);
  bodyGrad.addColorStop(0.54, '#e69b12');
  bodyGrad.addColorStop(0.74, richAmber);
  bodyGrad.addColorStop(0.88, deepBronze);
  bodyGrad.addColorStop(1.0, '#b86c08');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 12, w, h - 10);

  // Vertical curvature shading: bright upper lip, darker underbelly, warm bottom bounce.
  const vertGrad = ctx.createLinearGradient(0, 14, 0, 36);
  vertGrad.addColorStop(0, 'rgba(255, 252, 224, 0.34)');
  vertGrad.addColorStop(0.28, 'rgba(255, 232, 140, 0.06)');
  vertGrad.addColorStop(0.74, 'rgba(92, 42, 2, 0.32)');
  vertGrad.addColorStop(0.92, 'rgba(240, 168, 36, 0.22)');
  vertGrad.addColorStop(1, 'rgba(72, 32, 2, 0.38)');
  ctx.fillStyle = vertGrad;
  ctx.fillRect(0, 12, w, h - 10);

  // Broad diagonal metallic luster streak on the left-center belly.
  ctx.save();
  ctx.translate(cx - 8.5, 26.8);
  ctx.rotate(-0.38);
  const streakGrad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 11);
  streakGrad.addColorStop(0, 'rgba(255, 255, 236, 0.68)');
  streakGrad.addColorStop(0.45, 'rgba(255, 238, 165, 0.28)');
  streakGrad.addColorStop(1, 'rgba(255, 238, 165, 0)');
  ctx.fillStyle = streakGrad;
  ctx.scale(1.25, 0.52);
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Secondary warm specular catch on the right wing curve.
  ctx.save();
  ctx.translate(w - 10.5, 22.0);
  ctx.rotate(0.48);
  const rightStreak = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 7.5);
  rightStreak.addColorStop(0, 'rgba(255, 250, 215, 0.62)');
  rightStreak.addColorStop(0.6, 'rgba(255, 222, 120, 0.18)');
  rightStreak.addColorStop(1, 'rgba(255, 222, 120, 0)');
  ctx.fillStyle = rightStreak;
  ctx.scale(1.1, 0.48);
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // AO shadow just under the upper lip where the dome meets the front wall.
  ctx.beginPath();
  ctx.moveTo(4.2, 16.0);
  ctx.bezierCurveTo(12.2, 22.4, w - 12.2, 22.4, w - 4.2, 16.0);
  ctx.strokeStyle = 'rgba(128, 62, 4, 0.36)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Bright chamfered metallic rim highlight along the swooping top lip.
  ctx.beginPath();
  ctx.moveTo(3.4, 15.0);
  ctx.bezierCurveTo(11.4, 21.5, w - 11.4, 21.5, w - 3.4, 15.0);
  const lipGrad = ctx.createLinearGradient(3, 15, w - 3, 15);
  lipGrad.addColorStop(0, 'rgba(255, 252, 228, 0.92)');
  lipGrad.addColorStop(0.32, 'rgba(255, 255, 240, 0.98)');
  lipGrad.addColorStop(0.68, 'rgba(255, 232, 145, 0.85)');
  lipGrad.addColorStop(1, 'rgba(255, 252, 224, 0.92)');
  ctx.strokeStyle = lipGrad;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Embossed lower waist crease (cast bullion groove: dark top + bright bottom catch).
  ctx.beginPath();
  ctx.moveTo(11.5, 30.2);
  ctx.quadraticCurveTo(cx, 33.4, w - 11.5, 30.2);
  ctx.strokeStyle = 'rgba(116, 56, 3, 0.45)';
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(12.2, 31.1);
  ctx.quadraticCurveTo(cx, 34.1, w - 12.2, 31.1);
  ctx.strokeStyle = 'rgba(255, 238, 165, 0.58)';
  ctx.lineWidth = 0.85;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();

  // 5. Crisp metallic bronze contour around the boat body.
  drawBoatPath();
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 1.05;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 6. Subtle pinpoint glint dots on the upturned wing tips.
  ctx.fillStyle = 'rgba(255, 255, 242, 0.9)';
  ctx.beginPath();
  ctx.arc(4.8, 14.8, 1.15, 0, Math.PI * 2);
  ctx.arc(w - 4.8, 14.8, 1.05, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

/** Pre-bake a crisp 4-point metallic star glint once so hot loops issue one drawImage, zero gradients. */
function bakeStarGlintSprite(): HTMLCanvasElement {
  const radius = 24;
  const size = radius * 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.translate(radius, radius);
  const inner = radius * 0.22;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.quadraticCurveTo(inner * 0.6, -inner * 0.6, radius, 0);
  ctx.quadraticCurveTo(inner * 0.6, inner * 0.6, 0, radius);
  ctx.quadraticCurveTo(-inner * 0.6, inner * 0.6, -radius, 0);
  ctx.quadraticCurveTo(-inner * 0.6, -inner * 0.6, 0, -radius);
  ctx.closePath();
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, '#fff6be');
  grad.addColorStop(1, 'rgba(255, 224, 110, 0)');
  ctx.fillStyle = grad;
  ctx.fill();
  return canvas;
}

/** Pre-bake the diagonal metallic foil sheen clipped to the red envelope body (zero per-frame clip/gradient). */
function bakeEnvelopeSheenSprite(): HTMLCanvasElement {
  const w = ENVELOPE_W;
  const h = ENVELOPE_H;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * BAKE_SCALE);
  canvas.height = Math.ceil(h * BAKE_SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(BAKE_SCALE, BAKE_SCALE);
  roundedRectPath(ctx, 1.5, 1.5, w - 3, h - 3, 4.5);
  ctx.clip();
  const sheenGrad = ctx.createLinearGradient(w * 0.12, 0, w * 0.88, h);
  sheenGrad.addColorStop(0, 'rgba(255, 245, 200, 0)');
  sheenGrad.addColorStop(0.36, 'rgba(255, 248, 210, 0.08)');
  sheenGrad.addColorStop(0.5, 'rgba(255, 248, 210, 0.42)');
  sheenGrad.addColorStop(0.64, 'rgba(255, 248, 210, 0.08)');
  sheenGrad.addColorStop(1, 'rgba(255, 245, 200, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

export function createNewYearRain(stage: HTMLElement): NewYearRainController {
  let layer: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let sprites: SpriteSheet | null = null;
  let particles: RainParticle[] = [];
  let foils: FoilParticle[] = [];
  let rafId = 0;
  let running = false;
  let lastTs = 0;
  let elapsed = 0;
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let onResize: (() => void) | null = null;

  function ensureSprites(): SpriteSheet {
    if (!sprites) {
      sprites = {
        envelopeFu: bakeRedEnvelopeSprite('fu'),
        envelopeCoin: bakeRedEnvelopeSprite('coin'),
        ingotClassic: bakeGoldIngotSprite(false),
        ingotWarm: bakeGoldIngotSprite(true),
        envelopeSheen: bakeEnvelopeSheenSprite(),
        starGlint: bakeStarGlintSprite(),
      };
    }
    return sprites;
  }

  function releaseSprites(): void {
    if (!sprites) return;
    for (const c of Object.values(sprites)) {
      c.width = 0;
      c.height = 0;
    }
    sprites = null;
  }

  function pickDepth(): number {
    const r = Math.random();
    if (r < 0.32) return rand(0.0, 0.32); // far background
    if (r < 0.78) return rand(0.35, 0.74); // midground
    return rand(0.76, 1.0); // close foreground
  }

  function spawnParticle(index: number, total: number, initial: boolean): RainParticle {
    const isIngot = index % 2 === 1;
    let kind: SpriteKind;
    if (isIngot) {
      kind = Math.random() < 0.58 ? 'ingotClassic' : 'ingotWarm';
    } else {
      kind = Math.random() < 0.62 ? 'envelopeFu' : 'envelopeCoin';
    }

    const depth = pickDepth();
    // Stratified horizontal placement so the rain curtain stays balanced across any monitor width.
    const slotW = viewW / Math.max(1, total);
    const x = clamp((index + 0.5) * slotW + rand(-slotW * 0.44, slotW * 0.44), -20, viewW + 20);

    // Opening cascade: dense leading wave pours immediately from the top edge, rest follows tightly.
    let y: number;
    if (initial) {
      if (index % 5 < 2) {
        y = rand(-220, -10);
      } else {
        y = rand(-viewH * 0.88, -140);
      }
    } else {
      y = rand(-110, -44);
    }

    const baseScale = 0.58 + depth * 0.78 + rand(-0.04, 0.05);
    const speedBase = 108 + depth * 215;
    const vy = speedBase * (isIngot ? rand(1.06, 1.24) : rand(0.86, 1.04));
    const vx = rand(-12, 16);

    return {
      kind,
      isIngot,
      depth,
      x,
      y,
      vx,
      vy,
      baseScale,
      alpha: 0.64 + depth * 0.36,
      rot: rand(-0.22, 0.22),
      rotAmp: isIngot ? rand(0.12, 0.28) : rand(0.18, 0.42),
      rotFreq: rand(1.1, 2.2),
      rotPhase: rand(0, Math.PI * 2),
      swayAmp: (isIngot ? rand(14, 28) : rand(24, 46)) * (0.65 + depth * 0.5),
      swayFreq: rand(0.85, 1.7),
      swayPhase: rand(0, Math.PI * 2),
      flipPhase: rand(0, Math.PI * 2),
      flipSpeed: isIngot ? rand(1.2, 2.4) : rand(1.6, 3.2),
      glintPhase: rand(0, Math.PI * 2),
      glintSpeed: rand(2.2, 4.2),
    };
  }

  function spawnFoil(initial: boolean): FoilParticle {
    const depth = Math.random();
    return {
      depth,
      x: rand(-20, viewW + 20),
      y: initial ? rand(-viewH * 0.82, -8) : rand(-54, -8),
      vy: 96 + depth * 175,
      sizeW: 5.0 + depth * 5.4,
      sizeH: 3.2 + depth * 3.6,
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-3.6, 3.6),
      flipPhase: rand(0, Math.PI * 2),
      flipSpeed: rand(4.5, 9.5),
      swayAmp: rand(18, 42),
      swayFreq: rand(1.2, 2.4),
      swayPhase: rand(0, Math.PI * 2),
      warmTone: Math.random(),
    };
  }

  function resizeCanvas(): void {
    if (!canvas || !ctx) return;
    viewW = Math.max(320, window.innerWidth || stage.clientWidth || 1280);
    viewH = Math.max(240, window.innerHeight || stage.clientHeight || 720);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedRain(reducedMotion: boolean): void {
    const mainCount = clamp(Math.round(viewW / 28), 46, 76);
    const foilCount = clamp(Math.round(viewW / 38), 34, 58);

    particles = [];
    for (let i = 0; i < mainCount; i += 1) {
      const p = spawnParticle(i, mainCount, true);
      if (reducedMotion) {
        p.y = rand(viewH * 0.08, viewH * 0.88);
        p.alpha *= 0.65;
      }
      particles.push(p);
    }
    // Painter's order: far background first, foreground last.
    particles.sort((a, b) => a.depth - b.depth);

    foils = [];
    for (let i = 0; i < foilCount; i += 1) {
      const f = spawnFoil(true);
      if (reducedMotion) {
        f.y = rand(viewH * 0.06, viewH * 0.92);
      }
      foils.push(f);
    }
  }

  function drawFrame(dt: number, animate: boolean): void {
    if (!ctx || !sprites) return;
    ctx.clearRect(0, 0, viewW, viewH);

    const wind = 24 + 16 * Math.sin(elapsed * 0.44);

    // 1. Background & midground shimmering gold foil confetti (direct setTransform, zero save/restore).
    ctx.strokeStyle = 'rgba(130, 56, 4, 0.28)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < foils.length; i += 1) {
      const f = foils[i];
      if (animate) {
        f.y += f.vy * dt;
        f.x += (wind * (0.45 + f.depth * 0.75) + Math.cos(elapsed * f.swayFreq + f.swayPhase) * f.swayAmp) * dt;
        f.rot += f.rotSpeed * dt;
        f.flipPhase += f.flipSpeed * dt;

        if (f.y > viewH + 24) {
          f.y = rand(-48, -10);
          f.x = rand(-40, viewW + 20);
        } else if (f.x > viewW + 36) {
          f.x = -24;
        } else if (f.x < -36) {
          f.x = viewW + 24;
        }
      }

      if (f.y < -20 || f.y > viewH + 20) continue;

      const flipCos = Math.cos(f.flipPhase);
      const scaleY = Math.max(0.18, Math.abs(flipCos));
      const shine = Math.pow(Math.abs(flipCos), 3);

      // Smooth fade-in near top edge and fade-out near bottom edge.
      let edgeAlpha = 1;
      if (f.y < 36) edgeAlpha = clamp((f.y + 18) / 54, 0, 1);
      else if (f.y > viewH - 64) edgeAlpha = clamp((viewH + 16 - f.y) / 80, 0, 1);

      const cosR = Math.cos(f.rot);
      const sinR = Math.sin(f.rot);
      ctx.setTransform(
        cosR * dpr,
        sinR * dpr,
        -sinR * scaleY * dpr,
        cosR * scaleY * dpr,
        f.x * dpr,
        f.y * dpr,
      );
      ctx.globalAlpha = (0.45 + f.depth * 0.5) * edgeAlpha;

      if (shine > 0.76) {
        ctx.fillStyle = '#fff5b8';
      } else if (f.warmTone < 0.36) {
        ctx.fillStyle = '#f8c332';
      } else if (f.warmTone < 0.72) {
        ctx.fillStyle = '#e59514';
      } else {
        ctx.fillStyle = '#e63a35';
      }
      ctx.fillRect(-f.sizeW * 0.5, -f.sizeH * 0.5, f.sizeW, f.sizeH);
      ctx.strokeRect(-f.sizeW * 0.5, -f.sizeH * 0.5, f.sizeW, f.sizeH);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 2. Red envelopes & gold ingots in depth-sorted order.
    const envTotalW = ENVELOPE_W + ENVELOPE_PAD * 2;
    const envTotalH = ENVELOPE_H + ENVELOPE_PAD * 2;
    const ingTotalW = INGOT_W + INGOT_PAD * 2;
    const ingTotalH = INGOT_H + INGOT_PAD * 2;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (animate) {
        p.y += p.vy * dt;
        const swayVel = Math.cos(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp;
        p.x += (wind * (0.4 + p.depth * 0.7) + p.vx + swayVel) * dt;
        p.flipPhase += p.flipSpeed * dt;
        p.glintPhase += p.glintSpeed * dt;

        if (p.y > viewH + 88) {
          p.y = rand(-118, -56);
          p.x = rand(-30, viewW + 20);
        } else if (p.x > viewW + 72) {
          p.x = -56;
        } else if (p.x < -72) {
          p.x = viewW + 56;
        }
      }

      if (p.y < -86 || p.y > viewH + 84) continue;

      let edgeAlpha = 1;
      if (p.y < 32) edgeAlpha = clamp((p.y + 68) / 100, 0, 1);
      else if (p.y > viewH - 76) edgeAlpha = clamp((viewH + 64 - p.y) / 140, 0, 1);

      const angle = p.rot + Math.sin(elapsed * p.rotFreq + p.rotPhase) * p.rotAmp;
      const flipCos = Math.cos(p.flipPhase);
      // Gentle 3D tumble foreshortening (envelopes flutter more noticeably than heavier ingots).
      const minFlip = p.isIngot ? 0.78 : 0.56;
      const flipScaleX = minFlip + (1 - minFlip) * Math.abs(flipCos);

      const sprite = sprites[p.kind];
      const drawW = p.isIngot ? ingTotalW : envTotalW;
      const drawH = p.isIngot ? ingTotalH : envTotalH;
      const baseAlpha = p.alpha * edgeAlpha;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const sx = p.baseScale * flipScaleX;
      const sy = p.baseScale;
      ctx.setTransform(
        cosA * sx * dpr,
        sinA * sx * dpr,
        -sinA * sy * dpr,
        cosA * sy * dpr,
        p.x * dpr,
        p.y * dpr,
      );
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);

      // Pre-baked diagonal foil sheen modulated by tilt angle (zero per-frame clip/gradient).
      if (!p.isIngot && animate) {
        const sheenWindow = Math.pow(Math.max(0, flipCos), 6);
        if (sheenWindow > 0.14) {
          ctx.globalAlpha = baseAlpha * sheenWindow * 0.85;
          ctx.drawImage(
            sprites.envelopeSheen,
            -ENVELOPE_W * 0.5,
            -ENVELOPE_H * 0.5,
            ENVELOPE_W,
            ENVELOPE_H,
          );
        }
      }

      // Pre-baked 4-point metallic star glint pulsing on gold ingots (zero per-frame gradient).
      if (p.isIngot) {
        const pulse = Math.pow(Math.max(0, Math.sin(p.glintPhase)), 5);
        if (pulse > 0.12) {
          const r = 7.6 * (0.68 + 0.45 * pulse);
          ctx.globalAlpha = pulse * edgeAlpha * 0.95;
          ctx.drawImage(sprites.starGlint, -5.5 - r, -7.2 - r, r * 2, r * 2);
        }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  function tick(ts: number): void {
    if (!running) return;
    if (lastTs === 0) lastTs = ts;
    const dt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
    lastTs = ts;
    elapsed += dt;
    drawFrame(dt, true);
    rafId = window.requestAnimationFrame(tick);
  }

  function start(): void {
    if (running && layer && layer.isConnected) return;
    stop();

    ensureSprites();

    const nextLayer = document.createElement('div');
    nextLayer.className = 'ny-rain-layer';
    nextLayer.setAttribute('aria-hidden', 'true');

    const nextCanvas = document.createElement('canvas');
    nextCanvas.className = 'ny-rain-canvas';
    nextLayer.appendChild(nextCanvas);
    stage.appendChild(nextLayer);

    layer = nextLayer;
    canvas = nextCanvas;
    ctx = nextCanvas.getContext('2d');
    running = true;
    lastTs = 0;
    elapsed = 0;

    resizeCanvas();
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    seedRain(reducedMotion);

    onResize = () => {
      if (!running) return;
      resizeCanvas();
      if (reducedMotion) drawFrame(0, false);
    };
    window.addEventListener('resize', onResize);

    if (reducedMotion) {
      drawFrame(0, false);
    } else {
      drawFrame(0, false);
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function stop(): void {
    running = false;
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (onResize) {
      window.removeEventListener('resize', onResize);
      onResize = null;
    }
    if (canvas) {
      // Zero backing store dimensions to release GPU texture memory immediately (T-0150).
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
    }
    releaseSprites();
    ctx = null;
    particles = [];
    foils = [];
    if (layer) {
      layer.remove();
      layer = null;
    }
    stage.querySelectorAll('.ny-rain-layer').forEach((node) => node.remove());
  }

  return {
    start,
    stop,
    isRunning: () => running && layer !== null && layer.isConnected,
  };
}
