import { useState } from 'react'
import SpendCard from './components/SpendCard.jsx'
import DiscountCard from './components/DiscountCard.jsx'
import './App.css'

const spends = [
  { id: 1, category: 'Продукты', amount: 15000, date: '2026-12-14', comment: 'Покупки на неделю' },
  { id: 2, category: 'Транспорт', amount: 240, date: '2026-12-14', comment: '' },
  { id: 3, category: 'Книги', amount: 4500, date: '2026-12-13', comment: 'Учебник по JavaScript' },
]

const discountExamples = [
  { id: 'backpack', name: 'Рюкзак', price: 15000, discountPercent: 10 },
  { id: 'book', name: 'Книга', price: 10000, discountPercent: 12.5 },
  { id: 'notebook', name: 'Блокнот', price: 999, discountPercent: 10 },
]

export default function App() {
  const [showSpends, setShowSpends] = useState(true)

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <h1 className="text-3xl font-bold">Информация под рукой</h1>
      <section className="mt-8" aria-labelledby="spends-heading">
        <h2 id="spends-heading" className="mb-4 text-2xl font-semibold text-primary">
          Расходы
        </h2>
        <button
          type="button"
          className="mb-4 min-h-12 rounded-lg bg-primary px-4 font-semibold text-surface"
          aria-expanded={showSpends}
          onClick={() => setShowSpends((visible) => !visible)}
        >
          {showSpends ? 'Скрыть расходы' : 'Показать расходы'}
        </button>
        {showSpends && (
          <ul className="grid gap-4">
            {spends.map((spend) => (
              <SpendCard
                key={spend.id}
                category={spend.category}
                amount={spend.amount}
                date={spend.date}
                comment={spend.comment}
              />
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8" aria-labelledby="discounts-heading">
        <h2 id="discounts-heading" className="mb-4 text-2xl font-semibold text-primary">
          Цена со скидкой
        </h2>
        <ul className="grid gap-4">
          {discountExamples.map((item) => (
            <DiscountCard
              key={item.id}
              name={item.name}
              price={item.price}
              discountPercent={item.discountPercent}
            />
          ))}
        </ul>
      </section>
    </main>
  )
}
