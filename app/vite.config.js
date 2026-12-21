import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const almatyDate = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Almaty', year: 'numeric', month: '2-digit', day: '2-digit',
})

// Передаём браузеру только публичный XML за сегодня, без заголовков и параметров клиента.
function installRates(server) {
  server.middlewares.use(async (req, res, next) => {
    if (req.url.split('?')[0] !== '/api/rates') return next()
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end()
    if (req.url !== '/api/rates') return res.writeHead(400).end()

    const origin = req.headers.origin
    if (origin === 'null') {
      res.setHeader('Access-Control-Allow-Origin', 'null')
    } else if (origin && origin !== `http://${req.headers.host}`) {
      return res.writeHead(403).end()
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    try {
      const date = almatyDate.format(new Date())
      const response = await fetch(`https://nationalbank.kz/rss/get_rates.cfm?fdate=${date}`, {
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
      })
      if (!response.ok || !response.headers.get('content-type')?.includes('xml')) {
        return res.writeHead(502).end()
      }
      res.end(await response.text())
    } catch {
      res.writeHead(502).end()
    }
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
