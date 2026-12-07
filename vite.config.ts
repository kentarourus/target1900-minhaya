import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pwaBundlePlugin } from './vite-plugin-pwa-bundle.ts';

export default defineConfig({
  base: './',
  plugins: [react(), pwaBundlePlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
  },
});
