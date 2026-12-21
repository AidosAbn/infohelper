import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import {
  deleteFeedbackPhoneDigit, getFeedbackEmailError, getFeedbackMessageError,
  getFeedbackNameError, getFeedbackPhoneError, maskPhone,
} from '../lib/feedback'
import { Button } from './ui/button'
import Field from './Field'
import Panel from './Panel'

const empty = { name: '', email: '', phone: '', message: '' }
const fields = [
  { name: 'name', label: 'Имя', required: true, validate: getFeedbackNameError },
  { name: 'email', label: 'E-mail', inputMode: 'email', autoCapitalize: 'none', validate: getFeedbackEmailError },
  { name: 'phone', label: 'Номер телефона', type: 'tel', inputMode: 'numeric', placeholder: '+7 (xxx) xxx xx xx', validate: getFeedbackPhoneError },
  { name: 'message', label: 'Сообщение', as: 'textarea', rows: 4, validate: getFeedbackMessageError },
]

export default function Feedback() {
  const [values, setValues] = useState(empty)
  const [status, setStatus] = useState('idle')
  const phone = useRef(null)
  const caret = useRef(null)
  const errors = Object.fromEntries(fields.map(({ name, validate }) => [name, validate(values[name])]))

  const updatePhone = useCallback((value, position) => {
    const masked = maskPhone(value, position)
    caret.current = masked.caret
    setValues(previous => ({ ...previous, phone: masked.value }))
    setStatus(previous => previous === 'success' ? 'idle' : previous)
  }, [])

  useEffect(() => {
    const input = phone.current
    const handleDelete = event => deleteFeedbackPhoneDigit(event, updatePhone)
    input.addEventListener('beforeinput', handleDelete)
    return () => input.removeEventListener('beforeinput', handleDelete)
  }, [updatePhone])

  useLayoutEffect(() => {
    if (caret.current !== null) {
      phone.current.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  }, [values])

  function change(e) {
    const { name, value, selectionStart } = e.target
    if (name === 'phone') return updatePhone(value, selectionStart)
    setValues({ ...values, [name]: value })
    if (status === 'success') setStatus('idle')
  }

  function submit(e) {
    e.preventDefault()
    const invalid = fields.find(({ name }) => errors[name])
    if (invalid) {
      setStatus('error')
      e.currentTarget.elements.namedItem(invalid.name).focus()
    } else {
      setValues(empty)
      setStatus('success')
    }
  }

  return (
    <Panel id="feedback-heading" title="Обратная связь" icon={MessageSquareText}
      description="Проверка формы без отправки данных">
      <form id="feedback-form" className="grid grid-cols-1 gap-4 min-[800px]:grid-cols-2"
        noValidate autoComplete="off" onSubmit={submit}>
        {fields.map(({ name, validate: _validate, ...props }) => (
          <Field key={name} id={'feedback-' + name} name={name} {...props}
            ref={name === 'phone' ? phone : undefined} value={values[name]} spellCheck={false}
            onChange={change} error={status === 'error' && errors[name]} />
        ))}
        <div className="col-span-full flex flex-wrap items-center gap-4">
          <Button type="submit" className="px-6">Отправить</Button>
          <p role="status" className="text-success">{status === 'success' && 'Спасибо, сообщение получено'}</p>
        </div>
      </form>
    </Panel>
  )
}
