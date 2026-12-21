import { useCallback, useEffect, useRef, useState } from 'react'
import useStored from './useStored'
import { cityDay, endpoint, fresh, readForecast } from './weather'

export default function useWeather() {
  const { initial, save, failed: storageFailed } = useStored('weather')
  const [forecast, setForecast] = useState(() => readForecast(initial))
  const [busy, setBusy] = useState(!fresh(forecast))
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [online, setOnline] = useState(navigator.onLine)
  const active = useRef(null)

  const refresh = useCallback(async (force = false) => {
    setNow(Date.now())
    setOnline(navigator.onLine)
    if (active.current || (!force && fresh(forecast))) return
    if (!navigator.onLine) {
      setBusy(false)
      return
    }
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    const timer = setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch(endpoint, {
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
      })
      if (!response.ok) throw new Error('Сервис недоступен')
      const saved = { fetchedAt: Date.now(), data: await response.json() }
      const next = readForecast(saved)
      if (!fresh(next)) throw new Error('Неполный прогноз')
      if (active.current !== controller) return
      save(saved)
      setForecast(next)
      setFailed(false)
    } catch {
      if (active.current === controller) setFailed(true)
    } finally {
      clearTimeout(timer)
      if (active.current === controller) {
        active.current = null
        setBusy(false)
      }
    }
  }, [forecast, save])

  useEffect(() => {
    // Отложенный старт не дублирует запрос при проверке эффектов в StrictMode.
    const start = setTimeout(() => refresh(), 0)
    const resume = () => { if (!document.hidden) refresh() }
    const offline = () => setOnline(false)
    let previous = cityDay()
    const clock = setInterval(() => {
      const today = cityDay()
      setNow(Date.now())
      if (today !== previous) resume()
      previous = today
    }, 60000)
    window.addEventListener('focus', resume)
    window.addEventListener('online', resume)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', resume)
    return () => {
      clearTimeout(start)
      clearInterval(clock)
      active.current?.abort()
      active.current = null
      window.removeEventListener('focus', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [refresh])

  const cached = !online || failed || !fresh(forecast, now)
  return { forecast, cached, busy, storageFailed, now, refresh: () => refresh(true) }
}
