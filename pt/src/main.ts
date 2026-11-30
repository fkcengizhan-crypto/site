import '@fontsource-variable/inter';
import './theme.css';
import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('#app bulunamadı');

const instance = mount(App, { target });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const url = `${import.meta.env.BASE_URL}sw.js`;
    void navigator.serviceWorker.register(url).catch(() => {
      // Service worker desteklenmiyorsa uygulama normal çalışır.
    });
  });
}

export default instance;
