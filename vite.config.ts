import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { webbapp } from './scripts/webbapp';

export default defineConfig({
  base: './',
  plugins: [preact(), webbapp()],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 2000 },
});
