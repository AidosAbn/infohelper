import { ArrowLeftRight } from 'lucide-react'
import { formatDollars, formatTenge, readConverter } from '../lib/money'
import useMoneyForm from '../lib/useMoneyForm'
import { Button } from './ui/button'
import Field from './Field'
import MoneyResult from './MoneyResult'
import Panel from './Panel'

const directions = [
  ['usd-kzt', 'Доллары → Тенге'],
  ['kzt-usd', 'Тенге → Доллары'],
]

export default function ConverterCard() {
  const { field, values, change, result, onSubmit, failed } = useMoneyForm(
    'converter', { rate: '', amount: '', direction: 'usd-kzt' },
    ({ rate, amount, direction }) => readConverter(rate, amount, direction),
  )
  const inTenge = values.direction === 'usd-kzt'
  const format = inTenge ? formatTenge : formatDollars
  return (
    <Panel id="converter-heading" title="Конвертер валют" icon={ArrowLeftRight}
      description="Доллары и тенге по вашему курсу" failed={failed}>
      <form onSubmit={onSubmit} autoComplete="off" noValidate className="grid gap-4">
        <div role="group" aria-label="Направление перевода" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {directions.map(([direction, label]) => (
            <Button key={direction} type="button" variant="ghost" className="h-auto px-1 py-2 whitespace-normal"
              aria-pressed={values.direction === direction} onClick={() => change('direction', direction)}>{label}</Button>
          ))}
        </div>
        <Field id="exchange-rate" label="Курс, ₸ за 1 $" placeholder="Например, 500" {...field('rate')} />
        <Field id="currency-amount" label={inTenge ? 'Сумма, $' : 'Сумма, ₸'}
          placeholder={inTenge ? 'Например, 20' : 'Например, 10 000'}
          {...field('amount')} inputMode={inTenge ? 'decimal' : 'numeric'} />
      </form>
      <MoneyResult label={inTenge ? 'Сумма в тенге' : 'Сумма в долларах'}
        value={result.converted !== undefined && format(result.converted)}
        hint="Введите курс и сумму, чтобы увидеть результат" />
    </Panel>
  )
}
