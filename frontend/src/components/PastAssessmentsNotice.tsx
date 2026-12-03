import { CalendarClock, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ConnectionState } from '../hooks/useAcademicData'
import { formatDate, type pastUnrated } from '../utils/academics'

interface Props {
  items: ReturnType<typeof pastUnrated>
  connection: ConnectionState
  sync: () => void
}

export function PastAssessmentsNotice({ items, connection, sync }: Props) {
  if (!items.length) return null

  return <section className="notice past-assessments" aria-label="Прошедшие мероприятия без оценки">
    <CalendarClock size={18} aria-hidden="true" />
    <div>
      <h2>Плановые даты прошли</h2>
      <p>Эти мероприятия, скорее всего, уже прошли. Обновите ведомость из БАРС, чтобы проверить оценки или новые даты.</p>
      <details>
        <summary>Мероприятия без оценки ({items.length})</summary>
        <ul>{items.map(item => <li key={item.key}>
          {item.assessment.name} · {item.subject} · последний плановый день{' '}
          <time dateTime={item.lastDay}>{formatDate(item.lastDay)}</time>
        </li>)}</ul>
      </details>
      <div className="button-row">
        {connection.status === 'login' || import.meta.env.MODE === 'pages'
          ? <Link className="secondary-button" to="/import">К подключению БАРС</Link>
          : <button className="secondary-button" type="button" disabled={connection.status === 'loading'} onClick={sync}>
            <RefreshCw size={16} aria-hidden="true" />Обновить из БАРС
          </button>}
      </div>
      {connection.status === 'error' && <p role="status">{connection.detail}</p>}
    </div>
  </section>
}
