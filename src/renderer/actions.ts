import type { ComboStep, ComboStepExtra } from '../shared/types';

/** Signal context passed to every action execution. */
export interface ActionContext {
  readonly signal: AbortSignal;
}

/** Thrown internally when a sequence is interrupted by the user or a newer action. */
export class ActionAbortedError extends Error {
  constructor() {
    super('action aborted');
    this.name = 'ActionAbortedError';
  }
}

/** Base class for every runtime reaction (pet animations, charge, feed, lock screen, wait, combos). */
export abstract class BaseAction {
  abstract readonly kind: string;
  abstract execute(ctx: ActionContext): Promise<void>;
  cancel(): void {
    // Optional override.
  }
}

export type ActionFactory = (step: ComboStep) => BaseAction;
export type ExtrasLauncher = (extras: readonly ComboStepExtra[], step: ComboStep) => void;

/** Runs steps in order; each step may launch parallel non-blocking flourishes (`extras`). */
export class CompositeAction extends BaseAction {
  readonly kind = 'combo';
  private current: BaseAction | null = null;

  constructor(
    private readonly steps: readonly ComboStep[],
    private readonly createStep: ActionFactory,
    private readonly launchExtras: ExtrasLauncher,
  ) {
    super();
  }

  override cancel(): void {
    this.current?.cancel();
  }

  async execute(ctx: ActionContext): Promise<void> {
    for (const step of this.steps) {
      if (ctx.signal.aborted) throw new ActionAbortedError();
      const action = this.createStep(step);
      this.current = action;
      try {
        const runPromise = action.execute(ctx);
        const extras: readonly ComboStepExtra[] =
          step.extras && step.extras.length > 0
            ? step.extras
            : step.effect
              ? [{ kind: 'fx', effect: step.effect }]
              : [];
        if (extras.length > 0) this.launchExtras(extras, step);
        await runPromise;
      } finally {
        if (this.current === action) this.current = null;
        action.cancel();
      }
      if (ctx.signal.aborted) throw new ActionAbortedError();
    }
  }
}
