import type { MenuPanelModel, PanelModel, SettingsPanelModel } from '../../shared/types';

/** Shared renderer state: latest panel model (narrowed by view) + whether a command is in flight. */
export const state: {
  model: PanelModel | null;
  menu: MenuPanelModel | null;
  settings: SettingsPanelModel | null;
  busy: boolean;
} = {
  model: null,
  menu: null,
  settings: null,
  busy: false,
};

export function setPanelModel(next: PanelModel): void {
  state.model = next;
  state.menu = next.view === 'menu' ? next : null;
  state.settings = next.view === 'settings' ? next : null;
}
