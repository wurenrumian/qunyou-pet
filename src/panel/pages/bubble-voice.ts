import type { SettingsPanelModel } from '../../shared/types';
import {
  AUDITION_ITEMS,
  BUBBLE_MOUNTS,
  VOICE_VOLUME_MAX,
  VOICE_VOLUME_MIN,
  normalizeVoiceVolume,
  type AuditionItem,
} from '../../shared/bubble';
import { bindSliderDebounced, el, setPressed, setRangeFill, setSwitch } from '../core/dom';
import { state } from '../core/model';
import { invoke, invokeNow } from '../core/invoke';

const voiceEnabledButton = el<HTMLButtonElement>('voiceEnabled');
const sfxEnabledButton = el<HTMLButtonElement>('sfxEnabled');
const voiceVolumeRow = el<HTMLDivElement>('voiceVolumeRow');
const voiceMuteButton = el<HTMLButtonElement>('voiceMute');
const voiceVolumeSlider = el<HTMLInputElement>('voiceVolume');
const voiceVolumeValue = el<HTMLSpanElement>('voiceVolumeValue');
const voiceClipsEl = el<HTMLDivElement>('voiceClips');

let voicePreviewTimer: number | null = null;

const voiceVolumeControl = bindSliderDebounced(voiceVolumeSlider, {
  delay: 60,
  toPending: (value) => {
    const next = Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, Math.round(value)));
    voiceVolumeValue.textContent = `${next}%`;
    setRangeFill(voiceVolumeSlider, next);
    return next;
  },
  normalizeFlush: (value) => normalizeVoiceVolume(value),
  commit: (volume) => invokeNow({ type: 'set-voice-volume', volume }),
});

function auditionItemTag(item: AuditionItem): string {
  if (item.id === 'burp') return '投喂彩蛋';
  if (item.id === 'long-squeal') return '长按特效';
  return item.triggers.map((t) => BUBBLE_MOUNTS[t].label).join('·');
}

export function buildVoiceClips(): void {
  voiceClipsEl.replaceChildren();
  for (const item of AUDITION_ITEMS) {
    const tagText = auditionItemTag(item);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'voice-clip';
    button.dataset.clipId = item.id;
    button.dataset.kind = item.kind;
    button.title = `试听：${item.text}（${tagText}）`;
    button.setAttribute(
      'aria-label',
      `试听${item.kind === 'sfx' ? '特效音效' : '叫声'}：${item.label}（${tagText}）— ${item.text}`,
    );
    button.innerHTML =
      '<span class="voice-clip-dot" aria-hidden="true"></span><span class="voice-clip-copy"><span class="voice-clip-top"><strong></strong><span class="voice-clip-tag"></span></span><span></span></span>';
    (button.querySelector('strong') as HTMLElement).textContent = item.label;
    (button.querySelector('.voice-clip-tag') as HTMLElement).textContent = tagText;
    (button.querySelector('.voice-clip-copy > span:last-child') as HTMLElement).textContent =
      item.text;
    button.addEventListener('click', () => {
      for (const clip of voiceClipsEl.querySelectorAll('.voice-clip.is-playing')) {
        clip.classList.remove('is-playing');
      }
      button.classList.add('is-playing');
      if (voicePreviewTimer !== null) window.clearTimeout(voicePreviewTimer);
      voicePreviewTimer = window.setTimeout(() => {
        voicePreviewTimer = null;
        button.classList.remove('is-playing');
      }, 780);
      invokeNow({ type: 'preview-voice', clipId: item.id });
    });
    voiceClipsEl.appendChild(button);
  }
}

export function syncBubbleVoice(next: SettingsPanelModel): void {
  setSwitch(voiceEnabledButton, next.voiceEnabled);
  voiceEnabledButton.title = next.voiceEnabled ? '互动时播放日常叫声' : '已关闭日常叫声';
  setSwitch(sfxEnabledButton, next.sfxEnabled);
  sfxEnabledButton.title = next.sfxEnabled
    ? '长按猪叫与投喂小嗝等特效音效已开启'
    : '已关闭特效音效';
  setPressed(voiceMuteButton, next.voiceMuted);
  const muteLabel = next.voiceMuted ? '取消静音' : '静音';
  voiceMuteButton.setAttribute('aria-label', muteLabel);
  voiceMuteButton.title = muteLabel;
  const anyAudio = next.voiceEnabled || next.sfxEnabled;
  voiceVolumeRow.dataset.muted = String(next.voiceMuted);
  voiceVolumeRow.dataset.disabled = String(!anyAudio);
  if (!voiceVolumeControl.isDragging() && !voiceVolumeControl.isPending()) {
    const volume = normalizeVoiceVolume(next.voiceVolume) ?? 75;
    voiceVolumeSlider.value = String(volume);
    voiceVolumeValue.textContent = `${volume}%`;
    setRangeFill(voiceVolumeSlider, volume);
  }
}

export function initBubbleVoice(): void {
  voiceEnabledButton.addEventListener('click', () => {
    if (!state.settings || state.busy) return;
    invoke({ type: 'set-voice-enabled', enabled: !state.settings.voiceEnabled });
  });
  sfxEnabledButton.addEventListener('click', () => {
    if (!state.settings || state.busy) return;
    invoke({ type: 'set-sfx-enabled', enabled: !state.settings.sfxEnabled });
  });
  voiceMuteButton.addEventListener('click', () => {
    if (!state.settings || state.busy) return;
    invoke({ type: 'set-voice-toggle-mute' });
  });
}
