import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import rates from './api/rates.js'

// Только локальный сервер разрешает чтение курсов из index.html, открытого как файл.
function installRates(server) {
  server.middlewares.use((req, res, next) => {
    if (req.url.split('?')[0] !== '/api/rates') return next()

    const origin = req.headers.origin
    if (origin === 'null') {
      res.setHeader('Access-Control-Allow-Origin', 'null')
    } else if (origin && origin !== `http://${req.headers.host}`) {
      return res.writeHead(403).end()
    }
    return rates(req, res)
  })
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(), tailwindcss(),
    { name: 'national-bank-rates', configureServer: installRates, configurePreviewServer: installRates },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
