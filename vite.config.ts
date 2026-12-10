import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { manifest } from './src/manifest';

const emitManifest = (): Plugin => ({
  name: 'extension-manifest',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest, null, 2) });
  },
});

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: '',
  plugins: [react(), emitManifest()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { dedupe: ['react', 'react-dom', 'hash-wasm'] },
  test: { environment: 'happy-dom', environmentOptions: { happyDOM: { url: 'https://github.com/login' } } },
  build: {
    target: 'es2022',
    sourcemap: false,
    modulePreload: false,
    rollupOptions: {
      input: { popup: 'popup.html', qr: 'qr.html', background: 'src/background/index.ts' },
      output: { entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js') },
    },
  },
});
