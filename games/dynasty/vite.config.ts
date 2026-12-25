import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Dynasty builds into dist/dynasty/, so the site serves it at /tabletop/dynasty/.
// `base: './'` keeps every asset path relative, so the folder works wherever it's hosted.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  base: './',
  plugins: [react()],
  resolve: { alias: { '@shared': here('../../shared') } },
  server: { fs: { allow: [here('../..')] } },
  build: { outDir: here('../../dist/dynasty'), emptyOutDir: true },
});
