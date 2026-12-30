import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    // YesNoBox 等の同期マクロダイアログ検証（SharedArrayBuffer + Atomics.wait）に必要な crossOriginIsolated ヘッダー
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('node_modules/react/') || normalized.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (normalized.includes('encoding-japanese')) {
            return 'vendor-encoding';
          }
          if (normalized.includes('lucide-react')) {
            return 'vendor-lucide';
          }
          if (
            normalized.includes('/src/core/outline/') ||
            normalized.includes('/src/core/diff/') ||
            normalized.includes('/src/core/print/') ||
            normalized.includes('/src/core/preview/')
          ) {
            return 'sakura-features';
          }
        },
      },
    },
  },
})

