import { useState } from 'react'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { Subject } from '../types/bars'
import { analyze, averageLabel, coursework, minimumForOne, minimumLabel, statusNames, withNextLesson, type AttendanceEntry, type Grade } from '../utils/planner'

export function GradeScenario({ subject, attendance }: { subject: Subject; attendance?: AttendanceEntry }) {
  const rows = coursework(subject)
  const [rowId, setRowId] = useState(rows.find(row => row.item.grade === null)?.index ?? rows[0]?.index ?? -1)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [lesson, setLesson] = useState<'attend' | 'skip' | 'none'>('none')
  const grades: Record<number, Grade> = {}
  let invalid = false
  for (const { item, index } of rows) {
    const draft = drafts[index]
    if (!draft) continue
    if (typeof item.grade === 'string') grades[index] = draft
    else {
      const value = Number(draft.replace(',', '.'))
      if (!Number.isFinite(value) || value < 0 || value > 5 || !/^\d+(?:[.,]\d+)?$/.test(draft)) invalid = true
      else grades[index] = value
    }
  }
  const nextAttendance = withNextLesson(attendance, lesson)
  const after = analyze(subject, nextAttendance, grades)
  const otherEstimates = { ...grades }
  delete otherEstimates[rowId]
  const floor = minimumForOne(analyze(subject, attendance, otherEstimates), rowId)
  const changed = Object.values(drafts).some(Boolean) || (attendance && lesson !== 'none')
  const selected = rows.find(row => row.index === rowId)
  function updateGrade(value: string) { setDrafts(current => ({ ...current, [rowId]: value })) }
  function reset() { setDrafts({}); setLesson('none') }

  return <section className="card panel scenario">
    <div className="panel-heading"><div className="panel-title"><SlidersHorizontal size={18} /><h3>Что, если…</h3></div>
      {changed && <button type="button" className="text-link reset-button" onClick={reset}><RotateCcw size={13} />Сбросить сценарий</button>}</div>
    <p className="fine-print">Подставьте будущие оценки или результат пересдачи. Оценки из БАРС останутся в исходной сводке.</p>
    {selected && <div className="scenario-fields">
      <label>Работа для сценария<select value={rowId} onChange={e => setRowId(Number(e.target.value))}>
        {rows.map(({ item, index }) => <option key={index} value={index}>{item.name}{item.grade !== null ? ' · ' + item.grade : ''}{drafts[index] ? ' → ' + drafts[index] : ''}</option>)}
      </select></label>
      <label>Оценка по сценарию{typeof selected.item.grade === 'string'
        ? <select value={drafts[rowId] ?? ''} onChange={e => updateGrade(e.target.value)}><option value="">Как в БАРС</option><option>Зачтено</option><option>Не зачтено</option></select>
        : <input inputMode="decimal" placeholder="От 0 до 5" value={drafts[rowId] ?? ''} onChange={e => updateGrade(e.target.value)} />}</label>
    </div>}
    {floor !== null && <p className="fine-print">Минимум по выбранной работе при пятёрках за остальные ещё не оценённые работы — <strong>{minimumLabel(floor)}</strong>.</p>}
    <fieldset><legend>Следующее занятие</legend><div className="lesson-options">
      {([['none', 'Без изменения'], ['attend', 'Посещу'], ['skip', 'Пропущу']] as const).map(([key, label]) =>
        <label key={key}><input type="radio" name="next-lesson" checked={(attendance ? lesson : 'none') === key} disabled={!attendance} onChange={() => setLesson(key)} /><span>{label}</span></label>)}
    </div></fieldset>
    {!attendance && <p className="fine-print">Введите посещаемость, чтобы проверить ещё один пропуск.</p>}
    {invalid ? <p className="form-error" role="alert">Проверьте оценки в сценарии. Допустимый диапазон от 0 до 5.</p> :
      <div className="scenario-output" aria-live="polite">
        <strong>{changed ? 'По сценарию' : 'Сейчас'} · {statusNames[after.status]}</strong>
        <p>Средний {averageLabel(after.current)}{after.unknownGraded && ' по известным весам'} · Сдано {after.passed} из {after.rows.length} · Пропуски {after.visits ? after.visits.percent.toLocaleString('ru-RU', { maximumFractionDigits: 3 }) + ' %' : 'неизвестны'}</p>
        {after.unreachable ? <p>Даже пятёрок за оставшиеся работы недостаточно для 4,20.</p> :
          after.minimum !== null && <p>Требуемый средний по оставшимся работам — {minimumLabel(after.minimum)}.</p>}
        {!!after.failed.length && <p>Есть несданные работы: {after.failed.length}.</p>}
        {after.visits && !after.visits.withinLimit && <p>Для возврата к лимиту нужно посетить подряд ещё {after.visits.attendToRecover} зан.</p>}
      </div>}
  </section>
}
