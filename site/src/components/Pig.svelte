<script lang="ts">
  import type { AccessoryId } from '../lib/content';

  let { accessories = [] }: { accessories?: AccessoryId[] } = $props();
</script>

<!--
  基础侧身猪图形取自 googlefonts/noto-emoji 2D/svg/emoji_u1f416.svg
  (Copyright 2013 Google, Inc.)，保留 Apache License 2.0 授权；
  睫毛/饰品/动画为本项目新增。详见仓库 ASSETS-LICENSE.md。
-->
<div class="pig">
  <svg viewBox="0 0 128 128" role="img" aria-label="小猪群友">
    {#if accessories.includes('wings')}
      <g class="acc acc-wings">
        <path
          d="M64 32 C54 26 47 15 47 3 C56 9 65 11 74 11 C69 18 68 25 72 30 Z"
          fill="#fffdf7"
          stroke="#c9a67c"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path
          d="M57 25 C54 18 56 11 60 6 M63 27 C61 20 64 14 69 11"
          fill="none"
          stroke="#e2c8a6"
          stroke-width="1.3"
          stroke-linecap="round"
        />
        <path
          d="M74 30 C78 19 89 10 104 7 C99 15 100 21 105 25 C94 26 85 30 80 36 Z"
          fill="#f7ecd9"
          stroke="#c9a67c"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path
          d="M80 26 C83 20 89 15 96 13 M86 29 C89 24 95 21 101 20"
          fill="none"
          stroke="#e2c8a6"
          stroke-width="1.3"
          stroke-linecap="round"
        />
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

    {#if accessories.includes('scarf')}
      <g class="acc acc-scarf">
        <path
          d="M49 88 C57 97 70 97 79 88 C83 85 84 79 82 75 C74 84 61 86 52 80 Z"
          fill="#c96f4a"
          stroke="#9e4f30"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <path
          d="M53 85 C61 91 71 90 78 83"
          fill="none"
          stroke="#f0c9a4"
          stroke-width="1.8"
          stroke-linecap="round"
          opacity="0.85"
        />
        <path
          d="M73 90 C77 98 78 106 76 113 L86 113 C87 105 85 96 82 88 Z"
          fill="#b85c3a"
          stroke="#9e4f30"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <path
          d="M78 108 L84 107 M78 112 L85 111"
          fill="none"
          stroke="#f0c9a4"
          stroke-width="1.3"
          stroke-linecap="round"
          opacity="0.75"
        />
      </g>
    {/if}

    {#if accessories.includes('guitar')}
      <g class="acc acc-guitar">
        <path d="M88 67 L110 44" stroke="#7c4a2c" stroke-width="6.5" stroke-linecap="round" />
        <rect
          x="104"
          y="35"
          width="13"
          height="9"
          rx="3"
          transform="rotate(44 110.5 39.5)"
          fill="#5a3520"
        />
        <ellipse
          cx="78"
          cy="79"
          rx="22"
          ry="16.5"
          transform="rotate(-34 78 79)"
          fill="#c96f4a"
          stroke="#7c4a2c"
          stroke-width="2.2"
        />
        <circle cx="74" cy="74" r="5.6" fill="#4f2d1c" />
        <path d="M66 80 L72 86" stroke="#7c4a2c" stroke-width="3" stroke-linecap="round" />
        <path
          d="M71 71 L107 43 M73 74 L109 46 M75 77 L110 49"
          stroke="#f6e7cd"
          stroke-width="0.9"
          opacity="0.75"
        />
      </g>
    {/if}

    {#if accessories.includes('sunglasses')}
      <g class="acc acc-sunglasses">
        <path
          d="M33 61.5 Q38 62 42.5 64.5"
          fill="none"
          stroke="#2b2926"
          stroke-width="3"
          stroke-linecap="round"
        />
        <path
          d="M62 64.5 L75 57"
          fill="none"
          stroke="#2b2926"
          stroke-width="3"
          stroke-linecap="round"
        />
        <ellipse cx="23" cy="60" rx="11" ry="8" transform="rotate(8 23 60)" fill="#2b2926" />
        <ellipse cx="52.5" cy="66" rx="11" ry="8" transform="rotate(8 52.5 66)" fill="#2b2926" />
        <path
          d="M17 57.5 Q21 55.5 25 56.5"
          fill="none"
          stroke="#f6e7cd"
          stroke-width="1.6"
          stroke-linecap="round"
          opacity="0.55"
        />
        <path
          d="M46.5 63.5 Q50.5 61.5 54.5 62.5"
          fill="none"
          stroke="#f6e7cd"
          stroke-width="1.6"
          stroke-linecap="round"
          opacity="0.55"
        />
      </g>
    {/if}

    {#if accessories.includes('halo')}
      <g class="acc acc-halo">
        <ellipse cx="42" cy="12" rx="21" ry="5.4" fill="none" stroke="#f3c04f" stroke-width="6" opacity="0.32" />
        <ellipse cx="42" cy="12" rx="21" ry="5.4" fill="none" stroke="#d9a441" stroke-width="2.8" />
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

  .acc-wings path {
    transform-box: fill-box;
    transform-origin: bottom left;
    animation: wing-flap 1.9s ease-in-out infinite;
  }

  .acc-wings path:last-child {
    animation-delay: -0.25s;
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

  @keyframes wing-flap {
    0%,
    100% {
      transform: rotate(0deg);
    }
    50% {
      transform: rotate(-9deg);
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
