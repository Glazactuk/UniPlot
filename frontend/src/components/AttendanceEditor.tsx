import { useState, type FormEvent } from 'react'
import { CalendarCheck } from 'lucide-react'
import { validAttendance, type Attendance, type AttendanceEntry } from '../utils/planner'

export function AttendanceEditor({ entry, save }: { entry?: AttendanceEntry; save: (value: Attendance | null) => void }) {
  const [held, setHeld] = useState(entry ? String(entry.held) : '')
  const [missed, setMissed] = useState(entry ? String(entry.missed) : '')
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!/^\d+$/.test(held) || !/^\d+$/.test(missed) || !validAttendance(Number(held), Number(missed))) {
      setError('Введите целые числа от 0 до 1 000 000. Пропусков может быть не больше, чем проведённых занятий.')
      return
    }
    setError('')
    save({ held: Number(held), missed: Number(missed) })
  }

  return <section className="card panel attendance-editor">
    <div className="panel-heading"><div className="panel-title"><CalendarCheck size={18} /><h3>Посещаемость</h3></div>
      <span className="meta-tag">{entry ? (entry.source === 'bars' ? 'Из БАРС' : 'Вручную') : 'Нет данных'}</span></div>
    <p className="fine-print">{entry ? 'Фактические занятия за этот семестр.' : 'Для проверки лимита укажите данные по этому предмету за семестр.'}</p>
    <form onSubmit={submit} noValidate>
      <label>Проведено занятий<input type="number" inputMode="numeric" min="0" step="1" value={held} onChange={e => setHeld(e.target.value)} placeholder="Всего" /></label>
      <label>Из них пропущено<input type="number" inputMode="numeric" min="0" step="1" value={missed} onChange={e => setMissed(e.target.value)} placeholder="Пропуски" /></label>
      <button className="secondary-button" type="submit">Учесть</button>
      {entry?.source === 'manual' && <button className="text-link" type="button" onClick={() => save(null)}>Сбросить ввод</button>}
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>
}
