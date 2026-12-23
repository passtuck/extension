import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    emptyOutDir: false,
    sourcemap: false,
    lib: { entry: 'src/page/index.ts', formats: ['iife'], name: 'passtuckPage', fileName: () => 'page.js' },
  },
});
