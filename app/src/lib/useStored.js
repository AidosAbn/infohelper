import { useCallback, useState } from 'react'

// Некорректное значение одного блока не мешает загрузке остальных.
function read(key) {
  let raw
  try {
    raw = localStorage.getItem(key)
  } catch {
    return { failed: true }
  }
  try {
    return { value: JSON.parse(raw) }
  } catch {
    return {}
  }
}

// Записываем данные только по действию пользователя или после загрузки прогноза.
export default function useStored(name) {
  const key = `infohelper.${name}.v1`
  const [initial] = useState(() => read(key))
  const [failed, setFailed] = useState(Boolean(initial.failed))
  const save = useCallback((value) => {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [key])
  return { initial: initial.value, save, failed }
}
