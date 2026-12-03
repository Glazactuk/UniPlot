import { describe, expect, it } from 'vitest'
import { type Assessment, type Subject } from '../src/types/bars'
import { formatPeriod, pastUnrated, proximity, summarize, upcoming } from '../src/utils/academics'

const blank: Assessment = { name: 'Работа', grade: null, weight: null, scheduled_start: null, scheduled_end: null, grading_date: null }
const rows: Subject[] = [
  { name: 'Предмет', assessments: [
    { ...blank, grade: 0 }, { ...blank, grade: 'Не зачтено' }, blank,
    { ...blank, scheduled_start: '2026-11-25' },
    { ...blank, scheduled_start: '2026-11-12', scheduled_end: '2026-11-19' },
    { ...blank, scheduled_start: '2026-11-18' },
    { ...blank, scheduled_start: '2026-11-19' },
  ] },
]

describe('Учебная статистика', () => {
  it('учитывает нулевую и текстовую оценки, включая отрицательный результат', () => {
    expect(summarize(rows)).toEqual({ total: 7, graded: 2, pending: 5, percent: 29 })
    expect(summarize([]).percent).toBe(0)
  })
  it('сортирует будущие даты и текущие периоды, исключает прошедшие и неизвестные', () => {
    expect(upcoming(rows, '2026-11-19').map(item => item.start))
      .toEqual(['2026-11-12', '2026-11-19', '2026-11-25'])
  })
  it('не включает оценённое мероприятие с будущей датой', () => {
    expect(upcoming([{ name: 'Тест', assessments: [{ ...blank, grade: 5, scheduled_start: '2027-01-01' }] }], '2026-11-19')).toEqual([])
  })
  it('отмечает начало, текущий период и ближайшие семь календарных дней', () => {
    const today = '2026-11-19'
    expect(['2026-11-18', today, '2026-11-20', '2026-11-21', '2026-11-26', '2026-11-27']
      .map(date => proximity(date, today))).toEqual(['Идёт сейчас', 'Сегодня', 'Завтра', 'Через 2 дня', 'Через 7 дней', null])
    expect(formatPeriod(blank)).toBe('Дата не указана')
  })
})

it('напоминает с первого дня после окончания, пока оценка отсутствует', () => {
  const subject = { name: 'Физика', assessments: [
    { ...blank, name: 'Период', scheduled_start: '2026-11-12', scheduled_end: '2026-11-19' },
    { ...blank, name: 'Один день', scheduled_start: '2026-11-18' },
    { ...blank, grade: 0, scheduled_start: '2026-11-12' },
    blank,
  ] }
  expect(pastUnrated([subject], '2026-11-19').map(item => item.assessment.name)).toEqual(['Один день'])
  expect(pastUnrated([subject], '2026-11-20').map(item => item.lastDay)).toEqual(['2026-11-19', '2026-11-18'])
})
