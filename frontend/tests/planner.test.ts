import { describe, expect, it } from 'vitest'
import { analyze, attendanceStats, averageLabel, minimumForOne, minimumLabel, rankSubjects, result, validAttendance, withNextLesson, type AttendanceBook } from '../src/utils/planner'
import type { Assessment, Subject } from '../src/types/bars'
import { matchAttendance } from '../src/services/barsSync'

function work(grade: Assessment['grade'], weight: number | null, extra: Partial<Assessment> = {}): Assessment {
  return { name: 'Работа', grade, weight, scheduled_start: null, scheduled_end: null, grading_date: null, ...extra }
}
const subject = (...assessments: Assessment[]): Subject => ({ name: 'Математика', assessments })
const visits = { held: 16, missed: 1 }
const sample = subject(work(5, 25), work(4, 25), work(4, 25))

describe('Условия автомата', () => {
  it('нормирует на сумму известных весов, даже когда она не равна 100', () => {
    const a = analyze(sample, visits)
    expect(a.current).toBeCloseTo(13 / 3, 10)
    expect(a.status).toBe('met')
    expect(a.passed).toBe(3)
    expect(analyze(subject(work(5, 80), work(2, 20)), visits).current).toBe(4.4)
  })
  it('включает точную границу 4,20 и проверяет средний до округления', () => {
    expect(analyze(subject(work(4.2, 100)), visits).status).toBe('met')
    const below = analyze(subject(work(4.199, 100)), visits)
    expect(below.status).toBe('retake')
    expect(averageLabel(below.current)).toBe('< 4,20')
  })
  it('считает двойку проходной и проверяет каждую работу, даже с нулевым весом', () => {
    expect(analyze(subject(work(5, 100), work(2, 0)), visits).status).toBe('met')
    for (const grade of [0, 1, 'Не зачтено', 'Незачёт']) {
      expect(analyze(subject(work(5, 100), work(grade, 0)), visits).status).toBe('retake')
    }
    expect(analyze(subject(work(5, 100), work(null, 0)), visits).status).toBe('possible')
  })
  it('различает зачёт, пропуск данных и неизвестную шкалу', () => {
    const a = analyze(subject(work(4.5, 25), work('Зачтено', 75)), visits)
    expect(a.current).toBe(4.5)
    expect(a.status).toBe('met')
    expect(result('освобождён')).toBe('unknown')
    expect(analyze(subject(work('Зачтено', 100)), visits).status).toBe('unknown')
    expect(analyze(subject(work(5, 0)), visits).current).toBeNull()
    expect(analyze(subject(work(95, 100)), visits).status).toBe('unknown')
    expect(analyze(subject(), visits).status).toBe('unknown')
  })
  it('оставляет неполные веса неизвестными и отделяет итоговый экзамен', () => {
    const a = analyze(subject(work(5, 50), work(3, null), work(null, null)), visits)
    expect(a.current).toBe(5)
    expect(a.unknownGraded).toBe(true)
    expect(a.minimum).toBeNull()
    expect(a.status).toBe('unknown')
    const exam = work(null, 100, { kind: 'final' })
    expect(analyze(subject(...sample.assessments, exam), visits).status).toBe('met')
  })
  it('сохраняет неопределённость при неизвестной посещаемости', () => {
    expect(analyze(sample).status).toBe('unknown')
    expect(analyze(sample, { held: 0, missed: 0 }).status).toBe('unknown')
  })
})

