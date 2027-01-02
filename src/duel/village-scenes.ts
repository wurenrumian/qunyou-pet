/**
 * 传统 RPG 村庄多场景 2.5D 手绘渲染器（4 个互联场景 × 昼/暮/夜三种天色）：
 * - `square` 群友村广场（中心枢纽：青石十字路、许愿喷泉、红瓦木屋、悬赏告示牌、稻草练武场、四方路标）
 * - `shrine` 苍蓝竹林神社（五条猪居所：朱木鸟居、枯山水庭院、神社缘侧茶席、苍蓝石灯笼、翠竹林）
 * - `tavern` 烈焰食肆街（厨神猪居所：「厨神酒家」木造食肆、大红灯笼、炭火铁锅灶台、露天食客雅座、香料木桶）
 * - `glade`  星月魔法林（猪咪居所：尖顶魔女小屋、发光巨菇、星月法阵地毯、冒泡紫坩埚、浮空魔晶与符文石门）
 */

import { SCENE_H, SCENE_W, type CourtyardTimeOfDay } from './scene';
import type { DuelCharacterId } from '../shared/duel/types';
import type { PigGodSealsState } from '../shared/social/pig-god-story';

export interface VillageShrineVisualState {
  seals?: PigGodSealsState;
  ascended?: boolean;
}

export type VillageZoneId = 'square' | 'shrine' | 'tavern' | 'glade';

export interface VillageExitDef {
  id: string;
  direction: 'north' | 'south' | 'west' | 'east';
  label: string;
  targetZone: VillageZoneId;
  /** 传送门触发与按钮位置（1340×760）。 */
  x: number;
  y: number;
  /** 到达目标场景后的玩家落点。 */
  arrivalX: number;
  arrivalY: number;
}

export interface VillagePropDef {
  id: string;
  /** 只有真正有功能的物件可交互：告示牌=战绩图鉴，稻草木桩=自由练习，猪神像=猪神任务共鸣；其余环境物只作画面装饰。 */
  kind: 'notice' | 'practice' | 'statue';
  label: string;
  x: number;
  y: number;
}

export interface VillageZoneDef {
  id: VillageZoneId;
  name: string;
  subtitle: string;
  accent: string;
  characterId?: DuelCharacterId;
  defaultSpawn: { x: number; y: number };
  exits: readonly VillageExitDef[];
  props: readonly VillagePropDef[];
  /** 地面禁行区（玩家/NPC 猪脚定位点不可进入；坐标对齐各场景渲染时的建筑与地物占地）。 */
  obstacles: readonly VillageObstacleDef[];
}

/** 村庄地面障碍：矩形为房屋墙体占地，椭圆为喷泉/桌台/树干等圆形地物占地（均为脚下定位点判定）。 */
export type VillageObstacleDef =
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'ellipse'; x: number; y: number; rx: number; ry: number };

export const VILLAGE_ZONES: Record<VillageZoneId, VillageZoneDef> = {
  square: {
    id: 'square',
    name: '群友村广场',
    subtitle: '第一卷 · 群友村中心枢纽 · 初境分碑与三方执政居所',
    accent: '#e8b84c',
    defaultSpawn: { x: 670, y: 545 },
    exits: [
      {
        id: 'to-shrine',
        direction: 'west',
        label: '← 竹林神社',
        targetZone: 'shrine',
        x: 92,
        y: 378,
        arrivalX: 1150,
        arrivalY: 400,
      },
      {
        id: 'to-tavern',
        direction: 'north',
        label: '↑ 食肆街',
        targetZone: 'tavern',
        x: 670,
        y: 88,
        arrivalX: 670,
        arrivalY: 635,
      },
      {
        id: 'to-glade',
        direction: 'east',
        label: '魔法林 →',
        targetZone: 'glade',
        x: 1248,
        y: 378,
        arrivalX: 190,
        arrivalY: 400,
      },
    ],
    props: [
      { id: 'notice', kind: 'notice', label: '📜 悬赏图鉴', x: 472, y: 184 },
      { id: 'pig-god-statue', kind: 'statue', label: '✦ 初境猪神像', x: 670, y: 292 },
      { id: 'practice', kind: 'practice', label: '自由练习', x: 234, y: 574 },
    ],
    obstacles: [
      { kind: 'rect', x: 110, y: 114, w: 206, h: 104 },
      { kind: 'rect', x: 1020, y: 114, w: 210, h: 104 },
      { kind: 'ellipse', x: 670, y: 378, rx: 90, ry: 48 },
      { kind: 'rect', x: 424, y: 152, w: 96, h: 64 },
      { kind: 'ellipse', x: 968, y: 572, rx: 66, ry: 34 },
      { kind: 'ellipse', x: 560, y: 318, rx: 20, ry: 14 },
      { kind: 'ellipse', x: 66, y: 262, rx: 20, ry: 14 },
      { kind: 'ellipse', x: 1272, y: 258, rx: 20, ry: 14 },
      { kind: 'ellipse', x: 74, y: 688, rx: 22, ry: 15 },
      { kind: 'ellipse', x: 1246, y: 662, rx: 22, ry: 15 },
      { kind: 'ellipse', x: 376, y: 136, rx: 16, ry: 11 },
    ],
  },
  shrine: {
    id: 'shrine',
    name: '苍蓝竹林神社',
    subtitle: '翠竹环抱 · 空之执政 · 五条猪居所',
    accent: '#59a6ff',
    characterId: 'gojo',
    defaultSpawn: { x: 1080, y: 405 },
    exits: [
      {
        id: 'shrine-to-square',
        direction: 'east',
        label: '广场 →',
        targetZone: 'square',
        x: 1248,
        y: 400,
        arrivalX: 190,
        arrivalY: 382,
      },
    ],
    props: [],
    obstacles: [
      { kind: 'rect', x: 322, y: 146, w: 436, h: 62 },
      { kind: 'ellipse', x: 896, y: 278, rx: 56, ry: 28 },
      { kind: 'ellipse', x: 1084, y: 460, rx: 20, ry: 12 },
      { kind: 'ellipse', x: 1106, y: 440, rx: 20, ry: 12 },
      { kind: 'ellipse', x: 246, y: 272, rx: 16, ry: 12 },
      { kind: 'ellipse', x: 834, y: 552, rx: 16, ry: 12 },
      { kind: 'ellipse', x: 246, y: 572, rx: 16, ry: 12 },
      { kind: 'ellipse', x: 1064, y: 600, rx: 126, ry: 54 },
    ],
  },
  tavern: {
    id: 'tavern',
    name: '烈焰食肆街',
    subtitle: '红灯高挂 · 火之执政 · 厨神猪居所',
    accent: '#ff7a3d',
    characterId: 'chef',
    defaultSpawn: { x: 670, y: 610 },
    exits: [
      {
        id: 'tavern-to-square',
        direction: 'south',
        label: '↓ 广场',
        targetZone: 'square',
        x: 670,
        y: 696,
        arrivalX: 670,
        arrivalY: 188,
      },
    ],
    props: [],
    obstacles: [
      { kind: 'rect', x: 414, y: 95, w: 512, h: 122 },
      { kind: 'rect', x: 94, y: 104, w: 236, h: 106 },
      { kind: 'rect', x: 1006, y: 104, w: 236, h: 106 },
      { kind: 'ellipse', x: 432, y: 334, rx: 82, ry: 36 },
      { kind: 'ellipse', x: 966, y: 478, rx: 66, ry: 34 },
      { kind: 'ellipse', x: 290, y: 530, rx: 66, ry: 34 },
      { kind: 'ellipse', x: 156, y: 340, rx: 26, ry: 16 },
      { kind: 'ellipse', x: 194, y: 360, rx: 26, ry: 16 },
      { kind: 'ellipse', x: 1166, y: 334, rx: 26, ry: 16 },
      { kind: 'ellipse', x: 1132, y: 366, rx: 26, ry: 16 },
      { kind: 'ellipse', x: 104, y: 436, rx: 30, ry: 18 },
      { kind: 'ellipse', x: 1238, y: 436, rx: 30, ry: 18 },
    ],
  },
  glade: {
    id: 'glade',
    name: '星月魔法林',
    subtitle: '荧光巨菇 · 星之执政 · 猪咪居所',
    accent: '#b47cff',
    characterId: 'catpig',
    defaultSpawn: { x: 245, y: 405 },
    exits: [
      {
        id: 'glade-to-square',
        direction: 'west',
        label: '← 广场',
        targetZone: 'square',
        x: 92,
        y: 400,
        arrivalX: 1148,
        arrivalY: 382,
      },
    ],
    props: [],
    obstacles: [
      { kind: 'rect', x: 972, y: 140, w: 196, h: 112 },
      { kind: 'ellipse', x: 896, y: 478, rx: 34, ry: 26 },
      { kind: 'ellipse', x: 560, y: 612, rx: 108, ry: 50 },
      { kind: 'ellipse', x: 706, y: 642, rx: 44, ry: 24 },
      { kind: 'ellipse', x: 1148, y: 494, rx: 70, ry: 34 },
      { kind: 'ellipse', x: 220, y: 186, rx: 20, ry: 14 },
      { kind: 'ellipse', x: 282, y: 206, rx: 14, ry: 10 },
      { kind: 'ellipse', x: 1132, y: 478, rx: 20, ry: 13 },
      { kind: 'ellipse', x: 1186, y: 522, rx: 14, ry: 10 },
      { kind: 'ellipse', x: 340, y: 620, rx: 18, ry: 12 },
      { kind: 'ellipse', x: 1018, y: 642, rx: 16, ry: 11 },
      { kind: 'ellipse', x: 96, y: 164, rx: 22, ry: 15 },
      { kind: 'ellipse', x: 480, y: 140, rx: 20, ry: 13 },
      { kind: 'ellipse', x: 780, y: 130, rx: 19, ry: 13 },
      { kind: 'ellipse', x: 1252, y: 302, rx: 22, ry: 15 },
      { kind: 'ellipse', x: 108, y: 662, rx: 22, ry: 15 },
      { kind: 'ellipse', x: 1244, y: 666, rx: 22, ry: 15 },
    ],
  },
};

