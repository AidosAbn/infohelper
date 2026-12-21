import { useCallback, useEffect, useRef, useState } from 'react'
import { converterSnapshot, readConverter, restoreConverter } from './money'
import { fetchBankRates, readBankRates } from './rates'
import useStored from './useStored'

const allowed = /^[0-9., \u00a0\u202f]*$/

export function useConverterForm() {
  const { initial, save, failed } = useStored('converter')
  const { initial: cached, save: saveBank, failed: bankFailed } = useStored('rates')
  const [restored] = useState(() => restoreConverter(initial))
  const saved = useRef(restored)
  const [bank, setBank] = useState(() => readBankRates(cached))
  const [status, setStatus] = useState('loading')
  const pending = useRef(null)
  const [draft, setDraft] = useState(() => ({
    currency: restored.currency, direction: restored.direction,
    rate: restored.rates[restored.currency] || null, amount: restored.amount,
  }))
  const values = { ...draft, rate: draft.rate ?? bank?.[draft.currency] ?? '' }
  const result = readConverter(values.rate, values.amount, values.direction)
  const { field, onSubmit, setTouched } = useMoneyFields(values, result.errors, change)

  const refresh = useCallback(async (target = null) => {
    if (pending.current) return
    const request = { target }
    pending.current = request
    setStatus('loading')
    try {
      const rates = await fetchBankRates()
      if (pending.current !== request) return
      setBank(rates)
      saveBank(rates)
      // Только кнопка отменяет ручной выбор и только для валюты на момент нажатия.
      const code = request.target
      if (code) {
        const previous = saved.current
        saved.current = { ...previous, rates: { ...previous.rates, [code]: '' } }
        save(saved.current)
        setDraft(current => current.currency === code ? { ...current, rate: null } : current)
      }
      setStatus('ready')
    } catch {
      if (pending.current === request) setStatus('error')
    } finally {
      if (pending.current === request) pending.current = null
    }
  }, [save, saveBank])

  useEffect(() => {
    // При повторной проверке эффекта в StrictMode выполняется один запрос.
    const start = setTimeout(() => refresh(), 0)
    return () => {
      clearTimeout(start)
      pending.current = null
    }
  }, [refresh])

  function change(key, value) {
    const next = { ...draft, [key]: value }
    if (key === 'currency') {
      if (value === values.currency) return
      next.rate = saved.current.rates[value] || null
      setTouched(previous => ({ ...previous, rate: false }))
    } else if (key === 'direction') {
      if (next.amount) setTouched(previous => ({ ...previous, amount: true }))
    } else {
      if (key === 'rate' && pending.current?.target === next.currency) pending.current.target = null
      setTouched(previous => ({ ...previous, [key]: true }))
    }
    const rate = next.rate ?? bank?.[next.currency] ?? ''
    const { errors } = readConverter(rate, next.amount, next.direction)
    saved.current = converterSnapshot(saved.current, next, errors)
    setDraft(next)
    save(saved.current)
  }

  const source = draft.rate !== null ? 'Введён вручную'
    : bank ? `${status === 'ready' ? '' : 'Сохранённый · '}Нацбанк РК · ${bank.date}`
    : 'Введите курс вручную'
  return {
    field, values, result, change, onSubmit, failed: failed || bankFailed,
    source, status, refresh: () => refresh(values.currency),
  }
}

export default function useMoneyForm(name, defaults, calculate) {
  const { initial, save, failed } = useStored(name)
  const [values, setValues] = useState(() => {
    if (!initial || Object.values(calculate(initial).errors).some(Boolean)) return defaults
    return Object.fromEntries(Object.keys(defaults).map(key => [key, initial[key]]))
  })
  const result = calculate(values)
  const { field, onSubmit, setTouched } = useMoneyFields(values, result.errors, change)

  function change(key, value) {
    const next = { ...values, [key]: value }
    setValues(next)
    setTouched(previous => ({ ...previous, [key]: true }))
    if (!Object.values(calculate(next).errors).some(Boolean)) save(next)
  }

  return { field, values, result, change, onSubmit, failed }
}

function useMoneyFields(values, errors, change) {
  const [touched, setTouched] = useState({})

  function field(name) {
    return {
      name, value: values[name], maxLength: 48, inputMode: 'decimal',
      spellCheck: false, error: touched[name] && errors[name],
      onChange: e => {
        if (allowed.test(e.target.value)) change(name, e.target.value)
      },
      onPaste: e => {
        if (!allowed.test(e.clipboardData.getData('text'))) e.preventDefault()
      },
      onBlur: () => setTouched(previous => ({ ...previous, [name]: true })),
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    const names = Object.keys(errors)
    setTouched(Object.fromEntries(names.map(name => [name, true])))
    const first = names.find(name => errors[name])
    if (first) e.currentTarget.elements.namedItem(first).focus()
  }

  return { field, onSubmit, setTouched }
}
