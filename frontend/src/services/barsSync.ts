import { isSubject } from './parse'
import type { Subject } from '../types/bars'
import { validAttendance, type Attendance, type AttendanceBook } from '../utils/planner'

interface VisitsRow extends Attendance { name: string }
export class ConnectionError extends Error {
  constructor(readonly code: 'login' | 'error', message: string) { super(message) }
}
export function matchAttendance(subjects: Subject[], entries: VisitsRow[]): AttendanceBook {
  const normalize = (name: string) => name.trim().toLocaleLowerCase('ru').replace(/\s+/g, ' ').replaceAll('ё', 'е')
  const names = subjects.map(s => normalize(s.name))
  const book: AttendanceBook = {}
  names.forEach((name, i) => {
    const matches = entries.filter(entry => normalize(entry.name) === name)
    if (matches.length !== 1 || names.indexOf(name) !== names.lastIndexOf(name)) return
    const { held, missed } = matches[0]!
    if (validAttendance(held, missed)) book[i] = { held, missed, source: 'bars' }
  })
  return book
}

export async function syncBars(signal: AbortSignal, connect: boolean) {
  if (import.meta.env.MODE === 'pages') throw new Error('Для синхронизации откройте локальный UniPilot.')
  const response = await fetch('/sync', { method: 'POST', signal, cache: 'no-store',
    headers: { 'X-UniPilot': 'sync', 'X-Bars-Connect': connect ? '1' : '0' } })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ConnectionError(response.status === 401 ? 'login' : 'error',
    typeof data?.detail === 'string' ? data.detail : 'Не удалось связаться с локальным сервером.')
  if (!Array.isArray(data) || !data.every(isSubject)) throw new Error('Ведомость не распознана.')
  return data
}

export async function loadSavedGrades(signal: AbortSignal) {
  if (import.meta.env.MODE === 'pages') return null
  const response = await fetch('/sync', { signal, cache: 'no-store', headers: { 'X-UniPilot': 'sync' } })
  if (!response.ok) return null
  const data = await response.json()
  if (!data || !Array.isArray(data.subjects) || !data.subjects.every(isSubject) || !Number.isFinite(Date.parse(data.updatedAt))) return null
  return { subjects: data.subjects as Subject[], updatedAt: new Date(data.updatedAt) }
}
