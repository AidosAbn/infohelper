import { Percent } from 'lucide-react'
import { formatTenge, readDiscount } from '../lib/money'
import useMoneyForm from '../lib/useMoneyForm'
import { Button } from './ui/button'
import Field from './Field'
import MoneyResult from './MoneyResult'
import Panel from './Panel'

const presets = [10, 20, 30, 50]

export default function DiscountCard() {
  const { field, values, change, result, onSubmit, failed } = useMoneyForm(
    'discount', { price: '', percent: '' },
    ({ price, percent }) => readDiscount(price, percent),
  )
  return (
    <Panel id="discount-heading" title="Цена со скидкой" icon={Percent}
      className="min-[800px]:col-start-2 min-[800px]:row-start-1"
      description="Сколько сэкономите и заплатите" failed={failed}>
      <form onSubmit={onSubmit} autoComplete="off" noValidate className="grid gap-4">
        <Field id="product-price" label="Цена, ₸" placeholder="Например, 15 000" {...field('price')} inputMode="numeric" />
        <Field id="discount-percent" label="Скидка, %" placeholder="От 0 до 100" {...field('percent')} />
        <div role="group" aria-label="Выбрать скидку" className="grid grid-cols-4 gap-2 py-1">
          {presets.map(percent => (
            <Button key={percent} type="button" variant="secondary" className="px-1"
              aria-pressed={!result.errors.percent && Number(values.percent.replace(',', '.')) === percent}
              onClick={() => change('percent', String(percent))}>{percent}%</Button>
          ))}
        </div>
      </form>
      <MoneyResult label="К оплате" hint="Введите цену и скидку, чтобы увидеть результат"
        value={result.total !== undefined && formatTenge(result.total)}>
        {result.discount !== undefined && <p>Скидка <output>{formatTenge(result.discount)}</output></p>}
      </MoneyResult>
    </Panel>
  )
}
