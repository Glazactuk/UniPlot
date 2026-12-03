import { useState } from 'react'
import { Award, BookCheck, CircleCheck, ListOrdered, NotebookPen } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { RuleStrip } from '../components/AutomationSummary'
import { AttendanceEditor } from '../components/AttendanceEditor'
import { GradeScenario } from '../components/GradeScenario'
import { EmptyState, PageHeading } from '../components/Shared'
import { plural } from '../utils/academics'
import { averageLabel, minimumLabel, statusNames, type Analysis, type Attendance, type AttendanceBook, type Priority } from '../utils/planner'

function MinimumPlan({ a }: { a: Analysis }) {
  const visits = a.visits
  return <div className="minimum-plan">
    <h3><NotebookPen size={17} />Что нужно для автомата</h3>
    <ul>
      {!!a.failed.length && <li>Пересдать работы — {a.failed.map(row => row.item.name).join(', ')}. Нужна оценка от 2 или «Зачтено».</li>}
      {a.unreachable ? <li>Максимум при пятёрках за оставшиеся работы — <strong>{averageLabel(a.ceiling)}</strong>. Для 4,20 потребуется повысить уже выставленную оценку.</li>
        : a.minimum !== null ? <li>По оставшимся работам нужен взвешенный средний <strong>от {minimumLabel(a.minimum)}</strong>. Если получать одинаковые целые оценки — от {Math.ceil(a.minimum - Number.EPSILON * 16)}.</li>
        : !a.knownWeights || a.current === null ? <li>Для точного прогноза нужны числовые оценки по пятибалльной шкале и веса. Уточните их в БАРС.</li>
        : <li>Порог среднего балла достигнут.</li>}
      {!!a.pending.length && <li>Получить результат по всем оставшимся работам ({a.pending.length}). Минимум за каждую — 2 или «Зачтено».</li>}
      {visits ? <li>{visits.withinLimit
        ? 'При текущем числе занятий лимит допускает ещё ' + plural(visits.canMissNext, 'пропуск', 'пропуска', 'пропусков') + ' подряд.'
        : 'Чтобы вернуться к 6,25 %, потребуется посетить подряд ещё ' + plural(visits.attendToRecover, 'занятие', 'занятия', 'занятий') + '.'}</li>
        : <li>Для проверки пропусков нужны число проведённых занятий и количество пропусков.</li>}
    </ul>
  </div>
}

interface Props {
  priorities: Priority[]
  attendance: AttendanceBook
  setAttendance: (index: number, value: Attendance | null) => void
}

export function Automats({ priorities, attendance, setAttendance }: Props) {
  const [params, setParams] = useSearchParams()
  const [first] = useState(priorities[0]?.index)
  const active = params.get('subject') ?? String(first)
  const selected = priorities.find(p => String(p.index) === active) ?? priorities[0]
  const select = (index: number) => setParams({ subject: String(index) }, { replace: true, preventScrollReset: true })
  const a = selected?.analysis
  const visits = selected && attendance[selected.index]
  return <>
    <PageHeading title="Автоматы">Очередь подготовки и расчёт зачёта или экзамена автоматом по вашим правилам.</PageHeading>
    <section className="card rule-banner" aria-label="Условия автомата"><RuleStrip /></section>
    {!selected || !a ? <section className="card full-empty"><EmptyState icon={Award} title="Для прогноза нужны оценки" action>
      Подключите БАРС. Здесь появятся план по каждому предмету и симулятор оценок.
    </EmptyState></section> :
      <div className="planner-grid">
        <aside className="card panel queue-panel">
          <div className="panel-title"><ListOrdered size={19} /><h2>Приоритет подготовки</h2></div>
          <ol className="queue-list">{priorities.map((p, i) => <li key={p.index}>
            <button type="button" aria-pressed={selected.index === p.index} onClick={() => select(p.index)}>
              <span className="rank-num">{i + 1}</span><span><strong>{p.subject.name}</strong><small>{p.group === 2 ? 'Условия выполнены' : 'Балл ' + averageLabel(p.analysis.current) + (p.analysis.unknownGraded ? ' по известным весам' : '')}</small></span>
            </button></li>)}</ol>
          <label className="mobile-queue">Предмет по приоритету<select value={selected.index} onChange={e => select(Number(e.target.value))}>
            {priorities.map((p, i) => <option value={p.index} key={p.index}>{i + 1}. {p.subject.name}</option>)}
          </select></label>
          <details className="ranking-help"><summary>Как устроена очередь</summary><p>Сначала идут предметы с работой для подготовки. До 40 баллов даёт близкая плановая дата, до 35 — низкий средний, до 25 — сложность достижимого автомата. Пересдачи и пропуски меняют прогноз. Процент вероятности по этим данным определить нельзя.</p></details>
        </aside>
        <div className="planner-detail" key={selected.index}>
          <section className="card panel subject-plan">
            <div className="panel-heading"><span className="priority-label">Приоритет {priorities.indexOf(selected) + 1} из {priorities.length}</span><span className={'status-pill status-' + a.status}>{statusNames[a.status]}</span></div>
            <h2>{selected.subject.name}</h2>
            <p className="plan-action">{selected.action}</p>
            {selected.start && <p className="fine-print">{selected.dateHint}</p>}
            <dl className="plan-metrics">
              <div><dt>Средний балл</dt><dd>{averageLabel(a.current)}</dd><small>{a.unknownGraded ? 'по известным весам' : 'цель 4,20'}</small></div>
              <div><dt>Сдано работ</dt><dd>{a.passed} <em>/ {a.rows.length}</em></dd><small>результат от 2</small></div>
              <div><dt>Пропуски</dt><dd>{a.visits ? a.visits.percent.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' %' : '—'}</dd><small>{visits ? visits.missed + ' из ' + visits.held + ' занятий' : 'нет счётчиков'}</small></div>
            </dl>
            <MinimumPlan a={a} />
          </section>
          <AttendanceEditor key={[selected.index, visits?.held, visits?.missed, visits?.source].join('-')} entry={visits} save={v => setAttendance(selected.index, v)} />
          <GradeScenario subject={selected.subject} attendance={visits} />
          <details className="card panel calculation-help"><summary><BookCheck size={16} />Как считается средний балл</summary>
            <p>Сумма произведений «оценка × вес» делится на сумму весов оценённых работ. Например, 5, 4 и 4 с весами по 25 дают 325 / 75 = 4,33… Порог проверяется до округления.</p>
            <p>«Зачтено» закрывает работу без числового балла. Нулевой вес не влияет на средний. Для прогноза предполагаем числовой балл за каждую оставшуюся работу с положительным весом. Строки отдельного раздела промежуточной аттестации исключены.</p>
            <p><CircleCheck size={14} /> Этот расчёт использует ваши пороги. Решение об автомате принимает преподаватель.</p>
          </details>
        </div>
      </div>}
  </>
}