describe('План и сценарии', () => {
  it('считает минимальный средний по остатку и порог конкретной работы', () => {
    const a = analyze(subject(...sample.assessments, work(null, 25)), visits)
    expect(a.current).toBeCloseTo(4.33333, 4)
    expect(a.minimum).toBeCloseTo(3.8)
    expect(minimumForOne(a, 3)).toBeCloseTo(3.8)
    expect(a.ceiling).toBe(4.5)
    expect(minimumLabel(3.801)).toBe('3,81')
    expect(minimumForOne(analyze(subject(work(4, 50), work(null, 25), work(null, 25))), 1)).toBeCloseTo(3.8)
    expect(analyze(subject(work(5, 99), work(null, 1)), visits).minimum).toBe(2)
  })
  it('отмечает невозможность без пересдачи, если даже пятёрки не хватит', () => {
    const a = analyze(subject(work(3, 90), work(null, 10)), visits)
    expect(a.ceiling).toBe(3.2)
    expect(a.unreachable).toBe(true)
    expect(a.status).toBe('retake')
    expect(minimumForOne(a, 1)).toBeNull()
    expect(minimumForOne(a, 0)).toBeCloseTo((4.2 * 100 - 5 * 10) / 90)
  })
  it('заменяет оценку при пересдаче и комбинирует оценки, не меняя источник', () => {
    const s = subject(work(1, 25), work(4, 25), work(null, 50))
    expect(analyze(s, visits, { 0: 5, 2: 5 }).current).toBe(4.75)
    expect(analyze(s, visits, { 0: 5, 2: 5 }).status).toBe('met')
    expect(s.assessments.map(item => item.grade)).toEqual([1, 4, null])
  })
  it('применяет границу 1/16 точно и добавляет новое занятие к знаменателю', () => {
    expect(attendanceStats(visits)).toMatchObject({ percent: 6.25, withinLimit: true, canMissNext: 0 })
    const skipped = withNextLesson(visits, 'skip')
    expect(skipped).toEqual({ held: 17, missed: 2 })
    expect(attendanceStats(skipped)).toMatchObject({ withinLimit: false, attendToRecover: 15 })
    expect(analyze(sample, skipped).status).toBe('attendance')
    expect(withNextLesson(visits, 'attend')).toEqual({ held: 17, missed: 1 })
    expect(attendanceStats({ held: 15, missed: 0 })?.canMissNext).toBe(1)
    expect(attendanceStats({ held: 14, missed: 0 })?.canMissNext).toBe(0)
    expect(attendanceStats({ held: 2, missed: 3 })).toBeNull()
    expect(validAttendance(1.5, 0)).toBe(false)
    expect(withNextLesson(undefined, 'skip')).toBeUndefined()
  })
  it('сопоставляет посещаемость только с однозначным предметом', () => {
    const records = [{ ...visits, name: ' МАТЕМАТИКА ' }]
    expect(matchAttendance([sample], records)[0]).toEqual({ ...visits, source: 'bars' })
    expect(matchAttendance([sample, sample], records)).toEqual({})
    expect(matchAttendance([sample], [...records, ...records])).toEqual({})
  })
})

describe('Очередь подготовки', () => {
  const today = '2026-11-25'
  const attendance: AttendanceBook = { 0: { ...visits, source: 'manual' }, 1: { ...visits, source: 'bars' } }
  function discipline(name: string, grade: number, date: string | null, weight = 50): Subject {
    return { name, assessments: [work(grade, weight), work(null, 100 - weight, { scheduled_start: date })] }
  }
  it('ставит математику с более низким средним и близкой датой первой', () => {
    const rows = [discipline('Алгебра', 4.5, '2026-12-15'), discipline('Математика', 3.8, '2026-11-26')]
    expect(rankSubjects(rows, attendance, today).map(row => row.subject.name)).toEqual(['Математика', 'Алгебра'])
  })
  it('при одинаковом среднем и дате учитывает достижимость и необходимый остаток', () => {
    const rows = [discipline('Лёгкий остаток', 4, today, 30), discipline('Трудный остаток', 4, today, 70)]
    expect(rankSubjects(rows, attendance, today)[0]?.index).toBe(1)
  })
  it('сохраняет порядок при равенстве и отделяет завершённые предметы', () => {
    const s = discipline('Физика', 4.3, null)
    const rows = [sample, s, s]
    expect(rankSubjects(rows, attendance, today).map(row => row.index)).toEqual([1, 2, 0])
  })
  it('учитывает текущий диапазон и не придумывает дедлайн прошедшей работе', () => {
    const s = subject(work(null, 20, { scheduled_start: '2026-11-01' }), work(null, 80,
      { scheduled_start: '2026-11-23', scheduled_end: '2026-11-26' }))
    const [first] = rankSubjects([s], {}, today)
    expect(first?.days).toBe(0)
    expect(first?.dateHint).toBe('Период уже идёт')
  })
})
