import {
  EXPRESSION_ENABLED_DEFAULT,
  EXPRESSION_IDS,
  EXPRESSION_META,
  EXPRESSION_SOURCE_PRIORITY,
  clampExpressionDuration,
  isExpressionId,
  normalizeExpressionDuration,
  resolveExpression,
  type ExpressionBlockers,
  type ExpressionId,
  type ExpressionSource,
  type TimedExpressionState,
} from '../shared/expressions';

const EXPRESSION_ON_CLASS: Record<ExpressionId, string> = {
  happy: 'expr-on-happy',
  angry: 'expr-on-angry',
  surprised: 'expr-on-surprised',
  cry: 'expr-on-cry',
  tearful: 'expr-on-tearful',
  drool: 'expr-on-drool',
  curious: 'expr-on-curious',
  whiskers: 'expr-on-whiskers',
  pixel: 'expr-on-pixel',
  gopher: 'expr-on-gopher',
  sweat: 'expr-on-sweat',
  dizzy: 'expr-on-dizzy',
  blush: 'expr-on-blush',
  starry: 'expr-on-starry',
  shiny: 'expr-on-shiny',
  blue: 'expr-on-blue',
  'glitch-noise': 'expr-on-glitch-noise',
  'glitch-rgb': 'expr-on-glitch-rgb',
};

export interface ShowExpressionOptions {
  durationMs?: number;
  source?: ExpressionSource;
}

/**
 * Owns which facial expression layer is active on `#pet`, `#pig`, and cloned SVGs
 * (side-peek and expand ghost).
 *
 * Visibility is purely derived via `resolveExpression()`:
 * - Blocking states (sleeping / laser charging / heart-eyes / raster overlay) always win,
 *   and entering a blocker clears any pending `auto` or `combo` timed expression so stale
 *   faces never flash back once the blocker ends.
 * - Persistent `hoverDrool` is driven directly by drag-feed hover state (zero tag leaks).
 * - Timed expressions use a single timer with source priority (`preview > combo > auto`).
 */
export interface ExpressionControllerHooks {
  onActiveChange?: (active: ExpressionId | null) => void;
}

export class ExpressionController {
  private enabled = EXPRESSION_ENABLED_DEFAULT;
  private blockers: ExpressionBlockers = {
    sleeping: false,
    laserCharging: false,
    heartEyes: false,
    rasterOverlay: false,
    introBare: false,
  };
  private hoverDrool = false;
  private hoverBlush = false;
  private durationOverride: number | null = null;
  private ambient: ExpressionId | null = null;
  private timed: TimedExpressionState | null = null;
  private timer: number | null = null;
  private activeId: ExpressionId | null = null;
  private disposed = false;

  constructor(
    private readonly pet: HTMLElement,
    private readonly hooks: ExpressionControllerHooks = {},
  ) {
    this.apply();
  }

  /** Currently rendered expression, or null when idle / suppressed. */
  get active(): ExpressionId | null {
    return this.activeId;
  }

  /** Whether auto-triggered expressions are enabled. */
  isEnabled(): boolean {
    return this.enabled;
  }

  /** Whether the currently rendered expression replaces normal eyes / recolors the skin and should pause blinking. */
  suppressesBlink(): boolean {
    if (this.activeId === null) return false;
    const meta = EXPRESSION_META[this.activeId];
    return meta.replacesEyes || meta.coversBody === true;
  }

