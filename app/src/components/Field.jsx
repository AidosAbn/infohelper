import { Input } from './ui/input'
import { Label } from './ui/label'

export default function Field({ id, label, error, hint, as: Control = Input, children, ...props }) {
  const descriptionId = error ? id + '-error' : hint ? id + '-hint' : undefined
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label htmlFor={id} className="leading-5">{label}</Label>
      <Control id={id} aria-invalid={Boolean(error)} aria-describedby={descriptionId}
        {...props}>{children}</Control>
      {hint && !error && <p id={id + '-hint'} className="text-sm text-muted-foreground">{hint}</p>}
      {error && <p id={id + '-error'} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
