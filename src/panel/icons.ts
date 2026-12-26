import type { PanelIcon } from '../shared/types';

/** One hand-authored line-icon set (24px grid, round caps, currentColor) for the panel UI. */
const PATHS: Record<PanelIcon, string> = {
  moon: '<path d="M19.2 14.6A7.5 7.5 0 0 1 9.4 4.8a7.8 7.8 0 1 0 9.8 9.8Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  music: '<path d="M9.2 18V6.6l8.8-1.7v10.9"/><circle cx="6.7" cy="18" r="2.4"/><circle cx="15.5" cy="15.8" r="2.4"/>',
  roll: '<path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4"/><path d="M19.8 4.4v3.9h-3.9"/><circle cx="12" cy="12" r="2"/>',
  spin: '<path d="M20 12a8 8 0 0 1-13.7 5.6"/><path d="M4 12a8 8 0 0 1 13.7-5.6"/><path d="M17.2 2.8v3.9h-3.9M6.8 21.2v-3.9h3.9"/>',
  spinReverse: '<g transform="translate(24 0) scale(-1 1)"><path d="M20 12a8 8 0 0 1-13.7 5.6"/><path d="M4 12a8 8 0 0 1 13.7-5.6"/><path d="M17.2 2.8v3.9h-3.9M6.8 21.2v-3.9h3.9"/></g>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.3M12 18.5v2.3M3.2 12h2.3M18.5 12h2.3M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/>',
  exit: '<path d="M13 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H13"/><path d="M10.5 12H20M16.5 8.5 20 12l-3.5 3.5"/>',
  rope: '<path d="M12 2.6c1.8 1.2 1.8 3.2 0 4.4s-1.8 3.2 0 4.4 1.8 3.2 0 4.4"/><path d="M6.8 17.8c1.7-1.3 3.4-1.3 5.2 0s3.5 1.3 5.2 0"/>',
  revive: '<path d="M12 21V8"/><path d="M12 13.2c-3.4 0-5.4-2.1-5.4-5.4 3.2 0 5.4 2 5.4 5.4Z"/><path d="M12 10.2c0-3.1 2-5.1 4.9-5.4 0 3.4-2 5.4-4.9 5.4Z"/>',
  fall: '<path d="M12 3.2v12.2"/><path d="m7.6 11 4.4 4.4 4.4-4.4"/><path d="M5 20c2.2-1.4 4.5-1.4 7 0 2.5-1.4 4.8-1.4 7 0"/>',
  wiggle: '<path d="M5 8.8c2.3-2 4.7-2 7 0s4.7 2 7 0"/><path d="M5 15.2c2.3-2 4.7-2 7 0s4.7 2 7 0"/>',
  blush: '<circle cx="12" cy="12" r="7.6"/><path d="M8.6 14.4c1 1 2.1 1.5 3.4 1.5s2.4-.5 3.4-1.5"/><path d="M7 9.4c1.6-.3 2.7.2 3.2 1.4M17 9.4c-1.6-.3-2.7.2-3.2 1.4"/>',
  duo: '<circle cx="8.4" cy="9" r="3"/><circle cx="15.6" cy="9" r="3"/><path d="M3.4 19c.7-2.7 2.4-4 5-4s4.3 1.3 5 4M13.6 15c2.6 0 4.3 1.3 5 4"/>',
  nod: '<path d="M12 4.2v5M9.5 6.7 12 4.2l2.5 2.5"/><path d="M12 19.8v-5M9.5 17.3 12 19.8l2.5-2.5"/><circle cx="12" cy="12" r="1.1"/>',
  charge: '<path d="M13.2 2.8 5.8 13.2h5.6l-1 8 7.8-11h-5.6z"/>',
  dead: '<circle cx="12" cy="12" r="7.7"/><path d="m9 9 2 2M11 9l-2 2M13 9l2 2M15 9l-2 2"/><path d="M8.6 16c2.2-1 4.6-1 6.8 0"/>',
};

/** Return the shared SVG markup for a panel line icon. */
export function iconSvg(name: PanelIcon): string {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}
