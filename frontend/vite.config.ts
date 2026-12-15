import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@codemirror/lang-')) {
              return 'codemirror-langs'
            }
            if (id.includes('@codemirror') || id.includes('@lezer')) {
              return 'codemirror-core'
            }
            if (id.includes('highlight.js')) {
              return 'highlight'
            }
            if (id.includes('lucide-react') || id.includes('marked')) {
              return 'ui-vendor'
            }
          }
        },
      },
    },
  },
})
