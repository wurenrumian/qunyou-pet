import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages 项目页地址：https://wurenrumian.github.io/qunyou-pet/
export default defineConfig({
  base: '/qunyou-pet/',
  plugins: [svelte()],
  build: {
    target: 'es2022'
  }
});
