import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const source = (name: string) => readFileSync(resolve('../browser-extension', name + '.js'), 'utf8')
const fixture = readFileSync(resolve('tests/fixtures/автоматы.html'), 'utf8')
const gradeUrl = 'https://bars.mpei.ru/bars_web/ST_Study/Main/Main?studentID=fixture'
const visitPath = '/bars_web/ST_Study/Lesson__Student/ListStudent__Lesson__Student?studentID=fixture'
const semester = '<select id="ddl_StudyFilterSemester"><option selected>Осень, тест</option></select>'
const links = '<a href="' + gradeUrl + '">Оценки БАРС</a><a href="' + visitPath + '">Посещение занятий</a>'
const table = '<table><tr><th>Дисциплина</th><th>Проведено занятий</th><th>Пропущено занятий</th></tr><tr><td>Математика · пример</td><td>16</td><td>1</td></tr></table>'

interface Reply { error?: string; html?: string; attendance?: unknown[]; rendered?: boolean }
interface Sender { id: string; url?: string; frameId?: number; tab?: { windowId: number; cookieStoreId?: string } }
type Listener = (message: { type: string }, sender: Sender, respond: (r: Reply) => void) => boolean

function runtime() {
  let handler!: Listener
  const runtime = { id: 'тест', onMessage: { addListener: (listener: Listener) => { handler = listener } } }
  return { runtime, invoke: (...args: Parameters<Listener>) => handler(...args) }
}

function reader(page: string, fetcher = vi.fn(), url = gradeUrl) {
  const dom = document.implementation.createHTMLDocument()
  dom.body.innerHTML = page
  const ext = runtime()
  runInNewContext(source('reader'), { document: dom, URL, location: new URL(url), browser: ext, fetch: fetcher, AbortSignal })
  return () => new Promise<Reply>(resolveReply => ext.invoke({ type: 'unipilot:read-tables' }, { id: 'тест' }, resolveReply))
}

it('берёт свежие таблицы из своего кабинета и передаёт только учебные ячейки', async () => {
  const extra = '<input type="hidden" value="служебное"><script>/*служебное*/</script>'
  const html = (fixture + semester + links + extra).replace('Пределы</td>', 'Пределы<span data-bs-toggle="collapse">критерии</span></td>')
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(html)).mockResolvedValueOnce(new Response(semester + table))
  const response = await reader(links, fetcher, 'https://bars.mpei.ru/bars_web/')()
  expect(response.html).toContain('Пределы')
  expect(response.html).toContain('Промежуточная аттестация')
  expect(response.html).not.toMatch(/служебное|studentID|критерии|script|href/)
  expect(response.attendance).toEqual([{ name: 'Математика · пример', held: 16, missed: 1 }])
  expect(fetcher.mock.calls.map(call => String(call[0]))).toEqual([gradeUrl, 'https://bars.mpei.ru' + visitPath])
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ credentials: 'same-origin', mode: 'same-origin', cache: 'no-store' })
})

it('оставляет посещаемость неизвестной при другом семестре или единицах учёта', async () => {
  for (const attendance of [semester.replace('Осень', 'Весна') + table, semester + table.replace('Проведено занятий', 'Всего часов'), table]) {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(fixture + semester + links)).mockResolvedValueOnce(new Response(attendance))
    const response = await reader(links, fetcher)()
    expect(response.html).toContain('Производные')
    expect(response.attendance).toEqual([])
  }
})

it('распознаёт вход до чтения и после истечения сеанса', async () => {
  const login = '<form><input type="password"></form>'
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(login))
  expect(await reader(login, fetcher)()).toEqual({ error: 'login' })
  expect(fetcher).not.toHaveBeenCalled()
  expect(await reader(links, fetcher)()).toEqual({ error: 'login' })
})

it('использует отображённый семестр, если БАРС загрузил его динамически', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(fixture + semester.replace('Осень', 'Весна')))
  const response = await reader(fixture + semester, fetcher)()
  expect(response.rendered).toBe(true)
  expect(response.html).toContain('Интегралы')
})

