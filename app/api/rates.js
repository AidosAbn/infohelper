const almatyDate = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Almaty', year: 'numeric', month: '2-digit', day: '2-digit',
})

// Vercel и Vite запрашивают курсы за сегодня без параметров и заголовков клиента.
export default async function rates(req, res) {
  if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end()
  if (req.url.includes('?')) return res.writeHead(400).end()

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
}
