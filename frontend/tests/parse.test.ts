import { expect, it, vi } from 'vitest'
import { parseFile } from '../src/services/parse'

const signal = new AbortController().signal
const file = new File(['<html></html>'], 'проверка.HTML', { type: 'text/html' })

it('отправляет исходный файл в multipart-поле file и сохраняет ответ API', async () => {
  const subjects = [{ name: 'Физика', assessments: [] }]
  const fetcher = vi.fn().mockResolvedValue(Response.json(subjects))
  vi.stubGlobal('fetch', fetcher)
  expect(await parseFile(file, signal)).toEqual(subjects)
  const [url, init] = fetcher.mock.calls[0]!
  expect(url).toBe('/api/parse')
  expect(init.method).toBe('POST')
  expect(init.body.get('file')).toBe(file)
  expect([...init.body.keys()]).toEqual(['file'])
  expect(init.headers).toBeUndefined()
})

it.each([
  [400, /пуст/], [413, /5 МБ/], [415, /формате/], [422, /распознать/], [500, /обработать/],
])('показывает русское сообщение для HTTP %i', async (status, message) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: Number(status) })))
  await expect(parseFile(file, signal)).rejects.toThrow(message as RegExp)
})

it('обнаруживает неподходящее расширение, пустой и слишком большой файл до отправки', async () => {
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  await expect(parseFile(new File(['x'], 'документ.txt'), signal)).rejects.toThrow(/формате/)
  await expect(parseFile(new File([], 'страница.htm'), signal)).rejects.toThrow(/пуст/)
  await expect(parseFile(new File([new Uint8Array(5_000_001)], 'страница.htm'), signal)).rejects.toThrow(/5 МБ/)
  expect(fetcher).not.toHaveBeenCalled()
})

it('обрабатывает неизвестную схему, ошибочные даты и потерю соединения', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ subjects: [] }))
    .mockResolvedValueOnce(Response.json([{ name: 'Тест', assessments: [{ name: 'Тест', weight: null, grade: null, scheduled_start: '2026-02-31', scheduled_end: null, grading_date: null }] }]))
    .mockRejectedValueOnce(new TypeError())
  vi.stubGlobal('fetch', fetcher)
  await expect(parseFile(file, signal)).rejects.toThrow(/формата/)
  await expect(parseFile(file, signal)).rejects.toThrow(/формата/)
  await expect(parseFile(file, signal)).rejects.toThrow(/связи/)
})
