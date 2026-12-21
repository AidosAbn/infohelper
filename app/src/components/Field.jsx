import { Input } from './ui/input'
import { Label } from './ui/label'

export default function Field({ id, label, error, as: Control = Input, children, ...props }) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label htmlFor={id} className="leading-5">{label}</Label>
      <Control id={id} aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}
        {...props}>{children}</Control>
      {error && <p id={id + '-error'} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
