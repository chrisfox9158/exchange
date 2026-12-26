import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// One test run covers every game and the shared code. Simulations take several times longer on GitHub's machines,
// so a test gets 30 seconds unless it asks for more.
export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  test: { include: ['games/*/test/**/*.test.ts', 'shared/**/*.test.ts'], setupFiles: ['./vitest.setup.ts'], testTimeout: 30_000 },
});