  /** Update the persisted auto-reaction master switch. */
  setEnabled(enabled: boolean): void {
    const next = enabled === true;
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next && this.timed?.source === 'auto') {
      this.clearTimed();
    }
    this.apply();
  }

  /**
   * Update visual conflict blockers. Entering any blocker immediately cancels pending
   * `auto` / `combo` timed expressions so expired faces never pop back afterward.
   */
  setBlockers(patch: Partial<ExpressionBlockers>): void {
    let changed = false;
    let enteredBlocker = false;
    const keys: readonly (keyof ExpressionBlockers)[] = [
      'sleeping',
      'laserCharging',
      'heartEyes',
      'rasterOverlay',
      'introBare',
    ];
    for (const key of keys) {
      const value = patch[key];
      if (typeof value !== 'boolean' || this.blockers[key] === value) continue;
      this.blockers[key] = value;
      changed = true;
      if (value) enteredBlocker = true;
    }
    if (!changed) return;
    if (enteredBlocker && this.timed && this.timed.source !== 'preview') {
      this.clearTimed();
    }
    this.apply();
  }

  /** Persistent track-driven expression (e.g. 云原神 smile) shown until cleared or blocked. */
  setAmbient(id: ExpressionId | null): void {
    const next = id && isExpressionId(id) ? id : null;
    if (this.ambient === next) return;
    this.ambient = next;
    this.apply();
  }

  /** Persistent drool while an external drag hovers over the pig's head. */
  setHoverDrool(active: boolean): void {
    const next = active === true;
    if (this.hoverDrool === next) return;
    this.hoverDrool = next;
    this.apply();
  }

  /** Global auto-expression duration override in ms (null = follow each preset's default). */
  setDurationOverride(ms: number | null): void {
    const next = normalizeExpressionDuration(ms);
    if (this.durationOverride === next) return;
    this.durationOverride = next;
  }

  /** Persistent blush while the pointer dwells idly over the pig body. */
  setHoverBlush(active: boolean): void {
    const next = active === true;
    if (this.hoverBlush === next) return;
    this.hoverBlush = next;
    this.apply();
  }

  /** Trigger a timed expression with source-based priority arbitration. */
  show(id: ExpressionId, options?: ShowExpressionOptions): boolean {
    if (this.disposed || !isExpressionId(id)) return false;
    const source: ExpressionSource = options?.source ?? 'auto';
    if (source === 'auto' && !this.enabled) return false;
    if (this.hasAnyBlocker()) {
      // Auto and combo expressions never queue behind blockers; preview is handled by caller.
      return false;
    }
    if (this.timed) {
      const currentPrio = EXPRESSION_SOURCE_PRIORITY[this.timed.source];
      const nextPrio = EXPRESSION_SOURCE_PRIORITY[source];
      if (nextPrio < currentPrio) return false;
    }
    const autoOverride = source === 'auto' ? this.durationOverride : null;
    const durationMs = clampExpressionDuration(
      autoOverride ?? options?.durationMs,
      EXPRESSION_META[id].defaultDurationMs,
    );
    this.clearTimed();
    this.timed = { id, source };
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.timed = null;
      this.apply();
    }, durationMs);
    this.apply();
    return true;
  }

  /** Clear any timed expression owned by `source` without touching other sources or hover drool. */
  clearSource(source: ExpressionSource): void {
    if (!this.timed || this.timed.source !== source) return;
    this.clearTimed();
    this.apply();
  }

  /** Clear any running timed expression (used on window hide / reset). */
  clearTransient(): void {
    if (!this.timed && this.timer === null) return;
    this.clearTimed();
    this.apply();
  }

  /** Re-sync classes onto rebuilt SVG clones (peek pig / expand ghost). */
  refresh(): void {
    this.apply();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimed();
    this.hoverDrool = false;
    this.hoverBlush = false;
    this.apply();
  }

  private hasAnyBlocker(): boolean {
    return (
      this.blockers.sleeping ||
      this.blockers.laserCharging ||
      this.blockers.heartEyes ||
      this.blockers.rasterOverlay ||
      this.blockers.introBare
    );
  }

  private clearTimed(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.timed = null;
  }

  private apply(): void {
    const resolved = this.disposed
      ? null
      : resolveExpression({
          enabled: this.enabled,
          blockers: this.blockers,
          hoverDrool: this.hoverDrool,
          hoverBlush: this.hoverBlush,
          timed: this.timed,
          ambient: this.ambient,
        });
    const prev = this.activeId;
    this.activeId = resolved;
    if (resolved !== null) {
      const meta = EXPRESSION_META[resolved];
      if (meta.replacesEyes || meta.coversBody === true) this.pet.classList.remove('blinking');
    }
    const targets: Element[] = [this.pet];
    const pig = this.pet.querySelector('#pig');
    if (pig) targets.push(pig);
    document.querySelectorAll('.peek-pig, .expand-svg').forEach((clone) => targets.push(clone));
    for (const target of targets) {
      for (const id of EXPRESSION_IDS) {
        target.classList.toggle(EXPRESSION_ON_CLASS[id], resolved === id);
      }
    }
    if (resolved !== prev) {
      this.hooks.onActiveChange?.(resolved);
    }
  }
}
