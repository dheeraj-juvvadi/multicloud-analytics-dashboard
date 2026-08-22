import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    server: {
      deps: {
        inline: [/\/server\//],
        moduleDirectories: ['node_modules', 'server/node_modules'],
      },
    },
    resolve: {
      preserveSymlinks: false,
    },
  },
});
