/**
 * 全屏满铺俯斜 2.5D 草地与木栅栏猪圈场景渲染器（静态层按主题离屏缓存，每帧零开销）。
 * 无天空、无地平线、无远景建筑——整屏都是可以自由活动的大猪圈草地。
 *
 * 图层顺序：
 *   bgCanvas   → 满屏草地、光斑与微地形、中央踩踏泥土角斗圈、左上泥坑、干草垛/食槽/水桶、后/侧木栅栏
 *   zoneCanvas → 地面 2.5D 技能区符阵、光环与蓄力弧
 *   #pigLayer  → 2D 排序小猪
 *   fxCanvas   → 技能特效、尘土、浮动伤害、领域光环、飘浮花粉/萤火虫
 *   fgCanvas   → 前栅栏（位于小猪前方，强化“在栅栏里活动”的纵深感）+ 前景草丛野花
 */

import type { DuelStageId } from '../shared/duel/types';

export const SCENE_W = 1340;
export const SCENE_H = 760;

/** 栅栏四角的精确坐标（贴合整屏边缘，最大化活动空间）。 */
export const PEN_GEOM = {
  backY: 56,
  frontY: 720,
  backLeftX: 46,
  backRightX: 1294,
  frontLeftX: 34,
  frontRightX: 1306,
} as const;

export function penLeftXAt(y: number): number {
  const t = Math.max(0, Math.min(1, (y - PEN_GEOM.backY) / (PEN_GEOM.frontY - PEN_GEOM.backY)));
  return PEN_GEOM.backLeftX + (PEN_GEOM.frontLeftX - PEN_GEOM.backLeftX) * t;
}

export function penRightXAt(y: number): number {
  const t = Math.max(0, Math.min(1, (y - PEN_GEOM.backY) / (PEN_GEOM.frontY - PEN_GEOM.backY)));
  return PEN_GEOM.backRightX + (PEN_GEOM.frontRightX - PEN_GEOM.backRightX) * t;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ScenePalette {
  grassOuter: string;
  grassTop: string;
  grassMid: string;
  grassBot: string;
  grassStripe: string;
  grassPatchLight: string;
  grassPatchDark: string;
  grassTuftDark: string;
  grassTuftLight: string;
  clover: string;
  dirtRim: string;
  dirtOuter: string;
  dirtInner: string;
  dirtSpeck: string;
  mudRim: string;
  mudFill: string;
  mudHi: string;
  woodLight: string;
  woodMid: string;
  woodDark: string;
  woodEdge: string;
  woodGrain: string;
  nail: string;
  hayLight: string;
  hayMid: string;
  hayDark: string;
  troughWater: string;
  shadow: string;
  flowerPetal: string;
  flowerCenter: string;
  flowerAlt: string;
  pebbleLight: string;
  pebbleDark: string;
  bushDark: string;
  bushLight: string;
  dark: boolean;
}

const LIGHT_PALETTE: ScenePalette = {
  grassOuter: '#4c7f2f',
  grassTop: '#7cb852',
  grassMid: '#6ba543',
  grassBot: '#5a9137',
  grassStripe: 'rgba(255, 250, 208, 0.065)',
  grassPatchLight: 'rgba(248, 224, 168, 0.22)',
  grassPatchDark: 'rgba(72, 46, 20, 0.16)',
  grassTuftDark: '#3f7327',
  grassTuftLight: '#8fcb5c',
  clover: '#4d8a31',
  dirtRim: 'rgba(128, 92, 46, 0.22)',
  dirtOuter: '#bd965d',
  dirtInner: '#d2ae78',
  dirtSpeck: 'rgba(98, 66, 32, 0.26)',
  mudRim: '#755331',
  mudFill: '#513922',
  mudHi: 'rgba(196, 224, 236, 0.38)',
  woodLight: '#cf9e68',
  woodMid: '#a97946',
  woodDark: '#6b4725',
  woodEdge: '#e6c294',
  woodGrain: 'rgba(84, 52, 24, 0.24)',
  nail: '#3a2b1e',
  hayLight: '#f5d778',
  hayMid: '#deb24e',
  hayDark: '#a87d2c',
  troughWater: '#6eb4d6',
  shadow: 'rgba(46, 30, 12, 0.24)',
  flowerPetal: '#fffaf0',
  flowerCenter: '#f2be42',
  flowerAlt: '#f9d868',
  pebbleLight: '#d8ceb8',
  pebbleDark: '#99876c',
  bushDark: '#3b6a26',
  bushLight: '#5a9238',
  dark: false,
};

const DARK_PALETTE: ScenePalette = {
  grassOuter: '#142316',
  grassTop: '#2c4a2b',
  grassMid: '#243e24',
  grassBot: '#1b301d',
  grassStripe: 'rgba(180, 220, 175, 0.04)',
  grassPatchLight: 'rgba(155, 132, 92, 0.1)',
  grassPatchDark: 'rgba(12, 8, 4, 0.28)',
  grassTuftDark: '#142615',
  grassTuftLight: '#3c6335',
  clover: '#234224',
  dirtRim: 'rgba(22, 14, 8, 0.36)',
  dirtOuter: '#433524',
  dirtInner: '#5a4732',
  dirtSpeck: 'rgba(18, 12, 6, 0.34)',
  mudRim: '#2d2116',
  mudFill: '#1f160e',
  mudHi: 'rgba(145, 180, 215, 0.2)',
  woodLight: '#7c5a39',
  woodMid: '#604328',
  woodDark: '#3b2816',
  woodEdge: '#9b744d',
  woodGrain: 'rgba(28, 18, 10, 0.3)',
  nail: '#1e150e',
  hayLight: '#a18442',
  hayMid: '#826731',
  hayDark: '#5b451f',
  troughWater: '#345d75',
  shadow: 'rgba(0, 0, 0, 0.36)',
  flowerPetal: '#bac6be',
  flowerCenter: '#a9853b',
  flowerAlt: '#948341',
  pebbleLight: '#70685c',
  pebbleDark: '#474137',
  bushDark: '#122214',
  bushLight: '#223b22',
  dark: true,
};

const ARENA_CX = 670;
const ARENA_CY = 392;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawPenInteriorPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(PEN_GEOM.backLeftX, PEN_GEOM.backY - 4);
  ctx.lineTo(PEN_GEOM.backRightX, PEN_GEOM.backY - 4);
  ctx.lineTo(PEN_GEOM.frontRightX, PEN_GEOM.frontY + 6);
  ctx.lineTo(PEN_GEOM.frontLeftX, PEN_GEOM.frontY + 6);
  ctx.closePath();
}

