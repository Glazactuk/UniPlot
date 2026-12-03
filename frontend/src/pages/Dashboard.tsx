import { Award, BookOpen, Cable, CalendarDays, CheckCheck, CircleCheck, ClipboardList, Clock3, Database, PieChart } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ImportLink, PageHeading } from '../components/Shared'
import { AutomationSummary } from '../components/AutomationSummary'
import type { ConnectionState } from '../hooks/useAcademicData'
import type { Priority } from '../utils/planner'
import { PastAssessmentsNotice } from '../components/PastAssessmentsNotice'
import { UpcomingList } from '../components/UpcomingList'
import type { Subject } from '../types/bars'
import { pastUnrated, summarize, upcoming } from '../utils/academics'

interface Props {
  subjects: Subject[] | null
  today: string
  priorities: Priority[]
  connection: ConnectionState
  sync: () => void
}

export function Dashboard({ subjects, today, priorities, connection, sync }: Props) {
  const first = priorities[0]
  const { total, graded, pending, percent } = summarize(subjects ?? [])
  const items = upcoming(subjects ?? [], today)
  const metrics = [
    { label: 'Предметы', value: subjects?.length, icon: BookOpen, color: 'coffee' },
    { label: 'Мероприятия', value: total, icon: ClipboardList, color: 'sand' },
    { label: 'С оценкой', value: graded, icon: CircleCheck, color: 'green' },
    { label: 'Без оценки', value: pending, icon: Clock3, color: 'orange' },
  ]

  return <>
    <div className="dashboard-heading">
      <PageHeading title="Обзор успеваемости">Ваш учебный план, оценки и ближайшие мероприятия.</PageHeading>
      {subjects && <ImportLink>Обновить данные</ImportLink>}
    </div>
    <section className="hero">
      <div className="hero-content">
        <span className="source-tag">{first ? <Award size={14} /> : <Database size={14} />}{first ? 'План подготовки' : 'БАРС МЭИ'}</span>
        <h2>{first ? first.subject.name : 'Подключите БАРС'}</h2>
        <p>{first ? first.action : 'Войдите в БАРС, чтобы увидеть свои шансы на автомат и понять, за какую работу взяться первой.'}</p>
        <div className="button-row">{first
          ? <Link className="hero-button" to={'/automats?subject=' + first.index}><Award size={16} />Рассчитать автомат</Link>
          : <Link className="hero-button" to="/import"><Cable size={16} />Подключить БАРС</Link>}</div>
      </div>
    </section>
    <div className="source-line"><span className={'source-light source-' + connection.status} />
      <span>{connection.detail}</span>
      {subjects && connection.status !== 'synced' && <span>Показаны последние загруженные данные.</span>}
    </div>
    <PastAssessmentsNotice items={pastUnrated(subjects ?? [], today)} connection={connection} sync={sync} />
    <AutomationSummary priorities={priorities} />
    <section className="summary-section" aria-labelledby="summary-title">
      <h2 id="summary-title" className="section-title">Учебная сводка</h2>
      <div className="metrics">{metrics.map(({ label, value, icon: Icon, color }) =>
        <div className="metric card" key={label}>
          <span className={'metric-icon ' + color}><Icon size={20} /></span>
          <span className="metric-label">{label}</span>
          <strong className="metric-value">{subjects ? value : '—'}</strong>
        </div>,
      )}</div>
    </section>
    <div className="dashboard-lower">
      <section className="card panel progress-panel" aria-labelledby="progress-title">
        <div className="panel-title"><PieChart size={18} /><h2 id="progress-title">Учебный прогресс</h2></div>
        <div className="progress-visual">
          <div className="progress-ring" style={{ '--progress': percent + '%' } as CSSProperties}>
            <div><strong>{subjects && total ? percent + '%' : '—'}</strong><small>оценено</small></div>
          </div>
        </div>
        <div className="legend"><span><i className="graded-dot" />С оценкой</span><strong>{subjects ? graded : '—'}</strong></div>
        <div className="legend"><span><i />Без оценки</span><strong>{subjects ? pending : '—'}</strong></div>
      </section>
      <section className="card panel upcoming-panel" aria-labelledby="upcoming-title">
        <div className="panel-heading">
          <div className="panel-title"><CalendarDays size={18} /><h2 id="upcoming-title">Ближайшие мероприятия</h2></div>
          <Link className="text-link" to="/deadlines">Все сроки{subjects && ' (' + items.length + ')'}</Link>
        </div>
        {items.length ? <UpcomingList items={items.slice(0, 3)} today={today} /> :
          <EmptyState icon={subjects ? CheckCheck : CalendarDays} title={subjects ? 'Ближайших мероприятий нет' : 'Пока нет мероприятий'}>
            {subjects ? 'В ведомости нет предстоящих мероприятий без оценки.' : 'После синхронизации здесь появятся плановые даты из БАРС.'}
          </EmptyState>}
      </section>
    </div>
  </>
}
