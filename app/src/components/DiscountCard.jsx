const numberFormat = new Intl.NumberFormat('ru-RU')

export default function DiscountCard({ name, price, discountPercent }) {
  const discountAmount = Math.round(price * discountPercent / 100)
  const finalPrice = price - discountAmount

  return (
    <li className="rounded-2xl bg-surface p-4 shadow-sm sm:p-6">
      <h3 className="text-xl font-semibold">{name}</h3>
      <dl className="mt-4 grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2">
        <dt>Исходная цена</dt>
        <dd className="text-right tabular-nums">{numberFormat.format(price)} ₸</dd>
        <dt>Скидка ({numberFormat.format(discountPercent)}%)</dt>
        <dd className="text-right tabular-nums">{numberFormat.format(discountAmount)} ₸</dd>
        <dt className="font-bold text-primary">К оплате</dt>
        <dd className="text-right text-xl font-bold tabular-nums text-primary">
          {numberFormat.format(finalPrice)} ₸
        </dd>
      </dl>
    </li>
  )
}
