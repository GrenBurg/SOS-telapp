import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// GitHub Pages: https://grenburg.github.io/SOS-telapp/
export default defineConfig({
  base: '/SOS-telapp/',
  plugins: [preact()],
  build: { target: 'es2022' },
  worker: { format: 'es' },
});
