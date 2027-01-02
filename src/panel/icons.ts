import type { PanelIcon } from '../shared/types';

/** One hand-authored line-icon set (24px grid, round caps, currentColor) for the panel UI. */
const PATHS: Record<PanelIcon, string> = {
  moon: '<path d="M19.2 14.6A7.5 7.5 0 0 1 9.4 4.8a7.8 7.8 0 1 0 9.8 9.8Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  music: '<path d="M9.2 18V6.6l8.8-1.7v10.9"/><circle cx="6.7" cy="18" r="2.4"/><circle cx="15.5" cy="15.8" r="2.4"/>',
  bubble: '<path d="M4.5 5.5h15a1.7 1.7 0 0 1 1.7 1.7v7.6a1.7 1.7 0 0 1-1.7 1.7H11l-4.3 3.2v-3.2H4.5a1.7 1.7 0 0 1-1.7-1.7V7.2a1.7 1.7 0 0 1 1.7-1.7Z"/><path d="M8 9.6h8M8 12.8h5"/>',
  roll: '<path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4"/><path d="M19.8 4.4v3.9h-3.9"/><circle cx="12" cy="12" r="2"/>',
  spin: '<path d="M20 12a8 8 0 0 1-13.7 5.6"/><path d="M4 12a8 8 0 0 1 13.7-5.6"/><path d="M17.2 2.8v3.9h-3.9M6.8 21.2v-3.9h3.9"/>',
  spinReverse: '<g transform="translate(24 0) scale(-1 1)"><path d="M20 12a8 8 0 0 1-13.7 5.6"/><path d="M4 12a8 8 0 0 1 13.7-5.6"/><path d="M17.2 2.8v3.9h-3.9M6.8 21.2v-3.9h3.9"/></g>',
  shake: '<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>',
  tap: '<path d="M9.4 9.2 19.2 13.4l-4.1 1.4-1.4 4.1z"/><path d="M4.4 4.4l2 2M9.2 3v2.4M3 9.2h2.4"/>',
  ram: '<path d="M3.6 12h8.2"/><path d="M8.4 8.2 12.2 12l-3.8 3.8"/><circle cx="16.8" cy="12" r="3.4"/><path d="M15.4 11.4h2.8"/>',
  toss: '<path d="M16 2.8v4.2"/><circle cx="16" cy="12.2" r="4"/><path d="M4 18.8l3.6-3.6M4 18.8h3.6M4 18.8v-3.6"/>',
  hang: '<path d="M12 2.4v6"/><path d="M7.6 14.4c0-3.2 1.9-5.5 4.4-5.5s4.4 2.3 4.4 5.5v1.2c0 3.1-1.9 5.1-4.4 5.1s-4.4-2-4.4-5.1z"/><ellipse cx="12" cy="14.6" rx="2" ry="1.5"/><path d="M9.6 20v1.4M14.4 20v1.4"/>',
  stroll: '<circle cx="8.4" cy="15" r="2.3"/><circle cx="15.6" cy="10.6" r="2.3"/><path d="M6.9 12.6 5.3 10.4M10.4 13l1.7-1.8M14.1 8.2l-1.5-1.9M18 8.8l1.6-2.1"/>',
  hop: '<path d="M12 13.2V4.4M8.6 7.5 12 4.1l3.4 3.4"/><path d="M4.6 14.2c1.6-1.8 3.4-1.8 5 0s3.4 1.8 5 0 3.4-1.8 4.8 0"/><path d="M5 19.6h14"/>',
  heart: '<path d="M12 20.2S4.8 15.7 4.8 10.4A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.2 3.2c0 5.3-7.2 9.8-7.2 9.8Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.3M12 18.5v2.3M3.2 12h2.3M18.5 12h2.3M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/>',
  exit: '<path d="M13 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H13"/><path d="M10.5 12H20M16.5 8.5 20 12l-3.5 3.5"/>',
  revive: '<path d="M12 21V8"/><path d="M12 13.2c-3.4 0-5.4-2.1-5.4-5.4 3.2 0 5.4 2 5.4 5.4Z"/><path d="M12 10.2c0-3.1 2-5.1 4.9-5.4 0 3.4-2 5.4-4.9 5.4Z"/>',
  fall: '<path d="M12 3.2v12.2"/><path d="m7.6 11 4.4 4.4 4.4-4.4"/><path d="M5 20c2.2-1.4 4.5-1.4 7 0 2.5-1.4 4.8-1.4 7 0"/>',
  wiggle: '<path d="M3.5 12h11M6.5 7.5h7.5M5.5 16.5h6M16.5 8.5 20 12l-3.5 3.5"/>',
  blush: '<circle cx="12" cy="12" r="7.6"/><path d="M8.6 14.4c1 1 2.1 1.5 3.4 1.5s2.4-.5 3.4-1.5"/><path d="M7 9.4c1.6-.3 2.7.2 3.2 1.4M17 9.4c-1.6-.3-2.7.2-3.2 1.4"/>',
  nod: '<path d="M12 3.5v3.2M5.8 7.6l2.2 2.2M18.2 7.6 16 9.8"/><path d="M6.8 18.8a5.6 5.6 0 0 1 10.4 0"/><circle cx="12" cy="12" r="2.2"/>',
  charge: '<path d="M13.2 2.8 5.8 13.2h5.6l-1 8 7.8-11h-5.6z"/>',
  dead: '<circle cx="12" cy="12" r="7.7"/><path d="m9 9 2 2M11 9l-2 2M13 9l2 2M15 9l-2 2"/><path d="M8.6 16c2.2-1 4.6-1 6.8 0"/>',
  food: '<path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8.5 8.2c.2-2 1.7-3.2 3.5-3.2s3.3 1.2 3.5 3.2"/><path d="M5 20h14"/>',
  screen: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2.2"/><path d="M8.5 20h7M12 16v4"/><circle cx="10.2" cy="10.3" r="1" fill="currentColor" stroke="none"/><circle cx="13.8" cy="10.3" r="1" fill="currentColor" stroke="none"/>',
  duel: '<path d="M4.5 17.5h15"/><path d="M7 17.5V9.2l5-3.2 5 3.2v8.3"/><circle cx="9.6" cy="13" r="0.9" fill="currentColor" stroke="none"/><circle cx="14.4" cy="13" r="0.9" fill="currentColor" stroke="none"/>',
  combo: '<circle cx="5.2" cy="12" r="2.4"/><circle cx="18.8" cy="12" r="2.4"/><path d="M7.6 12h8.8M10.4 9.2v5.6M13.6 9.2v5.6"/>',
  face: '<circle cx="12" cy="12" r="8.2"/><path d="M9 10.2h.01M15 10.2h.01" stroke-width="2.4"/><path d="M8.8 14.3a3.8 3.8 0 0 0 6.4 0"/>',
};

/** Return the shared SVG markup for a panel line icon. */
export function iconSvg(name: PanelIcon): string {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}
