import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // built into the dashboard's output so the Worker serves it at /twin/
  build: { chunkSizeWarningLimit: 2500, outDir: '../dashboard/dist/twin', emptyOutDir: true },
})
