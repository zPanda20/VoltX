import { defineConfig } from 'vite';

// Relative addresses, so the page works under /VoltX/ on GitHub Pages.
// index.html is the broadcast, and so is race.html, its first address. viewer.html is the plain viewer, for checks.
// garage.html shows every car.
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 6000, rollupOptions: { input: ['index.html', 'race.html', 'viewer.html', 'garage.html'] } } });
