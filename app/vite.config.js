import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Директиву @theme обрабатывает Tailwind в браузере.
    cssMinify: false,
  },
})
