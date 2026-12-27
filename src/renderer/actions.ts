import type { ComboEffect, ComboStep } from '../shared/types';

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

/** Base class for every runtime reaction (pet animations, charge, feed, lock screen, combos). */
export abstract class BaseAction {
  abstract readonly kind: string;
  abstract execute(ctx: ActionContext): Promise<void>;
  cancel(): void {
    // Optional override.
  }
}

export type ActionFactory = (step: ComboStep) => BaseAction;
export type EffectLauncher = (effect: ComboEffect, step: ComboStep) => void;

/** Runs steps in order; each step may launch a particle effect concurrently. */
export class CompositeAction extends BaseAction {
  readonly kind = 'combo';
  private current: BaseAction | null = null;

  constructor(
    private readonly steps: readonly ComboStep[],
    private readonly createStep: ActionFactory,
    private readonly launchEffect: EffectLauncher,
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
        if (step.effect) this.launchEffect(step.effect, step);
        await action.execute(ctx);
      } finally {
        if (this.current === action) this.current = null;
        action.cancel();
      }
      if (ctx.signal.aborted) throw new ActionAbortedError();
    }
  }
}
