import type { Assessment, Subject } from '../types/bars'

const serverErrors: Record<number, string> = {
  400: 'Файл пуст или запрос повреждён. Выберите HTML-файл ещё раз.',
  413: 'Файл больше 5 МБ. Сохраните только HTML-страницу с успеваемостью.',
  415: 'Нужен файл страницы БАРС в формате .html или .htm.',
  422: 'Не удалось распознать предметы. Проверьте, что сохранена страница успеваемости БАРС.',
  500: 'Сервер не смог обработать файл. Попробуйте ещё раз.',
  502: 'Сервер БАРС-парсера недоступен. Проверьте, запущен ли FastAPI.',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDateOrNull(value: unknown) {
  if (value === null) return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

function isAssessment(value: unknown): value is Assessment {
  return isRecord(value) && typeof value.name === 'string'
    && (value.kind === undefined || value.kind === 'current' || value.kind === 'final')
    && (value.weight === null || typeof value.weight === 'number')
    && (value.grade === null || typeof value.grade === 'number' || typeof value.grade === 'string')
    && isDateOrNull(value.scheduled_start) && isDateOrNull(value.scheduled_end)
    && isDateOrNull(value.grading_date)
}

export function isSubject(value: unknown): value is Subject {
  return isRecord(value) && typeof value.name === 'string'
    && Array.isArray(value.assessments) && value.assessments.every(isAssessment)
}

export async function parseFile(file: File, signal: AbortSignal): Promise<Subject[]> {
  if (!/\.html?$/i.test(file.name)) throw new Error(serverErrors[415])
  if (!file.size) throw new Error('Выбранный файл пуст. Сохраните страницу БАРС заново.')
  if (file.size > 5_000_000) throw new Error(serverErrors[413])

  if (import.meta.env.MODE === 'pages') {
    const bytes = await file.arrayBuffer()
    signal.throwIfAborted()
    let html: string
    try { html = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { html = new TextDecoder('windows-1251').decode(bytes) }
    const { parseBrowserHtml } = await import('./browserParser')
    const rows = parseBrowserHtml(html)
    if (!rows.length) throw new Error(serverErrors[422])
    return rows
  }

  const form = new FormData()
  form.append('file', file)
  let response: Response
  try {
    response = await fetch('/api/parse', { method: 'POST', body: form, signal, cache: 'no-store' })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('Нет связи с сервером. Проверьте подключение и запуск FastAPI.')
  }
  if (!response.ok) throw new Error(serverErrors[response.status] ?? 'Ошибка сервера. Попробуйте позже.')

  const data: unknown = await response.json().catch(() => null)
  if (!Array.isArray(data) || !data.every(isSubject)) {
    throw new Error('Сервер вернул ответ неизвестного формата.')
  }
  if (!data.length) throw new Error(serverErrors[422])
  return data
}
