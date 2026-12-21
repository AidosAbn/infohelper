import { Card, CardDescription } from './ui/card'

export default function Panel({ id, title, description, icon: Icon, action, children, className = '', failed }) {
  return (
    <Card role="region" aria-labelledby={id} className={`min-w-0 gap-5 rounded-2xl p-4 shadow-panel ring-border sm:p-6 ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <Icon aria-hidden="true" className="size-6" strokeWidth={1.8} />
          </span>
          <div>
            <h2 id={id} className="text-xl font-semibold tracking-tight">{title}</h2>
            {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
          </div>
        </div>
        {action}
      </header>
      {children}
      {failed && <p role="status" className="text-destructive">Хранилище недоступно. Изменения могут исчезнуть после обновления.</p>}
    </Card>
  )
}
