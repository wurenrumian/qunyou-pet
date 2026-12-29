import type { FoodId } from './types';

export type CrumbShape = 'round' | 'oval' | 'kernel' | 'seed' | 'drop' | 'shard';
export type CrumbSize = 'sm' | 'md' | 'lg' | 'xl';

export interface CrumbToken {
  readonly color: string;
  readonly weight: number;
  readonly shape: CrumbShape;
  readonly sizes: readonly CrumbSize[];
  readonly opacity?: number;
}

export interface CrumbPhysics {
  readonly perBite: number;
  readonly speedMin: number;
  readonly speedMax: number;
  readonly spreadX: number;
  readonly vyMin: number;
  readonly vyMax: number;
  readonly gravity: number;
  readonly bounce: number; // 0 = stick softly, 0..0.5 = playful ground hop
  readonly durMin: number;
  readonly durMax: number;
  readonly spinMax: number;
  readonly tokens: readonly CrumbToken[];
}

export interface FoodMeta {
  readonly id: FoodId;
  readonly label: string;
  readonly toast: string;
  readonly deskWidth: number;
  readonly deskHeight: number;
  readonly deskRightAnchor: number; // window x of food right edge when unmirrored (mouth contact)
  readonly deskBottomAnchor: number; // window y of food bottom edge
  readonly crumbs: CrumbPhysics;
}

export const FOOD_META: Record<FoodId, FoodMeta> = {
  'sweet-potato': {
    id: 'sweet-potato',
    label: '烤红薯',
    toast: '群友去吃烤红薯啦',
    deskWidth: 48,
    deskHeight: 44,
    deskRightAnchor: 60,
    deskBottomAnchor: 179,
    crumbs: {
      perBite: 18,
      speedMin: 18,
      speedMax: 68,
      spreadX: 26,
      vyMin: 38,
      vyMax: 84,
      gravity: 440,
      bounce: 0.08,
      durMin: 440,
      durMax: 660,
      spinMax: 240,
      tokens: [
        { color: '#ffc94f', weight: 38, shape: 'oval', sizes: ['sm', 'md', 'lg'] },
        { color: '#f6a93b', weight: 30, shape: 'round', sizes: ['sm', 'md', 'lg'] },
        { color: '#9e3b59', weight: 18, shape: 'shard', sizes: ['sm', 'md'] },
        { color: '#e8892f', weight: 14, shape: 'oval', sizes: ['sm', 'md'] },
      ],
    },
  },
  'big-sweet-potato': {
    id: 'big-sweet-potato',
    label: '大红薯',
    toast: '群友抱起大红薯啃啦',
    deskWidth: 56,
    deskHeight: 48,
    deskRightAnchor: 62,
    deskBottomAnchor: 181,
    crumbs: {
      perBite: 24,
      speedMin: 20,
      speedMax: 74,
      spreadX: 30,
      vyMin: 40,
      vyMax: 92,
      gravity: 480,
      bounce: 0.1,
      durMin: 460,
      durMax: 700,
      spinMax: 230,
      tokens: [
        { color: '#ffc94f', weight: 36, shape: 'oval', sizes: ['lg', 'xl'] },
        { color: '#f6a93b', weight: 28, shape: 'round', sizes: ['md', 'lg', 'xl'] },
        { color: '#a13b5b', weight: 24, shape: 'shard', sizes: ['md', 'lg', 'xl'] },
        { color: '#721f3a', weight: 12, shape: 'shard', sizes: ['md', 'lg'] },
      ],
    },
  },
  corn: {
    id: 'corn',
    label: '烤玉米',
    toast: '群友去啃烤玉米啦',
    deskWidth: 50,
    deskHeight: 54,
    deskRightAnchor: 61,
    deskBottomAnchor: 181,
    crumbs: {
      perBite: 20,
      speedMin: 24,
      speedMax: 84,
      spreadX: 34,
      vyMin: 52,
      vyMax: 112,
      gravity: 510,
      bounce: 0.36,
      durMin: 500,
      durMax: 760,
      spinMax: 340,
      tokens: [
        { color: '#ffd54f', weight: 46, shape: 'kernel', sizes: ['md', 'lg'] },
        { color: '#ffb627', weight: 28, shape: 'kernel', sizes: ['sm', 'md'] },
        { color: '#e88b1e', weight: 18, shape: 'kernel', sizes: ['sm', 'md'] },
        { color: '#7bb84d', weight: 8, shape: 'shard', sizes: ['sm'] },
      ],
    },
  },
  carrot: {
    id: 'carrot',
    label: '甜胡萝卜',
    toast: '群友去啃甜胡萝卜啦',
    deskWidth: 50,
    deskHeight: 44,
    deskRightAnchor: 60,
    deskBottomAnchor: 179,
    crumbs: {
      perBite: 22,
      speedMin: 28,
      speedMax: 94,
      spreadX: 32,
      vyMin: 48,
      vyMax: 102,
      gravity: 500,
      bounce: 0.22,
      durMin: 420,
      durMax: 660,
      spinMax: 320,
      tokens: [
        { color: '#ff9a3c', weight: 40, shape: 'shard', sizes: ['sm', 'md', 'lg'] },
        { color: '#f7771e', weight: 36, shape: 'shard', sizes: ['sm', 'md'] },
        { color: '#db5714', weight: 14, shape: 'oval', sizes: ['sm', 'md'] },
        { color: '#7ac14f', weight: 10, shape: 'shard', sizes: ['sm'] },
      ],
    },
  },
  apple: {
    id: 'apple',
    label: '红苹果',
    toast: '群友去吃红苹果啦',
    deskWidth: 44,
    deskHeight: 44,
    deskRightAnchor: 58,
    deskBottomAnchor: 179,
    crumbs: {
      perBite: 20,
      speedMin: 22,
      speedMax: 84,
      spreadX: 30,
      vyMin: 46,
      vyMax: 96,
      gravity: 480,
      bounce: 0.2,
      durMin: 430,
      durMax: 670,
      spinMax: 280,
      tokens: [
        { color: '#fff2d6', weight: 40, shape: 'shard', sizes: ['sm', 'md', 'lg'] },
        { color: '#ffe5a8', weight: 18, shape: 'oval', sizes: ['sm', 'md'] },
        { color: '#e8423f', weight: 22, shape: 'shard', sizes: ['sm', 'md'] },
        { color: '#ff7b70', weight: 12, shape: 'drop', sizes: ['sm'], opacity: 0.85 },
        { color: '#77b94b', weight: 8, shape: 'shard', sizes: ['sm'] },
      ],
    },
  },
  watermelon: {
    id: 'watermelon',
    label: '冰西瓜',
    toast: '群友去吃冰西瓜啦',
    deskWidth: 48,
    deskHeight: 44,
    deskRightAnchor: 60,
    deskBottomAnchor: 179,
    crumbs: {
      perBite: 26,
      speedMin: 26,
      speedMax: 98,
      spreadX: 38,
      vyMin: 52,
      vyMax: 110,
      gravity: 460,
      bounce: 0.14,
      durMin: 430,
      durMax: 690,
      spinMax: 240,
      tokens: [
        { color: '#ff6e7c', weight: 38, shape: 'drop', sizes: ['sm', 'md'], opacity: 0.86 },
        { color: '#f24b5b', weight: 32, shape: 'drop', sizes: ['sm', 'md', 'lg'], opacity: 0.9 },
        { color: '#f2f7d8', weight: 10, shape: 'shard', sizes: ['sm', 'md'] },
        { color: '#468c3b', weight: 8, shape: 'shard', sizes: ['sm'] },
        { color: '#382321', weight: 12, shape: 'seed', sizes: ['md'] },
      ],
    },
  },
  tanghulu: {
    id: 'tanghulu',
    label: '糖葫芦',
    toast: '群友吃糖葫芦啦',
    deskWidth: 48,
    deskHeight: 56,
    deskRightAnchor: 58,
    deskBottomAnchor: 181,
    crumbs: {
      perBite: 22,
      speedMin: 24,
      speedMax: 90,
      spreadX: 32,
      vyMin: 48,
      vyMax: 102,
      gravity: 500,
      bounce: 0.28,
      durMin: 420,
      durMax: 660,
      spinMax: 320,
      tokens: [
        { color: '#e62e35', weight: 34, shape: 'shard', sizes: ['sm', 'md', 'lg'] },
        { color: '#ffe5a3', weight: 26, shape: 'shard', sizes: ['sm', 'md'], opacity: 0.9 },
        { color: '#ff6b6e', weight: 16, shape: 'round', sizes: ['sm', 'md'] },
        { color: '#fff8e6', weight: 14, shape: 'seed', sizes: ['sm', 'md'] },
        { color: '#c41d26', weight: 10, shape: 'shard', sizes: ['sm'] },
      ],
    },
  },
};

