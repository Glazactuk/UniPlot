import type { Assessment, Subject } from '../types/bars'
import { formatDate } from './academics'

export const TARGET = 4.2
export const PASS = 2
const MAX_GRADE = 5
const EPSILON = Number.EPSILON * 16
const day = 86_400_000

export interface Attendance {
  held: number
  missed: number
}
export interface AttendanceEntry extends Attendance {
  source: 'bars' | 'manual'
}
export type AttendanceBook = Record<number, AttendanceEntry>
export type Grade = Assessment['grade']
type Result = 'passed' | 'failed' | 'pending' | 'unknown'

export function result(grade: Grade): Result {
  if (grade === null) return 'pending'
  if (typeof grade === 'number') {
    if (!Number.isFinite(grade) || grade < 0 || grade > MAX_GRADE) return 'unknown'
    return grade >= PASS ? 'passed' : 'failed'
  }
  const text = grade.trim().toLowerCase().replaceAll('ё', 'е')
  if (['зачтено', 'зачет'].includes(text)) return 'passed'
  if (['не зачтено', 'незачет'].includes(text)) return 'failed'
  return 'unknown'
}

export function validAttendance(held: unknown, missed: unknown): boolean {
  return typeof held === 'number' && typeof missed === 'number'
    && Number.isSafeInteger(held) && Number.isSafeInteger(missed)
    && held >= 0 && missed >= 0 && missed <= held && held <= 1_000_000
}

export function attendanceStats(input?: Attendance) {
  if (!input || !validAttendance(input.held, input.missed) || input.held === 0) return null
  const { held, missed } = input
  // 6,25 % = 1/16. Сравнение в целых числах сохраняет точную границу.
  return {
    percent: 100 * missed / held,
    withinLimit: 16 * missed <= held,
    attendToRecover: Math.max(0, 16 * missed - held),
    canMissNext: Math.max(0, Math.floor((held - 16 * missed) / 15)),
  }
}

export function withNextLesson(base: Attendance | undefined, lesson: 'attend' | 'skip' | 'none') {
  if (!base || lesson === 'none') return base
  return { held: base.held + 1, missed: base.missed + Number(lesson === 'skip') }
}

export function coursework(subject: Subject) {
  return subject.assessments.flatMap((item, index) => item.kind === 'final' ? [] : [{ item, index }])
}

export function analyze(subject: Subject, attendance?: Attendance, estimates: Readonly<Record<number, Grade>> = {}) {
  const rows = coursework(subject).map(({ item, index }) => {
    const grade = Object.hasOwn(estimates, index) ? estimates[index]! : item.grade
    return { item, index, grade, result: result(grade) }
  })
  let earned = 0
  let gradedWeight = 0
  let remainingWeight = 0
  let unknownGraded = false
  let unknownRemaining = false
  for (const { item, grade, result: state } of rows) {
    if (state === 'unknown') { unknownGraded = true; continue }
    if (typeof grade === 'string') continue
    if (item.weight === null || !Number.isFinite(item.weight) || item.weight < 0) {
      if (grade === null) unknownRemaining = true
      else unknownGraded = true
      continue
    }
    if (grade === null) remainingWeight += item.weight
    else {
      earned += grade * item.weight
      gradedWeight += item.weight
    }
  }

  const totalWeight = gradedWeight + remainingWeight
  const current = gradedWeight > 0 ? earned / gradedWeight : null
  const knownWeights = !unknownGraded && !unknownRemaining
  const ceiling = knownWeights && totalWeight > 0 ? (earned + MAX_GRADE * remainingWeight) / totalWeight : null
  const minimum = knownWeights && remainingWeight > 0
    ? Math.max(PASS, (TARGET * totalWeight - earned) / remainingWeight) : null
  const unreachable = ceiling !== null && ceiling < TARGET - EPSILON
  const failed = rows.filter(row => row.result === 'failed')
  const pending = rows.filter(row => row.result === 'pending')
  const visits = attendanceStats(attendance)
  const passed = rows.filter(row => row.result === 'passed').length
  const averageMet = !unknownGraded && current !== null && current >= TARGET - EPSILON

  let status: 'met' | 'retake' | 'attendance' | 'unknown' | 'possible'
  if (failed.length || unreachable) status = 'retake'
  else if (visits && !visits.withinLimit) status = 'attendance'
  else if (!knownWeights || ceiling === null || !visits) status = 'unknown'
  else if (passed === rows.length && averageMet) status = 'met'
  else status = 'possible'

  return { rows, current, averageMet, earned, gradedWeight, totalWeight, remainingWeight, minimum, ceiling,
    unknownGraded, knownWeights, unreachable, failed, pending, passed, visits, status }
}

