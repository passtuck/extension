import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    emptyOutDir: false,
    sourcemap: false,
    lib: { entry: 'src/content/index.ts', formats: ['iife'], name: 'passtuckContent', fileName: () => 'content.js' },
  },
});
