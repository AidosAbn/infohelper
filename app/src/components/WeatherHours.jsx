import { useLayoutEffect, useRef } from 'react'
import { cityHour, condition, dayLabel, rain, temperature } from '../lib/weather'
import WeatherIcon from './WeatherIcon'

export default function WeatherHours({ hours, selected, today, now }) {
  const list = useRef(null)
  const interval = Math.floor(Number(cityHour.format(now)) / 3) * 3
  const current = today + 'T' + String(interval).padStart(2, '0') + ':00'
  const slots = hours.filter(hour => hour.time.startsWith(selected) && Number(hour.time.slice(11, 13)) % 3 === 0)

  useLayoutEffect(() => {
    const strip = list.current
    if (!strip) return
    const active = strip.querySelector('[aria-current=time]')
    strip.scrollLeft = active ? active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2 : 0
  }, [selected, current, hours])

  return (
    <section aria-labelledby="hours-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
        <h3 id="hours-heading" aria-live="polite" className="text-base font-semibold">По часам · {dayLabel.format(new Date(selected))}</h3>
        <span className="text-xs text-muted-foreground">Каждые 3 ч · время Алматы</span>
      </div>
      {slots.length ? (
        <ul id="weather-hours" ref={list} tabIndex={0} aria-labelledby="hours-heading"
          className="relative flex snap-x gap-2 overflow-x-auto pb-2">
          {slots.map(hour => (
            <li key={hour.time} aria-current={hour.time === current ? 'time' : undefined}
              className="flex min-w-[108px] flex-1 snap-start flex-col items-center gap-1.5 rounded-xl border border-transparent bg-muted px-2 py-3 text-center text-xs aria-[current=time]:border-primary aria-[current=time]:bg-secondary">
              <time dateTime={hour.time} className="font-semibold">
                {hour.time.slice(11)}{hour.time === current && <span className="sr-only"> · текущий интервал</span>}
              </time>
              <WeatherIcon code={hour.code} className="size-6 text-primary" />
              <strong className="text-base">{temperature(hour.temperature)}</strong>
              <span className="flex-1 text-muted-foreground [overflow-wrap:anywhere]">{condition(hour.code)}</span>
              <span className="text-muted-foreground">Осадки {rain(hour.rain)}</span>
            </li>
          ))}
        </ul>
      ) : <p>Нет почасовых данных для этой даты.</p>}
    </section>
  )
}
