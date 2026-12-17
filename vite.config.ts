import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `base: './'` lets the built site run from any folder, including GitHub Pages' /exchange/ path.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
