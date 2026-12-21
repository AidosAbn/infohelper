export default function MoneyResult({ label, value, hint, children }) {
  return (
    <div aria-live="polite" aria-atomic="true"
      className="mt-auto flex min-h-28 flex-col justify-center rounded-xl bg-muted px-5 py-4 text-muted-foreground">
      {value ? <>
        <p>{label}</p>
        <output className="text-3xl font-semibold tracking-tight text-primary tabular-nums [overflow-wrap:anywhere]">{value}</output>
        {children}
      </> : <p>{hint}</p>}
    </div>
  )
}
