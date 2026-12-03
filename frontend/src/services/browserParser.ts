import type { Assessment, Subject } from '../types/bars'

function date(value = '') {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(value.trim())
  if (!match) return null
  const iso = [match[3]!.length === 2 ? '20' + match[3] : match[3], match[2]!.padStart(2, '0'), match[1]!.padStart(2, '0')].join('-')
  const time = Date.parse(iso)
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(iso + 'T') ? iso : null
}

function number(value: string) {
  return /^\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : null
}

export function parseBrowserHtml(html: string): Subject[] {
  const root = document.createElement('template')
  root.innerHTML = html
  const seen = new Set<string>()
  const subjects: Subject[] = []
  for (const heading of root.content.querySelectorAll('[data-bs-toggle="collapse"][data-bs-target^="#s_ss_"]')) {
    heading.querySelectorAll('.badge').forEach(el => el.remove())
    const name = heading.textContent?.split(',')[0]?.trim()
    const id = heading.getAttribute('data-bs-target')!.slice(1)
    if (!name || seen.has(id)) continue
    seen.add(id)
    const assessments: Assessment[] = []
    subjects.push({name, assessments})
    const table = root.content.getElementById(id)?.querySelector('table')
    let final = false
    for (const row of table?.querySelectorAll<HTMLTableRowElement>(':scope > tr, :scope > tbody > tr') ?? []) {
      const cells = [...row.cells]
      const first = cells[0]
      if (!first) continue
      if (first.colSpan > 1) {
        const label = first.textContent.trim().toLowerCase()
        if (label.startsWith('промежуточная аттестация')) final = true
        if (label.startsWith('текущий контроль')) final = false
      }
      if (cells.length > 4 || cells.some(cell => cell.colSpan !== 1 || cell.tagName !== 'TD')) continue
      first.querySelectorAll('[data-bs-toggle="collapse"]').forEach(el => el.remove())
      const [title, weight = '', plan = '', grade = ''] = cells.map(cell => cell.textContent.trim().replace(/\s+/g, ' '))
      if (!title) continue
      const [start, end] = plan.replace(/^\d*\s*\((.*)\)$/, '$1').split(/\s*[-–—]\s*/)
      const from = date(start), to = date(end)
      const valid = from && (end === undefined || (to && to >= from))
      const [mark = '', issued] = grade.split(/\s*\(/)
      assessments.push({ name: title, weight: number(weight.replace(/\s*%$/, '')), scheduled_start: valid ? from : null,
        scheduled_end: valid ? to : null, grading_date: date(issued?.replace(/\)$/, '')),
        grade: /^(?:не\s*)?зач(?:тено|[её]т)$/i.test(mark) ? mark : number(mark), ...(final ? {kind: 'final'} : {}) })
    }
  }
  return subjects
}
