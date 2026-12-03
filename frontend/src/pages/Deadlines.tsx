import { CalendarClock, ChevronDown, Info } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, PageHeading } from '../components/Shared'
import { PastAssessmentsNotice } from '../components/PastAssessmentsNotice'
import type { ConnectionState } from '../hooks/useAcademicData'
import { UpcomingList } from '../components/UpcomingList'
import type { Subject } from '../types/bars'
import { formatDate, pastUnrated, upcoming, type PlannedItem } from '../utils/academics'

interface Props {
  subjects: Subject[] | null
  today: string
  connection: ConnectionState
  sync: () => void
}

export function Deadlines({ subjects, today, connection, sync }: Props) {
  const [filter, setFilter] = useState('')
  const matchesSubject = (item: PlannedItem) => filter === '' || String(item.subjectIndex) === filter
  const items = upcoming(subjects ?? [], today).filter(matchesSubject)
  const past = pastUnrated(subjects ?? [], today).filter(matchesSubject)
  const groups = new Map<string, PlannedItem[]>()
  for (const item of items) {
    const group = groups.get(item.start) ?? []
    group.push(item)
    groups.set(item.start, group)
  }
  return <>
    <PageHeading title="Сроки мероприятий">Предстоящие и текущие мероприятия без выставленной оценки.</PageHeading>
    <div className="notice"><Info size={18} /><p>БАРС указывает плановую дату или период проведения. Точный срок сдачи уточняйте у преподавателя.</p></div>
    {subjects && <div className="filter-row"><label htmlFor="subject-filter">Предмет</label><div className="select-wrap">
      <select id="subject-filter" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">Все предметы</option>
        {subjects.map((subject, i) => <option key={i} value={i}>{subject.name}</option>)}
      </select><ChevronDown size={16} /></div></div>}
    <PastAssessmentsNotice items={past} connection={connection} sync={sync} />
    {groups.size ? [...groups].map(([date, rows]) =>
      <section key={date} className="card date-group"><h2>{formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
        <UpcomingList items={rows} today={today} /></section>,
    ) : <section className="card full-empty"><EmptyState icon={CalendarClock} title={subjects ? 'Нет предстоящих мероприятий' : 'Календарь пока пуст'} action={!subjects}>
      {subjects ? 'В выбранных предметах нет мероприятий с подходящими датами.' : 'Подключите БАРС, чтобы собрать плановые даты в одном месте.'}
    </EmptyState></section>}
  </>
}
