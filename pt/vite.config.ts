import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Yerelde base "/", GitHub Pages'te "/site/" (CI'da VITE_BASE ile verilir).
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [svelte()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