export type FoodSvgVariant = 'desk' | 'panel' | 'chip';

/** Ink extents of each food drawing in the shared SVG coordinate space (steam included). */
interface FoodArtBounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const FOOD_ART_BOUNDS: Record<FoodId, FoodArtBounds> = {
  'sweet-potato': { x: 3.9, y: 1.8, w: 58, h: 55.2 },
  'big-sweet-potato': { x: -2.2, y: 2.1, w: 72.6, h: 56.8 },
  corn: { x: 4.3, y: 1.6, w: 55.8, h: 67.3 },
  carrot: { x: 3.8, y: 5.5, w: 63.7, h: 50.6 },
  apple: { x: 8.5, y: 5.9, w: 42.7, h: 47 },
  watermelon: { x: 2.9, y: 5.5, w: 59.2, h: 54.9 },
  tanghulu: { x: 9.0, y: 3.5, w: 44.0, h: 61.0 },
};

/** The desktop sprite keeps its original framing because feed anchors depend on it. */
const DESK_VIEW_BOX: Record<FoodId, string> = {
  'sweet-potato': '0 0 64 56',
  'big-sweet-potato': '0 2 68 54',
  corn: '0 0 64 68',
  carrot: '0 0 64 56',
  apple: '0 0 60 56',
  watermelon: '0 0 64 56',
  tanghulu: '0 0 60 68',
};

/**
 * Frame the food's full ink bounds inside a fixed viewport aspect with even padding.
 * Panel previews render at 84×54 CSS px and chips use a square box, so the viewBox
 * matches the box aspect and every artwork keeps the same margin on its long axis.
 */
