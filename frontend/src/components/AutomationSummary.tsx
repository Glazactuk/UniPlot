import { Award, BookCheck, CalendarCheck, ChartNoAxesCombined, ListOrdered } from 'lucide-react'
import { Link } from 'react-router-dom'
import { averageLabel, type Priority } from '../utils/planner'

export function RuleStrip() {
  return <dl className="rule-strip">
    <div><dt><ChartNoAxesCombined size={16} />Средний балл</dt><dd>≥ 4,20</dd></div>
    <div><dt><CalendarCheck size={16} />Пропуски</dt><dd>≤ 6,25 %</dd></div>
    <div><dt><BookCheck size={16} />Каждая работа</dt><dd>≥ 2</dd></div>
  </dl>
}

export function AutomationSummary({ priorities }: { priorities: Priority[] }) {
  const active = priorities.filter(row => row.group === 0)
  return <div className="focus-grid">
    <section className="card panel automat-preview">
      <div className="panel-heading"><div className="panel-title"><Award size={19} /><h2>Автоматы</h2></div>
        <Link className="text-link" to="/automats">Открыть расчёт</Link></div>
      <RuleStrip />
      <p className="fine-print">{priorities.length
        ? 'Условия выполнены по предметам: ' + priorities.filter(p => p.analysis.status === 'met').length + ' из ' + priorities.length + '.'
        : 'После подключения здесь появится прогноз по вашим предметам.'}</p>
    </section>
    <section className="card panel priority-preview">
      <div className="panel-heading"><div className="panel-title"><ListOrdered size={19} /><h2>Приоритет подготовки</h2></div>
        {!!active.length && <Link className="text-link" to="/automats">Весь план</Link>}</div>
      {active.length ? <ol>{active.slice(0, 3).map((row, i) => <li key={row.index}>
        <Link to={'/automats?subject=' + row.index}><span className="rank-num">{i + 1}</span>
          <span><strong>{row.subject.name}</strong><small>{row.dateHint}</small></span>
          <b title={row.analysis.unknownGraded ? 'Средний по известным весам' : 'Средний балл'}>{averageLabel(row.analysis.current)}{row.analysis.unknownGraded && '*'}</b>
        </Link></li>)}</ol> :
        <p className="quiet-empty">{priorities.length ? 'Работ для подготовки сейчас нет. Проверьте условия по каждому предмету в «Автоматах».' : 'Здесь появится очередь работ с учётом среднего балла, ближайшей даты и достижимости автомата.'}</p>}
    </section>
  </div>
}