export type Analysis = ReturnType<typeof analyze>
export const statusNames: Record<Analysis['status'], string> = {
  met: 'Условия выполнены',
  possible: 'Автомат достижим',
  retake: 'Нужно улучшить оценки',
  attendance: 'Превышен лимит пропусков',
  unknown: 'Данных недостаточно',
}

const decimal = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function averageLabel(value: number | null) {
  if (value === null) return '—'
  if (value < TARGET - EPSILON && Math.round(value * 100) === 420) return '< 4,20'
  return decimal.format(value)
}

export function minimumLabel(value: number) {
  return decimal.format(Math.ceil((value - EPSILON) * 100) / 100)
}

export function minimumForOne(a: Analysis, rowIndex: number) {
  const row = a.rows.find(entry => entry.index === rowIndex)
  if (!row || typeof row.grade === 'string' || !a.knownWeights || a.totalWeight === 0) return null
  const weight = row.item.weight
  if (!weight) return a.unreachable ? null : PASS
  const bestOtherGrades = a.earned + MAX_GRADE * a.remainingWeight - (row.grade ?? MAX_GRADE) * weight
  const needed = Math.max(PASS, (TARGET * a.totalWeight - bestOtherGrades) / weight)
  return needed <= MAX_GRADE + EPSILON ? Math.min(needed, MAX_GRADE) : null
}

function clamp(value: number) { return Math.max(0, Math.min(1, value)) }

export function rankSubjects(subjects: Subject[], attendance: AttendanceBook, today: string) {
  const startOfDay = Date.parse(today)
  const list = subjects.map((subject, index) => {
    const analysis = analyze(subject, attendance[index])
    const dated = analysis.pending.filter(({ item }) => item.scheduled_start && (item.scheduled_end ?? item.scheduled_start) >= today)
      .sort((a, b) => a.item.scheduled_start!.localeCompare(b.item.scheduled_start!))
    const next = dated[0]?.item
    const start = next?.scheduled_start
    const days = start ? Math.max(0, (Date.parse(start) - startOfDay) / day) : null
    const hasWork = analysis.pending.length > 0 || analysis.failed.length > 0 || analysis.unreachable
    let action = 'Уточнить недостающие данные'
    if (analysis.failed.length) action = 'Пересдать работу «' + analysis.failed[0]!.item.name + '»'
    else if (analysis.unreachable) action = 'Уточнить возможность пересдачи для повышения балла'
    else if (next) action = 'Подготовиться к работе «' + next.name + '»'
    else if (analysis.pending.length) action = 'Уточнить результат или дату работы «' + analysis.pending[0]!.item.name + '»'
    else if (analysis.status === 'attendance') action = 'Посетить следующие занятия'
    else if (analysis.status === 'met') action = 'Все текущие работы закрыты'
    else if (!analysis.visits && analysis.averageMet) action = 'Уточнить число проведённых занятий и пропусков'

    const urgency = days === null ? 0 : 40 / (1 + days / 7)
    const deficit = analysis.current === null || analysis.unknownGraded ? 0.5 : clamp((5 - analysis.current) / 3)
    const gradePressure = 35 * deficit
    // В приоритете достижимые цели с малым запасом. При пересдаче уже нужен другой план.
    let difficulty = analysis.minimum === null ? 0.5 : clamp((analysis.minimum - PASS) / (MAX_GRADE - PASS))
    if (analysis.unreachable) difficulty = 0.15
    else if (analysis.failed.length) difficulty = 1
    if (analysis.visits && !analysis.visits.withinLimit) difficulty = Math.min(difficulty, 0.4)
    const score = urgency + gradePressure + 25 * difficulty
    const group = hasWork ? 0 : analysis.status === 'met' ? 2 : 1
    return { subject, index, analysis, action, start, days, score, group,
      dateHint: start ? (days === 0 && start < today ? 'Период уже идёт' : 'По плану ' + formatDate(start)) : 'Ближайшая дата не указана' }
  })
  return list.sort((a, b) => a.group - b.group || b.score - a.score || a.index - b.index)
}
export type Priority = ReturnType<typeof rankSubjects>[number]
