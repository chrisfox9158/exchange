import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The landing page builds into dist/ itself. It must build first: each game then adds its own
// folder beside it (dist/exchange/, …) without touching the rest.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  base: './',
  build: { outDir: here('../dist'), emptyOutDir: true },
});
