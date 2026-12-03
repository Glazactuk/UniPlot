import type { Assessment, Subject } from '../types/bars'

const moscowDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' })
const pluralRules = new Intl.PluralRules('ru')
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 })

export function todayInMoscow() {
  return moscowDate.format(new Date())
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('ru-RU', { timeZone: 'UTC', ...options })
}

export function formatPeriod(item: Assessment) {
  if (!item.scheduled_start) return 'Дата не указана'
  const start = formatDate(item.scheduled_start)
  return item.scheduled_end ? start + ' — ' + formatDate(item.scheduled_end) : start
}

export function formatValue(value: string | number) {
  return typeof value === 'number' ? numberFormat.format(value) : value
}

export function plural(n: number, one: string, few: string, many: string) {
  const form = pluralRules.select(n)
  return n + ' ' + (form === 'one' ? one : form === 'few' ? few : many)
}

export function summarize(subjects: Subject[]) {
  const assessments = subjects.flatMap(subject => subject.assessments)
  const total = assessments.length
  const graded = assessments.filter(item => item.grade !== null).length
  return { total, graded, pending: total - graded, percent: total ? Math.round(graded / total * 100) : 0 }
}

export interface PlannedItem {
  key: string
  subjectIndex: number
  subject: string
  assessment: Assessment
  start: string
}

function scheduledWithoutGrade(subjects: Subject[]): PlannedItem[] {
  return subjects.flatMap((subject, subjectIndex) =>
    subject.assessments.flatMap((assessment, index) => {
      const start = assessment.scheduled_start
      if (assessment.grade !== null || !start) return []
      return [{ key: subjectIndex + '-' + index, subjectIndex, subject: subject.name, assessment, start }]
    }),
  )
}

export function upcoming(subjects: Subject[], today: string): PlannedItem[] {
  return scheduledWithoutGrade(subjects)
    .filter(item => (item.assessment.scheduled_end ?? item.start) >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
}

export function pastUnrated(subjects: Subject[], today: string) {
  return scheduledWithoutGrade(subjects)
    .map(item => ({ ...item, lastDay: item.assessment.scheduled_end ?? item.start }))
    .filter(item => item.lastDay < today)
    .sort((a, b) => b.lastDay.localeCompare(a.lastDay))
}

export function proximity(start: string, today: string) {
  const days = (Date.parse(start) - Date.parse(today)) / 86_400_000
  if (days < 0) return 'Идёт сейчас'
  if (days === 0) return 'Сегодня'
  if (days === 1) return 'Завтра'
  if (days <= 7) return 'Через ' + plural(days, 'день', 'дня', 'дней')
  return null
}
