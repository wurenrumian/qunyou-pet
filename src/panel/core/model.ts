import type { PanelModel } from '../../shared/types';

/** Shared renderer state: latest panel model + whether a command is in flight. */
export const state: { model: PanelModel | null; busy: boolean } = {
  model: null,
  busy: false,
};
