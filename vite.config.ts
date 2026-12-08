import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the built game works both locally and on
  // GitHub Pages (served from /<repo>/, not the site root)
  base: './',
  server: {
    port: 3000,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
