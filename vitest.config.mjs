import { defineConfig } from 'vitest/config';

// Integration tests on real PostgreSQL, Redis and RabbitMQ started by Testcontainers (T74).
// Needs Docker. Run with `pnpm test:containers` after `pnpm build`.
export default defineConfig({
  test: {
    include: ['tests/containers/**/*.test.mjs'],
    testTimeout: 120000,
    hookTimeout: 180000,
    fileParallelism: false,
  },
});
