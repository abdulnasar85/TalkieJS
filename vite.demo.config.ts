import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: resolve(import.meta.dirname, 'demo'),
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^talkiejs\/react$/,
        replacement: resolve(import.meta.dirname, 'src/react/index.tsx'),
      },
      {
        find: /^talkiejs$/,
        replacement: resolve(import.meta.dirname, 'src/index.ts'),
      },
    ],
  },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: resolve(import.meta.dirname, 'demo/dist'),
    emptyOutDir: true,
  },
});