function fitViewBox(bounds: FoodArtBounds, frameW: number, frameH: number, pad: number): string {
  const scale = Math.min((frameW - pad * 2) / bounds.w, (frameH - pad * 2) / bounds.h);
  const viewW = frameW / scale;
  const viewH = frameH / scale;
  const x = bounds.x + bounds.w / 2 - viewW / 2;
  const y = bounds.y + bounds.h / 2 - viewH / 2;
  return `${x.toFixed(2)} ${y.toFixed(2)} ${viewW.toFixed(2)} ${viewH.toFixed(2)}`;
}

let foodSvgSerial = 0;

/** Build an inline Noto-style lineless flat-vector SVG for the given food. */
export function renderFoodSvg(food: FoodId, variant: FoodSvgVariant): string {
  // Unique per instance: the panel renders each food in both pickers, and duplicate
  // paint-server ids can resolve to defs that sit inside the currently hidden panel.
  const id = `fd_${food}_${variant}_${++foodSvgSerial}`;
  const vb =
    variant === 'desk'
      ? DESK_VIEW_BOX[food]
      : variant === 'panel'
        ? fitViewBox(FOOD_ART_BOUNDS[food], 84, 54, 3)
        : fitViewBox(FOOD_ART_BOUNDS[food], 64, 64, 5);
  const isDesk = variant === 'desk';
  const showSteam = variant !== 'chip';
  const steamColor = isDesk ? '#FFF6E4' : '#C4986E';
  const steamClass = isDesk ? ' class="steam"' : '';
  const op1 = isDesk ? '0.86' : '0.56';
  const op2 = isDesk ? '0.78' : '0.46';

  switch (food) {
    case 'sweet-potato': {
      const steam = showSteam
        ? `<g${steamClass} fill="none" stroke-linecap="round"><path d="M31 12.5 C29 9.2 32.6 6.8 30.8 3.2" stroke="${steamColor}" stroke-width="2.1" opacity="${op1}" /><path d="M40.5 10.5 C38.7 7.2 42.3 5 40.5 1.8" stroke="${steamColor}" stroke-width="1.85" opacity="${op2}" /></g>`
        : '';
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="${id}_clip"><path d="M 40.00 -13.40 C 28.50 -13.40 15.50 -11.60 4.00 2.00 C 14.50 15.00 28.50 13.40 40.00 13.40 A 10.00 13.40 0 0 0 40.00 -13.40 Z" /></clipPath>
          <linearGradient id="${id}_body" x1="8" y1="12" x2="36" y2="-13" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#76223E" /><stop offset="50%" stop-color="#A13A5A" /><stop offset="100%" stop-color="#C15574" /></linearGradient>
          <linearGradient id="${id}_flesh" x1="30" y1="-13.4" x2="50" y2="13.4" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFE68C" /><stop offset="52%" stop-color="#FFBD33" /><stop offset="100%" stop-color="#EC8B19" /></linearGradient>
        </defs>
        ${steam}
        <g transform="translate(34, 31) rotate(-22) translate(-27, 0)">
          <path d="M 4.6 1.9 C 2.4 2.4 1.4 3.0 0.8 3.7" fill="none" stroke="#6E1E38" stroke-width="1.4" stroke-linecap="round" />
          <path d="M 40.00 -13.40 C 28.50 -13.40 15.50 -11.60 4.00 2.00 C 14.50 15.00 28.50 13.40 40.00 13.40 A 10.00 13.40 0 0 0 40.00 -13.40 Z" fill="url(#${id}_body)" />
          <g clip-path="url(#${id}_clip)">
            <path d="M 42.00 -14.40 C 28.00 -14.40 15.00 -12.40 3.00 2.00 C 17.00 -3.50 28.00 -7.80 42.00 -7.20 Z" fill="#D5728D" opacity="0.40" />
            <path d="M 3.00 3.00 C 17.00 6.20 28.00 7.20 42.00 6.60 L 42.00 15.40 L 3.00 17.40 Z" fill="#59162D" opacity="0.54" />
            <path d="M 15.5 -6.2 C 21.5 -9.0 28.5 -10.2 34.0 -10.0" fill="none" stroke="#E997AD" stroke-width="1.5" stroke-linecap="round" opacity="0.48" />
            <ellipse cx="16.5" cy="-1.2" rx="3.0" ry="1.35" transform="rotate(-10 16.5 -1.2)" fill="#541429" opacity="0.40" />
            <ellipse cx="26.5" cy="6.2" rx="3.6" ry="1.4" transform="rotate(4 26.5 6.2)" fill="#4D1226" opacity="0.38" />
            <ellipse cx="29.0" cy="-6.8" rx="2.3" ry="1.0" transform="rotate(-4 29.0 -6.8)" fill="#5D172E" opacity="0.32" />
            <ellipse cx="10.8" cy="4.0" rx="1.9" ry="0.95" transform="rotate(8 10.8 4.0)" fill="#521428" opacity="0.44" />
            <path d="M 38.5 -13.4 A 10.5 13.9 0 0 0 38.5 13.4 L 44.0 15.4 L 44.0 -15.4 Z" fill="#5D172E" opacity="0.28" />
          </g>
          <ellipse cx="40.00" cy="0.00" rx="10.00" ry="13.40" fill="#7B2240" />
          <path d="M 48.88 0.00 C 48.90 0.69 48.87 1.41 48.79 2.10 C 48.72 2.79 48.59 3.48 48.42 4.14 C 48.25 4.80 48.03 5.44 47.77 6.04 C 47.52 6.65 47.21 7.22 46.88 7.75 C 46.56 8.28 46.19 8.77 45.80 9.20 C 45.41 9.64 44.99 10.03 44.55 10.37 C 44.11 10.70 43.65 10.99 43.18 11.22 C 42.71 11.45 42.23 11.62 41.74 11.73 C 41.25 11.85 40.74 11.91 40.25 11.90 C 39.76 11.89 39.25 11.83 38.77 11.70 C 38.28 11.58 37.80 11.39 37.34 11.15 C 36.87 10.90 36.42 10.60 36.00 10.24 C 35.58 9.89 35.18 9.48 34.81 9.03 C 34.44 8.58 34.09 8.08 33.79 7.55 C 33.48 7.02 33.20 6.45 32.96 5.86 C 32.72 5.27 32.52 4.64 32.35 4.00 C 32.18 3.37 32.05 2.70 31.95 2.04 C 31.86 1.37 31.80 0.68 31.78 0.00 C 31.77 -0.68 31.79 -1.38 31.85 -2.06 C 31.91 -2.74 32.01 -3.43 32.16 -4.10 C 32.31 -4.76 32.50 -5.42 32.73 -6.04 C 32.96 -6.66 33.24 -7.27 33.55 -7.82 C 33.86 -8.38 34.22 -8.90 34.61 -9.36 C 34.99 -9.81 35.42 -10.23 35.87 -10.57 C 36.31 -10.91 36.79 -11.19 37.27 -11.41 C 37.75 -11.62 38.25 -11.77 38.75 -11.85 C 39.25 -11.93 39.76 -11.94 40.25 -11.90 C 40.74 -11.86 41.24 -11.75 41.72 -11.59 C 42.20 -11.43 42.67 -11.21 43.12 -10.96 C 43.56 -10.70 44.00 -10.39 44.42 -10.04 C 44.83 -9.70 45.23 -9.30 45.60 -8.88 C 45.97 -8.45 46.33 -7.98 46.65 -7.47 C 46.97 -6.97 47.27 -6.43 47.54 -5.86 C 47.80 -5.28 48.04 -4.67 48.23 -4.04 C 48.42 -3.41 48.58 -2.74 48.69 -2.07 C 48.80 -1.40 48.87 -0.69 48.88 0.00 Z" fill="#E0791C" />
          <path d="M 47.88 0.00 C 47.90 0.63 47.88 1.27 47.81 1.90 C 47.74 2.52 47.63 3.15 47.48 3.75 C 47.33 4.34 47.14 4.93 46.92 5.47 C 46.69 6.02 46.43 6.54 46.14 7.01 C 45.85 7.49 45.53 7.93 45.19 8.32 C 44.85 8.72 44.48 9.07 44.10 9.37 C 43.72 9.68 43.32 9.93 42.91 10.14 C 42.50 10.34 42.07 10.50 41.65 10.60 C 41.22 10.70 40.78 10.76 40.35 10.75 C 39.92 10.74 39.48 10.68 39.06 10.57 C 38.64 10.46 38.21 10.29 37.81 10.06 C 37.41 9.84 37.02 9.57 36.65 9.25 C 36.28 8.93 35.93 8.55 35.61 8.15 C 35.29 7.74 34.99 7.29 34.73 6.81 C 34.46 6.33 34.22 5.81 34.01 5.28 C 33.81 4.74 33.63 4.18 33.48 3.61 C 33.34 3.03 33.22 2.44 33.14 1.84 C 33.05 1.23 33.00 0.62 32.98 0.00 C 32.97 -0.62 32.98 -1.24 33.03 -1.86 C 33.08 -2.48 33.17 -3.10 33.29 -3.71 C 33.42 -4.31 33.58 -4.91 33.78 -5.47 C 33.98 -6.04 34.22 -6.59 34.49 -7.09 C 34.77 -7.59 35.08 -8.07 35.42 -8.48 C 35.75 -8.90 36.13 -9.27 36.52 -9.58 C 36.90 -9.89 37.32 -10.14 37.74 -10.33 C 38.16 -10.52 38.61 -10.65 39.04 -10.72 C 39.47 -10.79 39.92 -10.79 40.35 -10.75 C 40.78 -10.71 41.21 -10.60 41.63 -10.45 C 42.04 -10.31 42.45 -10.10 42.84 -9.87 C 43.23 -9.63 43.61 -9.35 43.97 -9.04 C 44.33 -8.72 44.67 -8.37 44.99 -7.99 C 45.32 -7.60 45.63 -7.18 45.91 -6.73 C 46.19 -6.28 46.45 -5.79 46.69 -5.28 C 46.92 -4.76 47.13 -4.22 47.30 -3.65 C 47.47 -3.08 47.61 -2.48 47.71 -1.87 C 47.80 -1.26 47.87 -0.63 47.88 0.00 Z" fill="url(#${id}_flesh)" />
          <path d="M 45.72 -0.80 C 45.73 -0.25 45.71 0.32 45.65 0.87 C 45.59 1.42 45.48 1.97 45.35 2.48 C 45.21 3.00 45.03 3.50 44.83 3.96 C 44.62 4.41 44.38 4.84 44.12 5.23 C 43.87 5.61 43.58 5.95 43.28 6.25 C 42.98 6.54 42.66 6.80 42.33 7.00 C 42.00 7.20 41.65 7.35 41.31 7.45 C 40.96 7.55 40.60 7.61 40.25 7.60 C 39.90 7.59 39.54 7.54 39.20 7.42 C 38.86 7.31 38.51 7.14 38.19 6.92 C 37.87 6.71 37.56 6.43 37.28 6.12 C 36.99 5.81 36.73 5.44 36.49 5.05 C 36.25 4.66 36.03 4.23 35.85 3.78 C 35.66 3.33 35.50 2.84 35.37 2.35 C 35.24 1.85 35.13 1.33 35.06 0.81 C 34.98 0.28 34.93 -0.26 34.92 -0.80 C 34.90 -1.34 34.91 -1.89 34.96 -2.44 C 35.01 -2.98 35.09 -3.53 35.20 -4.05 C 35.32 -4.58 35.47 -5.10 35.65 -5.58 C 35.84 -6.06 36.06 -6.52 36.31 -6.93 C 36.56 -7.34 36.85 -7.71 37.15 -8.02 C 37.45 -8.33 37.79 -8.59 38.13 -8.78 C 38.46 -8.97 38.83 -9.10 39.18 -9.17 C 39.53 -9.24 39.90 -9.24 40.25 -9.20 C 40.60 -9.16 40.95 -9.05 41.29 -8.91 C 41.62 -8.76 41.95 -8.57 42.26 -8.34 C 42.57 -8.12 42.87 -7.85 43.15 -7.55 C 43.43 -7.25 43.70 -6.91 43.95 -6.55 C 44.19 -6.18 44.43 -5.78 44.63 -5.35 C 44.84 -4.93 45.03 -4.46 45.18 -3.98 C 45.33 -3.49 45.46 -2.97 45.55 -2.44 C 45.64 -1.91 45.70 -1.35 45.72 -0.80 Z" fill="#FFEC9E" opacity="0.90" />
          <path d="M 36.4 -4.6 C 38.2 -7.4 41.8 -8.1 44.0 -6.2" fill="none" stroke="#FFF9DB" stroke-width="1.85" stroke-linecap="round" />
          <circle cx="43.0" cy="3.6" r="1.25" fill="#E58218" opacity="0.62" />
          <circle cx="37.4" cy="4.8" r="1.0" fill="#E58218" opacity="0.54" />
          <circle cx="40.6" cy="0.8" r="0.85" fill="#E58218" opacity="0.34" />
          <circle cx="44.2" cy="-2.0" r="0.85" fill="#FFF9DB" opacity="0.90" />
          <path d="M 36.10 8.51 C 34.73 11.63 38.44 13.13 39.62 9.94 Z" fill="#EE8C17" />
          <circle cx="37.09" cy="11.13" r="0.72" fill="#FFD966" opacity="0.90" />
        </g>
      </svg>`;
    }

    case 'big-sweet-potato': {
      // Pure whole plump roasted sweet potato: no butter, no cut face, no extras — just complete and chunky!
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="${id}_clip"><path d="M -27.5 1.2 C -17.5 -14.5 13.5 -17.5 27.5 -1.0 C 29.2 0.8 29.2 2.4 27.5 3.6 C 14.5 17.8 -16.5 17.2 -27.5 4.2 C -29.0 2.6 -28.8 2.0 -27.5 1.2 Z" /></clipPath>
          <linearGradient id="${id}_body" x1="-18" y1="15" x2="18" y2="-16" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#721F3A" /><stop offset="48%" stop-color="#A13B5B" /><stop offset="100%" stop-color="#C65A79" /></linearGradient>
        </defs>
        <g transform="translate(34, 30) rotate(-18)">
          <!-- Tiny natural rootlet whiskers at both ends -->
          <path d="M -27.6 2.5 C -29.8 3.2 -31.0 3.9 -31.8 4.8" fill="none" stroke="#681B34" stroke-width="1.5" stroke-linecap="round" />
          <path d="M 27.8 1.2 C 29.8 0.5 31.0 -0.2 31.7 -1.1" fill="none" stroke="#681B34" stroke-width="1.45" stroke-linecap="round" />
          <!-- Full, plump, complete whole sweet potato body -->
          <path d="M -27.5 1.2 C -17.5 -14.5 13.5 -17.5 27.5 -1.0 C 29.2 0.8 29.2 2.4 27.5 3.6 C 14.5 17.8 -16.5 17.2 -27.5 4.2 C -29.0 2.6 -28.8 2.0 -27.5 1.2 Z" fill="url(#${id}_body)" />
          <g clip-path="url(#${id}_clip)">
            <!-- Soft rounded upper highlight band -->
            <path d="M -29 2 C -18 -12 12 -15 29 -2 L 29 -19 L -29 -19 Z" fill="#D87590" opacity="0.40" />
            <!-- Smooth lower belly shadow -->
            <path d="M -29 4 C -15 11 14 11 29 2 L 29 20 L -29 20 Z" fill="#57152B" opacity="0.52" />
            <!-- Glossy warm ridge sheen -->
            <path d="M -14.5 -5.8 C -5.5 -10.5 6.5 -10.8 14.5 -6.2" fill="none" stroke="#ECA0B4" stroke-width="2.0" stroke-linecap="round" opacity="0.50" />
            <circle cx="-17.8" cy="-3.2" r="1.15" fill="#F2B3C3" opacity="0.44" />
            <!-- Natural sweet potato dimples & roasted skin spots -->
            <ellipse cx="-8.0" cy="-2.2" rx="3.5" ry="1.4" transform="rotate(-10 -8.0 -2.2)" fill="#521428" opacity="0.34" />
            <ellipse cx="7.5" cy="5.8" rx="4.2" ry="1.6" transform="rotate(6 7.5 5.8)" fill="#4D1226" opacity="0.36" />
            <ellipse cx="14.5" cy="-3.2" rx="2.7" ry="1.1" transform="rotate(14 14.5 -3.2)" fill="#5D172E" opacity="0.30" />
            <ellipse cx="-16.5" cy="6.4" rx="2.8" ry="1.2" transform="rotate(-12 -16.5 6.4)" fill="#521428" opacity="0.38" />
            <ellipse cx="1.2" cy="-7.6" rx="2.2" ry="0.95" fill="#5D172E" opacity="0.28" />
          </g>
        </g>
      </svg>`;
    }

    case 'corn': {
      const steam = showSteam
        ? `<g${steamClass} fill="none" stroke-linecap="round"><path d="M33 11.5 C31.2 8.2 34.8 5.8 33 2.4" stroke="${steamColor}" stroke-width="2.0" opacity="${op1}" /><path d="M42.5 10.2 C40.7 7.0 44.3 4.8 42.5 1.6" stroke="${steamColor}" stroke-width="1.8" opacity="${op2}" /></g>`
        : '';
      const rows: ReadonlyArray<[number, number, number]> = [
        [-20.8, 3, 2.3],
        [-16.2, 4, 2.65],
        [-11.2, 4, 2.9],
        [-6.0, 4, 3.05],
        [-0.8, 4, 3.05],
        [4.4, 4, 2.95],
        [9.4, 3, 2.8],
      ];
      const palette = ['#FFD54F', '#FFC42E', '#FFB627', '#F2A01D'];
      const kernels = rows
        .map(([yy, count, kw], ri) => {
          const span = (count - 1) * (kw * 1.92);
          return Array.from({ length: count }, (_, ci) => {
            const xx = -span / 2 + ci * (kw * 1.92);
            let col = palette[Math.min(3, count === 4 ? ci : ci + 1)];
            if ((ri === 1 && ci === 2) || (ri === 3 && ci === 1) || (ri === 5 && ci === 2)) col = '#E88B1E';
            else if ((ri === 0 && ci === 1) || (ri === 2 && ci === 0)) col = '#FFE57F';
            return `<rect x="${(xx - kw + 0.25).toFixed(2)}" y="${(yy - 2.25).toFixed(2)}" width="${(kw * 2 - 0.5).toFixed(2)}" height="4.4" rx="1.75" fill="${col}" /><circle cx="${(xx - 0.55).toFixed(2)}" cy="${(yy - 0.85).toFixed(2)}" r="0.72" fill="#FFF7C8" opacity="0.78" />`;
          }).join('');
        })
        .join('');
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="${id}_cob"><path d="M 0 -25.8 C 7.4 -25.8 10.9 -17.5 11.2 2.5 C 11.5 13.5 6.8 18.8 0 18.8 C -6.8 18.8 -11.5 13.5 -11.2 2.5 C -10.9 -17.5 -7.4 -25.8 0 -25.8 Z" /></clipPath>
          <linearGradient id="${id}_ll" x1="-18" y1="4" x2="2" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#87C455" /><stop offset="100%" stop-color="#589438" /></linearGradient>
          <linearGradient id="${id}_lr" x1="18" y1="2" x2="-2" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#9BD163" /><stop offset="100%" stop-color="#619E3D" /></linearGradient>
        </defs>
        ${steam}
        <g transform="translate(31, 41) rotate(30)">
          <path d="M -8.6 14.5 C -11.8 4.0 -10.2 -6.5 -4.2 -12.5 C -2.2 -1.0 -1.0 9.0 1.8 15.5 Z" fill="#4C8430" />
          <path d="M 8.6 14.5 C 11.8 4.0 10.2 -5.5 4.6 -11.5 C 2.0 -1.0 1.0 9.0 -1.2 15.5 Z" fill="#4C8430" />
          <path d="M 0 -25.8 C 7.4 -25.8 10.9 -17.5 11.2 2.5 C 11.5 13.5 6.8 18.8 0 18.8 C -6.8 18.8 -11.5 13.5 -11.2 2.5 C -10.9 -17.5 -7.4 -25.8 0 -25.8 Z" fill="#E69619" />
          <g clip-path="url(#${id}_cob)">
            ${kernels}
            <path d="M -6.9 -21.5 C -4.6 -9.0 -4.6 4.0 -5.6 14.5" fill="none" stroke="#FFF8D1" stroke-width="2.1" stroke-linecap="round" opacity="0.32" />
            <path d="M 7.0 -25 L 14 -25 L 14 21 L 4 21 C 6.8 10.5 8.2 -2 7.0 -25 Z" fill="#9E5608" opacity="0.22" />
          </g>
          <path d="M -1 18.8 C -8 18.2 -14.2 13.4 -17.8 4.6 C -19.2 0.6 -18.2 -3.6 -16.4 -4.2 C -14.2 0.6 -10 6.2 -4 10.6 C -1.5 12.4 -0.2 15.4 -1 18.8 Z" fill="url(#${id}_ll)" />
          <path d="M 1 18.8 C 8 18.2 14.2 12.8 18.0 3.8 C 19.4 -0.2 18.4 -4.4 16.6 -4.8 C 14.2 0.2 9.8 6.0 3.8 10.6 C 1.4 12.4 0.2 15.4 1 18.8 Z" fill="url(#${id}_lr)" />
          <path d="M -15.2 -0.8 C -12.2 4.8 -8.6 9.6 -3.5 13.2" fill="none" stroke="#B6E07D" stroke-width="1.2" stroke-linecap="round" opacity="0.58" />
          <path d="M 15.4 -1.0 C 12.4 4.8 8.6 9.6 3.6 13.2" fill="none" stroke="#C5E892" stroke-width="1.2" stroke-linecap="round" opacity="0.58" />
          <rect x="-2.4" y="16.4" width="4.8" height="5.0" rx="1.6" fill="#639E3F" />
        </g>
      </svg>`;
    }

    case 'carrot': {
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="${id}_body"><path d="M 42 -10 C 48 -6 48 6 42 10 C 30 16 14 10 3 2 C 1.8 1.2 1.8 -1.2 3 -2 C 14 -10 30 -16 42 -10 Z" /></clipPath>
          <linearGradient id="${id}_grad" x1="12" y1="-12" x2="38" y2="12" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FF9A3C" /><stop offset="55%" stop-color="#F7771E" /><stop offset="100%" stop-color="#DB5714" /></linearGradient>
        </defs>
        <g transform="translate(29, 32) rotate(-26) translate(-24, 0)">
          <path d="M 43.5 -2 C 47 -8 53 -12 56.5 -10 C 57.2 -7 51.5 -2 45 0 Z" fill="#599B3B" />
          <path d="M 43.5 2 C 47 8 53 12 56.5 10 C 57.2 7 51.5 2 45 0 Z" fill="#599B3B" />
          <path d="M 43.5 0 C 49 -3 56 -3 59 0 C 56 3 49 3 43.5 0 Z" fill="#7AC14F" />
          <path d="M 42 -10 C 48 -6 48 6 42 10 C 30 16 14 10 3 2 C 1.8 1.2 1.8 -1.2 3 -2 C 14 -10 30 -16 42 -10 Z" fill="url(#${id}_grad)" />
          <g clip-path="url(#${id}_body)">
            <path d="M 2 -1 C 14 -9 30 -14 43 -9 L 44 -4 C 30 -7 14 -4 2 0 Z" fill="#FFB86B" opacity="0.52" />
            <path d="M 2 3 C 16 9 32 13 47 7 L 48 16 L 2 16 Z" fill="#BA410C" opacity="0.34" />
            <path d="M 33 -11 C 32 -6 32 -2 33 1" fill="none" stroke="#CC4C0E" stroke-width="1.6" stroke-linecap="round" opacity="0.55" />
            <path d="M 24 2 C 23 6 24 9 25 11" fill="none" stroke="#CC4C0E" stroke-width="1.5" stroke-linecap="round" opacity="0.52" />
            <path d="M 16 -8 C 15 -4 15 -1 16 1" fill="none" stroke="#CC4C0E" stroke-width="1.4" stroke-linecap="round" opacity="0.48" />
          </g>
          <path d="M 18 -6 C 24 -8.2 31 -8.8 36 -7.8" fill="none" stroke="#FFD6A1" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
        </g>
      </svg>`;
    }

    case 'apple': {
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="${id}_red" cx="22" cy="24" r="24" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FF7B70" /><stop offset="52%" stop-color="#E8423F" /><stop offset="100%" stop-color="#B5222C" /></radialGradient>
        </defs>
        <g transform="translate(30, 31) rotate(-6)">
          <path d="M 0 -13 C 0.5 -18.5 2.5 -22 5.2 -23.2" fill="none" stroke="#7A4B2A" stroke-width="2.6" stroke-linecap="round" />
          <path d="M 2.5 -16.8 C 7 -23 15 -22.5 17.5 -17.8 C 13 -13 6.5 -13.2 2.5 -16.8 Z" fill="#77B94B" />
          <path d="M 3.5 -16.8 C 8 -18.2 12.5 -18.5 15.8 -17.6" fill="none" stroke="#538D2E" stroke-width="1.1" stroke-linecap="round" opacity="0.65" />
          <path d="M 0 -12 C -5 -16.5 -17.5 -15 -19 -2 C -20.5 10 -12 20 -4.8 20 C -2 20 -0.8 18.4 0 18.4 C 0.8 18.4 2 20 4.8 20 C 12 20 20.5 10 19 -2 C 17.5 -15 5 -16.5 0 -12 Z" fill="url(#${id}_red)" />
          <path d="M -11.5 -5.5 C -13.5 -1 -12.5 4.2 -9.5 7.5" fill="none" stroke="#FFD1CC" stroke-width="3.2" stroke-linecap="round" opacity="0.58" />
          <circle cx="-8.5" cy="-9.2" r="1.9" fill="#FFE8E6" opacity="0.65" />
          <path d="M -4.2 -11.8 Q 0 -9 4.2 -11.8" fill="none" stroke="#991B24" stroke-width="1.5" stroke-linecap="round" opacity="0.45" />
        </g>
      </svg>`;
    }

    case 'watermelon': {
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="${id}_pink" x1="16" y1="14" x2="48" y2="38" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FF717D" /><stop offset="60%" stop-color="#F24B5B" /><stop offset="100%" stop-color="#CF2D43" /></linearGradient>
        </defs>
        <g transform="translate(32, 31) rotate(-14)">
          <path d="M -25 2 A 25 22 0 0 0 25 2 L 22 -1 A 22 18.5 0 0 1 -22 -1 Z" fill="#468C3B" />
          <path d="M -25 2 A 25 22 0 0 0 25 2 L 20.5 0 A 20.5 17 0 0 1 -20.5 0 Z" fill="#326E2B" opacity="0.4" />
          <path d="M -22.5 -0.2 A 22.5 19.2 0 0 0 22.5 -0.2 L 19.8 -2.8 A 19.8 16.5 0 0 1 -19.8 -2.8 Z" fill="#F2F7D8" />
          <path d="M -20.5 -2 A 20.5 17 0 0 0 20.5 -2 L 0 -20 Z" fill="url(#${id}_pink)" />
          <path d="M -12 -4 L -3 -13" fill="none" stroke="#FFC2C7" stroke-width="2.0" stroke-linecap="round" opacity="0.48" />
          <ellipse cx="-6.5" cy="-4.5" rx="1.35" ry="2.2" transform="rotate(-18 -6.5 -4.5)" fill="#382321" />
          <ellipse cx="0" cy="-2.2" rx="1.35" ry="2.2" fill="#382321" />
          <ellipse cx="6.5" cy="-4.5" rx="1.35" ry="2.2" transform="rotate(18 6.5 -4.5)" fill="#382321" />
          <ellipse cx="-3.5" cy="-10.2" rx="1.15" ry="1.85" transform="rotate(-12 -3.5 -10.2)" fill="#382321" />
          <ellipse cx="3.5" cy="-10.2" rx="1.15" ry="1.85" transform="rotate(12 3.5 -10.2)" fill="#382321" />
        </g>
      </svg>`;
    }

    case 'tanghulu': {
      // Pure layered flat-vector tanghulu (zero defs/IDs): bamboo skewer + 5 glossy red hawthorn berries + sesame seeds.
      const berries = [-21.5, -11.5, -1.5, 8.5, 18.5]
        .map((cy, idx) => {
          const r = idx === 0 ? 6.2 : idx === 4 ? 6.0 : 6.4;
          const sesame =
            idx % 2 === 1
              ? `<ellipse cx="2.0" cy="${(cy + 1.8).toFixed(1)}" rx="0.95" ry="0.55" transform="rotate(22 2.0 ${(cy + 1.8).toFixed(1)})" fill="#fff4d6" opacity="0.92" /><ellipse cx="-1.0" cy="${(cy + 3.2).toFixed(1)}" rx="0.9" ry="0.52" transform="rotate(-16 -1.0 ${(cy + 3.2).toFixed(1)})" fill="#fff4d6" opacity="0.88" />`
              : `<ellipse cx="2.4" cy="${(cy - 1.2).toFixed(1)}" rx="0.88" ry="0.5" transform="rotate(-24 2.4 ${(cy - 1.2).toFixed(1)})" fill="#fff4d6" opacity="0.88" />`;
          return `<circle cx="0" cy="${cy}" r="${(r + 1.25).toFixed(2)}" fill="#ffd98a" opacity="0.48" />` +
            `<circle cx="0" cy="${cy}" r="${r.toFixed(2)}" fill="#b81c24" />` +
            `<circle cx="-0.4" cy="${(cy - 0.5).toFixed(2)}" r="${(r - 0.55).toFixed(2)}" fill="#e33036" />` +
            `<circle cx="-1.6" cy="${(cy - 1.6).toFixed(2)}" r="${(r * 0.55).toFixed(2)}" fill="#ff6b68" opacity="0.62" />` +
            `<path d="M ${(-r * 0.62).toFixed(2)} ${(cy - r * 0.1).toFixed(2)} A ${(r * 0.72).toFixed(2)} ${(r * 0.72).toFixed(2)} 0 0 1 ${(-r * 0.08).toFixed(2)} ${(cy - r * 0.68).toFixed(2)}" fill="none" stroke="#fff8e8" stroke-width="1.45" stroke-linecap="round" opacity="0.92" />` +
            `<circle cx="${(-r * 0.36).toFixed(2)}" cy="${(cy - r * 0.42).toFixed(2)}" r="0.95" fill="#ffffff" opacity="0.95" />` +
            sesame;
        })
        .join('');
      return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
        <g transform="translate(31, 35) rotate(24)">
          <!-- Bamboo skewer stick -->
          <path d="M -1.55 -28.5 L 0 -31.8 L 1.55 -28.5 L 1.45 29.8 A 1.45 1.45 0 0 1 -1.45 29.8 Z" fill="#cfa263" />
          <path d="M 0.25 -30.6 L 1.5 -28.2 L 1.4 29.6 A 1.2 1.2 0 0 1 0.2 30.8 Z" fill="#a87b3d" opacity="0.55" />
          <!-- Tiny amber sugar glaze drips clinging to the side -->
          <path d="M 5.4 -6.8 Q 7.4 -5.8 6.8 -3.6 Q 6.4 -2.2 5.4 -3.2 Z" fill="#ffe194" opacity="0.78" />
          <path d="M -5.8 12.2 Q -7.7 13.6 -6.9 15.6 Q -6.3 16.8 -5.4 15.2 Z" fill="#ffe194" opacity="0.75" />
          <!-- 5 glazed crimson hawthorn berries -->
          ${berries}
        </g>
      </svg>`;
    }
  }
}
