/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages (/frameforge/) and locally.
export default defineConfig({
  base: './',
  plugins: [react()],
  // three.js, React and Base UI go into their own chunks (they change less often than the app,
  // so they stay cached); the PDF report, the command palette and the phone bottom sheet are
  // separate chunks loaded on demand.
  build: {
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three/')) return 'three';
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('node_modules/@base-ui/') || id.includes('node_modules/@floating-ui/'))
            return 'base-ui';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/solver/**/*.ts',
        'src/solver3d/**/*.ts',
        'src/design-codes/**/*.ts',
        'src/import/**/*.ts',
      ],
      exclude: ['**/*.test.ts', '**/index.ts', '**/types.ts', '**/contract.ts'],
      reporter: ['text', 'json-summary', 'html'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 80 },
    },
  },
});
