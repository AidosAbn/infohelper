import { useState } from 'react'
import { Droplets, MapPin, RefreshCw, Thermometer, ThermometerSun, Wind } from 'lucide-react'
import landscape from '../assets/almaty.svg'
import { cityDay, condition, dateLabel, decimal, rain, temperature, updatedLabel } from '../lib/weather'
import useWeather from '../lib/useWeather'
import { Button } from './ui/button'
import { Card } from './ui/card'
import WeatherHours from './WeatherHours'
import WeatherWeek from './WeatherWeek'
import WeatherIcon from './WeatherIcon'

export default function Weather() {
  const { forecast, cached, busy, storageFailed, now, refresh } = useWeather()
  const [chosen, setChosen] = useState('')
  const today = cityDay(now)
  const first = forecast?.days[0]
  const selected = forecast?.days.some(day => day.date === chosen) ? chosen : first?.date
  const current = forecast?.current
  const stats = forecast ? [
    [ThermometerSun, 'Ощущается как', temperature(current.feels)],
    [Wind, 'Ветер', current.wind === null ? 'Нет данных' : decimal.format(current.wind) + ' м/с'],
    [Thermometer, 'Мин. / макс.', temperature(first.min) + ' / ' + temperature(first.max)],
    [Droplets, 'Осадки', rain(first.rain)],
  ] : []
  const status = busy ? 'Обновляем погоду…' : cached ? 'Сохранённый прогноз' : 'Данные получены'

  return (
    <Card role="region" aria-labelledby="weather-heading" aria-busy={busy}
      className="min-w-0 gap-0 rounded-2xl py-0 shadow-panel ring-border">
      <div className="relative isolate flex min-h-44 flex-col justify-center gap-3 overflow-hidden bg-sky p-4 pb-28 sm:p-6 sm:pb-28 min-[800px]:min-h-52 min-[800px]:pb-6">
        <img src={landscape} aria-hidden="true" alt=""
          className="absolute right-0 bottom-0 -z-10 h-32 max-w-none min-[800px]:h-auto min-[800px]:w-[min(69%,624px)]" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="weather-heading" className="flex items-center gap-1.5 text-lg font-semibold tracking-tight text-primary sm:text-xl">
            <MapPin className="size-5" aria-hidden="true" />Погода в Алматы
          </h2>
          <Button type="button" variant="outline" id="weather-refresh" disabled={busy} onClick={refresh}
            className="border-transparent bg-card px-3 text-primary shadow-sm">
            <RefreshCw aria-hidden="true" className={busy ? 'motion-safe:animate-spin' : ''} />Обновить
          </Button>
        </div>
        {forecast ? <>
          <p>{first.date === today ? 'Сегодня, ' : 'Прогноз на '}{dateLabel.format(new Date(first.date))}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-2">
              <WeatherIcon code={current.code} className="size-10 text-primary" />
              <strong className="text-4xl font-semibold tracking-tight sm:text-5xl">{temperature(current.temperature)}</strong>
            </div>
            <div className="max-w-44">
              <p className="text-xs">{cached ? 'На момент обновления' : 'Сейчас'}</p>
              <p className="font-semibold">{condition(current.code)}</p>
            </div>
          </div>
        </> : (
          <p role="status" className="max-w-72 text-base">
            {busy ? 'Загружаем погоду…' : 'Не удалось загрузить погоду. Проверьте подключение и нажмите «Обновить».'}
          </p>
        )}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5 p-4 sm:p-6">
        {forecast && <>
          <dl className="grid grid-cols-2 gap-4 border-b pb-5 min-[800px]:grid-cols-4">
            {stats.map(([Icon, label, value]) => (
              <div key={label} className="grid grid-cols-[auto_1fr] items-center gap-x-2">
                <Icon aria-hidden="true" className="row-span-2 hidden size-5 text-primary sm:block" />
                <dt className="col-start-2 text-sm text-muted-foreground">{label}</dt>
                <dd className="col-start-2 font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <WeatherHours hours={forecast.hours} selected={selected} today={today} now={now} />
          <WeatherWeek days={forecast.days} selected={selected} today={today} onSelect={setChosen} />
        </>}
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          {forecast && <p role="status">{status} · {updatedLabel.format(forecast.fetchedAt)} · время Алматы</p>}
          <p><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>
            {' · '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
            {' · '}Температуры округлены</p>
        </div>
        {storageFailed && <p role="status" className="text-destructive">Не удалось сохранить прогноз для просмотра без сети.</p>}
      </div>
    </Card>
  )
}
