import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Viele Tests rechnen Netze, Bewegungen und Klänge durch: Der Rechner bei GitHub darf dafür länger brauchen
    testTimeout: 30_000,
  },
});
