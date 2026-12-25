import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// One test run covers every game and the shared code.
export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  test: { include: ['games/*/test/**/*.test.ts', 'shared/**/*.test.ts'], setupFiles: ['./vitest.setup.ts'] },
});
