import path from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/design-system/setupTests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['src/lib/orbit.test.ts', 'node_modules/**'],
  },
});
