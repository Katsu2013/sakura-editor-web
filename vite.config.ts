import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('encoding-japanese')) {
            return 'vendor-encoding';
          }
          if (id.includes('lucide-react')) {
            return 'vendor-lucide';
          }
        },
      },
    },
  },
})