function drawFullMeadow(ctx: CanvasRenderingContext2D, p: ScenePalette, rand: () => number): void {
  // 1. 栅栏外侧草地底色（饱满草绿，围住整块猪圈）
  const outerGrass = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  outerGrass.addColorStop(0, p.grassTop);
  outerGrass.addColorStop(0.5, p.grassOuter);
  outerGrass.addColorStop(1, p.grassBot);
  ctx.fillStyle = outerGrass;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 2. 整个猪圈内部统一为温暖夯实的泥土地面（简洁大气、零多余线条）
  ctx.save();
  drawPenInteriorPath(ctx);
  ctx.clip();

  const soilGrad = ctx.createRadialGradient(ARENA_CX, ARENA_CY - 20, 80, ARENA_CX, ARENA_CY, 760);
  soilGrad.addColorStop(0, p.dirtInner);
  soilGrad.addColorStop(0.72, p.dirtOuter);
  soilGrad.addColorStop(1, p.dark ? '#382b1e' : '#b28b52');
  ctx.fillStyle = soilGrad;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 3. 大尺度柔和干湿土晕（无线条，纯色温过渡让泥地不发平）
  const soilPatches: [number, number, number, number, boolean][] = [
    [ARENA_CX, ARENA_CY, 440, 220, true],
    [310, 310, 240, 140, true],
    [1040, 310, 250, 140, true],
    [980, 560, 240, 120, false],
    [196, 166, 190, 98, false],
  ];
  for (const [px, py, rx, ry, light] of soilPatches) {
    const g = ctx.createRadialGradient(px, py, 20, px, py, rx);
    g.addColorStop(0, light ? p.grassPatchLight : p.grassPatchDark);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. 极少数柔和土粒（去掉密密麻麻的白石子和横线）
  for (let i = 0; i < 42; i += 1) {
    const sx = 96 + rand() * (SCENE_W - 192);
    const sy = 104 + rand() * (SCENE_H - 180);
    const rx = 2 + rand() * 3.4;
    const ry = 1.2 + rand() * 1.9;
    ctx.fillStyle = p.dirtSpeck;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 四周土地 → 草地的柔和羽化渐变边（无硬线，自然融入木栅栏脚下）
  const edgeGreenStrong = p.dark ? 'rgba(30, 54, 30, 0.94)' : 'rgba(98, 152, 58, 0.9)';
  const edgeGreenMid = p.dark ? 'rgba(32, 56, 30, 0.42)' : 'rgba(110, 162, 64, 0.4)';
  const edgeZero = p.dark ? 'rgba(32, 56, 30, 0)' : 'rgba(110, 162, 64, 0)';

  // 上边缘渐变
  const gTop = ctx.createLinearGradient(0, PEN_GEOM.backY - 2, 0, PEN_GEOM.backY + 62);
  gTop.addColorStop(0, edgeGreenStrong);
  gTop.addColorStop(0.38, edgeGreenMid);
  gTop.addColorStop(1, edgeZero);
  ctx.fillStyle = gTop;
  ctx.fillRect(0, PEN_GEOM.backY - 6, SCENE_W, 70);

  // 下边缘渐变
  const gBot = ctx.createLinearGradient(0, PEN_GEOM.frontY + 4, 0, PEN_GEOM.frontY - 64);
  gBot.addColorStop(0, edgeGreenStrong);
  gBot.addColorStop(0.38, edgeGreenMid);
  gBot.addColorStop(1, edgeZero);
  ctx.fillStyle = gBot;
  ctx.fillRect(0, PEN_GEOM.frontY - 66, SCENE_W, 74);

  // 左边缘渐变
  const gLeft = ctx.createLinearGradient(PEN_GEOM.frontLeftX, 0, PEN_GEOM.frontLeftX + 68, 0);
  gLeft.addColorStop(0, edgeGreenStrong);
  gLeft.addColorStop(0.38, edgeGreenMid);
  gLeft.addColorStop(1, edgeZero);
  ctx.fillStyle = gLeft;
  ctx.fillRect(0, 0, 120, SCENE_H);

  // 右边缘渐变
  const gRight = ctx.createLinearGradient(PEN_GEOM.frontRightX, 0, PEN_GEOM.frontRightX - 68, 0);
  gRight.addColorStop(0, edgeGreenStrong);
  gRight.addColorStop(0.38, edgeGreenMid);
  gRight.addColorStop(1, edgeZero);
  ctx.fillStyle = gRight;
  ctx.fillRect(SCENE_W - 120, 0, 120, SCENE_H);

  // 6. 左上角泥坑（顺理成章嵌在土质猪圈里）
  const mx = 196;
  const my = 166;
  ctx.save();
  ctx.translate(mx, my);
  ctx.fillStyle = p.mudRim;
  ctx.beginPath();
  ctx.ellipse(0, 0, 82, 34, -0.08, 0, Math.PI * 2);
  ctx.ellipse(42, 16, 46, 21, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.mudFill;
  ctx.beginPath();
  ctx.ellipse(0, 0, 72, 27, -0.08, 0, Math.PI * 2);
  ctx.ellipse(40, 15, 38, 16, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.mudHi;
  ctx.beginPath();
  ctx.ellipse(16, -8, 18, 5, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 7. 少量点缀干草（仅贴着草垛附近）
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i += 1) {
    const hx = i < 8 ? 72 + rand() * 145 : 1140 + rand() * 120;
    const hy = 66 + rand() * 34;
    const ang = rand() * Math.PI;
    const len = 8 + rand() * 10;
    ctx.strokeStyle = i % 2 === 0 ? p.hayLight : p.hayMid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - Math.cos(ang) * len * 0.5, hy - Math.sin(ang) * len * 0.5);
    ctx.lineTo(hx + Math.cos(ang) * len * 0.5, hy + Math.sin(ang) * len * 0.5);
    ctx.stroke();
  }

  // 8. 稀疏小草簇贴边点缀（大幅减少杂乱线条）
  for (let i = 0; i < 32; i += 1) {
    const edge = rand();
    let gx: number;
    let gy: number;
    if (edge < 0.28) {
      const t = rand();
      gx = PEN_GEOM.backLeftX + 16 + t * (PEN_GEOM.backRightX - PEN_GEOM.backLeftX - 32);
      gy = PEN_GEOM.backY + 8 + rand() * 14;
    } else if (edge < 0.58) {
      const t = rand();
      gx = PEN_GEOM.frontLeftX + 18 + t * (PEN_GEOM.frontRightX - PEN_GEOM.frontLeftX - 36);
      gy = PEN_GEOM.frontY - 4 - rand() * 14;
    } else if (edge < 0.79) {
      const t = rand();
      gy = PEN_GEOM.backY + 18 + t * (PEN_GEOM.frontY - PEN_GEOM.backY - 36);
      gx = penLeftXAt(gy) + 6 + rand() * 16;
    } else {
      const t = rand();
      gy = PEN_GEOM.backY + 18 + t * (PEN_GEOM.frontY - PEN_GEOM.backY - 36);
      gx = penRightXAt(gy) - 6 - rand() * 16;
    }
    drawGrassTuft(ctx, gx, gy, 0.65 + rand() * 0.35, p, rand);
    if (rand() < 0.24) {
      drawFlower(ctx, gx + (rand() - 0.5) * 12, gy - 2, 0.72 + rand() * 0.28, p, rand() < 0.36);
    }
  }

  ctx.restore();

  // 10. 极轻微四角暗角，突出阳光洒满的猪圈中央
  const vig = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 340, ARENA_CX, ARENA_CY, 860);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, p.dark ? 'rgba(0,0,0,0.42)' : 'rgba(38, 28, 12, 0.2)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
}

function drawGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  p: ScenePalette,
  rand: () => number,
): void {
  const lean = (rand() - 0.5) * 4;
  ctx.strokeStyle = p.grassTuftDark;
  ctx.lineWidth = 2.3 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y);
  ctx.quadraticCurveTo(x - 7 * s + lean, y - 6 * s, x - 9 * s + lean, y - 10 * s);
  ctx.moveTo(x, y + 1);
  ctx.quadraticCurveTo(x + lean, y - 8 * s, x + 1 * s + lean, y - 14 * s);
  ctx.moveTo(x + 4 * s, y);
  ctx.quadraticCurveTo(x + 7 * s + lean, y - 6 * s, x + 9 * s + lean, y - 9 * s);
  ctx.stroke();

  ctx.strokeStyle = p.grassTuftLight;
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y);
  ctx.quadraticCurveTo(x + lean, y - 8 * s, x + 1 * s + lean, y - 13 * s);
  ctx.moveTo(x + 3.5 * s, y);
  ctx.quadraticCurveTo(x + 6 * s + lean, y - 5 * s, x + 8 * s + lean, y - 8 * s);
  ctx.stroke();
}

function drawFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  p: ScenePalette,
  yellow: boolean,
): void {
  const r = 3.2 * s;
  ctx.fillStyle = yellow ? p.flowerAlt : p.flowerPetal;
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = p.flowerCenter;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.68, r * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCornerBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  p: ScenePalette,
): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 8, y + r * 0.42, r * 1.15, r * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.bushDark;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x - r * 0.68, y + r * 0.2, r * 0.68, 0, Math.PI * 2);
  ctx.arc(x + r * 0.7, y + r * 0.16, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.bushLight;
  ctx.beginPath();
  ctx.arc(x - r * 0.14, y - r * 0.22, r * 0.74, 0, Math.PI * 2);
  ctx.arc(x + r * 0.48, y - r * 0.08, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
}

function drawWoodPlank(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  p: ScenePalette,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (thickness / 2);
  const ny = (dx / len) * (thickness / 2);

  // 底暗部（厚度感）
  ctx.fillStyle = p.woodDark;
  ctx.beginPath();
  ctx.moveTo(x1 - nx, y1 - ny + 3.2);
  ctx.lineTo(x2 - nx, y2 - ny + 3.2);
  ctx.lineTo(x2 + nx, y2 + ny + 3.2);
  ctx.lineTo(x1 + nx, y1 + ny + 3.2);
  ctx.closePath();
  ctx.fill();

  // 主体木纹面
  const grad = ctx.createLinearGradient(x1 - nx, y1 - ny, x1 + nx, y1 + ny);
  grad.addColorStop(0, p.woodLight);
  grad.addColorStop(0.55, p.woodMid);
  grad.addColorStop(1, p.woodDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x1 - nx, y1 - ny);
  ctx.lineTo(x2 - nx, y2 - ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.lineTo(x1 + nx, y1 + ny);
  ctx.closePath();
  ctx.fill();

  // 顶边受光高光（去掉内木纹线与重描边，更清爽柔和）
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1 - nx, y1 - ny + 1);
  ctx.lineTo(x2 - nx, y2 - ny + 1);
  ctx.stroke();
}

function drawFencePost(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  width: number,
  p: ScenePalette,
): void {
  const half = width / 2;
  const topY = baseY - height;

  // 斜向地面接触阴影（统一左上→右下日光方向）
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 9, baseY + 3, width * 0.92, 6.2, 0.14, 0, Math.PI * 2);
  ctx.fill();

  // 柱身渐变
  const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
  g.addColorStop(0, p.woodLight);
  g.addColorStop(0.5, p.woodMid);
  g.addColorStop(1, p.woodDark);
  ctx.fillStyle = g;
  roundRectPath(ctx, x - half, topY, width, height, 4);
  ctx.fill();

  // 顶面横截面（强化 2.5D 俯斜视角，去掉多余重描边与双钉）
  ctx.fillStyle = p.woodEdge;
  ctx.beginPath();
  ctx.ellipse(x, topY + 2, half, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHayBale(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: ScenePalette,
): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + 5, y + h + 2, w * 0.56, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, p.hayLight);
  g.addColorStop(0.65, p.hayMid);
  g.addColorStop(1, p.hayDark);
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = p.hayDark;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = '#7e532b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.24, y + 1);
  ctx.lineTo(x + w * 0.24, y + h - 1);
  ctx.moveTo(x + w * 0.76, y + 1);
  ctx.lineTo(x + w * 0.76, y + h - 1);
  ctx.stroke();
  ctx.strokeStyle = p.hayLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 8);
  ctx.lineTo(x + 28, y + 6);
  ctx.moveTo(x + w * 0.42, y + h * 0.46);
  ctx.lineTo(x + w * 0.62, y + h * 0.42);
  ctx.stroke();
}

