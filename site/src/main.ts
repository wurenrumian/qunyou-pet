import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

function initTheme(): void {
  try {
    const saved = localStorage.getItem('qunyou-theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    }
  } catch {
    // localStorage 不可用时回退到系统主题
  }
}

initTheme();

const target = document.getElementById('app');
if (!target) throw new Error('#app not found');

mount(App, { target });
