import { useState } from 'react'
import { Calculator as CalculatorIcon } from 'lucide-react'
import { formatted, pressKey, restore, symbols } from '../lib/calculator'
import useStored from '../lib/useStored'
import { Button } from './ui/button'
import Panel from './Panel'

const keys = [
  'clear', 'backspace', 'divide',
  '7', '8', '9', 'multiply',
  '4', '5', '6', 'subtract',
  '1', '2', '3', 'add',
  'sign', '0', 'decimal', 'equals',
]
const labels = {
  ...symbols, clear: 'Очистить', backspace: '⌫', sign: '±', decimal: ',', equals: '=',
}
const descriptions = {
  backspace: 'Удалить последнюю цифру', sign: 'Сменить знак', decimal: 'Десятичная запятая',
  add: 'Прибавить', subtract: 'Вычесть', multiply: 'Умножить', divide: 'Разделить', equals: 'Получить результат',
}

export default function Calculator() {
  const { initial, save, failed } = useStored('calculator')
  const [state, setState] = useState(() => restore(initial))

  function press(action) {
    try {
      const next = pressKey(state, action)
      setState(next)
      if (action === 'clear') save(null)
      if (next.calculation) save(next.calculation)
    } catch (error) {
      setState({ ...state, error: error.message })
    }
  }

  return (
    <Panel id="calculator-heading" title="Калькулятор" icon={CalculatorIcon} failed={failed}
      description="Действия выполняются по порядку">
      <div role="status" className="rounded-xl bg-muted p-4 text-right tabular-nums [overflow-wrap:anywhere]">
        <p className="min-h-5 text-muted-foreground">
          {state.operation ? formatted(state.left) + ' ' + symbols[state.operation] : state.expression}
        </p>
        <output id="calculator-value" className="text-3xl font-semibold">{formatted(state.input)}</output>
        {state.error && <p className="text-destructive">{state.error}</p>}
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Кнопки калькулятора">
        {keys.map(key => (
          <Button key={key} type="button" data-calc={key} aria-label={descriptions[key]}
            variant={key === 'equals' ? 'default' : symbols[key] ? 'secondary' : 'outline'}
            className={key === 'clear' ? 'col-span-2 h-12 text-primary' : 'h-12 text-xl'}
            aria-pressed={symbols[key] ? state.operation === key : undefined}
            onClick={() => press(key)}>{labels[key] ?? key}</Button>
        ))}
      </div>
    </Panel>
  )
}
