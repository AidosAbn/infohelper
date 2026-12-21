import { useEffect, useRef, useState } from 'react'
import { ChartLine, RefreshCw } from 'lucide-react'
import { markets, chartUrl } from '../lib/stocks'
import Field from './Field'
import Panel from './Panel'
import { Button } from './ui/button'

const companies = markets.flatMap(market => market.companies)
const messages = {
  offline: 'Нет подключения к интернету. Для графика нужна сеть.',
  online: 'Подключение восстановлено. Нажмите «Обновить».',
  loading: 'Открываем график…',
  timeout: 'Загрузка занимает больше обычного. Можно повторить или открыть источник.',
  error: 'Не удалось открыть график. Повторите загрузку или откройте источник.',
  loaded: 'Если график не появился, откройте его на сайте источника.',
}

export default function Stocks() {
  const [selected, setSelected] = useState('')
  const [status, setStatus] = useState('idle')
  const [revision, setRevision] = useState(0)
  const [width, setWidth] = useState(0)
  const container = useRef(null)
  const frame = useRef(null)
  const company = companies.find(item => item.key === selected)
  const visible = company && width > 0 && !['offline', 'online'].includes(status)

  useEffect(() => {
    const offline = () => setStatus('offline')
    const online = () => setStatus('online')
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [])

  useEffect(() => {
    if (!visible) return
    const target = container.current
    let timer
    function resized() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (target.clientWidth && target.clientWidth !== width) {
          setWidth(target.clientWidth)
          setStatus('loading')
        }
      }, 250)
    }
    const observer = window.ResizeObserver ? new ResizeObserver(resized) : null
    if (observer) observer.observe(target)
    else window.addEventListener('resize', resized)
    return () => {
      clearTimeout(timer)
      observer?.disconnect()
      window.removeEventListener('resize', resized)
    }
  }, [visible, width])

  useEffect(() => {
    if (status !== 'loading') return
    const timer = setTimeout(() => setStatus('timeout'), 10000)
    return () => clearTimeout(timer)
  }, [status, revision, width])

  function open(key) {
    setSelected(key)
    setWidth(container.current.clientWidth)
    setRevision(previous => previous + 1)
    setStatus(!key ? 'idle' : navigator.onLine ? 'loading' : 'offline')
  }

  return (
    <Panel title="Акции" id="stocks-heading" icon={ChartLine} action={
      <Button id="stocks-refresh" variant="outline" disabled={!company || status === 'loading' || status === 'offline'}
        onClick={() => open(selected)}>
        <RefreshCw aria-hidden="true" />Обновить
      </Button>
    }>
      <Field as="select" id="stocks-company" label="Компания" value={selected}
        onChange={e => open(e.target.value)} aria-describedby="stocks-help">
        <option value="">Выберите компанию</option>
        {markets.map(market => (
          <optgroup key={market.name} label={market.name}>
            {market.companies.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
          </optgroup>
        ))}
      </Field>
      <p id="stocks-help" className="text-muted-foreground">
        Для котировок нужен интернет. Выберите «1М» или «1Г» внизу графика, чтобы посмотреть месяц или год.
      </p>
      <div ref={container} className="min-w-0">
        {company ? <>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <strong>{company.name} · {company.currency}</strong>
            <a className="inline-flex min-h-11 items-center"
              href={'https://ru.investing.com/equities/' + company.path + '-chart'} target="_blank" rel="noopener noreferrer">
              Открыть график на Investing.com ↗
            </a>
          </div>
          <p role="status" className="mb-3 text-muted-foreground">
            {messages[status]}
          </p>
          {visible && (
            <iframe key={revision + '-' + width} ref={frame} title={'График ' + company.name}
              className="block h-[512px] w-full border-0" src={chartUrl(company, width)}
              sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer"
              onLoad={event => { if (event.currentTarget === frame.current) setStatus('loaded') }}
              onError={event => { if (event.currentTarget === frame.current) setStatus('error') }} />
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Технические графики предоставлены Investing.com Россия
            {' и '}<a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a>.
            Котировки могут поступать с задержкой.
          </p>
        </> : <p className="rounded-xl bg-muted p-5 text-center text-muted-foreground">Выберите компанию для просмотра графика</p>}
      </div>
    </Panel>
  )
}
