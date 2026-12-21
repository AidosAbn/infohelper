import { useState } from 'react'
import useStored from './useStored'

const allowed = /^[0-9., \u00a0\u202f]*$/

export default function useMoneyForm(name, defaults, calculate) {
  const { initial, save, failed } = useStored(name)
  const [values, setValues] = useState(() => {
    if (!initial || Object.values(calculate(initial).errors).some(Boolean)) return defaults
    if (defaults.direction && !['usd-kzt', 'kzt-usd'].includes(initial.direction)) return defaults
    return Object.fromEntries(Object.keys(defaults).map(key => [key, initial[key]]))
  })
  const [touched, setTouched] = useState({})
  const result = calculate(values)

  function change(key, value) {
    if (key !== 'direction' && !allowed.test(value)) return
    const next = { ...values, [key]: value }
    setValues(next)
    setTouched({ ...touched, [key]: true })
    if (!Object.values(calculate(next).errors).some(Boolean)) save(next)
  }

  function field(name) {
    return {
      name, value: values[name], maxLength: 48, inputMode: 'decimal',
      spellCheck: false, error: touched[name] && result.errors[name],
      onChange: e => change(name, e.target.value),
      onPaste: e => {
        if (!allowed.test(e.clipboardData.getData('text'))) e.preventDefault()
      },
      onBlur: () => setTouched(previous => ({ ...previous, [name]: true })),
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    const names = Object.keys(result.errors)
    setTouched(Object.fromEntries(names.map(name => [name, true])))
    const first = names.find(name => result.errors[name])
    if (first) e.currentTarget.elements.namedItem(first).focus()
  }

  return { field, values, result, change, onSubmit, failed }
}