/** 判定脚下定位点是否落在某场景禁行区内（margin 为猪身半径外扩量，默认 16px）。 */
export function isVillagePointBlocked(
  zoneId: VillageZoneId,
  x: number,
  y: number,
  margin = 16,
): boolean {
  for (const ob of VILLAGE_ZONES[zoneId].obstacles) {
    if (ob.kind === 'rect') {
      if (x > ob.x - margin && x < ob.x + ob.w + margin && y > ob.y - margin && y < ob.y + ob.h + margin) {
        return true;
      }
    } else {
      const dx = (x - ob.x) / (ob.rx + margin);
      const dy = (y - ob.y) / (ob.ry + margin);
      if (dx * dx + dy * dy < 1) return true;
    }
  }
  return false;
}

/** 把落在禁行区内的定位点沿最小侵入方向推出到边界外（供点击落点与 NPC 随机漫步目标修正）。 */
export function resolveVillagePoint(
  zoneId: VillageZoneId,
  x: number,
  y: number,
  margin = 16,
): { x: number; y: number } {
  let px = x;
  let py = y;
  for (let pass = 0; pass < 4; pass += 1) {
    let pushed = false;
    for (const ob of VILLAGE_ZONES[zoneId].obstacles) {
      if (ob.kind === 'rect') {
        const left = ob.x - margin;
        const right = ob.x + ob.w + margin;
        const top = ob.y - margin;
        const bottom = ob.y + ob.h + margin;
        if (px < left || px > right || py < top || py > bottom) continue;
        const toLeft = px - left;
        const toRight = right - px;
        const toTop = py - top;
        const toBottom = bottom - py;
        const min = Math.min(toLeft, toRight, toTop, toBottom);
        if (min === toLeft) px = left;
        else if (min === toRight) px = right;
        else if (min === toTop) py = top;
        else py = bottom;
        pushed = true;
      } else {
        const rx = ob.rx + margin;
        const ry = ob.ry + margin;
        const dx = px - ob.x;
        const dy = py - ob.y;
        const v = (dx / rx) * (dx / rx) + (dy / ry) * (dy / ry);
        if (v >= 1) continue;
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
          py = ob.y + ry;
        } else {
          const scale = 1 / Math.sqrt(v);
          px = ob.x + dx * scale;
          py = ob.y + dy * scale;
        }
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x: px, y: py };
}

interface VPalette {
  time: CourtyardTimeOfDay;
  grassTop: string;
  grassMid: string;
  grassBot: string;
  cobbleLight: string;
  cobbleMid: string;
  cobbleDark: string;
  woodLight: string;
  woodMid: string;
  woodDark: string;
  woodEdge: string;
  roofRed: string;
  roofRedDark: string;
  roofBlue: string;
  roofBlueDark: string;
  wallCream: string;
  wallShadow: string;
  windowGlow: string;
  shadow: string;
  waterMid: string;
  waterDeep: string;
  lanternGlow: string;
  lanternR: number;
  ambientTint: string | null;
}

const PALETTES: Record<CourtyardTimeOfDay, VPalette> = {
  day: {
    time: 'day',
    grassTop: '#78b84e',
    grassMid: '#64a23e',
    grassBot: '#518c32',
    cobbleLight: '#ece2cd',
    cobbleMid: '#d5c6ab',
    cobbleDark: '#b29f82',
    woodLight: '#cf9e68',
    woodMid: '#a97744',
    woodDark: '#694422',
    woodEdge: '#e8c698',
    roofRed: '#c8533f',
    roofRedDark: '#8f3224',
    roofBlue: '#4b6894',
    roofBlueDark: '#2e4466',
    wallCream: '#f7edd9',
    wallShadow: '#dbcab0',
    windowGlow: '#fff4c4',
    shadow: 'rgba(34, 48, 16, 0.25)',
    waterMid: '#63b8d9',
    waterDeep: '#3582a8',
    lanternGlow: 'rgba(255, 224, 134, 0.34)',
    lanternR: 38,
    ambientTint: null,
  },
  dusk: {
    time: 'dusk',
    grassTop: '#6e883e',
    grassMid: '#597232',
    grassBot: '#435827',
    cobbleLight: '#e0cdb4',
    cobbleMid: '#bfa689',
    cobbleDark: '#967c60',
    woodLight: '#ba8854',
    woodMid: '#8f6034',
    woodDark: '#543318',
    woodEdge: '#d8ae80',
    roofRed: '#b44534',
    roofRedDark: '#7a291d',
    roofBlue: '#44557a',
    roofBlueDark: '#283450',
    wallCream: '#ecd9be',
    wallShadow: '#c7b093',
    windowGlow: '#ffcf6b',
    shadow: 'rgba(34, 24, 10, 0.3)',
    waterMid: '#5a87a6',
    waterDeep: '#315370',
    lanternGlow: 'rgba(255, 192, 92, 0.62)',
    lanternR: 62,
    ambientTint: 'rgba(218, 102, 46, 0.12)',
  },
  night: {
    time: 'night',
    grassTop: '#264428',
    grassMid: '#1d3620',
    grassBot: '#142618',
    cobbleLight: '#7c827b',
    cobbleMid: '#5e645e',
    cobbleDark: '#414742',
    woodLight: '#7d5b3a',
    woodMid: '#5e4228',
    woodDark: '#382515',
    woodEdge: '#9e7750',
    roofRed: '#763228',
    roofRedDark: '#4c1d17',
    roofBlue: '#2c3d5e',
    roofBlueDark: '#1b263d',
    wallCream: '#b8b2a6',
    wallShadow: '#87837a',
    windowGlow: '#ffd872',
    shadow: 'rgba(0, 0, 0, 0.42)',
    waterMid: '#2a5473',
    waterDeep: '#16344d',
    lanternGlow: 'rgba(255, 206, 104, 0.74)',
    lanternR: 76,
    ambientTint: 'rgba(14, 24, 52, 0.2)',
  },
};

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

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, p: VPalette, tint?: [string, string]): void {
  const s = scale;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 8 * s, y + 18 * s, 46 * s, 18 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // 树干
  ctx.fillStyle = p.woodDark;
  rrect(ctx, x - 9 * s, y - 24 * s, 18 * s, 42 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = p.woodMid;
  rrect(ctx, x - 7 * s, y - 24 * s, 9 * s, 40 * s, 4 * s);
  ctx.fill();
  // 多层树冠
  const darkCol = tint ? tint[0] : p.time === 'night' ? '#19351e' : p.time === 'dusk' ? '#3d6328' : '#3d7a2b';
  const lightCol = tint ? tint[1] : p.time === 'night' ? '#2c5430' : p.time === 'dusk' ? '#638b34' : '#6cb543';
  ctx.fillStyle = darkCol;
  ctx.beginPath();
  ctx.arc(x, y - 42 * s, 38 * s, 0, Math.PI * 2);
  ctx.arc(x - 26 * s, y - 30 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 26 * s, y - 28 * s, 27 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lightCol;
  ctx.beginPath();
  ctx.arc(x - 6 * s, y - 50 * s, 28 * s, 0, Math.PI * 2);
  ctx.arc(x + 18 * s, y - 38 * s, 20 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, p: VPalette, color = '#ffd573', glowCol?: string): void {
  const g = ctx.createRadialGradient(x, y, 2, x, y, p.lanternR);
  g.addColorStop(0, glowCol ?? p.lanternGlow);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, p.lanternR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3d2412';
  ctx.fillRect(x - 8, y - 12, 16, 3.5);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#5c3318';
  ctx.lineWidth = 1.6;
  rrect(ctx, x - 7, y - 9, 14, 17, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff9de';
  ctx.beginPath();
  ctx.arc(x, y - 1, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawCobbleRoad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: VPalette,
  rand: () => number,
): void {
  // 道路砂土软底
  ctx.fillStyle = p.cobbleDark;
  rrect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.fillStyle = p.cobbleMid;
  rrect(ctx, x + 5, y + 5, w - 10, h - 10, 11);
  ctx.fill();
  // 手绘铺石块
  const stepX = 34;
  const stepY = 24;
  for (let ry = y + 10; ry < y + h - 14; ry += stepY) {
    const rowOff = Math.floor((ry - y) / stepY) % 2 === 0 ? 0 : 14;
    for (let rx = x + 10 + rowOff; rx < x + w - 28; rx += stepX) {
      const sw = 24 + (rand() - 0.5) * 6;
      const sh = 14 + (rand() - 0.5) * 4;
      ctx.fillStyle = rand() < 0.55 ? p.cobbleLight : p.cobbleMid;
      rrect(ctx, rx, ry, sw, sh, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 44, 24, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawCottage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: VPalette,
  roofKind: 'red' | 'blue' = 'red',
  signText?: string,
): void {
  // 地面阴影
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5 + 8, y + h + 8, w * 0.58, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // 墙体（暖米白 + 木梁结构）
  ctx.fillStyle = p.wallCream;
  rrect(ctx, x + 8, y + h * 0.36, w - 16, h * 0.64, 6);
  ctx.fill();
  ctx.fillStyle = p.wallShadow;
  ctx.fillRect(x + w * 0.68, y + h * 0.36, w * 0.32 - 8, h * 0.64);
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 10, y + h * 0.38, w - 20, h * 0.6);

  // 拱形木门
  const doorW = Math.min(34, w * 0.24);
  const doorH = h * 0.38;
  const doorX = x + w * 0.5 - doorW * 0.5;
  const doorY = y + h - doorH - 2;
  ctx.fillStyle = p.woodMid;
  rrect(ctx, doorX, doorY, doorW, doorH, 8);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#f2c85b';
  ctx.beginPath();
  ctx.arc(doorX + doorW - 7, doorY + doorH * 0.54, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // 石砌墙基
  ctx.fillStyle = p.cobbleDark;
  ctx.fillRect(x + 8, y + h - 12, w - 16, 10);
  ctx.strokeStyle = 'rgba(40, 28, 14, 0.32)';
  ctx.lineWidth = 1;
  for (let sx2 = x + 30; sx2 < x + w - 14; sx2 += 44) {
    ctx.beginPath();
    ctx.moveTo(sx2, y + h - 12);
    ctx.lineTo(sx2, y + h - 2);
    ctx.stroke();
  }

  // 暖光小窗（夜晚更亮）
  for (const wx of [x + 22, x + w - 48]) {
    const wy = y + h * 0.54;
    if (p.time !== 'day') {
      const wg = ctx.createRadialGradient(wx + 13, wy + 12, 2, wx + 13, wy + 12, 34);
      wg.addColorStop(0, 'rgba(255, 214, 110, 0.55)');
      wg.addColorStop(1, 'rgba(255, 214, 110, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx + 13, wy + 12, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.windowGlow;
    rrect(ctx, wx, wy, 26, 22, 4);
    ctx.fill();
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + 13, wy);
    ctx.lineTo(wx + 13, wy + 22);
    ctx.moveTo(wx, wy + 11);
    ctx.lineTo(wx + 26, wy + 11);
    ctx.stroke();
    // 窗台花箱
    ctx.fillStyle = p.woodMid;
    rrect(ctx, wx - 3, wy + 24, 32, 7, 2.5);
    ctx.fill();
    ctx.fillStyle = '#e8687e';
    for (let fi = 0; fi < 4; fi += 1) {
      ctx.beginPath();
      ctx.arc(wx + 2 + fi * 8, wy + 23, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 烟囱
  ctx.fillStyle = p.roofRedDark;
  rrect(ctx, x + w - 42, y - 4, 20, 32, 3);
  ctx.fill();

  // 倾斜瓦片屋顶
  const rTop = roofKind === 'red' ? p.roofRed : p.roofBlue;
  const rBot = roofKind === 'red' ? p.roofRedDark : p.roofBlueDark;
  const rg = ctx.createLinearGradient(0, y, 0, y + h * 0.48);
  rg.addColorStop(0, rTop);
  rg.addColorStop(1, rBot);
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + h * 0.44);
  ctx.lineTo(x + w * 0.14, y);
  ctx.lineTo(x + w * 0.86, y);
  ctx.lineTo(x + w + 10, y + h * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 屋瓦层叠纹理
  ctx.strokeStyle = 'rgba(40, 18, 12, 0.18)';
  ctx.lineWidth = 1.5;
  for (let row = 1; row <= 3; row += 1) {
    const ry = y + (h * 0.44 * row) / 4;
    const span = (w * 0.86 * (0.14 + 0.72 * (row / 3))) * 0.5 + w * 0.08;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5 - span, ry);
    ctx.quadraticCurveTo(x + w * 0.5, ry + 5, x + w * 0.5 + span, ry);
    ctx.stroke();
  }
  // 屋檐高光线
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.16, y + 6);
  ctx.lineTo(x + w * 0.84, y + 6);
  ctx.stroke();
  // 烟囱轻烟
  for (const [sx3, sy3, sr] of [[x + w - 34, y - 14, 7], [x + w - 30, y - 28, 9], [x + w - 22, y - 44, 11]] as const) {
    ctx.fillStyle = p.time === 'night' ? 'rgba(210, 220, 240, 0.14)' : 'rgba(255, 252, 244, 0.3)';
    ctx.beginPath();
    ctx.arc(sx3, sy3, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  if (signText) {
    ctx.fillStyle = '#4e2e14';
    rrect(ctx, x + w * 0.5 - 46, y + h * 0.34, 92, 22, 5);
    ctx.fill();
    ctx.strokeStyle = '#e5be7a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff5dc';
    ctx.font = '800 12px "Microsoft YaHei UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(signText, x + w * 0.5, y + h * 0.34 + 11.5);
  }
}

function drawFountain(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  p: VPalette,
  shrineState?: VillageShrineVisualState,
): void {
  const seals = shrineState?.seals ?? { gojo: false, chef: false, catpig: false };
  const litCount = Number(seals.gojo) + Number(seals.chef) + Number(seals.catpig);
  const fullGlow = litCount >= 3 || Boolean(shrineState?.ascended);

  // 外围石刻地纹星环（强化广场中枢地标层次）
  ctx.save();
  ctx.strokeStyle = fullGlow ? 'rgba(255, 224, 122, 0.46)' : 'rgba(138, 122, 96, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 108, 56, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 6, cy + 16, 98, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  // 外圈石台
  ctx.fillStyle = p.cobbleDark;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 88, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.cobbleLight;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 86, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  // 清澈泉水
  const wg = ctx.createRadialGradient(cx - 10, cy - 8, 8, cx, cy, 74);
  wg.addColorStop(0, p.waterMid);
  wg.addColorStop(1, p.waterDeep);
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, 72, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // 中央神座石柱与水盘
  ctx.fillStyle = p.cobbleDark;
  rrect(ctx, cx - 15, cy - 36, 30, 38, 5);
  ctx.fill();
  ctx.fillStyle = p.cobbleLight;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 30, 36, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.waterMid;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 31, 26, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 初代猪神石像背后神环（随共鸣进度从石灰逐渐点亮为圣金！）
  if (litCount > 0) {
    const aura = ctx.createRadialGradient(cx, cy - 58, 6, cx, cy - 58, fullGlow ? 54 : 38);
    aura.addColorStop(0, fullGlow ? 'rgba(255, 232, 134, 0.62)' : 'rgba(255, 224, 150, 0.34)');
    aura.addColorStop(1, 'rgba(255, 210, 96, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy - 58, fullGlow ? 54 : 38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.strokeStyle = fullGlow ? '#ffd866' : litCount > 0 ? '#e3c78a' : p.cobbleDark;
  ctx.lineWidth = fullGlow ? 3.2 : 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy - 58, 22, 0, Math.PI * 2);
  ctx.stroke();
  // 神环四方菱芒
  for (const ang of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
    const rx = cx + Math.cos(ang) * 22;
    const ry = cy - 58 + Math.sin(ang) * 22;
    ctx.fillStyle = fullGlow ? '#fff2b0' : litCount > 0 ? '#f0d89e' : p.cobbleLight;
    ctx.beginPath();
    ctx.arc(rx, ry, fullGlow ? 3.2 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 初代猪神坐姿石雕（小巧辨识度高：圆身 + 双耳 + 鼻吻 + 迷你冠）
  const statueBody = fullGlow ? '#fff0c2' : '#e8dec8';
  const statueShade = fullGlow ? '#e2b758' : '#b7a88e';
  ctx.fillStyle = statueShade;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 49, 15.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = statueBody;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 52, 14, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // 猪耳
  ctx.fillStyle = statueBody;
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy - 62, 4.5, 6, -0.35, 0, Math.PI * 2);
  ctx.ellipse(cx + 10, cy - 62, 4.5, 6, 0.35, 0, Math.PI * 2);
  ctx.fill();
  // 猪鼻
  ctx.fillStyle = statueShade;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 49, 6.2, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a4a36';
  ctx.beginPath();
  ctx.arc(cx - 2.1, cy - 49, 1.1, 0, Math.PI * 2);
  ctx.arc(cx + 2.1, cy - 49, 1.1, 0, Math.PI * 2);
  ctx.arc(cx - 5.2, cy - 54.5, 1.35, 0, Math.PI * 2);
  ctx.arc(cx + 5.2, cy - 54.5, 1.35, 0, Math.PI * 2);
  ctx.fill();
  // 头顶迷你小皇冠
  ctx.fillStyle = fullGlow ? '#ffd24c' : litCount > 0 ? '#d8b45c' : '#9c8d74';
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 63);
  ctx.lineTo(cx - 7, cy - 71);
  ctx.lineTo(cx - 2.5, cy - 67);
  ctx.lineTo(cx, cy - 73);
  ctx.lineTo(cx + 2.5, cy - 67);
  ctx.lineTo(cx + 7, cy - 71);
  ctx.lineTo(cx + 6, cy - 63);
  ctx.closePath();
  ctx.fill();

  // 喷泉前缘三枚猪神之印宝石槽（左：空之苍蓝 / 中：火之烈焰 / 右：星之紫晶）
  const gems: readonly [number, number, boolean, string, string][] = [
    [cx - 34, cy + 36, seals.gojo, '#59a6ff', 'rgba(89, 166, 255, 0.55)'],
    [cx, cy + 40, seals.chef, '#ff7a3d', 'rgba(255, 122, 61, 0.58)'],
    [cx + 34, cy + 36, seals.catpig, '#c084ff', 'rgba(192, 132, 255, 0.55)'],
  ];
  for (const [gx, gy, lit, col, glow] of gems) {
    if (lit) {
      const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, 15);
      gg.addColorStop(0, glow);
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(gx, gy, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4a3d2e';
    ctx.beginPath();
    ctx.arc(gx, gy, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lit ? col : '#746a5d';
    ctx.beginPath();
    ctx.arc(gx, gy, 4.3, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx - 1.3, gy - 1.3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawNoticeBoardProp(ctx: CanvasRenderingContext2D, x: number, y: number, p: VPalette): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 36, 46, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.woodDark;
  ctx.fillRect(x - 32, y - 10, 9, 46);
  ctx.fillRect(x + 23, y - 10, 9, 46);
  rrect(ctx, x - 48, y - 34, 96, 10, 4);
  ctx.fill();
  ctx.fillStyle = p.woodMid;
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 2.2;
  rrect(ctx, x - 44, y - 26, 88, 50, 6);
  ctx.fill();
  ctx.stroke();
  for (const [nx, ny, c, pin] of [
    [x - 34, y - 16, '#eaf6ff', '#3e8ef0'],
    [x - 10, y - 18, '#fff3d6', '#e86938'],
    [x + 15, y - 14, '#f4e8ff', '#a259e8'],
  ] as const) {
    ctx.fillStyle = c;
    ctx.fillRect(nx, ny, 20, 24);
    ctx.fillStyle = pin;
    ctx.beginPath();
    ctx.arc(nx + 10, ny + 3.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrassAndFlowers(
  ctx: CanvasRenderingContext2D,
  p: VPalette,
  rand: () => number,
  skip: (x: number, y: number) => boolean,
  count = 72,
): void {
  for (let i = 0; i < count; i += 1) {
    const gx = 48 + rand() * (SCENE_W - 96);
    const gy = 56 + rand() * (SCENE_H - 112);
    if (skip(gx, gy)) continue;
    ctx.strokeStyle = p.time === 'night' ? '#19351e' : '#3e7426';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx - 4, gy);
    ctx.lineTo(gx - 7, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 1, gy - 11);
    ctx.moveTo(gx + 4, gy);
    ctx.lineTo(gx + 7, gy - 7);
    ctx.stroke();
    if (rand() < 0.35) {
      ctx.fillStyle = rand() < 0.45 ? '#ffe06b' : '#fffaf0';
      ctx.beginPath();
      ctx.arc(gx + (rand() - 0.5) * 14, gy - 8, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPicnicSet(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: VPalette): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 26, 68, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [sx, sy] of [[cx - 64, cy + 8], [cx + 64, cy + 8], [cx, cy + 40]] as const) {
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(sx - 9, sy, 18, 9);
    ctx.fillStyle = p.woodLight;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = p.woodDark;
  ctx.fillRect(cx - 24, cy + 4, 10, 22);
  ctx.fillRect(cx + 14, cy + 4, 10, 22);
  ctx.fillStyle = p.woodMid;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 52, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.woodEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // 茶壶与点心
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.ellipse(cx + 16, cy - 2, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e89d4c';
  ctx.beginPath();
  ctx.arc(cx + 13, cy - 4, 4, 0, Math.PI * 2);
  ctx.arc(cx + 20, cy - 1, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d6664a';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 5, 9.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSignpost(ctx: CanvasRenderingContext2D, x: number, y: number, p: VPalette): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 26, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.woodDark;
  rrect(ctx, x - 5, y - 24, 10, 50, 3);
  ctx.fill();
  // 三向木牌
  ctx.fillStyle = p.woodLight;
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 1.6;
  rrect(ctx, x - 26, y - 22, 34, 11, 3);
  ctx.fill();
  ctx.stroke();
  rrect(ctx, x - 6, y - 9, 34, 11, 3);
  ctx.fill();
  ctx.stroke();
}

function drawBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  p: VPalette,
  flower?: string,
): void {
  const dark = p.time === 'night' ? '#1b3522' : p.time === 'dusk' ? '#395c2a' : '#37742c';
  const light = p.time === 'night' ? '#2a4d31' : p.time === 'dusk' ? '#5d8635' : '#69b244';
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 4 * s, y + 10 * s, 30 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(x - 16 * s, y - 4 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 16 * s, y - 3 * s, 17 * s, 0, Math.PI * 2);
  ctx.arc(x, y - 14 * s, 22 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x - 5 * s, y - 18 * s, 15 * s, 0, Math.PI * 2);
  ctx.arc(x + 11 * s, y - 10 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  if (flower) {
    ctx.fillStyle = flower;
    for (const [fx, fy] of [[-14, -12], [4, -22], [14, -6], [-4, -2]] as const) {
      ctx.beginPath();
      ctx.arc(x + fx * s, y + fy * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFlowerPatch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  p: VPalette,
  rand: () => number,
  colors: readonly string[] = ['#fff4d6', '#ffe6a0', '#ffd3dd'],
): void {
  const n = Math.max(5, Math.round((rx * ry) / 150));
  for (let i = 0; i < n; i += 1) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    const x = cx + Math.cos(a) * r * rx;
    const y = cy + Math.sin(a) * r * ry;
    ctx.strokeStyle = p.time === 'night' ? '#1c3a22' : '#3d7a2b';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + 5);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.beginPath();
    ctx.arc(x, y - 2, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 226, 0.7)';
    ctx.beginPath();
    ctx.arc(x, y - 2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFence(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  p: VPalette,
): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.lineCap = 'round';
  ctx.strokeStyle = p.shadow;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(len, 12);
  ctx.stroke();
  ctx.strokeStyle = p.woodMid;
  ctx.lineWidth = 4.5;
  for (const off of [-9, 3]) {
    ctx.beginPath();
    ctx.moveTo(8, off);
    ctx.lineTo(len - 8, off);
    ctx.stroke();
  }
  for (let x = 12; x <= len - 10; x += 46) {
    ctx.fillStyle = p.woodDark;
    rrect(ctx, x - 4, -17, 8, 33, 3);
    ctx.fill();
    ctx.fillStyle = p.woodEdge;
    ctx.beginPath();
    ctx.ellipse(x, -17, 4.6, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawKoiPond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  p: VPalette,
  glow = false,
): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 10, rx + 12, ry + 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.time === 'night' ? '#3a4756' : '#c9bda4';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 10, ry + 9, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2 + 0.2;
    ctx.fillStyle = i % 2 ? p.cobbleLight : p.cobbleMid;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(a) * (rx + 8),
      cy + Math.sin(a) * (ry + 7),
      12,
      8,
      a * 0.3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const wg = ctx.createRadialGradient(cx - rx * 0.25, cy - ry * 0.3, 6, cx, cy, rx * 1.12);
  wg.addColorStop(0, glow ? '#a9efff' : p.time === 'night' ? '#3f6f96' : '#96dcf0');
  wg.addColorStop(1, glow ? '#3c5bc4' : p.waterDeep);
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.6;
  for (const [k, ox, oy] of [[0.62, -0.22, -0.08], [0.42, 0.3, 0.18], [0.24, -0.02, 0.34]] as const) {
    ctx.beginPath();
    ctx.ellipse(cx + rx * ox, cy + ry * oy, rx * k, ry * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [lx, ly, ls] of [[-0.46, 0.16, 1], [0.36, -0.24, 0.85], [0.14, 0.3, 0.75]] as const) {
    ctx.fillStyle = glow ? '#7fe0c6' : p.time === 'night' ? '#2f6b4e' : '#5fae63';
    ctx.beginPath();
    ctx.ellipse(cx + rx * lx, cy + ry * ly, 15 * ls, 8 * ls, 0, 0.4, Math.PI * 2);
    ctx.fill();
    if (glow) {
      ctx.fillStyle = '#ffe9ff';
      ctx.beginPath();
      ctx.arc(cx + rx * lx, cy + ry * ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const [fx, fy, col, dir] of [[-0.16, -0.08, '#ff8a4c', 1], [0.26, 0.14, '#fff6e8', -1]] as const) {
    const kx = cx + rx * fx;
    const ky = cy + ry * fy;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 12, 5.5, 0.25 * dir, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(kx - 11 * dir, ky);
    ctx.lineTo(kx - 19 * dir, ky - 5);
    ctx.lineTo(kx - 19 * dir, ky + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40, 30, 20, 0.7)';
    ctx.beginPath();
    ctx.arc(kx + 7 * dir, ky - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrystalCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  p: VPalette,
  color = '#c48fff',
): void {
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(x + 4 * s, y + 10 * s, 30 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(x, y - 10 * s, 2, x, y - 10 * s, 54 * s);
  glow.addColorStop(0, 'rgba(210, 150, 255, 0.46)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - 10 * s, 54 * s, 0, Math.PI * 2);
  ctx.fill();
  for (const [ox, oy, w, h, tilt] of [
    [-16, 2, 16, 34, -0.28],
    [0, -4, 20, 46, 0],
    [16, 4, 14, 28, 0.3],
  ] as const) {
    ctx.save();
    ctx.translate(x + ox * s, y + oy * s);
    ctx.rotate(tilt);
    const g2 = ctx.createLinearGradient(0, -h * s, 0, 0);
    g2.addColorStop(0, '#f6e9ff');
    g2.addColorStop(0.45, color);
    g2.addColorStop(1, '#5b3ca8');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(0, -h * s);
    ctx.lineTo(w * 0.55 * s, -h * 0.35 * s);
    ctx.lineTo(w * 0.4 * s, 4 * s);
    ctx.lineTo(-w * 0.4 * s, 4 * s);
    ctx.lineTo(-w * 0.55 * s, -h * 0.35 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}

function drawAmbientFinish(ctx: CanvasRenderingContext2D, p: VPalette): void {
  const light = ctx.createLinearGradient(0, 0, SCENE_W * 0.8, SCENE_H);
  light.addColorStop(0, p.time === 'night' ? 'rgba(120, 150, 220, 0.09)' : 'rgba(255, 244, 200, 0.12)');
  light.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  light.addColorStop(1, 'rgba(12, 24, 12, 0.16)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  const vig = ctx.createRadialGradient(
    SCENE_W / 2,
    SCENE_H / 2,
    SCENE_H * 0.36,
    SCENE_W / 2,
    SCENE_H / 2,
    SCENE_H * 0.95,
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(
    1,
    p.time === 'night'
      ? 'rgba(4, 8, 20, 0.55)'
      : p.time === 'dusk'
        ? 'rgba(46, 20, 12, 0.38)'
        : 'rgba(26, 42, 16, 0.3)',
  );
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
}

/* ==================== 场景 1：群友村广场（RPG 村庄中心枢纽） ==================== */

function renderVillageSquare(
  ctx: CanvasRenderingContext2D,
  p: VPalette,
  shrineState?: VillageShrineVisualState,
): void {
  const rand = mulberry32(20270201);
  // 1. 村落草地底色
  const g = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  g.addColorStop(0, p.grassTop);
  g.addColorStop(0.55, p.grassMid);
  g.addColorStop(1, p.grassBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 2. 十字青石村道（贯通东西南北四方场景！）+ 中央圆形石砖广场
  drawCobbleRoad(ctx, 594, 0, 152, SCENE_H, p, rand);
  drawCobbleRoad(ctx, 0, 326, SCENE_W, 112, p, rand);

  // 中央圆形大广场
  ctx.fillStyle = p.cobbleDark;
  ctx.beginPath();
  ctx.ellipse(670, 382, 226, 134, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.cobbleMid;
  ctx.beginPath();
  ctx.ellipse(670, 382, 214, 124, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.cobbleLight;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.ellipse(670, 382, 184, 104, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. 左下稻草木桩练武沙圈
  const dirtG = ctx.createRadialGradient(234, 574, 18, 234, 574, 134);
  dirtG.addColorStop(0, p.time === 'night' ? '#584630' : '#d8b47c');
  dirtG.addColorStop(0.72, p.time === 'night' ? '#403222' : '#bc955a');
  dirtG.addColorStop(1, 'rgba(180, 140, 88, 0)');
  ctx.fillStyle = dirtG;
  ctx.beginPath();
  ctx.ellipse(234, 574, 134, 74, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // 4. 村庄两侧温馨红瓦/蓝瓦木屋
  drawCottage(ctx, 108, 66, 210, 146, p, 'blue', '村长小屋');
  drawCottage(ctx, 1018, 66, 214, 146, p, 'red', '杂货铺');

  // 6. 告示牌、广场路标、初代猪神像喷泉、村口茶座
  drawNoticeBoardProp(ctx, 472, 184, p);
  drawSignpost(ctx, 560, 292, p);
  drawFountain(ctx, 670, 374, p, shrineState);
  drawPicnicSet(ctx, 968, 564, p);

  // 6b. 花圃、灌木、矮木篱笆（纯装饰，不可交互）
  drawFlowerPatch(ctx, 430, 654, 62, 22, p, rand);
  drawFlowerPatch(ctx, 924, 660, 62, 22, p, rand);
  drawBush(ctx, 336, 206, 0.9, p, '#ffb4c8');
  drawBush(ctx, 986, 210, 0.9, p, '#ffe06b');
  drawBush(ctx, 520, 712, 0.78, p);
  drawBush(ctx, 822, 712, 0.78, p);
  drawFence(ctx, 76, 728, 486, 728, p);
  drawFence(ctx, 854, 728, 1264, 728, p);

  // 7. 广场街灯（四角暖灯笼）
  drawLantern(ctx, 558, 114, p);
  drawLantern(ctx, 782, 114, p);
  drawLantern(ctx, 558, 636, p);
  drawLantern(ctx, 782, 636, p);

  // 8. 四周村落大树与小花草
  drawGrassAndFlowers(
    ctx,
    p,
    rand,
    (x, y) =>
      Math.abs(x - 670) < 120 ||
      Math.abs(y - 380) < 90 ||
      Math.hypot(x - 670, y - 382) < 236 ||
      Math.hypot(x - 234, y - 574) < 140,
    68,
  );
  drawTree(ctx, 66, 250, 0.95, p);
  drawTree(ctx, 1272, 246, 0.95, p);
  drawTree(ctx, 74, 676, 1.05, p);
  drawTree(ctx, 1246, 650, 1.05, p);
  drawTree(ctx, 376, 126, 0.78, p);
}

/* ==================== 场景 2：苍蓝竹林神社（五条猪专属 RPG 场景） ==================== */

function renderBambooShrine(ctx: CanvasRenderingContext2D, p: VPalette): void {
  const rand = mulberry32(20270202);
  // 1. 深翠竹林苔藓草地
  const g = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  g.addColorStop(0, p.time === 'night' ? '#1c382c' : '#5f9e52');
  g.addColorStop(1, p.time === 'night' ? '#122620' : '#427c3d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 2. 枯山水白沙禅意庭院（手绘同心沙波纹！）
  const kx = 540;
  const ky = 412;
  ctx.fillStyle = p.time === 'night' ? '#3d4850' : '#ddd4be';
  rrect(ctx, kx - 330, ky - 180, 660, 360, 28);
  ctx.fill();
  ctx.strokeStyle = p.woodMid;
  ctx.lineWidth = 8;
  ctx.stroke();

  // 枯山水细沙波纹线
  ctx.strokeStyle = p.time === 'night' ? 'rgba(130, 178, 210, 0.16)' : 'rgba(148, 134, 108, 0.34)';
  ctx.lineWidth = 2;
  for (let row = ky - 154; row <= ky + 154; row += 16) {
    ctx.beginPath();
    ctx.moveTo(kx - 310, row);
    ctx.lineTo(kx + 310, row);
    ctx.stroke();
  }
  // 无下限苍蓝/绯红微光结界圆印（居中庭院，五条猪主场！）
  ctx.save();
  ctx.translate(540, 412);
  ctx.scale(1, 0.58);
  const aura = ctx.createRadialGradient(0, 0, 24, 0, 0, 210);
  aura.addColorStop(0, 'rgba(90, 182, 255, 0.22)');
  aura.addColorStop(1, 'rgba(90, 182, 255, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(84, 172, 255, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 148, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([10, 12]);
  ctx.strokeStyle = 'rgba(240, 90, 118, 0.38)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2b. 枯山水石组与同心沙纹
  for (const [zx, zy, zs] of [[286, 286, 1], [790, 296, 0.9], [300, 536, 0.85], [796, 520, 1]] as const) {
    ctx.strokeStyle = p.time === 'night' ? 'rgba(130, 178, 210, 0.2)' : 'rgba(148, 134, 108, 0.4)';
    ctx.lineWidth = 1.8;
    for (let k = 1; k <= 3; k += 1) {
      ctx.beginPath();
      ctx.ellipse(zx, zy + 3, 22 * k * zs, 9 * k * zs, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = p.time === 'night' ? '#5a6470' : '#9b9384';
    ctx.beginPath();
    ctx.ellipse(zx, zy, 12 * zs, 8 * zs, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.time === 'night' ? '#737f8c' : '#b6ad9c';
    ctx.beginPath();
    ctx.ellipse(zx - 3 * zs, zy - 3 * zs, 6 * zs, 3.4 * zs, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 通往东侧村庄广场的青石参道 + 朱红鸟居
  drawCobbleRoad(ctx, 880, 344, 460, 112, p, rand);
  // 朱红鸟居（矗立参道入口）
  const tx = 1090;
  const ty = 400;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(tx + 8, ty + 38, 32, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b9342c';
  rrect(ctx, tx - 14, ty - 118, 16, 176, 4);
  ctx.fill();
  rrect(ctx, tx + 8, ty - 84, 14, 122, 4);
  ctx.fill();
  ctx.fillStyle = '#251a18';
  rrect(ctx, tx - 26, ty - 128, 56, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#d9453b';
  rrect(ctx, tx - 22, ty - 114, 48, 10, 3);
  ctx.fill();

  // 4. 北侧神社大殿缘侧走廊（障子门 + 瓦檐 + 喜久福茶席）
  const sx = 330;
  const sy = 56;
  ctx.fillStyle = p.shadow;
  ctx.fillRect(sx - 12, sy + 140, 444, 24);
  // 木缘侧地板
  ctx.fillStyle = p.woodMid;
  rrect(ctx, sx, sy + 96, 420, 50, 6);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // 障子推拉门
  ctx.fillStyle = p.wallCream;
  rrect(ctx, sx + 22, sy + 44, 376, 56, 4);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2;
  for (let gx = sx + 54; gx < sx + 390; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, sy + 44);
    ctx.lineTo(gx, sy + 100);
    ctx.stroke();
  }
  // 神社深蓝灰飞檐屋顶
  ctx.fillStyle = p.roofBlueDark;
  ctx.beginPath();
  ctx.moveTo(sx - 28, sy + 52);
  ctx.quadraticCurveTo(sx + 210, sy - 16, sx + 448, sy + 52);
  ctx.lineTo(sx + 422, sy + 64);
  ctx.lineTo(sx - 2, sy + 64);
  ctx.closePath();
  ctx.fill();
  // 扁额「无下限神社」
  ctx.fillStyle = '#1b2438';
  rrect(ctx, sx + 158, sy + 36, 104, 24, 5);
  ctx.fill();
  ctx.strokeStyle = '#7ec8ff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#e8f6ff';
  ctx.font = '800 12px "Microsoft YaHei UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('无下限神社', sx + 210, sy + 48.5);

  // 注连绳 + 白纸垂（神社檐下装饰）
  ctx.strokeStyle = p.time === 'night' ? '#8c7a52' : '#d8b460';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx + 30, sy + 86);
  ctx.quadraticCurveTo(sx + 210, sy + 108, sx + 390, sy + 86);
  ctx.stroke();
  for (let i = 1; i <= 4; i += 1) {
    const t = i / 5;
    const bx = sx + 30 + t * 360;
    const by = sy + 86 + Math.sin(t * Math.PI) * 17;
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.moveTo(bx - 4, by + 3);
    ctx.lineTo(bx + 4, by + 3);
    ctx.lineTo(bx + 1, by + 12);
    ctx.lineTo(bx + 6, by + 12);
    ctx.lineTo(bx + 2, by + 24);
    ctx.lineTo(bx - 4, by + 24);
    ctx.lineTo(bx - 1, by + 13);
    ctx.lineTo(bx - 6, by + 13);
    ctx.closePath();
    ctx.fill();
  }

  // 右上红布茶席 + 喜久福大福甜点盒
  const mx = 896;
  const my = 274;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(mx + 4, my + 24, 62, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b43a34';
  rrect(ctx, mx - 54, my - 12, 108, 36, 8);
  ctx.fill();
  ctx.strokeStyle = '#5a1e1a';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 大福白盘 + 抹茶碗
  ctx.fillStyle = '#f8fbff';
  ctx.beginPath();
  ctx.ellipse(mx - 14, my + 4, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx - 20, my + 2, 5.2, 0, Math.PI * 2);
  ctx.arc(mx - 9, my + 3, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#598f46';
  ctx.beginPath();
  ctx.arc(mx + 22, my + 4, 8, 0, Math.PI * 2);
  ctx.fill();

  // 4b. 东南锦鲤池
  drawKoiPond(ctx, 1064, 600, 112, 46, p);

  // 5. 苍蓝石灯笼（左右各一盏）
  for (const [lx, ly] of [[246, 260], [834, 540], [246, 560], [934, 292]] as const) {
    ctx.fillStyle = p.cobbleDark;
    rrect(ctx, lx - 8, ly + 8, 16, 24, 3);
    ctx.fill();
    ctx.fillStyle = p.cobbleLight;
    rrect(ctx, lx - 14, ly - 10, 28, 20, 4);
    ctx.fill();
    drawLantern(ctx, lx, ly, p, '#c4eeff', 'rgba(110, 204, 255, 0.72)');
  }

  // 6. 四周密植翠绿竹林（竹竿 + 竹节 + 竹叶）
  const bambooSpots: [number, number][] = [
    [54, 120], [92, 164], [48, 246], [84, 330], [56, 440], [94, 520], [64, 640], [134, 680],
    [164, 118], [218, 96], [1192, 130], [1254, 174], [1226, 246], [1246, 560], [1180, 650], [1274, 672],
    [1210, 92], [640, 76], [334, 722], [462, 722], [610, 722], [780, 722], [980, 720],
    [1300, 318], [1302, 588], [26, 700], [1268, 210],
  ];
  for (const [bx, by] of bambooSpots) {
    const col = p.time === 'night' ? '#2c6844' : '#4fa856';
    const hi = p.time === 'night' ? '#448a5c' : '#80cf6c';
    ctx.fillStyle = col;
    rrect(ctx, bx - 5, by - 96, 10, 110, 4);
    ctx.fill();
    ctx.strokeStyle = hi;
    ctx.lineWidth = 2;
    for (let ny = by - 76; ny <= by - 12; ny += 24) {
      ctx.beginPath();
      ctx.moveTo(bx - 6, ny);
      ctx.lineTo(bx + 6, ny);
      ctx.stroke();
    }
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.ellipse(bx - 14, by - 74, 15, 5, -0.45, 0, Math.PI * 2);
    ctx.ellipse(bx + 15, by - 58, 16, 5, 0.4, 0, Math.PI * 2);
      ctx.ellipse(bx - 10, by - 40, 13, 4.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. 参道花草、灌木与底边竹篱（纯装饰）
  drawFlowerPatch(ctx, 160, 640, 52, 20, p, rand);
  drawFlowerPatch(ctx, 686, 674, 58, 22, p, rand);
  drawBush(ctx, 330, 196, 0.8, p, '#ffd36b');
  drawBush(ctx, 760, 198, 0.85, p, '#9fd8ff');
  drawBush(ctx, 940, 700, 0.85, p, '#e6b3ff');
  drawFence(ctx, 56, 730, 520, 730, p);
  drawFence(ctx, 700, 730, 1284, 730, p);
}

/* ==================== 场景 3：烈焰食肆街（厨神猪专属 RPG 场景） ==================== */

function renderCulinaryAlley(ctx: CanvasRenderingContext2D, p: VPalette): void {
  const rand = mulberry32(20270203);
  // 1. 温暖青石街巷底色
  const g = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  g.addColorStop(0, p.time === 'night' ? '#2e2722' : '#8f7b5d');
  g.addColorStop(1, p.time === 'night' ? '#1e1a18' : '#705f46');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 街巷满铺大块石砖路面
  drawCobbleRoad(ctx, 76, 194, SCENE_W - 152, SCENE_H - 210, p, rand);
  // 南侧通往村庄广场出口大道
  drawCobbleRoad(ctx, 594, 590, 152, 170, p, rand);

  // 1b. 店前木栈道 + 灶台/灯笼暖光池
  ctx.fillStyle = p.time === 'night' ? '#4a3420' : '#b98a55';
  rrect(ctx, 76, 180, SCENE_W - 152, 48, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(50, 30, 14, 0.35)';
  ctx.lineWidth = 1.4;
  for (let px = 96; px < SCENE_W - 90; px += 34) {
    ctx.beginPath();
    ctx.moveTo(px, 182);
    ctx.lineTo(px, 226);
    ctx.stroke();
  }
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, 230);
  ctx.lineTo(SCENE_W - 76, 230);
  ctx.stroke();
  for (const [gx, gy, gr] of [[432, 320, 150], [670, 210, 170], [290, 524, 120], [966, 472, 120]] as const) {
    const gl = ctx.createRadialGradient(gx, gy, 6, gx, gy, gr);
    gl.addColorStop(0, 'rgba(255, 184, 96, 0.14)');
    gl.addColorStop(1, 'rgba(255, 184, 96, 0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 北侧主建筑：「厨神酒家」宏伟木造酒肆门面 + 暖帘 + 串灯
  drawCottage(ctx, 412, 34, 516, 176, p, 'red', '厨神酒家');
  // 门前六片喜庆酒家暖帘
  for (let i = 0; i < 6; i += 1) {
    const nx = 548 + i * 42;
    const ny = 148;
    ctx.fillStyle = i % 2 === 0 ? '#c43e2d' : '#a63123';
    rrect(ctx, nx, ny, 34, 30, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 156, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(nx + 17, ny + 15, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 左右两侧配楼/酒桶库房
  drawCottage(ctx, 92, 54, 240, 146, p, 'red', '香料坊');
  drawCottage(ctx, 1004, 54, 244, 146, p, 'blue', '鲜果仓');

  // 3. 标志性红砖炭火大灶台（厨神猪主舞台左侧，热气腾腾！）
  const wx = 432;
  const wy = 312;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(wx + 4, wy + 28, 86, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.time === 'night' ? '#823b28' : '#cc5c3d';
  rrect(ctx, wx - 74, wy - 20, 148, 52, 8);
  ctx.fill();
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 炉膛旺火光
  const fireG = ctx.createRadialGradient(wx - 24, wy + 18, 3, wx - 24, wy + 18, 38);
  fireG.addColorStop(0, '#fff4a8');
  fireG.addColorStop(0.5, '#ff7726');
  fireG.addColorStop(1, 'rgba(255, 90, 20, 0)');
  ctx.fillStyle = fireG;
  ctx.beginPath();
  ctx.arc(wx - 24, wy + 18, 38, 0, Math.PI * 2);
  ctx.fill();
  // 石面台 + 巨型黑铁炒锅 + 烤玉米架
  ctx.fillStyle = p.cobbleLight;
  rrect(ctx, wx - 80, wy - 28, 160, 14, 5);
  ctx.fill();
  ctx.fillStyle = '#252730';
  ctx.beginPath();
  ctx.ellipse(wx - 24, wy - 24, 34, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5ca48';
  ctx.beginPath();
  ctx.ellipse(wx - 30, wy - 25, 11, 5, -0.18, 0, Math.PI * 2);
  ctx.ellipse(wx - 16, wy - 22, 10, 4.5, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.woodLight;
  rrect(ctx, wx + 22, wy - 30, 46, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#e84d3c';
  ctx.beginPath();
  ctx.arc(wx + 36, wy - 24, 5.5, 0, Math.PI * 2);
  ctx.arc(wx + 52, wy - 23, 5, 0, Math.PI * 2);
  ctx.fill();

  // 4. 露天食客雅座 + 香料酒桶堆
  drawPicnicSet(ctx, 966, 472, p);
  drawPicnicSet(ctx, 290, 524, p);

  for (const [bx, by] of [[156, 316], [194, 336], [1166, 310], [1132, 342]] as const) {
    ctx.fillStyle = p.shadow;
    ctx.beginPath();
    ctx.ellipse(bx + 3, by + 22, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.woodMid;
    rrect(ctx, bx - 17, by - 14, 34, 34, 8);
    ctx.fill();
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.woodLight;
    ctx.beginPath();
    ctx.ellipse(bx, by - 12, 16, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 整街高挂温暖大红灯笼串（烟火气拉满！）
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 214);
  ctx.quadraticCurveTo(670, 246, 1220, 214);
  ctx.stroke();
  for (let lx = 210; lx <= 1130; lx += 184) {
    const t = (lx - 120) / 1100;
    const ly = 214 + Math.sin(t * Math.PI) * 18;
    drawLantern(ctx, lx, ly + 10, p, '#ff6a45', 'rgba(255, 148, 72, 0.56)');
  }
  drawLantern(ctx, 560, 646, p, '#ff7d4a', 'rgba(255, 162, 84, 0.55)');
  drawLantern(ctx, 780, 646, p, '#ff7d4a', 'rgba(255, 162, 84, 0.55)');

  // 5b. 灯笼串上的木牌菜单、街角木箱麻袋与暖灯（纯装饰）
  for (const [mx, my] of [[300, 242], [670, 250], [1040, 242]] as const) {
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, my - 10);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.fillStyle = p.woodLight;
    rrect(ctx, mx - 16, my, 32, 20, 4);
    ctx.fill();
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(mx - 10, my + 5, 20, 2.4);
    ctx.fillRect(mx - 7, my + 10, 14, 2.4);
  }
  for (const [cx, dir] of [[104, 1], [1238, -1]] as const) {
    ctx.fillStyle = p.shadow;
    ctx.beginPath();
    ctx.ellipse(cx + 3, 448, 32, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.woodMid;
    rrect(ctx, cx - 24, 416, 48, 32, 6);
    ctx.fill();
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.woodLight;
    rrect(ctx, cx - 20, 413, 40, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#e2d2a8';
    ctx.beginPath();
    ctx.ellipse(cx + dir * 20, 438, 14, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 64, 34, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  drawLantern(ctx, 104, 584, p, '#ff7d4a', 'rgba(255, 162, 84, 0.5)');
  drawLantern(ctx, 1236, 584, p, '#ff7d4a', 'rgba(255, 162, 84, 0.5)');
  for (const [fx, fy] of [[382, 214], [958, 214]] as const) {
    ctx.fillStyle = p.woodDark;
    rrect(ctx, fx - 12, fy, 24, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#4fa856';
    ctx.beginPath();
    ctx.arc(fx - 5, fy - 4, 8, 0, Math.PI * 2);
    ctx.arc(fx + 6, fy - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ==================== 场景 4：星月魔法林（猪咪专属 RPG 场景） ==================== */

function renderMagicGlade(ctx: CanvasRenderingContext2D, p: VPalette): void {
  const rand = mulberry32(20270204);
  // 1. 奇幻青紫苔藓林间空地
  const g = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  g.addColorStop(0, p.time === 'night' ? '#1c2344' : p.time === 'dusk' ? '#3d4d58' : '#4a8568');
  g.addColorStop(0.55, p.time === 'night' ? '#18243c' : p.time === 'dusk' ? '#324a4c' : '#3e775c');
  g.addColorStop(1, p.time === 'night' ? '#121b30' : '#2d5c48');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);

  // 西侧通往村庄广场的林间石路
  drawCobbleRoad(ctx, 0, 344, 410, 112, p, rand);

  // 2. 中央大型星月魔法阵与丝绒圆毯（猪咪主场！）
  const cx = 690;
  const cy = 410;
  const magicAura = ctx.createRadialGradient(cx, cy, 28, cx, cy, 250);
  magicAura.addColorStop(0, 'rgba(196, 134, 255, 0.34)');
  magicAura.addColorStop(0.65, 'rgba(130, 82, 232, 0.14)');
  magicAura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = magicAura;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 250, 146, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.58);
  ctx.fillStyle = p.time === 'night' ? '#362064' : '#512f8c';
  ctx.beginPath();
  ctx.arc(0, 0, 152, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5ce62';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 144, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = 'rgba(255, 226, 138, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 六芒星微纹
  ctx.strokeStyle = 'rgba(232, 186, 255, 0.35)';
  ctx.lineWidth = 2;
  for (let rot = 0; rot < 2; rot += 1) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i += 1) {
      const a = (i * Math.PI * 2) / 3 + (rot * Math.PI) / 3;
      const px = Math.cos(a) * 102;
      const py = Math.sin(a) * 102;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 2b. 法阵外圈符文石砖 + 星光水塘（纯装饰）
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const px = cx + Math.cos(a) * 176;
    const py = cy + Math.sin(a) * 104;
    ctx.fillStyle = p.time === 'night' ? '#3c4a6e' : '#5b6a7c';
    ctx.beginPath();
    ctx.ellipse(px, py + 3, 17, 9, a * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 240, 255, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawKoiPond(ctx, 560, 612, 96, 42, p, true);

  // 3. 右上尖顶魔女魔法小屋（星月观测露台）
  const hx = 948;
  const hy = 58;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(hx + 122, hy + 188, 136, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.time === 'night' ? '#4f4668' : '#7b6c94';
  rrect(ctx, hx + 26, hy + 84, 190, 102, 10);
  ctx.fill();
  ctx.strokeStyle = '#2d2042';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // 发光圆形彩绘窗
  ctx.fillStyle = '#ffe588';
  ctx.beginPath();
  ctx.arc(hx + 122, hy + 118, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b2460';
  ctx.lineWidth = 3;
  ctx.stroke();
  // 尖顶紫色巫师屋顶
  ctx.fillStyle = '#3f2275';
  ctx.beginPath();
  ctx.moveTo(hx - 4, hy + 94);
  ctx.quadraticCurveTo(hx + 76, hy + 10, hx + 132, hy - 14);
  ctx.quadraticCurveTo(hx + 162, hy + 28, hx + 246, hy + 94);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2c85b';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // 小屋藤蔓与星光挂饰（纯装饰）
  ctx.strokeStyle = p.time === 'night' ? '#2f6b52' : '#3f8a58';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [vx, vy] of [[hx + 40, hy + 90], [hx + 204, hy + 92]] as const) {
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.quadraticCurveTo(vx - 8, vy + 26, vx + 4, vy + 52);
    ctx.stroke();
    ctx.fillStyle = p.time === 'night' ? '#3f8a6a' : '#62b56e';
    for (const [ox, oy] of [[-6, 12], [6, 26], [-4, 40]] as const) {
      ctx.beginPath();
      ctx.ellipse(vx + ox, vy + oy, 6.5, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const [lx, ly] of [[hx + 70, hy + 60], [hx + 176, hy + 52], [hx + 150, hy + 152]] as const) {
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 冒泡星月魔药大坩埚（互动道具！）
  const kx = 896;
  const ky = 468;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(kx + 4, ky + 30, 38, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2238';
  ctx.beginPath();
  ctx.arc(kx, ky + 8, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#584478';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(kx, ky - 10, 26, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  const potionG = ctx.createRadialGradient(kx, ky - 9, 2, kx, ky - 9, 22);
  potionG.addColorStop(0, '#ffe6ff');
  potionG.addColorStop(0.5, '#c476ff');
  potionG.addColorStop(1, '#6f2ec4');
  ctx.fillStyle = potionG;
  ctx.beginPath();
  ctx.ellipse(kx, ky - 9, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. 发光巨型斑点蘑菇 + 魔法紫水晶簇
  const mushrooms: [number, number, number, string][] = [
    [220, 174, 1.15, '#c95ee0'],
    [282, 198, 0.8, '#66b8ff'],
    [1132, 466, 1.1, '#d86ce8'],
    [1186, 514, 0.78, '#7ec4ff'],
    [340, 610, 0.95, '#b868f0'],
    [1018, 634, 0.88, '#6ec8ff'],
  ];
  for (const [mx, my, s, cap] of mushrooms) {
    const mg = ctx.createRadialGradient(mx, my - 18 * s, 4, mx, my - 18 * s, 46 * s);
    mg.addColorStop(0, 'rgba(208, 146, 255, 0.34)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my - 18 * s, 46 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eee3d2';
    rrect(ctx, mx - 8 * s, my - 16 * s, 16 * s, 26 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.ellipse(mx, my - 18 * s, 28 * s, 16 * s, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(mx, my - 10 * s, mx - 28 * s, my - 18 * s);
    ctx.fill();
    ctx.fillStyle = '#fff5d8';
    ctx.beginPath();
    ctx.arc(mx - 10 * s, my - 23 * s, 3.6 * s, 0, Math.PI * 2);
    ctx.arc(mx + 8 * s, my - 25 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5b. 水晶簇 + 迷你蘑菇群（纯装饰）
  drawCrystalCluster(ctx, 1148, 494, 1.05, p);
  drawCrystalCluster(ctx, 706, 642, 0.85, p, '#8fd8ff');
  const tinyShrooms: [number, number, number, string][] = [
    [78, 320, 0.5, '#b868f0'], [148, 706, 0.55, '#6ec8ff'], [408, 250, 0.5, '#d86ce8'],
    [566, 236, 0.55, '#66b8ff'], [846, 246, 0.5, '#c95ee0'], [1004, 300, 0.5, '#7ec4ff'],
    [1216, 168, 0.55, '#d86ce8'], [1300, 236, 0.5, '#66b8ff'], [1244, 726, 0.55, '#b868f0'],
    [884, 720, 0.5, '#6ec8ff'], [318, 468, 0.5, '#d86ce8'], [1268, 570, 0.5, '#c95ee0'],
  ];
  for (const [sx, sy, ss, cap] of tinyShrooms) {
    ctx.fillStyle = p.shadow;
    ctx.beginPath();
    ctx.ellipse(sx + 2, sy + 8, 14 * ss, 5 * ss, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eee3d2';
    rrect(ctx, sx - 4 * ss, sy - 6 * ss, 8 * ss, 14 * ss, 3 * ss);
    ctx.fill();
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 7 * ss, 14 * ss, 8 * ss, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(sx, sy - 3 * ss, sx - 14 * ss, sy - 7 * ss);
    ctx.fill();
  }

  // 6. 秘境蓝绿大树环绕
  const treeTint: [string, string] = p.time === 'night' ? ['#1a294a', '#2c4470'] : ['#2b5b5c', '#458a82'];
  drawTree(ctx, 96, 152, 1.05, p, treeTint);
  drawTree(ctx, 480, 128, 0.92, p, treeTint);
  drawTree(ctx, 780, 118, 0.88, p, treeTint);
  drawTree(ctx, 1252, 290, 1.05, p, treeTint);
  drawTree(ctx, 108, 650, 1.05, p, treeTint);
  drawTree(ctx, 1244, 654, 1.05, p, treeTint);
  drawLantern(ctx, 356, 326, p, '#e4b8ff', 'rgba(196, 134, 255, 0.68)');
  drawLantern(ctx, 356, 476, p, '#e4b8ff', 'rgba(196, 134, 255, 0.68)');
  drawGrassAndFlowers(
    ctx,
    p,
    rand,
    (x, y) => Math.hypot(x - cx, y - cy) < 175 || (x < 410 && Math.abs(y - 400) < 70),
    55,
  );
  // 7. 星光花圃、灌木与林间微光（纯装饰）
  const glowFlowers = ['#c9a1ff', '#8fe6ff', '#fff3a8', '#ffb3e6'];
  drawFlowerPatch(ctx, 400, 712, 50, 18, p, rand, glowFlowers);
  drawFlowerPatch(ctx, 1180, 704, 46, 18, p, rand, glowFlowers);
  drawBush(ctx, 352, 706, 0.75, p, '#d9a1ff');
  drawBush(ctx, 962, 706, 0.75, p, '#8fe6ff');
  for (const [gx, gy] of [[250, 260], [1160, 240], [470, 560], [840, 570]] as const) {
    const mist = ctx.createRadialGradient(gx, gy, 4, gx, gy, 120);
    mist.addColorStop(0, 'rgba(180, 240, 255, 0.1)');
    mist.addColorStop(1, 'rgba(180, 240, 255, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(gx, gy, 120, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 根据村庄场景 ID 与天色绘制对应 RPG 村庄场景静态背景层。 */
export function renderVillageZone(
  ctx: CanvasRenderingContext2D,
  zoneId: VillageZoneId,
  timeOfDay: CourtyardTimeOfDay,
  shrineState?: VillageShrineVisualState,
): void {
  const p = PALETTES[timeOfDay];
  ctx.clearRect(0, 0, SCENE_W, SCENE_H);
  if (zoneId === 'square') renderVillageSquare(ctx, p, shrineState);
  else if (zoneId === 'shrine') renderBambooShrine(ctx, p);
  else if (zoneId === 'tavern') renderCulinaryAlley(ctx, p);
  else renderMagicGlade(ctx, p);

  if (p.ambientTint) {
    ctx.fillStyle = p.ambientTint;
    ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  }
  drawAmbientFinish(ctx, p);
}
