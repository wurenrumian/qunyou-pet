<script lang="ts">
  interface Props {
    art: string;
    mask?: string;
    class?: string;
    label?: string;
  }

  let { art, mask = '', class: className = '', label = '' }: Props = $props();

  type TokenCode = ' ' | 'm' | 'p' | 'a' | 'g' | 's' | 'c';

  interface Run {
    code: TokenCode;
    text: string;
  }

  const VALID_CODES = new Set<string>(['m', 'p', 'a', 'g', 's', 'c']);

  const lines = $derived.by(() => {
    const artLines = art.split('\n');
    const maskLines = mask ? mask.split('\n') : [];
    return artLines.map((line, rowIndex): Run[] => {
      const mLine = maskLines[rowIndex] ?? '';
      const chars = [...line];
      const mChars = [...mLine];
      const runs: Run[] = [];
      for (let i = 0; i < chars.length; i += 1) {
        const raw = mChars[i] ?? ' ';
        const code: TokenCode = VALID_CODES.has(raw) ? (raw as TokenCode) : ' ';
        const prev = runs[runs.length - 1];
        if (prev && prev.code === code) {
          prev.text += chars[i];
        } else {
          runs.push({ code, text: chars[i] });
        }
      }
      return runs;
    });
  });
</script>

<div class={['ascii-frame', className]} aria-hidden="true">
  {#if label}
    <span class="ascii-tag">{label}</span>
  {/if}
  <pre class="ascii-pre">{#each lines as runs, r (r)}{#each runs as run, i (i)}{#if run.code === ' '}{run.text}{:else}<span class={`t-${run.code}`}>{run.text}</span>{/if}{/each}{#if r < lines.length - 1}{'\n'}{/if}{/each}</pre>
</div>

<style>
  .ascii-frame {
    position: relative;
    border-radius: 12px;
    border: 1px solid var(--border);
    background-color: var(--bg-soft);
    background-image: radial-gradient(
      color-mix(in srgb, var(--border-strong) 55%, transparent) 0.85px,
      transparent 0.85px
    );
    background-size: 14px 14px;
    overflow-x: auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ascii-tag {
    position: absolute;
    top: 8px;
    right: 11px;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--muted);
    opacity: 0.72;
    pointer-events: none;
    user-select: none;
  }

  .ascii-pre {
    margin: 0;
    color: var(--heading);
    font-family: var(--font-mono);
    font-variant-ligatures: none;
    font-feature-settings: 'liga' 0, 'calt' 0;
    white-space: pre;
    line-height: 1.3;
    letter-spacing: 0;
    user-select: none;
  }

  .t-m {
    color: var(--muted);
    opacity: 0.72;
  }

  .t-p {
    color: var(--rose);
  }

  .t-a {
    color: var(--terracotta);
    font-weight: 700;
  }

  .t-g {
    color: var(--gold);
    font-weight: 700;
  }

  .t-s {
    color: var(--sage);
    font-weight: 700;
  }

  .t-c {
    color: var(--ascii-electric);
    font-weight: 700;
  }
</style>
