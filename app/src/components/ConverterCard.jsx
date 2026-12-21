import { ArrowLeftRight, RefreshCw } from 'lucide-react'
import { formatForeignAmount, formatTenge } from '../lib/money'
import { useConverterForm } from '../lib/useMoneyForm'
import { Button } from './ui/button'
import Field from './Field'
import MoneyResult from './MoneyResult'
import Panel from './Panel'

const currencies = [
  { code: 'USD', label: 'Доллар (USD)', name: 'Доллары', symbol: '$', example: '500', resultLabel: 'Сумма в долларах' },
  { code: 'CNY', label: 'Юань (CNY)', name: 'Юани', symbol: '¥', example: '70', resultLabel: 'Сумма в юанях' },
]

export default function ConverterCard() {
  const { field, values, change, result, onSubmit, failed, source, status, refresh } = useConverterForm()
  const loading = status === 'loading'
  const currency = currencies.find(item => item.code === values.currency)
  const inTenge = values.direction === 'to-kzt'
  const directions = [
    ['to-kzt', `${currency.name} → Тенге`],
    ['from-kzt', `Тенге → ${currency.name}`],
  ]
  const converted = result.converted
  return (
    <Panel id="converter-heading" title="Конвертер валют" icon={ArrowLeftRight}
      description="Доллары и юани в тенге и обратно" failed={failed}>
      <form onSubmit={onSubmit} autoComplete="off" noValidate className="grid gap-4">
        <div role="group" aria-label="Валюта" className="grid grid-cols-2 gap-2">
          {currencies.map(({ code, label }) => (
            <Button key={code} type="button" variant="outline" className="h-auto px-2 py-2 whitespace-normal aria-pressed:border-primary"
              aria-pressed={values.currency === code} onClick={() => change('currency', code)}>{label}</Button>
          ))}
        </div>
        <div role="group" aria-label="Направление перевода" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {directions.map(([direction, label]) => (
            <Button key={direction} type="button" variant="ghost" className="h-auto px-1 py-2 whitespace-normal"
              aria-pressed={values.direction === direction} onClick={() => change('direction', direction)}>{label}</Button>
          ))}
        </div>
        <div className="grid gap-2">
          <Field id="exchange-rate" label={`Курс, ₸ за 1 ${currency.symbol}`} placeholder={`Например, ${currency.example}`}
            hint={source} {...field('rate')} action={
              <Button id="refresh-rate" type="button" variant="secondary" disabled={loading} onClick={refresh}>
                <RefreshCw aria-hidden="true" className={loading ? 'motion-safe:animate-spin' : ''} />
                {loading ? 'Обновляем курс…' : 'Обновить курс'}
              </Button>
            } />
          {status === 'error' && <p role="status" className="text-sm text-destructive">Не удалось обновить курс</p>}
        </div>
        <Field id="currency-amount" label={inTenge ? `Сумма, ${currency.symbol}` : 'Сумма, ₸'}
          placeholder={inTenge ? 'Например, 20' : 'Например, 10 000'}
          {...field('amount')} inputMode={inTenge ? 'decimal' : 'numeric'} />
      </form>
      <MoneyResult label={inTenge ? 'Сумма в тенге' : currency.resultLabel}
        value={converted !== undefined && (inTenge ? formatTenge(converted) : formatForeignAmount(converted, currency.symbol))}
        hint="Введите курс и сумму, чтобы увидеть результат" />
    </Panel>
  )
}
