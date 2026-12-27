import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    outDir: 'dist',
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'SuanxinCPPHelper',
      formats: ['es', 'cjs'],
      fileName: (format) => `index.${format === 'es' ? 'mjs' : 'js'}`,
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        '@suanxin/cpp-core',
        '@suanxin/cpp-examples',
        '@codemirror/commands',
        '@codemirror/lang-cpp',
        '@codemirror/language',
        '@codemirror/lint',
        '@codemirror/state',
        '@codemirror/theme-one-dark',
        '@codemirror/view',
        'lucide-react',
        'react-intersection-observer',
        'react-syntax-highlighter',
        'react-syntax-highlighter/dist/esm/styles/prism',
      ],
      output: {
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith('.css')) {
            return 'style.css';
          }
          return assetInfo.name || '[name][extname]';
        },
      },
    },
    cssCodeSplit: false,
    emptyOutDir: false,
  },
});
