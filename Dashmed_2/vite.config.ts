import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    /* Preferir 5173; se já houver outro `vite`/dev usando a porta, usar a seguinte livre */
    strictPort: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      /** Arquivos-fonte da marca (raiz do repo). Em runtime use `public/brand/` via `@/lib/dashmed-brand`. */
      '@logo': path.resolve(__dirname, './logo'),
    },
  },
})
