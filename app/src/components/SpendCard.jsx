const amountFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 0,
})

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

export default function SpendCard({ category, amount, date, comment }) {
  return (
    <li className="rounded-2xl bg-surface p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h3 className="text-xl font-semibold">{category}</h3>
        <span className="whitespace-nowrap text-xl font-bold tabular-nums text-primary">
          {amountFormat.format(amount)} ₸
        </span>
      </div>
      <time className="mt-2 block text-sm text-on-surface-variant" dateTime={date}>
        {dateFormat.format(new Date(date))}
      </time>
      {comment && <p className="mt-2">{comment}</p>}
    </li>
  )
}
