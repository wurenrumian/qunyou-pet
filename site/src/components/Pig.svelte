<script lang="ts">
  import type { PreviewAccessoryId } from '../lib/content';

  let { accessories = [] }: { accessories?: PreviewAccessoryId[] } = $props();
</script>

<!--
  基础侧身猪图形取自 googlefonts/noto-emoji 2D/svg/emoji_u1f416.svg
  (Copyright 2013 Google, Inc.)，保留 Apache License 2.0 授权；
  饰品/动画为本项目新增。详见仓库 ASSETS-LICENSE.md。
-->
<div class="pig">
  <svg viewBox="0 0 128 128" role="img" aria-label="小猪群友">
    {#if accessories.includes('wings')}
      <g class="acc acc-wings acc-wings-back" aria-hidden="true">
        <g transform="translate(-8 0.5)">
          <path
            d="M57 25.5 C60.5 17 67.5 9.2 76.5 7.4 C79.6 6.8 81 9.6 78.8 13 C82.5 12.6 84.4 15.2 82.2 18.6 C80.4 21.4 77 22.8 73.6 23.4 C76.6 24.4 76.6 27 73.4 28.6 C68.8 30.8 61.5 30.4 56 28.4 Z"
            fill="#eef3fa"
            stroke="#a8b7cc"
            stroke-width="1"
            stroke-linejoin="round"
          />
          <path
            d="M58 27 C62.8 28.2 69.2 28.2 73.2 26.2 C74.8 25.2 74.6 23.8 72.8 23 C69.2 24.6 63.8 25.8 58.8 26.2 Z"
            fill="#dce5f2"
          />
          <path
            d="M78.2 13.2 C73.8 15.4 68 19.2 62.6 23.4"
            fill="none"
            stroke="#c5d1e2"
            stroke-width="0.9"
            stroke-linecap="round"
          />
          <path
            d="M73.4 23.2 C68.8 24.6 63.6 25.8 59.4 26.6"
            fill="none"
            stroke="#c5d1e2"
            stroke-width="0.9"
            stroke-linecap="round"
          />
          <path
            d="M59.8 23.2 C63.6 16.4 69.6 10.6 76 9.2"
            fill="none"
            stroke="#ffffff"
            stroke-width="1.25"
            stroke-linecap="round"
            opacity="0.92"
          />
        </g>
      </g>
    {/if}

    <path
      fill="#FFA8A7"
      d="M70.52,93.98c0,1.5,0.44,5.26,0.44,6.76c0,1.5,0.94,4.5,5.02,4.93c6.31,0.65,7.86-2.64,8.59-6.48
	c0.99-5.21,0.41-11.4,0.41-11.4L70.52,93.98z"
    />
    <path
      fill="#FFD2B1"
      d="M119.79,19.65c1.78-0.38,4.13,0.19,4.22-1.6c0.11-2.16-2.63-3.57-5.91-2.63
	c-3.27,0.93-4.32,3.75-4.32,3.75s-3.71-1.73-6.95,0.84c-3.66,2.91-3.94,9.01-3.94,9.01l5.16,4.97c0,0,0.13-5.76,0.94-7.88
	c1.03-2.72,2.82-2.25,2.82-2.25s-1.97,5.44,0.75,8.73c3.26,3.94,10.51,2.25,9.48-4.41c-0.61-3.96-4.41-6.38-4.41-6.38
	S118.45,19.93,119.79,19.65z M117.07,30.82c-2.99,0.34-2.06-4.88-1.5-6.38C118.01,25.47,119.51,30.53,117.07,30.82z"
    />
    <path
      fill="#FFD2B1"
      d="M45.97,24.86c18.19-7.4,54.05-9.08,66.17,10.28c12.25,19.57,3.8,32.1,2.39,35.62
	c-2.02,5.05-3.8,11.54-4.22,14.92c-0.5,3.97-1.13,14.22-1.55,16.33c-0.42,2.11-4.08,5.21-7.88,4.93c-3.8-0.28-6.9-2.67-7.18-4.93
	c-0.28-2.25,0.84-7.88-1.83-9.85c-2.67-1.97-10.7-0.7-15.49,1.83s-27.4,14.32-52.65,3.24C-1.61,86.1,4.3,62.02,10.5,54.98
	s5.49-8.45,5.49-8.45s-6.19,1.55-3.8-3.38s8.59-13.09,9.71-13.8c1.13-0.7,4.79-1.83,6.76-0.56c1.97,1.27,1.97,3.1,1.97,3.1
	S33.87,29.78,45.97,24.86z"
    />
    <path
      fill="#FFD2B1"
      d="M20.77,93.84c0,0,0.28,9.85,0.42,12.25s0.47,6.29,0.84,8.17c0.42,2.11,2.12,3.32,5.49,3.52
	c4.65,0.28,6.9-1.69,7.32-3.38c0.42-1.69,0.84-16.89,0.84-16.89L20.77,93.84z"
    />
    <path
      fill="#FFD2B1"
      d="M47.1,98.2c0,0-0.04,4.93,0.14,9.85c0.14,3.8,0.14,8.17,0.56,9.29c0.7,1.87,4.08,2.96,7.04,3.1
	c3.24,0.15,5.42-1.48,6.76-2.82c0.7-0.7,0.7-4.22,0.84-9.29c0.08-2.96,0.28-11.68,0.28-11.68L47.1,98.2z"
    />
    <path
      fill="#E6508F"
      d="M62.82,43.58c-0.75-1.63-4.58,0-5.54,2.44c-1.22,3.1,0,6.1,1.78,9.48c1.22,2.31,6.76,9.48,13.14,7.98
	c7.42-1.75,5.35-13.33,5.07-14.64c-0.28-1.31-1.17-3.06-2.72-2.82c-1.78,0.28-0.93,3.24-0.84,5.44c0.09,2.44,0.19,6.57-2.72,7.23
	c-3.11,0.7-5.31-1.34-7.04-4.13c-1.69-2.72-3.66-4.79-3.1-7.32C61.2,45.68,63.38,44.8,62.82,43.58z"
    />
    <path
      fill="#E6508F"
      d="M24.81,40.48c-1.42-0.55-3.1,1.6-4.69,2.91s-4.5,3-5.63,1.6c-1.17-1.47,2.52-5.32,4.69-9.01
	c1.88-3.19,3.64-6.85,6.1-7.04c3.66-0.28,0.81-1.92-1.88-1.41c-1.97,0.38-4.69,2.16-6.19,5.16S8.57,43.3,10.92,46.77
	c2.7,4,8.63,2.16,11.26,0C24.81,44.61,26.5,41.14,24.81,40.48z"
    />
    <path
      fill="#FF7D86"
      d="M29.5,69.2c-5.16-0.94-13.38,0.5-13.98,6.29c-0.47,4.5,2.44,9.95,11.92,12.01
	c9.48,2.06,14.17-1.5,14.64-6.57C42.55,75.87,37.2,70.61,29.5,69.2z"
    />
    <path
      fill="#2D2D2B"
      d="M26.22,77.27c0.2,2.27-0.42,3.91-1.78,4.04c-1.36,0.12-3.27-1.48-3.47-3.75
	c-0.2-2.27,0.4-4.13,2.16-4.13C24.49,73.43,26.01,75,26.22,77.27z"
    />
    <ellipse
      transform="matrix(0.0941 -0.9956 0.9956 0.0941 -49.2991 103.738)"
      fill="#2D2D2B"
      cx="32.35"
      cy="78.96"
      rx="3.94"
      ry="2.62"
    />
    <g class="pig-eye">
      <ellipse
        transform="matrix(0.0985 -0.9951 0.9951 0.0985 -18.4459 112.1081)"
        fill="#2D2D2B"
        cx="52.65"
        cy="66.23"
        rx="4.83"
        ry="4.1"
      />
    </g>
    <g class="pig-eye">
      <ellipse
        transform="matrix(0.0985 -0.9951 0.9951 0.0985 -39.304 76.996)"
        fill="#2D2D2B"
        cx="22.84"
        cy="60.19"
        rx="4.78"
        ry="4.23"
      />
    </g>

    {#if accessories.includes('wings')}
      <g class="acc acc-wings acc-wings-front" aria-hidden="true">
        <path
          d="M73 36 C77 28 85 18 96 14.5 C99.5 13.5 101.5 16.5 99.5 20 C103.5 19.5 106 22 104 26 C102.5 29 99 30.8 95.5 31.8 C98.5 33 99 35.8 96 38 C91.5 41.2 81.5 44 74.5 42.5 C71.5 41.8 71.2 39 73 36 Z"
          fill="#b87d63"
          opacity="0.22"
          transform="translate(-0.8 2.2)"
        />
        <path
          d="M73 35.5 C76.8 27 85 17 96 13.2 C99.8 12 102 15 99.6 19 C104 18.2 106.5 21 104.2 25.2 C102.5 28.4 98.8 30.2 95 31.2 C98.4 32.4 98.6 35.6 95.2 37.8 C90.4 40.9 80.5 43.2 73.8 41.5 C70.8 40.7 70.8 38.2 73 35.5 Z"
          fill="#f8fbff"
          stroke="#a8b7cc"
          stroke-width="1.05"
          stroke-linejoin="round"
        />
        <path
          d="M74.8 40.4 C81.2 41.8 89.8 39.8 94.4 36.8 C96.4 35.4 96.4 33.4 94.2 32.2 C90 34.4 82.8 37 76.2 38 Z"
          fill="#dde6f3"
        />
        <path
          d="M99 19.2 C94 21.8 87 26.2 80.8 31.2"
          fill="none"
          stroke="#c5d1e2"
          stroke-width="0.95"
          stroke-linecap="round"
        />
        <path
          d="M94.5 31 C89 32.8 82.5 34.8 77.5 36.4"
          fill="none"
          stroke="#c5d1e2"
          stroke-width="0.95"
          stroke-linecap="round"
        />
        <path
          d="M72.6 35.8 C74.4 32.2 78.6 30.5 82 32.2 C83.8 33.2 83.6 36.8 81 38.8 C78 41 73.2 41.2 71.8 38.8 C71.2 37.8 71.8 36.8 72.6 35.8 Z"
          fill="#ffffff"
          stroke="#c9d4e4"
          stroke-width="0.65"
        />
        <path
          d="M76.5 32.4 C81 24.8 88.2 17.5 95.8 15"
          fill="none"
          stroke="#ffffff"
          stroke-width="1.35"
          stroke-linecap="round"
          opacity="0.95"
        />
      </g>
    {/if}

    {#if accessories.includes('sunglasses')}
      <g class="acc acc-sunglasses" aria-hidden="true">
        <path d="M14.2 57.6 L10.6 55.2" fill="none" stroke="#23202a" stroke-width="2.2" stroke-linecap="round" />
        <path d="M62.4 66.6 C66.8 65.2 70.6 63.2 73.6 59.8" fill="none" stroke="#23202a" stroke-width="2.4" stroke-linecap="round" />
        <path d="M63 65.6 C67 64.3 70.4 62.4 73 59.4" fill="none" stroke="#7c778b" stroke-width="0.65" stroke-linecap="round" opacity="0.55" />
        <path d="M30.5 60.4 C34.8 59.4 40 60.4 44.2 62.6" fill="none" stroke="#23202a" stroke-width="2.8" stroke-linecap="round" />
        <path d="M31.2 59.5 C35 58.6 39.6 59.6 43.4 61.5" fill="none" stroke="#6d677a" stroke-width="0.65" stroke-linecap="round" opacity="0.48" />
        <g transform="translate(22.6 60.2) rotate(11.4)">
          <path
            d="M-8.8 -4.4 C-8.8 -6.4 -5 -7.2 0 -7.2 C5 -7.2 8.8 -6.4 8.8 -4.4 C9.1 1.6 6.8 6.6 0.4 6.8 C-6.2 6.8 -8.9 2.2 -8.8 -4.4 Z"
            fill="#26232e"
          />
          <path
            d="M-7.1 -3.8 C-7.1 -5.1 -3.9 -5.6 0 -5.6 C3.9 -5.6 7.1 -5.1 7.1 -3.8 C7.3 1.2 5.4 5.1 0.3 5.2 C-4.8 5.2 -7.2 1.6 -7.1 -3.8 Z"
            fill="#161620"
          />
          <path d="M-5.2 2.4 L-1.2 -4.6 L1 -4.6 L-3.2 3.2 Z" fill="#a8b4d8" opacity="0.22" />
          <path d="M-1.2 4 L3.4 -4.4 L4.6 -4.1 L0.1 4.3 Z" fill="#a8b4d8" opacity="0.14" />
          <path d="M-6.4 -5.8 C-2.6 -6.5 2.4 -6.5 6.4 -5.8" fill="none" stroke="#857f96" stroke-width="0.9" stroke-linecap="round" opacity="0.58" />
          <circle cx="-7.5" cy="-3.4" r="0.7" fill="#d8d2e2" opacity="0.75" />
        </g>
        <g transform="translate(52.6 66.4) rotate(11.4)">
          <path
            d="M-9.8 -4.8 C-9.8 -7.1 -5.6 -7.9 0 -7.9 C5.6 -7.9 9.8 -7.1 9.8 -4.8 C10.1 1.8 7.5 7.2 0.4 7.5 C-6.8 7.5 -9.9 2.4 -9.8 -4.8 Z"
            fill="#26232e"
          />
          <path
            d="M-7.9 -4.1 C-7.9 -5.5 -4.4 -6.1 0 -6.1 C4.4 -6.1 7.9 -5.5 7.9 -4.1 C8.1 1.4 6 5.6 0.3 5.8 C-5.4 5.8 -8 1.8 -7.9 -4.1 Z"
            fill="#161620"
          />
          <path d="M-5.8 2.6 L-1.4 -5 L1.1 -5 L-3.6 3.6 Z" fill="#b4c0e4" opacity="0.24" />
          <path d="M-1.3 4.4 L3.8 -4.8 L5.2 -4.5 L0.2 4.8 Z" fill="#b4c0e4" opacity="0.15" />
          <path d="M-7.2 -6.3 C-3 -7.1 2.8 -7.1 7.2 -6.3" fill="none" stroke="#8f89a0" stroke-width="1" stroke-linecap="round" opacity="0.62" />
          <circle cx="8.2" cy="-3.7" r="0.8" fill="#ded8e8" opacity="0.8" />
        </g>
      </g>
    {/if}

    {#if accessories.includes('scarf')}
      <g class="acc acc-scarf" aria-hidden="true">
        <path
          d="M14.2 91.5 C23.8 100.2 40.8 102.8 56.2 98.4 C62.8 96.5 67.6 93.4 70.6 89.6 C66.2 91 60.4 92.6 54.6 93.6 C40 96.2 25.4 94.2 16.6 89.4 Z"
          fill="#68241d"
          opacity="0.18"
          transform="translate(0 2.2)"
        />
        <path
          d="M25.6 96.8 C25.6 101.6 26.2 106 27.2 110.2 L34.6 109.4 C34.2 105.2 33.4 101 32.4 96.8 Z"
          fill="#a63030"
          stroke="#7b1e21"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M26.3 102 L33.4 101.4" fill="none" stroke="#fff2dc" stroke-width="2.1" opacity="0.92" />
        <path d="M26.9 106.4 L34.1 105.8" fill="none" stroke="#fff2dc" stroke-width="1.9" opacity="0.9" />
        <g fill="none" stroke-linecap="round" stroke-width="1.15">
          <path d="M27.8 110.4 L28 113.5" stroke="#fff2dc" />
          <path d="M30.1 110.1 L30.5 113.4" stroke="#a63030" />
          <path d="M32.4 109.8 L32.9 113.1" stroke="#fff2dc" />
          <path d="M34.2 109.6 L34.8 112.6" stroke="#a63030" />
        </g>
        <path
          d="M17.2 94 C15.4 98.8 14.4 103.6 14.4 108.8 L23.4 109.4 C24 104 24.4 99.4 24 94.6 Z"
          fill="#cb423e"
          stroke="#8b2524"
          stroke-width="0.75"
          stroke-linejoin="round"
        />
        <path d="M15.6 99.6 L23.9 100.2" fill="none" stroke="#fff3e0" stroke-width="2.5" />
        <path d="M14.8 104.8 L23.6 105.4" fill="none" stroke="#fff3e0" stroke-width="2.3" />
        <g fill="none" stroke-linecap="round" stroke-width="1.2">
          <path d="M15 109.2 L14.3 112.8" stroke="#fff3e0" />
          <path d="M17.3 109.4 L17.1 113.1" stroke="#cb423e" />
          <path d="M19.5 109.6 L19.6 113.2" stroke="#fff3e0" />
          <path d="M21.7 109.6 L22.1 112.9" stroke="#cb423e" />
          <path d="M23.2 109.6 L23.8 112.6" stroke="#fff3e0" />
        </g>
        <path
          d="M14.8 88.2 C22.4 92.6 33.4 94.6 46.8 92.8 C55.6 91.6 62.8 89.2 67.6 86 C70.4 84.2 73 86.2 72.2 89.8 C71.2 94.2 61.6 99.2 47.4 101 C32.8 102.8 20.6 100.2 14.2 95 C11.4 92.8 12 86.6 14.8 88.2 Z"
          fill="#cb423e"
          stroke="#8b2524"
          stroke-width="0.9"
          stroke-linejoin="round"
        />
        <path d="M30.2 92.4 L28.4 100.6" fill="none" stroke="#fff3e0" stroke-width="3.6" stroke-linecap="butt" opacity="0.95" />
        <path d="M46.6 92.6 L47 100.8" fill="none" stroke="#fff3e0" stroke-width="3.8" stroke-linecap="butt" opacity="0.95" />
        <path d="M61.4 89.4 L63.8 96.4" fill="none" stroke="#fff3e0" stroke-width="3.4" stroke-linecap="butt" opacity="0.95" />
        <path
          d="M15.8 89.8 C23.4 94 34 95.8 46.8 94 C55.2 92.8 62.2 90.6 67.4 87.6"
          fill="none"
          stroke="#f4a18f"
          stroke-width="1.35"
          stroke-linecap="round"
          opacity="0.58"
        />
        <path
          d="M14.8 94.2 C21.8 99.2 33.4 101.4 47.2 99.6 C58.6 98.2 67.6 94 70.8 89.8"
          fill="none"
          stroke="#8b2524"
          stroke-width="1.2"
          stroke-linecap="round"
          opacity="0.3"
        />
        <path
          d="M16 91.6 C18.2 89.2 23.6 89.8 26.8 92.6 C28 93.6 27.4 96.8 25.2 97.6 C21.8 98.8 17.8 98 16 95.6 C15 94.2 15.2 92.6 16 91.6 Z"
          fill="#d84f49"
          stroke="#8b2524"
          stroke-width="0.75"
        />
        <path
          d="M18 91.8 C20.2 90.8 23.4 91.2 25.6 92.8"
          fill="none"
          stroke="#f6afa0"
          stroke-width="1"
          stroke-linecap="round"
          opacity="0.72"
        />
      </g>
    {/if}

    {#if accessories.includes('guitar')}
      <g class="acc acc-guitar" aria-hidden="true">
        <g transform="translate(64 87) rotate(-32) scale(0.86)">
          <path
            d="M-24 -7.2 C-27 -3.4 -27.2 3.4 -24 7.6 C-20.4 12.2 -13.6 14.8 -8.2 12.8 C-4.2 11.4 -2.2 8.8 1.2 9.2 C5 9.6 8.2 13.8 12.2 13 C14.6 12.5 14.2 9.6 11.6 7.8 C9.8 6.4 9.6 4.4 10.6 3 L10.6 -3 C9.6 -4.6 10.4 -6.6 13.4 -8.2 C16.6 -9.8 16.8 -12.6 14.4 -13.6 C11.4 -14.8 7.8 -10.4 3.2 -9.4 C-0.8 -8.6 -3.8 -11 -7.6 -12.6 C-13.2 -14.8 -20.2 -12.2 -24 -7.2 Z"
            fill="#7d4a34"
            opacity="0.22"
            transform="translate(-1 2.4)"
          />
          <rect x="8.5" y="-3" width="38.5" height="6" rx="0.9" fill="#d9b27a" stroke="#5b3a1c" stroke-width="0.65" />
          <path
            d="M45.5 -3.4 L51 -5.6 C54 -6.4 58.6 -5.2 59.4 -2.6 C60 -0.8 57.6 1.2 54 2.2 L45.5 2.8 Z"
            fill="#d9b27a"
            stroke="#5b3a1c"
            stroke-width="0.68"
            stroke-linejoin="round"
          />
          <g fill="#e6ecf4" stroke="#5a6575" stroke-width="0.4">
            <circle cx="48.2" cy="-5.6" r="0.9" />
            <circle cx="50.4" cy="-6.4" r="0.9" />
            <circle cx="52.6" cy="-6.8" r="0.9" />
            <circle cx="54.8" cy="-6.7" r="0.9" />
            <circle cx="57" cy="-6" r="0.9" />
            <circle cx="58.8" cy="-4.7" r="0.9" />
          </g>
          <ellipse cx="48.6" cy="-0.4" rx="1.6" ry="0.7" fill="#2c2420" />
          <path
            d="M-24 -7.2 C-27 -3.4 -27.2 3.4 -24 7.6 C-20.4 12.2 -13.6 14.8 -8.2 12.8 C-4.2 11.4 -2.2 8.8 1.2 9.2 C5 9.6 8.2 13.8 12.2 13 C14.6 12.5 14.2 9.6 11.6 7.8 C9.8 6.4 9.6 4.4 10.6 3 L10.6 -3 C9.6 -4.6 10.4 -6.6 13.4 -8.2 C16.6 -9.8 16.8 -12.6 14.4 -13.6 C11.4 -14.8 7.8 -10.4 3.2 -9.4 C-0.8 -8.6 -3.8 -11 -7.6 -12.6 C-13.2 -14.8 -20.2 -12.2 -24 -7.2 Z"
            fill="#245c82"
            stroke="#143248"
            stroke-width="1"
            stroke-linejoin="round"
          />
          <path
            d="M-25 3.6 C-24.2 8.4 -19.8 12.6 -13.8 13 C-9.2 13.2 -5.8 11.2 -3.2 8.8 C0.2 7.8 4.4 8.6 8.4 11.6 C10.6 12.6 13 12 13.4 10.6 C11.6 11.6 8.8 10.2 5.4 7.8 C1.6 5.6 -2.6 6.2 -5.8 8.6 C-9.4 11 -14.6 12 -19 10 C-22 8.6 -24.2 6.2 -25 3.6 Z"
            fill="#163b56"
            opacity="0.72"
          />
          <path
            d="M-21 -6.6 C-17.8 -11.2 -11.4 -12 -6.8 -9.6 C-3 -7.8 0.8 -7 4.8 -8 C8.8 -9 11.4 -12 13.8 -11.6"
            fill="none"
            stroke="#75b6dc"
            stroke-width="1.35"
            stroke-linecap="round"
            opacity="0.72"
          />
          <path
            d="M-9.2 -7.4 C-3.2 -8.2 3.8 -7.2 8.8 -4.4 L9.2 3.6 C5.2 5.2 1.8 7.8 -1.8 9.2 C-6.4 10.8 -11.6 10.8 -14.4 8.8 C-16.2 7.4 -14.8 4.6 -12.8 3.6 L-12.8 -3.8 C-12.2 -5.8 -11 -7 -9.2 -7.4 Z"
            fill="#f8f4eb"
            stroke="#c9c0ae"
            stroke-width="0.6"
            stroke-linejoin="round"
          />
          <rect x="-8.6" y="-4.6" width="3.2" height="9.2" rx="1.1" fill="#2c2f38" stroke="#c8d0dc" stroke-width="0.65" />
          <rect x="-2.4" y="-4.6" width="2.8" height="9.2" rx="1" fill="#d9dfe8" stroke="#6c7686" stroke-width="0.55" />
          <rect x="3.6" y="-4.4" width="3.1" height="8.8" rx="1" fill="#2c2f38" stroke="#c8d0dc" stroke-width="0.65" />
          <g fill="#f0f4fa" opacity="0.85">
            <circle cx="-7" cy="-2.6" r="0.45" />
            <circle cx="-7" cy="0" r="0.45" />
            <circle cx="-7" cy="2.6" r="0.45" />
            <circle cx="5.1" cy="-2.4" r="0.45" />
            <circle cx="5.1" cy="0" r="0.45" />
            <circle cx="5.1" cy="2.4" r="0.45" />
          </g>
          <rect x="-17.8" y="-5.4" width="4.4" height="10.8" rx="1.2" fill="#cdd5e0" stroke="#4d5766" stroke-width="0.6" />
          <path d="M-15.6 -4.2 V4.2" fill="none" stroke="#46505e" stroke-width="0.9" stroke-linecap="round" />
          <path d="M-16.8 5 C-19.6 7.4 -21.8 8.2 -23.4 7.8" fill="none" stroke="#dde4ee" stroke-width="0.85" stroke-linecap="round" />
          <circle cx="-23.6" cy="7.8" r="0.85" fill="#f8f4eb" stroke="#6d7686" stroke-width="0.35" />
          <g fill="#f4efe4" stroke="#857d70" stroke-width="0.45">
            <circle cx="-11.4" cy="7.6" r="1.45" />
            <circle cx="-7.2" cy="7.8" r="1.35" />
          </g>
          <path d="M-3 7.1 L-1.2 8.4" fill="none" stroke="#2d3138" stroke-width="0.9" stroke-linecap="round" />
          <circle cx="-1" cy="8.6" r="0.7" fill="#f8f4eb" stroke="#6c7482" stroke-width="0.3" />
          <ellipse cx="-21.4" cy="5.4" rx="2.2" ry="1.2" fill="#cfd6e0" stroke="#535d6c" stroke-width="0.4" transform="rotate(-24 -21.4 5.4)" />
          <circle cx="-26.4" cy="0" r="0.95" fill="#e6ecf4" stroke="#5a6575" stroke-width="0.35" />
          <rect x="9.6" y="-2.4" width="36.2" height="4.8" rx="0.6" fill="#3a281c" />
          <g fill="none" stroke="#e4e8f0" stroke-width="0.5" opacity="0.76">
            <path d="M14.4 -2.4 V2.4" />
            <path d="M18.6 -2.4 V2.4" />
            <path d="M22.8 -2.4 V2.4" />
            <path d="M26.8 -2.4 V2.4" />
            <path d="M30.6 -2.4 V2.4" />
            <path d="M34.2 -2.4 V2.4" />
            <path d="M37.8 -2.4 V2.4" />
            <path d="M41.2 -2.4 V2.4" />
          </g>
          <g fill="#f5efe2" opacity="0.8">
            <circle cx="20.7" cy="0" r="0.6" />
            <circle cx="28.7" cy="0" r="0.6" />
            <circle cx="36" cy="0" r="0.6" />
          </g>
          <rect x="44.8" y="-2.8" width="1.4" height="5.6" rx="0.4" fill="#f7f1e3" />
          <g fill="none" stroke="#f7f9fc" stroke-width="0.36" opacity="0.9">
            <path d="M-15.4 -2.1 L45.6 -1.8" />
            <path d="M-15.4 -0.7 L45.6 -0.6" />
            <path d="M-15.4 0.7 L45.6 0.6" />
            <path d="M-15.4 2.1 L45.6 1.8" />
          </g>
        </g>
      </g>
    {/if}

    {#if accessories.includes('halo')}
      <g class="acc acc-halo" aria-hidden="true">
        <g transform="translate(39 15.5)">
          <ellipse cx="0" cy="0" rx="16.5" ry="4.1" fill="none" stroke="#ffd85e" stroke-width="7.6" opacity="0.16" />
          <ellipse cx="0" cy="0" rx="16.5" ry="4.1" fill="none" stroke="#ffe072" stroke-width="5.2" opacity="0.22" />
          <ellipse cx="0" cy="0" rx="16.5" ry="4.1" fill="none" stroke="#c88912" stroke-width="3.6" />
          <ellipse cx="0" cy="-0.2" rx="16.5" ry="4.1" fill="none" stroke="#f6c232" stroke-width="2.7" />
          <path
            d="M-13.2 -2.2 C-7.5 -4.3 6.2 -4.4 12.8 -2.1"
            fill="none"
            stroke="#fff9d6"
            stroke-width="1.1"
            stroke-linecap="round"
            opacity="0.95"
          />
          <path
            d="M-11.2 2.9 C-5.5 4.1 5.5 4.1 11.2 2.9"
            fill="none"
            stroke="#fff3b5"
            stroke-width="0.7"
            stroke-linecap="round"
            opacity="0.6"
          />
          <path d="M18.8 -3.8 l0.9 2.1 2.1 0.9 -2.1 0.9 -0.9 2.1 -0.9 -2.1 -2.1 -0.9 2.1 -0.9z" fill="#fff7cc" opacity="0.95" />
          <circle cx="-18.6" cy="-1.2" r="0.95" fill="#fff8d6" opacity="0.88" />
        </g>
      </g>
    {/if}
  </svg>
</div>

<style>
  .pig {
    width: 100%;
    height: auto;
    line-height: 0;
  }

  svg {
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .pig-eye {
    transform-box: fill-box;
    transform-origin: center;
    animation: pig-blink 5.6s ease-in-out infinite;
  }

  .acc-halo {
    transform-box: fill-box;
    transform-origin: center;
    animation: halo-float 3.6s ease-in-out infinite;
  }

  @keyframes pig-blink {
    0%,
    90%,
    100% {
      transform: scaleY(1);
    }
    94% {
      transform: scaleY(0.12);
    }
  }

  @keyframes halo-float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-2.4px);
    }
  }
</style>
