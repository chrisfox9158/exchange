import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Exchange builds into dist/exchange/, so the site serves it at /tabletop/exchange/.
// `base: './'` keeps every asset path relative, so the folder works wherever it's hosted.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  base: './',
  plugins: [react()],
  resolve: { alias: { '@shared': here('../../shared') } },
  server: { fs: { allow: [here('../..')] } },
  build: { outDir: here('../../dist/exchange'), emptyOutDir: true },
});
