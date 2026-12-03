import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Assessment, Subject } from '../src/types/bars'

function mockSync(handler: () => Promise<Response>) {
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? handler() : Promise.resolve(Response.json(null)))
}

const item: Assessment = { name: 'Практика', grade: null, weight: 0, scheduled_start: '2099-11-01', scheduled_end: null, grading_date: null }
const subjects: Subject[] = [
  { name: 'Физика', assessments: [item, { ...item, name: 'Зачёт', grade: 'Зачтено', grading_date: '2026-11-10' }] },
  { name: 'Алгебра', assessments: [{ ...item, name: 'Экзамен' }] },
]
function open(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

it('открывает пустой обзор, переключает темы и ведёт к импорту с клавиатуры', async () => {
  const user = userEvent.setup()
  open()
  expect(screen.getByRole('heading', { name: 'Обзор успеваемости' })).toBeVisible()
  expect(screen.getByText('Пока нет мероприятий')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Тёмная тема' }))
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  screen.getByRole('link', { name: 'Подключить БАРС' }).focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: 'Подключение БАРС' })).toBeVisible()
})

it('показывает загрузку, обновляет обзор, раскрывает предметы и фильтрует общую дату', async () => {
  const user = userEvent.setup()
  const persist = vi.spyOn(Storage.prototype, 'setItem')
  let finish!: (response: Response) => void
  mockSync(() => new Promise<Response>(resolve => { finish = resolve }))
  const app = open()
  finish(Response.json(subjects))
  await screen.findByText('33%')
  expect(screen.getByText('33%')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Все сроки (2)' }))
  expect(screen.getAllByRole('heading', { name: /2099/ })).toHaveLength(1)
  expect(screen.getByText('Практика')).toBeVisible()
  await user.selectOptions(screen.getByLabelText('Предмет'), '1')
  expect(screen.queryByText('Практика')).toBeNull()
  expect(screen.getByText('Экзамен')).toBeVisible()
  await user.click(screen.getAllByRole('link', { name: 'Предметы' })[0]!)
  await user.click(screen.getByText('Физика'))
  const table = within(screen.getByRole('table', { name: /Физика/ }))
  expect(table.getByText('Зачтено')).toBeVisible()
  expect(table.getByText('Нет оценки')).toBeVisible()
  expect(table.getAllByText('0 %')).toHaveLength(2)
  expect(persist).not.toHaveBeenCalled()
  app.unmount()
  open()
  expect(screen.getByRole('heading', { name: 'Подключите БАРС' })).toBeVisible()
})

it('сохраняет текущие данные при ошибке и заменяет их после повторной загрузки', async () => {
  const user = userEvent.setup()
  mockSync(vi.fn().mockResolvedValueOnce(Response.json(subjects))
    .mockResolvedValueOnce(new Response('', { status: 422 }))
    .mockResolvedValueOnce(Response.json([{ name: 'Новый предмет', assessments: [] }])))
  open()
  await screen.findByText('33%')
  await user.click(screen.getByRole('link', { name: 'Обновить данные' }))
  await user.click(screen.getByRole('button', { name: 'Подключить или обновить' }))
  await screen.findByText(/Не удалось связаться с локальным сервером/)
  await user.click(screen.getAllByRole('link', { name: 'Обзор' })[0]!)
  expect(screen.getByText('33%')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Обновить данные' }))
  await user.click(screen.getByRole('button', { name: 'Подключить или обновить' }))
  await screen.findByText(/Обновлено из БАРС/)
  await user.click(screen.getAllByRole('link', { name: 'Обзор' })[0]!)
  expect(screen.getByRole('heading', { name: 'Новый предмет' })).toBeVisible()
})

it('показывает прошедшую контрольную из базы и убирает напоминание после получения оценки', async () => {
  const user = userEvent.setup()
  const expired = { ...item, name: 'Контрольная', scheduled_start: '2000-01-01', scheduled_end: '2000-01-02' }
  const saved = [{ name: 'Физика', assessments: [expired] }]
  const post = vi.fn()
    .mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json([{ name: 'Физика', assessments: [{ ...expired, grade: 4 }] }]))
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? post() : Promise.resolve(Response.json({ subjects: saved, updatedAt: '2000-01-03T00:00:00Z' })))
  open()
  const notice = await screen.findByRole('region', { name: 'Прошедшие мероприятия без оценки' })
  await user.click(within(notice).getByText('Мероприятия без оценки (1)'))
  expect(within(notice).getByText(/Контрольная · Физика/)).toBeVisible()
  await user.click(within(notice).getByRole('button', { name: 'Обновить из БАРС' }))
  expect(post).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('region', { name: 'Прошедшие мероприятия без оценки' })).toBeNull()
})
