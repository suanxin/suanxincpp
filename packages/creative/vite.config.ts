import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'SuanxinCPPCreative',
      formats: ['es', 'cjs'],
      fileName: (format) => `index.${format === 'es' ? 'mjs' : 'js'}`,
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        '@suanxin/cpp-core',
        'lucide-react',
        'clsx',
        'tailwind-merge',
      ],
    },
    emptyOutDir: false,
  },
  worker: {
    format: 'es',
  },
});
