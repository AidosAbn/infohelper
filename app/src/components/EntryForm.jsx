import { useState } from 'react'
import { entryErrors, types } from '../lib/calendar'
import Field from './Field'
import { Button } from './ui/button'

export default function EntryForm({ initial, onCancel, onSave }) {
  const [draft, setDraft] = useState(initial)
  const [submitted, setSubmitted] = useState(false)
  const errors = entryErrors(draft)

  function field(name) {
    return {
      id: 'entry-' + name, name, value: draft[name], error: submitted && errors[name],
      onChange: e => setDraft({ ...draft, [name]: e.target.value }),
    }
  }

  function submit(e) {
    e.preventDefault()
    setSubmitted(true)
    const invalid = Object.keys(errors).find(key => errors[key])
    if (invalid) {
      e.currentTarget.elements.namedItem(invalid).focus()
    } else {
      const id = draft.id ?? (crypto.randomUUID?.() ?? Date.now().toString(36))
      onSave({ ...draft, id, title: draft.title.trim() })
    }
  }

  return (
    <form className="grid gap-4" noValidate autoComplete="off" onSubmit={submit}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">{draft.id ? 'Изменить запись' : 'Новая запись'}</h4>
        <Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button>
      </div>
      <Field label="Название" {...field('title')} required maxLength={100} autoFocus placeholder="Что запомнить?" />
      <Field label="Тип записи" as="select" {...field('type')} required>
        {[...types].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </Field>
      <Field label="Дата" {...field('date')} type="date" min="0001-01-01" max="9999-12-31" required />
      <Field label="Время (необязательно)" {...field('time')} placeholder="18:00" maxLength={5} />
      <Field label="Заметка (необязательно)" as="textarea" {...field('note')} maxLength={1000} rows={3} />
      <Button type="submit">Сохранить</Button>
    </form>
  )
}
