import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { entryCount, fullDate, localDate, readEntries, todayKey } from '../lib/calendar'
import useStored from '../lib/useStored'
import { Button } from './ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog'
import MonthGrid from './MonthGrid'
import EntryForm from './EntryForm'
import CalendarEntry from './CalendarEntry'

export default function Calendar() {
  const { initial, save, failed } = useStored('calendar')
  const [entries, setEntries] = useState(() => readEntries(initial))
  const [today, setToday] = useState(todayKey)
  const [selected, setSelected] = useState(today)
  const [editing, setEditing] = useState(null)
  const addButton = useRef(null)
  const current = localDate(today)
  const dayEntries = entries.filter(entry => entry.date === selected)
    .sort((first, second) => (first.time || '24:00').localeCompare(second.time || '24:00'))

  useEffect(() => {
    const refresh = () => setToday(todayKey())
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  function selectDate(date) {
    setSelected(date)
    setEditing(null)
  }

  function update(next) {
    setEntries(next)
    save(next)
    requestAnimationFrame(() => addButton.current?.focus())
  }

  function saveEntry(entry) {
    update(editing.id ? entries.map(item => item.id === entry.id ? entry : item) : [...entries, entry])
    selectDate(entry.date)
  }

  return (
    <Dialog onOpenChange={open => { if (open) selectDate(todayKey()) }}>
      <DialogTrigger asChild>
        <Button id="calendar-toggle" variant="outline" aria-label={'Открыть календарь. Сегодня ' + fullDate.format(current)}
          className="h-16 w-16 flex-col gap-0 overflow-hidden rounded-xl border-primary bg-card p-0 text-primary shadow-panel">
          <span className="w-full bg-primary py-0.5 text-xs font-semibold uppercase text-primary-foreground">
            {current.toLocaleDateString('ru-RU', { month: 'short' })}
          </span>
          <span className="grid flex-1 place-items-center text-2xl font-bold">{current.getDate()}</span>
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}
        className="flex max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-[min(900px,calc(100%-2rem))]">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b p-4">
          <div>
            <DialogTitle className="text-xl font-semibold text-primary">Ваши планы</DialogTitle>
            <DialogDescription>Личный календарь</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="outline">Закрыть <X aria-hidden="true" /></Button>
          </DialogClose>
        </header>
        <div className="grid min-h-0 grid-cols-1 items-start gap-5 overflow-y-auto px-2 py-4 sm:p-5 min-[800px]:grid-cols-2">
          <MonthGrid selected={selected} today={today} entries={entries} onSelect={selectDate} />
          <div className="min-w-0 space-y-3 border-t px-2 pt-4 min-[800px]:border-t-0 min-[800px]:border-l min-[800px]:pt-0 min-[800px]:pl-5">
            <div aria-live="polite">
              <h3 className="text-lg font-semibold">{fullDate.format(localDate(selected))}</h3>
              <p className="text-muted-foreground">{entryCount(dayEntries.length)}</p>
            </div>
            {failed && <p role="status" className="text-destructive">Хранилище недоступно. Записи могут исчезнуть после обновления.</p>}
            {editing ? (
              <EntryForm initial={editing} onSave={saveEntry}
                onCancel={() => {
                  setEditing(null)
                  requestAnimationFrame(() => addButton.current?.focus())
                }} />
            ) : <>
              <Button id="calendar-add" ref={addButton}
                onClick={() => setEditing({ title: '', type: 'reminder', date: selected, time: '', note: '' })}>
                + Добавить
              </Button>
              {dayEntries.length === 0 && <p>На этот день записей нет</p>}
              <ul id="calendar-entries" className="space-y-3">
                {dayEntries.map(entry => (
                  <CalendarEntry key={entry.id} entry={entry} onEdit={setEditing}
                    onRemove={id => update(entries.filter(item => item.id !== id))} />
                ))}
              </ul>
            </>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
