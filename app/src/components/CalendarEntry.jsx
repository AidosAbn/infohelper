import { types } from '../lib/calendar'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export default function CalendarEntry({ entry, onEdit, onRemove }) {
  return (
    <li className="space-y-2 rounded-xl bg-muted p-3 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2">
        <Badge variant="secondary">{types.get(entry.type)}</Badge>
        {entry.time && <time className="font-semibold">{entry.time}</time>}
      </div>
      <h4 className="text-base font-semibold">{entry.title}</h4>
      {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onEdit(entry)}>Изменить</Button>
        <Button variant="destructive" onClick={() => onRemove(entry.id)}>Удалить</Button>
      </div>
    </li>
  )
}
