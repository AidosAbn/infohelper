import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import Panel from './Panel'
import { Label } from './ui/label'
import useStored from '../lib/useStored'

export default function Notes() {
  const { initial, save, failed } = useStored('notes')
  const [text, setText] = useState(typeof initial?.text === 'string' ? initial.text : null)

  function update(e) {
    setText(e.target.value)
    save({ text: e.target.value })
  }

  return (
    <Panel id="notes-heading" title="Заметки" icon={NotebookPen} description="Текст и ссылки под рукой">
      <Label htmlFor="notes-text" className="sr-only">Текст заметки</Label>
      <textarea id="notes-text" rows={9} className="flex-1 resize-y p-4 leading-7 placeholder:text-muted-foreground"
        placeholder="Напишите или вставьте текст и ссылки" spellCheck={false}
        value={text ?? ''} onChange={update} aria-describedby="notes-status" />
      <p id="notes-status" role="status" className={failed ? 'text-destructive' : 'text-success'}>
        {failed ? 'Не удалось сохранить. Скопируйте текст перед закрытием страницы.'
          : text === null ? 'Сохраняется в этом браузере' : 'Сохранено'}
      </p>
    </Panel>
  )
}
