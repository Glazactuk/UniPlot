import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Subject } from '../src/types/bars'

function mockSync(handler: () => Promise<Response>) {
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? handler() : Promise.resolve(Response.json(null)))
}

const rows: Subject[] = [{ name: 'Тестовая математика', assessments: [5, 4, 4, null].map((grade, i) => ({
  name: 'Работа ' + (i + 1), grade, weight: 25, grading_date: null, scheduled_end: null, scheduled_start: null,
})) }]
function open(path: string) { return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>) }

it('учитывает посещаемость и комбинирует оценки с пропуском только в сценарии', async () => {
  const user = userEvent.setup()
  mockSync(vi.fn().mockResolvedValue(Response.json(rows)))
  open('/automats')
  await screen.findByRole('heading', {name:'Тестовая математика'})
  expect(screen.getByText('Данных недостаточно', { exact: true })).toBeVisible()
  expect(screen.getByLabelText('Пропущу')).toBeDisabled()
  await user.type(screen.getByLabelText('Проведено занятий'), '16')
  await user.type(screen.getByLabelText('Из них пропущено'), '17')
  await user.click(screen.getByRole('button', { name: 'Учесть' }))
  expect(screen.getByRole('alert')).toHaveTextContent('не больше')
  await user.clear(screen.getByLabelText('Из них пропущено'))
  await user.type(screen.getByLabelText('Из них пропущено'), '1')
  await user.click(screen.getByRole('button', { name: 'Учесть' }))
  expect(screen.getByText('Автомат достижим', { exact: true })).toBeVisible()
  await user.type(screen.getByLabelText('Оценка по сценарию'), '4')
  expect(screen.getByText('По сценарию · Условия выполнены')).toBeVisible()
  expect(screen.getByText(/Средний 4,25/)).toBeVisible()
  await user.click(screen.getByLabelText('Пропущу'))
  expect(screen.getByText('По сценарию · Превышен лимит пропусков')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Сбросить сценарий' }))
  expect(screen.getByText('Сейчас · Автомат достижим')).toBeVisible()
  await user.click(screen.getAllByRole('link', { name: 'Предметы' })[0]!)
  await user.click(screen.getByText('Тестовая математика'))
  expect(within(screen.getByRole('table')).getByText('Нет оценки')).toBeVisible()
  await user.click(screen.getAllByRole('link', { name: 'Автоматы' })[0]!)
  expect(screen.getByLabelText('Проведено занятий')).toHaveValue(16)
})
