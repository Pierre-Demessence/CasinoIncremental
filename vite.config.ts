import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const brand = JSON.parse(readFileSync(resolve(import.meta.dirname, 'brand.json'), 'utf8')) as { name: string };

export default defineConfig({
  plugins: [
    {
      name: 'inject-brand',
      transformIndexHtml: (html: string) => html.replaceAll('%APP_NAME%', () => brand.name),
    },
  ],
  build: {
    // three.js alone is about 600 kB and the first frame needs it, so splitting it out would not help.
    chunkSizeWarningLimit: 700,
  },
  resolve: {
    // Resolves the `@/*` alias from tsconfig.json `paths`, the single source of truth.
    tsconfigPaths: true,
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
        },
      },
    ],
    coverage: {
      exclude: ['src/**/*.test.ts', 'src/main.ts', 'src/bench.ts'],
      include: ['src/**/*.ts'],
      provider: 'v8',
    },
  },
});