function drawBackProps(ctx: CanvasRenderingContext2D, p: ScenePalette, rand: () => number): void {
  // 左上贴边草垛
  drawHayBale(ctx, 76, 48, 66, 28, p);
  drawHayBale(ctx, 136, 52, 56, 25, p);
  drawHayBale(ctx, 98, 28, 54, 24, p);

  // 上中左木食槽（装满苹果与玉米）
  const tx = 276;
  const ty = 42;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(tx + 72, ty + 35, 78, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.woodDark;
  roundRectPath(ctx, tx + 6, ty + 4, 132, 16, 5);
  ctx.fill();
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#e85b4c' : '#f2c14e';
    ctx.beginPath();
    ctx.arc(tx + 22 + i * 20, ty + 9, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tg = ctx.createLinearGradient(tx, ty + 10, tx, ty + 32);
  tg.addColorStop(0, p.woodLight);
  tg.addColorStop(1, p.woodDark);
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(tx, ty + 10);
  ctx.lineTo(tx + 144, ty + 10);
  ctx.lineTo(tx + 136, ty + 32);
  ctx.lineTo(tx + 8, ty + 32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 右上木水桶 + 清澈水面
  const wx = 1112;
  const wy = 40;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(wx + 24, wy + 38, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.woodMid;
  roundRectPath(ctx, wx, wy + 8, 48, 30, 6);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.strokeStyle = p.nail;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(wx + 1, wy + 19);
  ctx.lineTo(wx + 47, wy + 19);
  ctx.moveTo(wx + 2, wy + 31);
  ctx.lineTo(wx + 46, wy + 31);
  ctx.stroke();
  ctx.fillStyle = p.troughWater;
  ctx.beginPath();
  ctx.ellipse(wx + 24, wy + 9, 22, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(wx + 19, wy + 7, 8, 2.5, -0.1, 0, Math.PI * 2);
  ctx.stroke();

  // 右上贴边小草垛
  drawHayBale(ctx, 1178, 46, 68, 28, p);

  // 后栅栏脚下极简小草簇
  for (let i = 0; i < 12; i += 1) {
    drawGrassTuft(ctx, 70 + rand() * 1200, 66 + rand() * 8, 0.72 + rand() * 0.28, p, rand);
  }
}

function drawBackAndSideFences(ctx: CanvasRenderingContext2D, p: ScenePalette): void {
  const { backY, frontY, backLeftX, backRightX, frontLeftX, frontRightX } = PEN_GEOM;
  const gateL = 612;
  const gateR = 728;

  // 围栏外四角低矮灌木丛（收束边缘，取代天边远山）
  drawCornerBush(ctx, 18, 24, 34, p);
  drawCornerBush(ctx, 1322, 24, 34, p);

  // 1. 后栅栏地面投影
  ctx.fillStyle = p.shadow;
  ctx.fillRect(backLeftX, backY - 2, backRightX - backLeftX, 18);

  // 2. 侧栅栏地面斜影
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.moveTo(backLeftX, backY);
  ctx.lineTo(backLeftX + 18, backY + 4);
  ctx.lineTo(frontLeftX + 20, frontY + 4);
  ctx.lineTo(frontLeftX, frontY);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(backRightX - 4, backY);
  ctx.lineTo(backRightX + 12, backY + 4);
  ctx.lineTo(frontRightX + 14, frontY + 4);
  ctx.lineTo(frontRightX - 4, frontY);
  ctx.closePath();
  ctx.fill();

  // 3. 后栅栏两道横木（正中留出木门）
  drawWoodPlank(ctx, backLeftX, backY - 34, gateL, backY - 34, 11, p);
  drawWoodPlank(ctx, backLeftX, backY - 14, gateL, backY - 14, 11, p);
  drawWoodPlank(ctx, gateR, backY - 34, backRightX, backY - 34, 11, p);
  drawWoodPlank(ctx, gateR, backY - 14, backRightX, backY - 14, 11, p);

  // 中央小木门（X 交叉支撑 + 铁插销）
  drawWoodPlank(ctx, gateL + 2, backY - 35, gateR - 2, backY - 35, 10, p);
  drawWoodPlank(ctx, gateL + 2, backY - 13, gateR - 2, backY - 13, 10, p);
  drawWoodPlank(ctx, gateL + 6, backY - 34, gateR - 6, backY - 14, 7, p);
  drawWoodPlank(ctx, gateL + 6, backY - 14, gateR - 6, backY - 34, 7, p);
  ctx.fillStyle = p.nail;
  ctx.fillRect(gateL - 2, backY - 39, 10, 5);
  ctx.fillRect(gateL - 2, backY - 17, 10, 5);
  ctx.fillRect(gateR - 14, backY - 28, 14, 4);

  // 4. 后栅栏木桩（紧凑贴顶，不占垂直活动空间）
  const backPostCount = 12;
  for (let i = 0; i <= backPostCount; i += 1) {
    const px = backLeftX + ((backRightX - backLeftX) * i) / backPostCount;
    drawFencePost(ctx, px, backY, 52, i === 0 || i === backPostCount ? 20 : 15, p);
  }

  // 5. 左右侧栅栏横木（轻微透视外扩到前角）
  drawWoodPlank(ctx, backLeftX, backY - 34, frontLeftX, frontY - 40, 12, p);
  drawWoodPlank(ctx, backLeftX, backY - 14, frontLeftX, frontY - 16, 12, p);
  drawWoodPlank(ctx, backRightX, backY - 34, frontRightX, frontY - 40, 12, p);
  drawWoodPlank(ctx, backRightX, backY - 14, frontRightX, frontY - 16, 12, p);

  // 6. 左右侧木桩（越靠前越高越厚，去掉每根桩脚下的繁杂草簇）
  const sidePosts = 7;
  for (let i = 1; i < sidePosts; i += 1) {
    const t = i / sidePosts;
    const py = backY + (frontY - backY) * t;
    const lx = penLeftXAt(py);
    const rx = penRightXAt(py);
    const h = 50 + t * 18;
    const w = 15 + t * 5;
    drawFencePost(ctx, lx, py, h, w, p);
    drawFencePost(ctx, rx, py, h, w, p);
  }
}

/** 竹林神社专属决斗场（枯山水白沙庭院 + 翠竹围栏 + 苍蓝石灯笼 + 无下限微纹）。 */
function renderShrineArena(ctx: CanvasRenderingContext2D, p: ScenePalette, rand: () => number): void {
  const outer = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  outer.addColorStop(0, p.dark ? '#10241c' : '#3d7845');
  outer.addColorStop(1, p.dark ? '#0b1915' : '#2d5c37');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  ctx.save();
  drawPenInteriorPath(ctx);
  ctx.clip();
  const sand = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 90, ARENA_CX, ARENA_CY, 760);
  sand.addColorStop(0, p.dark ? '#3f4b54' : '#e7dfc9');
  sand.addColorStop(0.75, p.dark ? '#313b43' : '#d2c7ae');
  sand.addColorStop(1, p.dark ? '#232c33' : '#b7ab91');
  ctx.fillStyle = sand;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 枯山水细沙横纹
  ctx.strokeStyle = p.dark ? 'rgba(135, 185, 220, 0.08)' : 'rgba(128, 114, 88, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 78; y < SCENE_H - 54; y += 22) {
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(SCENE_W - 56, y);
    ctx.stroke();
  }
  // 中央淡青无下限术式阵纹（克制不抢招式特效）
  ctx.save();
  ctx.translate(ARENA_CX, ARENA_CY);
  ctx.scale(1, 0.56);
  ctx.strokeStyle = p.dark ? 'rgba(104, 192, 255, 0.24)' : 'rgba(72, 152, 232, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 215, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([12, 14]);
  ctx.strokeStyle = p.dark ? 'rgba(244, 102, 130, 0.2)' : 'rgba(220, 74, 104, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, 145, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.restore();

  drawBackAndSideFences(ctx, p);
  // 神社四角苍蓝石灯笼 + 竹枝点缀
  for (const [lx, ly] of [[112, 86], [1228, 86], [116, 650], [1224, 650]] as const) {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 52);
    g.addColorStop(0, 'rgba(116, 208, 255, 0.45)');
    g.addColorStop(1, 'rgba(116, 208, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c4ecff';
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 16; i += 1) {
    const bx = i < 8 ? 14 + (i % 4) * 9 : SCENE_W - 42 + (i % 4) * 9;
    const by = 80 + rand() * 580;
    ctx.fillStyle = p.dark ? '#2b6644' : '#4fa858';
    ctx.fillRect(bx, by - 55, 6, 75);
  }
}

/** 烈焰食肆街专属决斗场（青石酒肆庭院 + 四角炭火盆 + 暖红灯笼串）。 */
function renderTavernArena(ctx: CanvasRenderingContext2D, p: ScenePalette, rand: () => number): void {
  const outer = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  outer.addColorStop(0, p.dark ? '#221712' : '#6c4932');
  outer.addColorStop(1, p.dark ? '#18100c' : '#4e3322');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  ctx.save();
  drawPenInteriorPath(ctx);
  ctx.clip();
  const floor = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 90, ARENA_CX, ARENA_CY, 760);
  floor.addColorStop(0, p.dark ? '#4c382c' : '#c9a87e');
  floor.addColorStop(0.75, p.dark ? '#382921' : '#b28e64');
  floor.addColorStop(1, p.dark ? '#291e18' : '#96724c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 大块温热青石砖拼缝
  ctx.strokeStyle = p.dark ? 'rgba(20, 12, 8, 0.25)' : 'rgba(92, 62, 34, 0.16)';
  ctx.lineWidth = 1.6;
  for (let y = 78; y < SCENE_H - 40; y += 54) {
    ctx.beginPath();
    ctx.moveTo(42, y);
    ctx.lineTo(SCENE_W - 42, y);
    ctx.stroke();
    const off = (Math.floor(y / 54) % 2) * 44;
    for (let x = 60 + off; x < SCENE_W - 60; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 54);
      ctx.stroke();
    }
  }
  ctx.restore();

  drawBackAndSideFences(ctx, p);
  // 四角旺火炭盆（暗示本场地「炭火旺灶」热力机制！）
  for (const [bx, by] of [[120, 108], [1220, 108], [120, 646], [1220, 646]] as const) {
    const glow = ctx.createRadialGradient(bx, by, 4, bx, by, 68);
    glow.addColorStop(0, 'rgba(255, 166, 68, 0.52)');
    glow.addColorStop(0.6, 'rgba(255, 92, 36, 0.2)');
    glow.addColorStop(1, 'rgba(255, 92, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d2320';
    ctx.beginPath();
    ctx.ellipse(bx, by + 4, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7d34';
    ctx.beginPath();
    ctx.ellipse(bx, by, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe888';
    ctx.beginPath();
    ctx.ellipse(bx, by - 1, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 后栅栏悬红灯笼
  for (let i = 0; i < 6; i += 1) {
    const lx = 220 + i * 180 + (rand() - 0.5) * 6;
    const ly = PEN_GEOM.backY - 14;
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
    lg.addColorStop(0, 'rgba(255, 148, 72, 0.45)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d94832';
    roundRectPath(ctx, lx - 8, ly - 10, 16, 18, 5);
    ctx.fill();
  }
}

/** 星月魔法林专属决斗场（奇幻苔藓秘境 + 星月紫金法阵 + 发光巨菇）。 */
function renderGladeArena(ctx: CanvasRenderingContext2D, p: ScenePalette, rand: () => number): void {
  const outer = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  outer.addColorStop(0, p.dark ? '#141830' : '#26464e');
  outer.addColorStop(1, p.dark ? '#0f1426' : '#1c363e');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  ctx.save();
  drawPenInteriorPath(ctx);
  ctx.clip();
  const floor = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 90, ARENA_CX, ARENA_CY, 760);
  floor.addColorStop(0, p.dark ? '#2d2848' : '#4d6f6a');
  floor.addColorStop(0.72, p.dark ? '#21203a' : '#3a5958');
  floor.addColorStop(1, p.dark ? '#16172c' : '#2a4548');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 中央星月紫金魔法阵微纹
  ctx.save();
  ctx.translate(ARENA_CX, ARENA_CY);
  ctx.scale(1, 0.56);
  const mg = ctx.createRadialGradient(0, 0, 20, 0, 0, 260);
  mg.addColorStop(0, 'rgba(186, 124, 255, 0.22)');
  mg.addColorStop(1, 'rgba(186, 124, 255, 0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(0, 0, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 208, 108, 0.34)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 205, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([8, 12]);
  ctx.strokeStyle = 'rgba(196, 140, 255, 0.34)';
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 散落荧光孢子点缀
  for (let i = 0; i < 36; i += 1) {
    const sx = 90 + rand() * (SCENE_W - 180);
    const sy = 90 + rand() * (SCENE_H - 180);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 168, 255, 0.22)' : 'rgba(255, 228, 134, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawBackAndSideFences(ctx, p);
  // 四角发光魔菇
  for (const [mx, my, col] of [
    [114, 102, '#c868e8'],
    [1224, 102, '#78b8ff'],
    [112, 650, '#78b8ff'],
    [1226, 650, '#c868e8'],
  ] as const) {
    const g = ctx.createRadialGradient(mx, my - 8, 2, mx, my - 8, 48);
    g.addColorStop(0, 'rgba(206, 144, 255, 0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my - 8, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#efe2d0';
    roundRectPath(ctx, mx - 6, my - 8, 12, 20, 4);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(mx, my - 10, 22, 12, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

/** 决斗场公共氛围后处理：柔和中央立回环线 + 场景色温天光 + 四周微暗角，拉开角色/技能区与地面的层次感。 */
function drawArenaAtmosphere(ctx: CanvasRenderingContext2D, p: ScenePalette, stage: DuelStageId): void {
  // 1. 后院与食肆街增加克制的地面中央立回环线（神社/魔法林自带庭院与法阵）
  if (stage === 'backyard' || stage === 'tavern') {
    ctx.save();
    ctx.translate(ARENA_CX, ARENA_CY);
    ctx.scale(1, 0.54);
    ctx.strokeStyle =
      stage === 'backyard'
        ? p.dark
          ? 'rgba(220, 198, 152, 0.14)'
          : 'rgba(116, 78, 34, 0.18)'
        : p.dark
          ? 'rgba(255, 196, 134, 0.16)'
          : 'rgba(128, 72, 34, 0.18)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, 235, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. 分场景方向性天光漫射
  const lightGrad = ctx.createRadialGradient(
    stage === 'glade' ? SCENE_W * 0.72 : SCENE_W * 0.28,
    SCENE_H * 0.18,
    40,
    ARENA_CX,
    ARENA_CY,
    820,
  );
  if (stage === 'shrine') {
    lightGrad.addColorStop(0, p.dark ? 'rgba(110, 196, 255, 0.12)' : 'rgba(218, 244, 255, 0.22)');
    lightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (stage === 'tavern') {
    lightGrad.addColorStop(0, p.dark ? 'rgba(255, 156, 78, 0.14)' : 'rgba(255, 222, 166, 0.2)');
    lightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (stage === 'glade') {
    lightGrad.addColorStop(0, p.dark ? 'rgba(182, 132, 255, 0.16)' : 'rgba(196, 164, 255, 0.18)');
    lightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    lightGrad.addColorStop(0, p.dark ? 'rgba(182, 206, 255, 0.08)' : 'rgba(255, 248, 208, 0.18)');
    lightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = lightGrad;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 3. 克制的四周暗角，把视觉焦点收拢在双猪交锋区域
  const vig = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 320, ARENA_CX, ARENA_CY, 830);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, p.dark ? 'rgba(4, 6, 10, 0.34)' : 'rgba(24, 18, 8, 0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
}

export function renderBackScene(
  ctx: CanvasRenderingContext2D,
  dark: boolean,
  stage: DuelStageId = 'backyard',
): void {
  const p = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const rand = mulberry32(20261231);
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);
  if (stage === 'shrine') {
    renderShrineArena(ctx, p, rand);
    drawArenaAtmosphere(ctx, p, stage);
    return;
  }
  if (stage === 'tavern') {
    renderTavernArena(ctx, p, rand);
    drawArenaAtmosphere(ctx, p, stage);
    return;
  }
  if (stage === 'glade') {
    renderGladeArena(ctx, p, rand);
    drawArenaAtmosphere(ctx, p, stage);
    return;
  }
  drawFullMeadow(ctx, p, rand);
  drawBackAndSideFences(ctx, p);
  drawBackProps(ctx, p, rand);
  drawArenaAtmosphere(ctx, p, stage);
}

/** 前栅栏：绘于小猪与 FX 上方，压低高度贴着底部，保证整屏活动清晰且围合完整。 */
export function renderFrontFence(ctx: CanvasRenderingContext2D, dark: boolean): void {
  const p = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const rand = mulberry32(991231);
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);

  const { frontY, frontLeftX, frontRightX } = PEN_GEOM;
  // 底边柔影
  ctx.fillStyle = p.dark ? 'rgba(0,0,0,0.34)' : 'rgba(26, 46, 12, 0.24)';
  ctx.fillRect(0, frontY - 2, SCENE_W, SCENE_H - frontY + 4);

  // 低矮双横木（留足空间让底部小猪和角落血条都干净利落）
  drawWoodPlank(ctx, frontLeftX - 4, frontY - 14, frontRightX + 4, frontY - 14, 11, p);
  drawWoodPlank(ctx, frontLeftX - 4, frontY + 8, frontRightX + 4, frontY + 8, 12, p);

  // 前栅栏粗木桩
  const count = 10;
  for (let i = 0; i <= count; i += 1) {
    const px = frontLeftX + ((frontRightX - frontLeftX) * i) / count;
    const isCorner = i === 0 || i === count;
    drawFencePost(ctx, px, frontY + 26, isCorner ? 72 : 52, isCorner ? 24 : 18, p);
  }

  // 底边少量草簇点缀（清爽不杂乱）
  for (let i = 0; i < 24; i += 1) {
    const gx = 28 + rand() * (SCENE_W - 56);
    const gy = frontY + 26 + rand() * 12;
    drawGrassTuft(ctx, gx, gy, 0.9 + rand() * 0.35, p, rand);
    if (rand() < 0.28) {
      drawFlower(ctx, gx + (rand() - 0.5) * 14, gy - 8 - rand() * 6, 0.85 + rand() * 0.28, p, rand() < 0.4);
    }
  }
}

/* ==================== 前院社交场景手绘 2.5D 渲染（战斗家园升级版） ==================== */

export type CourtyardTimeOfDay = 'day' | 'dusk' | 'night';

interface CourtyardTheme {
  time: CourtyardTimeOfDay;
  grassTop: string;
  grassMid: string;
  grassBot: string;
  stripe: string;
  sunWarm: string;
  ambientTint: string | null;
  stoneTop: string;
  stoneBot: string;
  stoneHi: string;
  waterDeep: string;
  waterMid: string;
  waterRim: string;
  lanternGlow: string;
  lanternRadius: number;
  treeShadow: string;
}

const COURTYARD_THEMES: Record<CourtyardTimeOfDay, CourtyardTheme> = {
  day: {
    time: 'day',
    grassTop: '#80be56',
    grassMid: '#6ba844',
    grassBot: '#578f36',
    stripe: 'rgba(255, 250, 212, 0.075)',
    sunWarm: 'rgba(255, 248, 198, 0.22)',
    ambientTint: null,
    stoneTop: '#ede3ce',
    stoneBot: '#cbbca0',
    stoneHi: 'rgba(255, 253, 244, 0.72)',
    waterDeep: '#3b86a8',
    waterMid: '#62b2cf',
    waterRim: '#8d7a5e',
    lanternGlow: 'rgba(255, 224, 134, 0.36)',
    lanternRadius: 38,
    treeShadow: 'rgba(32, 70, 22, 0.16)',
  },
  dusk: {
    time: 'dusk',
    grassTop: '#768f42',
    grassMid: '#5e7835',
    grassBot: '#465d2a',
    stripe: 'rgba(255, 196, 128, 0.075)',
    sunWarm: 'rgba(255, 178, 96, 0.26)',
    ambientTint: 'rgba(210, 96, 44, 0.11)',
    stoneTop: '#dfd0b8',
    stoneBot: '#b39c7e',
    stoneHi: 'rgba(255, 224, 180, 0.56)',
    waterDeep: '#375878',
    waterMid: '#6388a3',
    waterRim: '#6d5841',
    lanternGlow: 'rgba(255, 194, 96, 0.56)',
    lanternRadius: 60,
    treeShadow: 'rgba(36, 28, 14, 0.22)',
  },
  night: {
    time: 'night',
    grassTop: '#29482a',
    grassMid: '#203a22',
    grassBot: '#162a1a',
    stripe: 'rgba(170, 218, 190, 0.045)',
    sunWarm: 'rgba(146, 196, 232, 0.1)',
    ambientTint: 'rgba(16, 28, 56, 0.18)',
    stoneTop: '#767a72',
    stoneBot: '#545850',
    stoneHi: 'rgba(210, 232, 245, 0.2)',
    waterDeep: '#1a3852',
    waterMid: '#2c5472',
    waterRim: '#4a4338',
    lanternGlow: 'rgba(255, 208, 110, 0.68)',
    lanternRadius: 72,
    treeShadow: 'rgba(6, 14, 12, 0.34)',
  },
};

function drawSteppingStone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  t: CourtyardTheme,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = t.time === 'night' ? 'rgba(0,0,0,0.34)' : 'rgba(38, 60, 18, 0.24)';
  ctx.beginPath();
  ctx.ellipse(2, 4, rx + 2, ry + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, -ry, 0, ry);
  g.addColorStop(0, t.stoneTop);
  g.addColorStop(1, t.stoneBot);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.stoneHi;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.14, -ry * 0.18, rx * 0.62, ry * 0.46, 0, Math.PI * 1.05, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}

function drawDojoArchway(ctx: CanvasRenderingContext2D, cx: number, baseY: number, p: ScenePalette, t: CourtyardTheme): void {
  const gateHalf = 74;
  const postH = 66;
  // 门前宽踏步石
  drawSteppingStone(ctx, cx, baseY + 18, 76, 20, 0, t);

  // 牌坊投地阴影
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 6, baseY + 8, 96, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 双朱漆/深木立柱
  for (const dir of [-1, 1] as const) {
    const px = cx + dir * gateHalf;
    // 石柱础
    ctx.fillStyle = t.stoneBot;
    ctx.beginPath();
    ctx.ellipse(px, baseY + 2, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.stoneTop;
    ctx.beginPath();
    ctx.ellipse(px, baseY - 2, 13, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 木柱
    drawFencePost(ctx, px, baseY - 2, postH, 18, p);
  }

  // 上横梁（微微上翘的鸟居/道场门檐）
  const beamY = baseY - postH + 10;
  ctx.fillStyle = p.woodDark;
  roundRectPath(ctx, cx - gateHalf - 28, beamY - 8, (gateHalf + 28) * 2, 18, 6);
  ctx.fill();
  const roofG = ctx.createLinearGradient(0, beamY - 12, 0, beamY + 10);
  roofG.addColorStop(0, t.time === 'night' ? '#4a3524' : '#825634');
  roofG.addColorStop(1, p.woodDark);
  ctx.fillStyle = roofG;
  ctx.beginPath();
  ctx.moveTo(cx - gateHalf - 34, beamY - 6);
  ctx.quadraticCurveTo(cx, beamY - 16, cx + gateHalf + 34, beamY - 6);
  ctx.lineTo(cx + gateHalf + 24, beamY + 8);
  ctx.lineTo(cx - gateHalf - 24, beamY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 门内两片温暖小暖帘（暗示推门即入后院赛场）
  for (const offset of [-32, 8]) {
    const nx = cx + offset;
    const ny = beamY + 8;
    const ng = ctx.createLinearGradient(nx, ny, nx, ny + 26);
    ng.addColorStop(0, t.time === 'night' ? '#7a332b' : '#b8483c');
    ng.addColorStop(1, t.time === 'night' ? '#58211b' : '#8e3228');
    ctx.fillStyle = ng;
    roundRectPath(ctx, nx, ny, 24, 24, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 180, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(nx + 12, ny + 12, 5.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 门两侧暖光灯笼
  drawGateLantern(ctx, cx - gateHalf - 16, baseY - 26, t);
  drawGateLantern(ctx, cx + gateHalf + 16, baseY - 26, t);
}

/** 左上：五条猪的「无下限青石禅意角」 */
function drawGojoCorner(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette, t: CourtyardTheme): void {
  // 淡青色结界石盘地面
  const aura = ctx.createRadialGradient(cx, cy + 16, 18, cx, cy + 16, 124);
  aura.addColorStop(0, t.time === 'night' ? 'rgba(90, 178, 255, 0.22)' : 'rgba(116, 198, 255, 0.18)');
  aura.addColorStop(0.65, t.time === 'night' ? 'rgba(72, 142, 235, 0.08)' : 'rgba(116, 198, 255, 0.06)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 124, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  // 淡雅圆石庭台 + 无下限微纹
  ctx.save();
  ctx.translate(cx, cy + 18);
  ctx.scale(1, 0.56);
  ctx.fillStyle = t.time === 'night' ? 'rgba(66, 82, 96, 0.55)' : 'rgba(222, 232, 238, 0.44)';
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.time === 'night' ? 'rgba(128, 206, 255, 0.42)' : 'rgba(84, 166, 245, 0.38)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = t.time === 'night' ? 'rgba(255, 118, 146, 0.35)' : 'rgba(232, 86, 112, 0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 石灯笼（左上侧，微泛苍蓝灵光）
  const lx = cx - 96;
  const ly = cy - 28;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(lx + 4, ly + 30, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.stoneBot;
  roundRectPath(ctx, lx - 8, ly + 6, 16, 24, 3);
  ctx.fill();
  ctx.fillStyle = t.stoneTop;
  roundRectPath(ctx, lx - 14, ly - 10, 28, 18, 4);
  ctx.fill();
  // 灯笼苍蓝光窗
  const lg = ctx.createRadialGradient(lx, ly - 1, 1, lx, ly - 1, 32);
  lg.addColorStop(0, 'rgba(140, 220, 255, 0.78)');
  lg.addColorStop(1, 'rgba(90, 170, 255, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(lx, ly - 1, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8f0ff';
  roundRectPath(ctx, lx - 6, ly - 6, 12, 10, 2);
  ctx.fill();
  // 石帽顶
  ctx.fillStyle = t.stoneBot;
  ctx.beginPath();
  ctx.moveTo(lx - 20, ly - 9);
  ctx.lineTo(lx, ly - 24);
  ctx.lineTo(lx + 20, ly - 9);
  ctx.closePath();
  ctx.fill();

  // 小竹榻 + 喜久福甜点碟
  const bx = cx + 82;
  const by = cy - 26;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(bx + 3, by + 16, 36, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.time === 'night' ? '#495a38' : '#96b468';
  roundRectPath(ctx, bx - 30, by - 4, 60, 20, 6);
  ctx.fill();
  ctx.strokeStyle = t.time === 'night' ? '#2c3822' : '#5e763a';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 白色大福小碟
  ctx.fillStyle = '#eef5ff';
  ctx.beginPath();
  ctx.ellipse(bx, by + 5, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx - 4, by + 3, 4.5, 0, Math.PI * 2);
  ctx.arc(bx + 4, by + 4, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

/** 中上偏右/中：厨神猪的「红砖炭火小灶台」 */
function drawChefStall(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette, t: CourtyardTheme): void {
  // 温暖灶台石地晕染
  const g = ctx.createRadialGradient(cx, cy + 28, 12, cx, cy + 28, 120);
  g.addColorStop(0, t.time === 'night' ? 'rgba(255, 142, 68, 0.2)' : 'rgba(244, 198, 130, 0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 28, 120, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  const sx = cx - 94;
  const sy = cy - 42;
  // 灶台阴影
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(sx + 48, sy + 44, 56, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // 红砖灶身
  const brickG = ctx.createLinearGradient(sx, sy + 12, sx, sy + 44);
  brickG.addColorStop(0, t.time === 'night' ? '#843f2d' : '#c86043');
  brickG.addColorStop(1, t.time === 'night' ? '#58281c' : '#96422c');
  ctx.fillStyle = brickG;
  roundRectPath(ctx, sx, sy + 10, 92, 34, 6);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 砖缝横线
  ctx.strokeStyle = 'rgba(255, 224, 190, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx + 4, sy + 22);
  ctx.lineTo(sx + 88, sy + 22);
  ctx.moveTo(sx + 4, sy + 33);
  ctx.lineTo(sx + 88, sy + 33);
  ctx.stroke();
  // 炉膛暖火口
  const fireG = ctx.createRadialGradient(sx + 28, sy + 34, 2, sx + 28, sy + 34, 16);
  fireG.addColorStop(0, '#fff29c');
  fireG.addColorStop(0.55, '#ff7832');
  fireG.addColorStop(1, 'rgba(180, 42, 16, 0.2)');
  ctx.fillStyle = fireG;
  ctx.beginPath();
  ctx.arc(sx + 28, sy + 36, 12, Math.PI, 0);
  ctx.fill();

  // 石面台板
  ctx.fillStyle = t.stoneTop;
  roundRectPath(ctx, sx - 4, sy + 6, 100, 10, 4);
  ctx.fill();
  // 铁炒锅（冒热气的位置）
  ctx.fillStyle = '#2b2d34';
  ctx.beginPath();
  ctx.ellipse(sx + 30, sy + 8, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4e525f';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 锅内金黄玉米与红辣椒
  ctx.fillStyle = '#f5ca48';
  ctx.beginPath();
  ctx.ellipse(sx + 26, sy + 7, 7, 3.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e84d3c';
  ctx.beginPath();
  ctx.arc(sx + 36, sy + 8, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // 切菜木砧板 + 苹果
  ctx.fillStyle = p.woodLight;
  roundRectPath(ctx, sx + 60, sy + 4, 28, 10, 3);
  ctx.fill();
  ctx.fillStyle = '#e65044';
  ctx.beginPath();
  ctx.arc(sx + 74, sy + 5, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

/** 右上：猪咪的「星月魔法软垫与坩埚角」 */
function drawCatpigCorner(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette, t: CourtyardTheme): void {
  // 魔法紫星光地面晕染
  const aura = ctx.createRadialGradient(cx, cy + 16, 16, cx, cy + 16, 126);
  aura.addColorStop(0, t.time === 'night' ? 'rgba(182, 118, 255, 0.28)' : 'rgba(176, 118, 255, 0.2)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 126, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  // 星月魔法地毯（丝绒紫圆垫 + 金边 + 小星星）
  ctx.save();
  ctx.translate(cx, cy + 18);
  ctx.scale(1, 0.56);
  ctx.fillStyle = t.time === 'night' ? '#392266' : '#583496';
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2c85b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 四角金星点缀
  ctx.fillStyle = '#ffe284';
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 72, Math.sin(a) * 72, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 右侧冒泡小魔法坩埚
  const kx = cx + 92;
  const ky = cy - 18;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(kx + 3, ky + 22, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d243b';
  ctx.beginPath();
  ctx.arc(kx, ky + 6, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4c3e66';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(kx, ky - 6, 16, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 发光紫药水液面
  ctx.fillStyle = '#c87eff';
  ctx.beginPath();
  ctx.ellipse(kx, ky - 5, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5d4ff';
  ctx.beginPath();
  ctx.arc(kx - 4, ky - 6, 2.5, 0, Math.PI * 2);
  ctx.arc(kx + 5, ky - 4, 2, 0, Math.PI * 2);
  ctx.fill();

  // 左侧树桩上的翻开魔法书
  const bx = cx - 88;
  const by = cy - 20;
  ctx.fillStyle = p.woodDark;
  roundRectPath(ctx, bx - 14, by + 2, 28, 16, 4);
  ctx.fill();
  ctx.fillStyle = p.woodLight;
  ctx.beginPath();
  ctx.ellipse(bx, by + 2, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // 书页
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.moveTo(bx - 12, by);
  ctx.quadraticCurveTo(bx - 5, by - 5, bx, by - 1);
  ctx.quadraticCurveTo(bx + 5, by - 5, bx + 12, by);
  ctx.lineTo(bx + 10, by + 5);
  ctx.lineTo(bx - 10, by + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b47cff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** 右下：精致锦鲤莲叶小水池 */
function drawGardenPond(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette, t: CourtyardTheme): void {
  // 岸边卵石圈
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 8, 92, 48, 0.08, 0, Math.PI * 2);
  ctx.fill();

  const stoneCount = 18;
  for (let i = 0; i < stoneCount; i += 1) {
    const a = (i / stoneCount) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 86;
    const sy = cy + Math.sin(a) * 43;
    ctx.fillStyle = i % 2 === 0 ? t.stoneTop : t.stoneBot;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 11 + (i % 3) * 2.5, 7.5 + (i % 2) * 2, a, 0, Math.PI * 2);
    ctx.fill();
  }

  // 池水渐变
  const wg = ctx.createRadialGradient(cx - 16, cy - 10, 10, cx, cy, 86);
  wg.addColorStop(0, t.waterMid);
  wg.addColorStop(1, t.waterDeep);
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 80, 38, 0.06, 0, Math.PI * 2);
  ctx.fill();

  // 柔和反光带
  ctx.fillStyle = t.time === 'night' ? 'rgba(200, 232, 255, 0.14)' : 'rgba(255, 255, 240, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx - 22, cy - 11, 28, 7, -0.14, 0, Math.PI * 2);
  ctx.fill();

  // 两片睡莲叶 + 粉红莲花
  for (const [lx, ly, r, cut] of [
    [cx + 28, cy + 8, 15, 0.4],
    [cx - 34, cy + 12, 12, 2.3],
  ] as const) {
    ctx.fillStyle = t.time === 'night' ? '#2c6638' : '#4fa848';
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.arc(lx, ly, r, cut, cut + Math.PI * 1.82);
    ctx.closePath();
    ctx.fill();
  }
  // 小粉莲
  const fx = cx + 31;
  const fy = cy + 4;
  ctx.fillStyle = '#ff9bb4';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(fx + Math.cos(a) * 4.5, fy + Math.sin(a) * 3, 4, 2.4, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe26a';
  ctx.beginPath();
  ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPicnicTable(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 28, 72, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  const stools = [
    { x: cx - 72, y: cy + 8 },
    { x: cx + 72, y: cy + 8 },
    { x: cx, y: cy + 44 },
  ];
  for (const s of stools) {
    ctx.fillStyle = p.shadow;
    ctx.beginPath();
    ctx.ellipse(s.x + 2, s.y + 10, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(s.x - 10, s.y, 20, 10);
    ctx.fillStyle = p.woodLight;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 17, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.woodEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = p.woodDark;
  ctx.fillRect(cx - 26, cy + 4, 12, 24);
  ctx.fillRect(cx + 14, cy + 4, 12, 24);

  const tg = ctx.createRadialGradient(cx - 12, cy - 10, 6, cx, cy, 56);
  tg.addColorStop(0, p.woodLight);
  tg.addColorStop(1, p.woodMid);
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 56, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = p.woodGrain;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy - 10);
  ctx.lineTo(cx + 48, cy - 10);
  ctx.moveTo(cx - 52, cy + 8);
  ctx.lineTo(cx + 52, cy + 8);
  ctx.stroke();

  // 小茶壶 + 点心盘
  ctx.fillStyle = '#fff5df';
  ctx.beginPath();
  ctx.ellipse(cx + 18, cy - 2, 14, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e79e4f';
  ctx.beginPath();
  ctx.arc(cx + 15, cy - 4, 4.2, 0, Math.PI * 2);
  ctx.arc(cx + 22, cy - 1, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d86c4f';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5d29c';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 14, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawNoticeBoard(ctx: CanvasRenderingContext2D, x: number, y: number, p: ScenePalette): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 42, 48, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFencePost(ctx, x - 32, y + 42, 70, 10, p);
  drawFencePost(ctx, x + 32, y + 42, 70, 10, p);
  // 小遮雨檐
  ctx.fillStyle = p.woodDark;
  roundRectPath(ctx, x - 48, y - 34, 96, 10, 4);
  ctx.fill();
  // 木板底框
  ctx.fillStyle = p.woodMid;
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, x - 44, y - 26, 88, 52, 6);
  ctx.fill();
  ctx.stroke();
  // 三张悬赏/战绩贴纸
  const notes = [
    { nx: x - 34, ny: y - 16, w: 20, h: 24, c: '#eaf6ff', pin: '#3e8ef0' },
    { nx: x - 10, ny: y - 18, w: 22, h: 28, c: '#fff3d6', pin: '#e86938' },
    { nx: x + 16, ny: y - 14, w: 20, h: 23, c: '#f4e8ff', pin: '#a259e8' },
  ];
  for (const n of notes) {
    ctx.fillStyle = n.c;
    ctx.fillRect(n.nx, n.ny, n.w, n.h);
    ctx.fillStyle = 'rgba(70, 48, 28, 0.24)';
    ctx.fillRect(n.nx + 3, n.ny + 9, n.w - 6, 2);
    ctx.fillRect(n.nx + 3, n.ny + 14, n.w - 8, 2);
    ctx.fillStyle = n.pin;
    ctx.beginPath();
    ctx.arc(n.nx + n.w / 2, n.ny + 3.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGateLantern(ctx: CanvasRenderingContext2D, x: number, y: number, t: CourtyardTheme): void {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, t.lanternRadius);
  glow.addColorStop(0, t.lanternGlow);
  glow.addColorStop(1, 'rgba(255, 210, 100, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, t.lanternRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#432a15';
  ctx.fillRect(x - 8, y - 12, 16, 3.5);
  ctx.fillStyle = '#ffd573';
  ctx.strokeStyle = '#6a3e1c';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, x - 7, y - 9, 14, 17, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff5cf';
  ctx.beginPath();
  ctx.arc(x, y - 1, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

/** 前院手绘 2.5D 战斗家园场景（三只群友专属主题角落 + 道场木牌坊 + 锦鲤小水池 + 练功沙地 + 昼/暮/夜切换）。 */
export function renderCourtyardScene(
  ctx: CanvasRenderingContext2D,
  darkOrTime: boolean | CourtyardTimeOfDay,
): void {
  const time: CourtyardTimeOfDay =
    typeof darkOrTime === 'string' ? darkOrTime : darkOrTime ? 'night' : 'day';
  const t = COURTYARD_THEMES[time];
  const p = time === 'night' ? DARK_PALETTE : LIGHT_PALETTE;
  const rand = mulberry32(20270102);
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);

  // 1. 满屏明快草地底色与柔和割草条纹
  const grad = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  grad.addColorStop(0, t.grassTop);
  grad.addColorStop(0.55, t.grassMid);
  grad.addColorStop(1, t.grassBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  ctx.fillStyle = t.stripe;
  for (let i = -2; i < 16; i += 2) {
    ctx.beginPath();
    ctx.moveTo(i * 110, 0);
    ctx.lineTo(i * 110 + 78, 0);
    ctx.lineTo(i * 110 - 110, SCENE_H);
    ctx.lineTo(i * 110 - 188, SCENE_H);
    ctx.closePath();
    ctx.fill();
  }

  // 温暖天光大光斑
  const sunSpots = [
    { x: 670, y: 370, r: 360 },
    { x: 310, y: 295, r: 210 },
    { x: 1020, y: 300, r: 220 },
  ];
  for (const sp of sunSpots) {
    const sg = ctx.createRadialGradient(sp.x, sp.y, 12, sp.x, sp.y, sp.r);
    sg.addColorStop(0, t.sunWarm);
    sg.addColorStop(1, 'rgba(255, 250, 200, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 左下角稻草木桩练功沙地圈
  const pracX = 188;
  const pracY = 532;
  const dirtG = ctx.createRadialGradient(pracX, pracY, 16, pracX, pracY, 128);
  dirtG.addColorStop(0, p.dirtInner);
  dirtG.addColorStop(0.7, p.dirtOuter);
  dirtG.addColorStop(1, 'rgba(189, 150, 93, 0)');
  ctx.fillStyle = dirtG;
  ctx.beginPath();
  ctx.ellipse(pracX, pracY, 128, 72, -0.05, 0, Math.PI * 2);
  ctx.fill();
  // 练功圈细虚线边界
  ctx.save();
  ctx.strokeStyle = time === 'night' ? 'rgba(218, 194, 140, 0.25)' : 'rgba(122, 82, 38, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.ellipse(pracX, pracY, 92, 48, -0.04, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. 三位群友的专属生活角落（地面层）
  drawGojoCorner(ctx, 316, 294, p, t);
  drawChefStall(ctx, 670, 238, p, t);
  drawCatpigCorner(ctx, 1024, 296, p, t);

  // 4. 自然蜿蜒的青石板主路与分岔步石
  const mainStones: [number, number, number, number, number][] = [
    [670, 680, 46, 20, -0.04],
    [664, 622, 44, 19, 0.05],
    [674, 566, 46, 20, -0.03],
    [668, 508, 42, 18, 0.04],
    [672, 452, 44, 19, -0.05],
    [668, 396, 40, 18, 0.03],
    [672, 342, 42, 18, -0.04],
    [670, 166, 38, 16, 0.02],
    [670, 118, 42, 17, 0],
    // 左支路（通往五条猪）
    [588, 376, 28, 13, 0.14],
    [514, 354, 26, 12, 0.12],
    [442, 332, 26, 12, 0.08],
    // 右支路（通往猪咪）
    [752, 376, 28, 13, -0.14],
    [826, 354, 26, 12, -0.12],
    [898, 332, 26, 12, -0.08],
    // 左下支路（通往稻草木桩）
    [560, 564, 27, 12, -0.08],
    [464, 558, 26, 12, 0.05],
    [372, 548, 25, 12, -0.06],
    // 右下支路（通往野餐桌与水池）
    [776, 552, 26, 12, 0.08],
    [860, 542, 25, 12, -0.05],
  ];
  for (const [sx, sy, rx, ry, rot] of mainStones) {
    drawSteppingStone(ctx, sx, sy, rx, ry, rot, t);
  }

  // 5. 散落草簇与小野花（避开各道具区与主路）
  for (let i = 0; i < 58; i += 1) {
    const gx = 72 + rand() * (SCENE_W - 144);
    const gy = 92 + rand() * (SCENE_H - 165);
    if (Math.abs(gx - 670) < 68) continue;
    if (Math.hypot(gx - 316, gy - 306) < 126) continue;
    if (Math.hypot(gx - 1024, gy - 308) < 126) continue;
    if (Math.hypot(gx - 1135, gy - 585) < 105) continue;
    drawGrassTuft(ctx, gx, gy, 0.65 + rand() * 0.4, p, rand);
    if (rand() < 0.36) {
      drawFlower(ctx, gx + (rand() - 0.5) * 16, gy - 6 - rand() * 8, 0.72 + rand() * 0.34, p, rand() < 0.45);
    }
  }

  // 6. 后/侧木栅栏 + 宏伟道场木牌坊大门
  drawBackAndSideFences(ctx, p);
  drawDojoArchway(ctx, 670, PEN_GEOM.backY, p, t);

  // 7. 前院互动道具：干草垛 + 悬赏告示牌 + 野餐茶桌 + 锦鲤水池
  drawHayBale(ctx, 88, 452, 76, 30, p);
  drawHayBale(ctx, 114, 428, 56, 24, p);
  drawNoticeBoard(ctx, 488, 126, p);
  drawPicnicTable(ctx, 926, 524, p);
  drawGardenPond(ctx, 1142, 586, p, t);

  // 8. 右上/左上大树斑驳树影（增加午后/黄昏院落层次感）
  ctx.save();
  ctx.fillStyle = t.treeShadow;
  ctx.beginPath();
  ctx.ellipse(1220, 150, 175, 102, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(112, 134, 132, 74, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 9. 前景低矮围栏收边
  const { frontY, frontLeftX, frontRightX } = PEN_GEOM;
  drawWoodPlank(ctx, frontLeftX - 4, frontY - 12, frontRightX + 4, frontY - 12, 10, p);
  drawWoodPlank(ctx, frontLeftX - 4, frontY + 8, frontRightX + 4, frontY + 8, 11, p);
  for (let i = 0; i <= 10; i += 1) {
    const px = frontLeftX + ((frontRightX - frontLeftX) * i) / 10;
    drawFencePost(ctx, px, frontY + 24, i === 0 || i === 10 ? 66 : 48, i === 0 || i === 10 ? 22 : 16, p);
  }

  // 10. 黄昏/星夜整体氛围光晕
  if (t.ambientTint) {
    ctx.fillStyle = t.ambientTint;
    ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  }
}
