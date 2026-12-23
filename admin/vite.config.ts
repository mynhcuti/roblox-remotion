import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  resolve: {dedupe: ['three']},
  plugins: [react(), tailwindcss()],
  server: {
    fs: {allow: ['.', '../src/animation','../explainer-video/factory','../explainer-video/core/runtime']},
    port: 5175,
    proxy: {
      '/api': 'http://localhost:4173',
      '/media': 'http://localhost:4173',
    },
  },
});
