import { ShieldCheck } from 'lucide-react'
import { Badge } from './components/ui/badge'
import ConverterCard from './components/ConverterCard'
import Calculator from './components/Calculator'
import Notes from './components/Notes'
import Calendar from './components/Calendar'
import Weather from './components/Weather'
import Stocks from './components/Stocks'
import Feedback from './components/Feedback'
import DiscountCard from './components/DiscountCard'

export default function App() {
  return (
    <main className="mx-auto flex w-[calc(100%-2rem)] max-w-[520px] flex-col gap-5 py-6 min-[800px]:w-[calc(100%-4rem)] min-[800px]:max-w-[1080px] min-[800px]:gap-6 min-[800px]:py-8">
      <header className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-3xl">Информация под рукой</h1>
          <Badge variant="secondary" className="h-6 gap-1.5 font-medium">
            <ShieldCheck aria-hidden="true" /> Данные в этом браузере
          </Badge>
        </div>
        <Calendar />
      </header>
      <Weather />
      <div className="grid grid-cols-1 gap-5 min-[800px]:grid-cols-2 min-[800px]:gap-6">
        <ConverterCard />
        <Calculator />
        <Notes />
        <DiscountCard />
      </div>
      <Stocks />
      <Feedback />
      <footer className="text-center text-sm text-muted-foreground">
        Расчёты, заметки и календарь работают без интернета. Для обновления курсов, погоды и графика нужна сеть.
      </footer>
    </main>
  )
}
