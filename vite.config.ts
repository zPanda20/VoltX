import { defineConfig } from 'vite';

// Relative addresses, so the page works under /VoltX/ on GitHub Pages.
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 6000 } });
