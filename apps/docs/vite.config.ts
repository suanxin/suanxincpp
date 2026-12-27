import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  resolve: {
    alias: {
      '@suanxin/cpp-helper/dist/style.css': path.resolve(__dirname, '../../packages/helper/dist/style.css'),
      '@suanxin/cpp-helper': path.resolve(__dirname, '../../packages/helper/src/index.ts'),
      '@suanxin/cpp-core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
      '@suanxin/cpp-creative': path.resolve(__dirname, '../../packages/creative/src/index.ts'),
      '@suanxin/cpp-examples': path.resolve(__dirname, '../../packages/examples/src/index.ts'),
    },
  },
  server: {
    port: 5174,
  },
});
