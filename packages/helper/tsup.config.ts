import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: false,
  clean: false,
  sourcemap: true,
  minify: false,
  external: [
    'react',
    'react-dom',
    'lucide-react',
    'react-intersection-observer',
    '@suanxin/cpp-core',
  ],
});
