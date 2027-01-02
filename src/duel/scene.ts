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

export function renderBackScene(ctx: CanvasRenderingContext2D, dark: boolean): void {
  const p = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const rand = mulberry32(20261231);
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);
  drawFullMeadow(ctx, p, rand);
  drawBackAndSideFences(ctx, p);
  drawBackProps(ctx, p, rand);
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

/* ==================== 前院社交场景手绘 2.5D 渲染 ==================== */

function drawSteppingStone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  dark: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // 地面柔影
  ctx.fillStyle = dark ? 'rgba(0,0,0,0.28)' : 'rgba(42, 68, 22, 0.24)';
  ctx.beginPath();
  ctx.ellipse(2, 4, rx + 2, ry + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // 石板主体
  const g = ctx.createLinearGradient(0, -ry, 0, ry);
  if (dark) {
    g.addColorStop(0, '#72756a');
    g.addColorStop(1, '#52554c');
  } else {
    g.addColorStop(0, '#e8dec8');
    g.addColorStop(1, '#cbbca0');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // 顶部微高光
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,252,240,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.14, -ry * 0.18, rx * 0.62, ry * 0.46, 0, Math.PI * 1.05, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}

function drawPicnicTable(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: ScenePalette): void {
  // 地面投影
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 28, 72, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // 三只小木凳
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

  // 桌腿
  ctx.fillStyle = p.woodDark;
  ctx.fillRect(cx - 26, cy + 4, 12, 24);
  ctx.fillRect(cx + 14, cy + 4, 12, 24);

  // 圆木桌面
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

  // 木板拼缝
  ctx.strokeStyle = p.woodGrain;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy - 10);
  ctx.lineTo(cx + 48, cy - 10);
  ctx.moveTo(cx - 52, cy + 8);
  ctx.lineTo(cx + 52, cy + 8);
  ctx.stroke();

  // 小茶壶 + 两个茶杯 + 点心盘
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
  ctx.ellipse(x + 4, y + 42, 46, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // 双立柱
  drawFencePost(ctx, x - 30, y + 42, 68, 10, p);
  drawFencePost(ctx, x + 30, y + 42, 68, 10, p);
  // 木板底框
  ctx.fillStyle = p.woodMid;
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(x - 42, y - 28, 84, 52, 6);
  ctx.fill();
  ctx.stroke();
  // 三张贴纸
  const notes = [
    { nx: x - 32, ny: y - 18, w: 20, h: 24, c: '#fff6d6', pin: '#e04f4f' },
    { nx: x - 8, ny: y - 20, w: 22, h: 28, c: '#eaf6ff', pin: '#3e8ef0' },
    { nx: x + 18, ny: y - 15, w: 18, h: 22, c: '#ffe8e8', pin: '#f0a63e' },
  ];
  for (const n of notes) {
    ctx.fillStyle = n.c;
    ctx.fillRect(n.nx, n.ny, n.w, n.h);
    ctx.fillStyle = n.pin;
    ctx.beginPath();
    ctx.arc(n.nx + n.w / 2, n.ny + 3.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGateLantern(ctx: CanvasRenderingContext2D, x: number, y: number, dark: boolean): void {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, dark ? 52 : 34);
  glow.addColorStop(0, dark ? 'rgba(255, 214, 120, 0.52)' : 'rgba(255, 224, 130, 0.32)');
  glow.addColorStop(1, 'rgba(255, 210, 100, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, dark ? 52 : 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#432a15';
  ctx.fillRect(x - 7, y - 11, 14, 3);
  ctx.fillStyle = '#ffd573';
  ctx.strokeStyle = '#6a3e1c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 6, y - 8, 12, 15, 4);
  ctx.fill();
  ctx.stroke();
}

/** 前院手绘 2.5D 阳光小院场景（与后院共用同套材质与笔触，无中央泥土角斗圈）。 */
export function renderCourtyardScene(ctx: CanvasRenderingContext2D, dark: boolean): void {
  const p = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const rand = mulberry32(20270102);
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);

  // 1. 满屏明快草地底色与柔和阳光条纹
  const grad = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  grad.addColorStop(0, p.grassTop);
  grad.addColorStop(0.55, p.grassMid);
  grad.addColorStop(1, p.grassBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 柔和斜向割草条纹
  ctx.fillStyle = p.grassStripe;
  for (let i = -2; i < 16; i += 2) {
    ctx.beginPath();
    ctx.moveTo(i * 110, 0);
    ctx.lineTo(i * 110 + 78, 0);
    ctx.lineTo(i * 110 - 110, SCENE_H);
    ctx.lineTo(i * 110 - 188, SCENE_H);
    ctx.closePath();
    ctx.fill();
  }

  // 温暖阳光大光斑
  const sunSpots = [
    { x: 670, y: 360, r: 320 },
    { x: 340, y: 270, r: 210 },
    { x: 980, y: 310, r: 220 },
  ];
  for (const sp of sunSpots) {
    const sg = ctx.createRadialGradient(sp.x, sp.y, 12, sp.x, sp.y, sp.r);
    sg.addColorStop(0, dark ? 'rgba(130, 175, 110, 0.08)' : 'rgba(255, 250, 200, 0.16)');
    sg.addColorStop(1, 'rgba(255, 250, 200, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 左下角稻草木桩练功沙土地
  const pracX = 188;
  const pracY = 532;
  const dirtG = ctx.createRadialGradient(pracX, pracY, 18, pracX, pracY, 118);
  dirtG.addColorStop(0, p.dirtInner);
  dirtG.addColorStop(0.72, p.dirtOuter);
  dirtG.addColorStop(1, 'rgba(189, 150, 93, 0)');
  ctx.fillStyle = dirtG;
  ctx.beginPath();
  ctx.ellipse(pracX, pracY, 118, 68, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // 3. 自然蜿蜒的青石板主路（从底部中央通向后院木门）+ 分岔步石
  const mainStones: [number, number, number, number, number][] = [
    [670, 680, 44, 20, -0.04],
    [664, 622, 42, 19, 0.05],
    [674, 566, 46, 20, -0.03],
    [668, 508, 42, 18, 0.04],
    [672, 452, 44, 19, -0.05],
    [668, 396, 40, 18, 0.03],
    [672, 342, 42, 18, -0.04],
    [670, 286, 40, 17, 0.04],
    [670, 232, 38, 16, -0.02],
    [670, 178, 38, 16, 0.03],
    [670, 126, 42, 17, 0],
    // 左支路（通往五条猪）
    [590, 355, 28, 13, 0.14],
    [515, 336, 26, 12, 0.1],
    [440, 322, 26, 12, 0.08],
    // 右支路（通往猪咪）
    [752, 355, 28, 13, -0.14],
    [828, 336, 26, 12, -0.1],
    [905, 322, 26, 12, -0.08],
    // 左下支路（通往稻草木桩）
    [560, 562, 26, 12, -0.1],
    [465, 558, 25, 12, 0.05],
    [372, 548, 25, 12, -0.06],
  ];
  for (const [sx, sy, rx, ry, rot] of mainStones) {
    drawSteppingStone(ctx, sx, sy, rx, ry, rot, dark);
  }

  // 4. 散落草簇与小野花
  for (let i = 0; i < 65; i += 1) {
    const gx = 72 + rand() * (SCENE_W - 144);
    const gy = 90 + rand() * (SCENE_H - 165);
    if (Math.abs(gx - 670) < 62) continue;
    drawGrassTuft(ctx, gx, gy, 0.65 + rand() * 0.4, p, rand);
    if (rand() < 0.34) {
      drawFlower(ctx, gx + (rand() - 0.5) * 16, gy - 6 - rand() * 8, 0.72 + rand() * 0.34, p, rand() < 0.45);
    }
  }

  // 5. 后/侧木栅栏（与后院视觉统一）
  drawBackAndSideFences(ctx, p);

  // 门柱暖光小灯笼
  drawGateLantern(ctx, 608, PEN_GEOM.backY - 26, dark);
  drawGateLantern(ctx, 732, PEN_GEOM.backY - 26, dark);

  // 6. 前院生活道具：干草垛 + 公告牌 + 圆木茶桌
  drawHayBale(ctx, 96, 456, 76, 30, p);
  drawNoticeBoard(ctx, 176, 152, p);
  drawPicnicTable(ctx, 945, 515, p);

  // 7. 右上角大树树冠柔和阴影（营造午后院落纵深感）
  ctx.save();
  ctx.fillStyle = dark ? 'rgba(6, 16, 8, 0.32)' : 'rgba(34, 72, 24, 0.14)';
  ctx.beginPath();
  ctx.ellipse(1195, 165, 185, 110, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1120, 225, 110, 68, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 8. 前景低矮围栏收边
  const { frontY, frontLeftX, frontRightX } = PEN_GEOM;
  drawWoodPlank(ctx, frontLeftX - 4, frontY - 12, frontRightX + 4, frontY - 12, 10, p);
  drawWoodPlank(ctx, frontLeftX - 4, frontY + 8, frontRightX + 4, frontY + 8, 11, p);
  for (let i = 0; i <= 10; i += 1) {
    const px = frontLeftX + ((frontRightX - frontLeftX) * i) / 10;
    drawFencePost(ctx, px, frontY + 24, i === 0 || i === 10 ? 66 : 48, i === 0 || i === 10 ? 22 : 16, p);
  }
}
