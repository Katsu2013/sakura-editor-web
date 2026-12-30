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
            normalized.includes('/src/ui/components/Dialogs/CommonSettingDialog') ||
            normalized.includes('/src/ui/components/Dialogs/TypeSettingDialog')
          ) {
            return 'sakura-settings-dialogs';
          }
          if (normalized.includes('/src/ui/components/Dialogs/')) {
            return 'sakura-dialogs';
          }
          if (normalized.includes('/src/core/macro/')) {
            return 'sakura-macro';
          }
          if (
            normalized.includes('/src/core/config/SakuraIni') ||
            normalized.includes('/src/core/config/SakuraFunctionCodes')
          ) {
            return 'sakura-config-io';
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

