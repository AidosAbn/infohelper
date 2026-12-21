import { useLayoutEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKey, daysInMonth, entryCount, fullDate, isDate, localDate, monthName, moveMonth } from '../lib/calendar'
import { Button } from './ui/button'

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export default function MonthGrid({ selected, today, entries, onSelect }) {
  const [year, month] = selected.split('-').map(Number)
  const firstColumn = (localDate(dateKey(year, month, 1)).getDay() + 6) % 7 + 1
  const days = Array.from({ length: daysInMonth(year, month) }, (_, index) => dateKey(year, month, index + 1))
  const counts = new Map()
  for (const entry of entries) counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1)
  const active = useRef(null)
  const focusDay = useRef(false)

  useLayoutEffect(() => {
    if (focusDay.current) active.current?.focus()
    focusDay.current = false
  }, [selected])

  function navigate(e) {
    if (!Object.hasOwn(offsets, e.key)) return
    e.preventDefault()
    const date = localDate(selected)
    date.setDate(date.getDate() + offsets[e.key])
    const key = dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate())
    if (isDate(key)) {
      focusDay.current = true
      onSelect(key)
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-96">
      <div className="flex items-center gap-1">
        <h3 className="mr-auto text-base font-semibold capitalize" aria-live="polite">{monthName.format(localDate(selected))}</h3>
        {[-1, 1].map(step => (
          <Button key={step} variant="outline" size="icon" disabled={!moveMonth(selected, step)}
            aria-label={step < 0 ? 'Предыдущий месяц' : 'Следующий месяц'}
            onClick={() => onSelect(moveMonth(selected, step))}>
            {step < 0 ? <ChevronLeft /> : <ChevronRight />}
          </Button>
        ))}
      </div>
      <div role="group" aria-label="Выбор даты" className="my-3 grid grid-cols-7 text-center" onKeyDown={navigate}>
        {weekdays.map(day => <span key={day} className="pb-2 text-muted-foreground" aria-hidden="true">{day}</span>)}
        {days.map((key, index) => (
          <Button key={key} type="button" variant="ghost" data-date={key}
            style={index === 0 ? { gridColumnStart: firstColumn } : undefined}
            ref={key === selected ? active : null} tabIndex={key === selected ? 0 : -1}
            aria-current={key === today ? 'date' : undefined} aria-pressed={key === selected}
            aria-label={fullDate.format(localDate(key)) + ', ' + entryCount(counts.get(key) ?? 0)}
            className="relative h-11 px-0 tabular-nums aria-[current=date]:border-primary aria-[current=date]:font-bold"
            onClick={() => onSelect(key)}>
            {index + 1}
            {counts.has(key) && <span className="absolute bottom-1 size-1.5 rounded-full bg-current" />}
          </Button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <Button variant="secondary" onClick={() => onSelect(today)}>Сегодня</Button>
        <span className="text-muted-foreground">● Есть записи</span>
      </div>
    </div>
  )
}
