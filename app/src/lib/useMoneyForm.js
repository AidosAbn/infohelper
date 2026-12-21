import { useState } from 'react'
import { converterSnapshot, readConverter, restoreConverter } from './money'
import useStored from './useStored'

const allowed = /^[0-9., \u00a0\u202f]*$/

export function useConverterForm() {
  const { initial, save, failed } = useStored('converter')
  const [saved, setSaved] = useState(() => restoreConverter(initial))
  const [values, setValues] = useState(() => ({
    currency: saved.currency, direction: saved.direction,
    rate: saved.rates[saved.currency], amount: saved.amount,
  }))
  const result = readConverter(values.rate, values.amount, values.direction)
  const { field, onSubmit, setTouched } = useMoneyFields(values, result.errors, change)

  function change(key, value) {
    const next = { ...values, [key]: value }
    if (key === 'currency') {
      if (value === values.currency) return
      next.rate = saved.rates[value]
      setTouched(previous => ({ ...previous, rate: false }))
    } else if (key === 'direction') {
      if (next.amount) setTouched(previous => ({ ...previous, amount: true }))
    } else {
      setTouched(previous => ({ ...previous, [key]: true }))
    }
    const { errors } = readConverter(next.rate, next.amount, next.direction)
    const snapshot = converterSnapshot(saved, next, errors)
    setValues(next)
    setSaved(snapshot)
    save(snapshot)
  }

  return { field, values, result, change, onSubmit, failed }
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
