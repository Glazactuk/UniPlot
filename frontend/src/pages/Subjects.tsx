import { BookOpen, ChevronDown } from 'lucide-react'
import { EmptyState, PageHeading } from '../components/Shared'
import type { Subject } from '../types/bars'
import { formatDate, formatPeriod, formatValue, plural } from '../utils/academics'
import { result } from '../utils/planner'

export function Subjects({ subjects }: { subjects: Subject[] | null }) {
  return <>
    <PageHeading title="Предметы">Оценки, вес и плановые даты мероприятий по каждому предмету.</PageHeading>
    {!subjects ? <section className="card full-empty"><EmptyState icon={BookOpen} title="Список предметов пока пуст" action>
      Подключите БАРС, чтобы увидеть свои предметы.
    </EmptyState></section> :
      <div className="subject-list">{subjects.map((subject, index) =>
        <details className="card subject" key={index}>
          <summary><span className="metric-icon coffee"><BookOpen size={20} /></span>
            <span className="subject-summary"><strong>{subject.name}</strong>
              <small>{plural(subject.assessments.length, 'мероприятие', 'мероприятия', 'мероприятий')}</small></span>
            <ChevronDown className="disclosure" size={19} />
          </summary>
          {!subject.assessments.length ? <p className="subject-empty">В файле нет мероприятий по этому предмету.</p> :
            <table className="subject-table"><caption className="sr-only">Мероприятия по предмету «{subject.name}»</caption>
              <thead><tr>{['Мероприятие', 'Вес', 'По плану БАРС', 'Оценка', 'Дата оценки'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{subject.assessments.map((item, i) => <tr key={i}>
                <th scope="row">{item.name}{item.kind === 'final' && <small className="final-mark">Промежуточная аттестация</small>}</th>
                <td data-label="Вес">{item.weight === null ? 'Не указан' : formatValue(item.weight) + ' %'}</td>
                <td data-label="По плану БАРС">{formatPeriod(item)}</td>
                <td data-label="Оценка"><span className={'grade ' + result(item.grade)}>{item.grade === null ? 'Нет оценки' : formatValue(item.grade)}</span></td>
                <td data-label="Дата оценки">{item.grading_date ? formatDate(item.grading_date) : 'Не указана'}</td>
              </tr>)}</tbody>
            </table>}
        </details>)}</div>}
  </>
}
