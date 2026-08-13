import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}'],
    exclude: ['node_modules', 'dist'],
    setupFiles: ['./test/setup-env.ts'],
    // Each file boots its own in-memory database; run them serially so the
    // shared module-level driver singleton is never raced.
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    coverage: {
      reporter: ['text', 'html', 'lcov', 'json-summary', 'json'],
      exclude: [
        'node_modules/',
        'dist/',
        'test/',
        'drizzle/',
        '**/*.d.ts',
        'drizzle.config.ts',
        'vitest.config.ts',
        'src/db/seed/**',
      ],
    },
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
})
