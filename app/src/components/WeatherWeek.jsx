import { condition, dayLabel, rain, temperature } from '../lib/weather'
import { Button } from './ui/button'
import WeatherIcon from './WeatherIcon'

export default function WeatherWeek({ days, selected, today, onSelect }) {
  return (
    <section aria-labelledby="week-heading">
      <h3 id="week-heading" className="mb-3 text-base font-semibold">
        {days[0].date === today ? 'На 7 дней' : 'Сохранённый прогноз'}
      </h3>
      <div className="grid grid-cols-1 gap-2 min-[800px]:grid-cols-7">
        {days.map(day => (
          <Button key={day.date} variant="outline" onClick={() => onSelect(day.date)}
            data-weather-date={day.date} aria-pressed={day.date === selected} aria-controls="weather-hours"
            aria-current={day.date === today ? 'date' : undefined}
            className="grid h-auto min-w-0 grid-cols-[1fr_1.2fr_1fr] gap-1 bg-card p-2 text-left text-xs leading-4 whitespace-normal [overflow-wrap:anywhere] min-[800px]:flex min-[800px]:flex-col min-[800px]:gap-2 min-[800px]:py-3 min-[800px]:text-center">
            <time dateTime={day.date} className="row-span-2 font-semibold">
              {day.date === today && <span className="block">Сегодня</span>}
              {dayLabel.format(new Date(day.date))}
            </time>
            <WeatherIcon code={day.code} className="hidden size-6 min-[800px]:block" />
            <span className="min-[800px]:flex-1">{condition(day.code)}</span>
            <strong className="text-right">Макс. {temperature(day.max)}</strong>
            <span className="col-start-3 row-start-2 text-right">Мин. {temperature(day.min)}</span>
            <span className="col-start-2 row-start-2">Осадки {rain(day.rain)}</span>
          </Button>
        ))}
      </div>
    </section>
  )
}
