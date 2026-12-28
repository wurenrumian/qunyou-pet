import type { PanelApi, PanelCommand, PanelModel } from '../../shared/types';
import { state } from './model';

declare global {
  interface Window {
    panel: PanelApi;
  }
}

export const api = window.panel;

type ModelAppliedHandler = (next: PanelModel) => void;
let modelApplied: ModelAppliedHandler = () => {};

export function onModelApplied(handler: ModelAppliedHandler): void {
  modelApplied = handler;
}

export function invoke(command: PanelCommand, onDone?: (next: PanelModel | null) => void): void {
  if (state.busy) return;
  state.busy = true;
  void api
    .invoke(command)
    .then((next) => {
      if (next) modelApplied(next);
      onDone?.(next ?? null);
    })
    .catch((error) => {
      console.error('[panel] invoke failed', error);
      onDone?.(null);
    })
    .finally(() => {
      state.busy = false;
    });
}

/** Music commands never queue behind / drop on the shared busy flag; state arrives via onMusic. */
export function invokeMusic(command: PanelCommand): void {
  void api.invoke(command).catch((error) => console.error('[panel] music invoke failed', error));
}

export function invokeNow(command: PanelCommand): void {
  void api.invoke(command).catch((error) => console.error('[panel] invoke failed', error));
}
