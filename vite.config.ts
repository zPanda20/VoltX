import { defineConfig } from 'vite';

// Relative addresses, so the page works under /VoltX/ on GitHub Pages.
// Two pages: index.html is the plain viewer, race.html the broadcast.
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 6000, rollupOptions: { input: ['index.html', 'race.html'] } } });
