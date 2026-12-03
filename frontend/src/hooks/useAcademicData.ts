import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Subject } from '../types/bars'
import type { Attendance, AttendanceBook } from '../utils/planner'
import { ConnectionError, loadSavedGrades, syncBars } from '../services/barsSync'

export interface ConnectionState {
  status: 'loading' | 'login' | 'error' | 'synced'
  detail: string
}

export function useAcademicData() {
  const [subjects, setSubjects] = useState<Subject[] | null>(null)
  const [originalVisits, setOriginalVisits] = useState<AttendanceBook>({})
  const [overrides, setOverrides] = useState<AttendanceBook>({})
  const [revision, setRevision] = useState(0)
  const [connection, setConnection] = useState<ConnectionState>({ status: 'loading', detail: 'Подключаемся к БАРС…' })
  const controller = useRef<AbortController | null>(null)

  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const previous = useRef<Subject[] | null>(null)
  const replace = useCallback((rows: Subject[], visits: AttendanceBook) => {
    setSubjects(rows)
    setOriginalVisits(visits)
    const subjectsBefore = previous.current
    const sameSubjects = previous.current?.length === rows.length && previous.current.every((row, i) => row.name === rows[i]?.name)
    if (!sameSubjects) setOverrides({})
    previous.current = rows
    if (!sameSubjects || JSON.stringify(subjectsBefore) !== JSON.stringify(rows)) setRevision(version => version + 1)
  }, [])

  const sync = useCallback(async (connect = false) => {
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    setConnection({ status: 'loading', detail: 'Загружаем учебные данные из БАРС…' })
    try {
      const data = await syncBars(request.signal, connect)
      if (request.signal.aborted) return
      replace(data, {})
      setSavedAt(new Date())
      const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      setConnection({ status: 'synced', detail: 'Обновлено из БАРС · ' + time })
    } catch (error) {
      if (request.signal.aborted) return
      const code = error instanceof ConnectionError ? error.code : 'error'
      const status = code
      setConnection({ status, detail: error instanceof Error ? error.message : 'Не удалось загрузить данные.' })
    }
  }, [replace])

  useEffect(() => {
    const cache = new AbortController()
    void loadSavedGrades(cache.signal).then(saved => {
      if (saved && !cache.signal.aborted && !previous.current) {
        replace(saved.subjects, {})
        setSavedAt(saved.updatedAt)
      }
    }).catch(() => undefined)
    void sync()
    return () => { cache.abort(); controller.current?.abort() }
  }, [replace, sync])
  useEffect(() => {
    if (connection.status !== 'login') return
    const retry = () => { if (document.visibilityState === 'visible') void sync() }
    window.addEventListener('focus', retry)
    return () => window.removeEventListener('focus', retry)
  }, [connection.status, sync])

  useEffect(() => {
    if (connection.status !== 'synced') return
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') void sync()
    }, 5 * 60_000)
    const resume = () => { if (document.visibilityState === 'visible') void sync() }
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [connection.status, sync])

  async function loadDemo() {
    const { default: html } = await import('../../tests/fixtures/автоматы.html?raw')
    const { parseBrowserHtml } = await import('../services/browserParser')
    replace(parseBrowserHtml(html), {})
    setConnection({ status: 'synced', detail: 'Учебный пример · вымышленные оценки' })
  }

  function setAttendance(index: number, value: Attendance | null) {
    setOverrides(current => {
      const updated = { ...current }
      if (value) updated[index] = { ...value, source: 'manual' }
      else delete updated[index]
      return updated
    })
  }
  const attendance = useMemo(() => ({ ...originalVisits, ...overrides }), [originalVisits, overrides])
  const displayedConnection = savedAt && connection.status !== 'synced'
    ? { ...connection, detail: 'Сохранённая ведомость от ' + savedAt.toLocaleString('ru-RU') + '. ' + connection.detail }
    : connection
  return { subjects, attendance, revision, connection: displayedConnection, sync, setAttendance, loadDemo }
}
