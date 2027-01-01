<script lang="ts">
  import Header from './components/Header.svelte';
  import Hero from './components/Hero.svelte';
  import Features from './components/Features.svelte';
  import LongPress from './components/LongPress.svelte';
  import Accessories from './components/Accessories.svelte';
  import Music from './components/Music.svelte';
  import Download from './components/Download.svelte';
  import Footer from './components/Footer.svelte';
</script>

<a class="skip-link" href="#main">跳到主要内容</a>
<Header />
<main id="main">
  <Hero />
  <Features />
  <LongPress />
  <Accessories />
  <Music />
  <Download />
</main>
<Footer />

<style>
  .skip-link {
    position: absolute;
    left: 16px;
    top: -60px;
    z-index: 100;
    padding: 9px 16px;
    border-radius: 999px;
    background: var(--terracotta);
    color: var(--on-accent);
    font-weight: 700;
    font-size: 0.88rem;
    text-decoration: none;
    transition: top 0.18s ease;
  }

  .skip-link:focus {
    top: 12px;
  }
</style>
