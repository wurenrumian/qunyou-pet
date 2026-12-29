import {
  ACCESSORY_IDS,
  normalizeAccessories,
  resolveActiveAccessories,
  type AccessoryId,
} from '../shared/accessories';

const ACCESSORY_ON_CLASS: Record<AccessoryId, string> = {
  halo: 'acc-on-halo',
  wings: 'acc-on-wings',
  sunglasses: 'acc-on-sunglasses',
  scarf: 'acc-on-scarf',
  guitar: 'acc-on-guitar',
  jersey24: 'acc-on-jersey24',
  cards: 'acc-on-cards',
  mic: 'acc-on-mic',
  rbcap: 'acc-on-rbcap',
  caishenhat: 'acc-on-caishenhat',
  fusticker: 'acc-on-fusticker',
  piggybank: 'acc-on-piggybank',
  chefhat: 'acc-on-chefhat',
  tophat: 'acc-on-tophat',
};

/**
 * Owns which accessory layers inside `#pig` are visible.
 * State is pushed from main (manual selection via `config`) and from the audio element
 * (music playing + track id via `RendererMusicAudio`'s playback callback). The resulting
 * class names live on `#pet` and on every cloned pig SVG (side peek + expand ghost), so
 * the CSS in style.css stays identical for the live pet and its clones.
 */
export class AccessoryController {
  private manual: AccessoryId[] = [];
  private musicPlaying = false;
  private trackId: string | null = null;
  private sunActive = false;
  private autoSuppressed = false;
  private activeIds: AccessoryId[] = [];

  constructor(private readonly pet: HTMLElement) {
    this.apply();
  }

  /** Currently active accessories (manual ∪ automatic), canonical order. */
  get active(): readonly AccessoryId[] {
    return this.activeIds;
  }

  /** Apply the persisted manual wore set (unknown/bad values collapse to an empty set). */
  setManual(value: unknown): void {
    const next = normalizeAccessories(value) ?? [];
    const unchanged =
      next.length === this.manual.length && next.every((id, index) => id === this.manual[index]);
    if (unchanged) return;
    this.manual = next;
    this.apply();
  }

  /** Apply the live music state; only `god-of-gamblers` / `freebird-solo` auto-equip gear. */
  setMusic(playing: boolean, trackId: string | null): void {
    const nextPlaying = playing === true;
    const nextTrack = typeof trackId === 'string' && trackId.length > 0 ? trackId : null;
    if (this.musicPlaying === nextPlaying && this.trackId === nextTrack) return;
    this.musicPlaying = nextPlaying;
    this.trackId = nextTrack;
    this.apply();
  }

  /** Temporarily hold back track auto-wear (e.g. hide the Red Bull cap during the opening rams). */
  setMusicAutoSuppressed(suppressed: boolean): void {
    if (this.autoSuppressed === suppressed) return;
    this.autoSuppressed = suppressed;
    this.apply();
  }

  /** Golden-sun action auto-equips sunglasses; ending it drops them unless manually worn or 《赌神》 plays. */
  setSun(active: boolean): void {
    const nextActive = active === true;
    if (this.sunActive === nextActive) return;
    this.sunActive = nextActive;
    this.apply();
  }

  /** Re-sync classes after SVG clones are rebuilt (peek pig / expand ghost). */
  refresh(): void {
    this.apply();
  }

  private apply(): void {
    const active = resolveActiveAccessories(
      this.manual,
      this.musicPlaying && !this.autoSuppressed,
      this.trackId,
      this.sunActive,
    );
    this.activeIds = active;
    const activeSet = new Set(active);
    const targets: Element[] = [this.pet];
    const pig = this.pet.querySelector('#pig');
    if (pig) targets.push(pig);
    document.querySelectorAll('.peek-pig, .expand-svg').forEach((clone) => targets.push(clone));
    for (const target of targets) {
      for (const id of ACCESSORY_IDS) {
        target.classList.toggle(ACCESSORY_ON_CLASS[id], activeSet.has(id));
      }
      target.classList.toggle('acc-music', this.musicPlaying);
    }
  }
}
