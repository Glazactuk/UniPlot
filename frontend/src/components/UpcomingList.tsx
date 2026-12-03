import { formatDate, formatPeriod, proximity, type PlannedItem } from '../utils/academics'

export function UpcomingList({ items, today }: { items: PlannedItem[]; today: string }) {
  return <ul className="upcoming-list">{items.map(({ key, subject, start, assessment }) => {
    const status = proximity(start, today)
    return <li key={key}>
      <time className="date-tile" dateTime={start}>
        <strong>{formatDate(start, { day: 'numeric' })}</strong>
        <span>{formatDate(start, { month: 'short' }).replace('.', '')}</span>
      </time>
      <div className="event-info"><strong>{assessment.name}</strong><span>{subject}</span>
        <small>По плану · {formatPeriod(assessment)}</small></div>
      {status && <span className="near-tag">{status}</span>}
    </li>
  })}</ul>
}