it('открывает официальный портал при холодном старте и объединяет параллельные запросы', async () => {
  const ext = runtime()
  const tabs = { query: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 42 }),
    sendMessage: vi.fn().mockResolvedValue({ html: 'таблица', attendance: [] }) }
  runInNewContext(source('background'), { browser: { ...ext, tabs }, URL, setTimeout })
  const request = { type: 'unipilot:sync' }
  const sender = { id: 'тест', frameId: 0, tab: { windowId: 5 }, url: 'http://127.0.0.1:4173/automats' }
  expect(ext.invoke(request, { ...sender, url: 'http://127.0.0.1:9000/' }, vi.fn())).toBe(false)
  expect(ext.invoke(request, { ...sender, frameId: 1 }, vi.fn())).toBe(false)
  const read = () => new Promise<Reply>(resolveReply => ext.invoke(request, sender, resolveReply))
  const [first, second] = await Promise.all([read(), read()])
  expect(first).toEqual(second)
  expect(tabs.query).toHaveBeenCalledExactlyOnceWith({ url: 'https://bars.mpei.ru/bars_web/*', windowId: 5 })
  expect(tabs.create).toHaveBeenCalledExactlyOnceWith({ url: 'https://bars.mpei.ru/bars_web/', active: false, windowId: 5 })
  expect(tabs.sendMessage).toHaveBeenCalledOnce()
})

it('не выбирает семестр произвольно при двух открытых ведомостях', async () => {
  const ext = runtime()
  const tabs = { query: vi.fn().mockResolvedValue([{ url: gradeUrl, id: 1 }, { url: gradeUrl, id: 2 }]) }
  runInNewContext(source('background'), { browser: { ...ext, tabs }, URL, setTimeout })
  const response = await new Promise<Reply>(reply => ext.invoke({ type: 'unipilot:sync' }, {
    id: 'тест', frameId: 0, tab: { windowId: 5 }, url: 'http://localhost:5173/',
  }, reply))
  expect(response.error).toBe('multiple')
})

it('читает только вкладку из того же контейнера Firefox', async () => {
  const ext = runtime()
  const tabs = { query: vi.fn().mockResolvedValue([{ id: 4, url: gradeUrl, cookieStoreId: 'firefox-default' }]),
    create: vi.fn(), sendMessage: vi.fn() }
  runInNewContext(source('background'), { browser: { ...ext, tabs }, URL, setTimeout })
  const response = await new Promise<Reply>(reply => ext.invoke({ type: 'unipilot:sync' }, {
    id: 'тест', frameId: 0, tab: { windowId: 5, cookieStoreId: 'firefox-container-1' }, url: 'http://localhost:5173/',
  }, reply))
  expect(response.error).toBe('open-page')
  expect(tabs.create).not.toHaveBeenCalled()
  expect(tabs.sendMessage).not.toHaveBeenCalled()
})

it('связывает ответ расширения с запросом локальной страницы', async () => {
  const sendMessage = vi.fn().mockResolvedValue({ html: 'таблица', attendance: [] })
  const bridge = { top: {}, addEventListener: vi.fn(), postMessage: vi.fn() }
  bridge.top = bridge
  const location = new URL('http://127.0.0.1:4173/')
  runInNewContext(source('local'), { window: bridge, location, browser: { runtime: { sendMessage } } })
  const receive = bridge.addEventListener.mock.calls[0]![1]
  const data = { type: 'unipilot:sync', id: 'пример' }
  await receive({ source: bridge, origin: 'http://localhost:5173', data })
  expect(sendMessage).not.toHaveBeenCalled()
  await receive({ source: bridge, origin: location.origin, data })
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: data.type })
  expect(bridge.postMessage.mock.calls).toEqual([
    [{ id: data.id, type: 'unipilot:accepted' }, location.origin],
    [{ id: data.id, type: 'unipilot:result', result: { html: 'таблица', attendance: [] } }, location.origin],
  ])
})
