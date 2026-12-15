import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  optimizeDeps: { exclude: ['@jsquash/jxl', 'zxing-wasm'] },
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0 }
})
