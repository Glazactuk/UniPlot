// Читаем только таблицы с двух обычных страниц студента внутри его сеанса БАРС.
(() => {
  const api = globalThis.browser ?? globalThis.chrome
  const gradesPath = '/bars_web/st_study/main/main'
  const attendancePath = '/bars_web/st_study/lesson__student/liststudent__lesson__student'
  const headings = '[data-bs-toggle="collapse"][data-bs-target^="#s_ss_"]'

  function route(raw, path, base = location.href) {
    if (!raw) return null
    try {
      const url = new URL(raw, base)
      if (url.origin === 'https://bars.mpei.ru' && !url.username && !url.password
        && url.pathname.toLowerCase().replace(/\/$/, '') === path) return url
    } catch { /* Пропускаем ссылку, которую браузер не может открыть. */ }
    return null
  }

  function menuLink(root, path, label, base = location.href) {
    const links = [...root.querySelectorAll('a[href]')].filter(a => a.textContent.trim() === label)
      .map(a => route(a.getAttribute('href'), path, base)).filter(Boolean)
    return new Set(links.map(url => url.href)).size === 1 ? links[0] : null
  }

  async function readPage(url) {
    const response = await fetch(url, { credentials: 'same-origin', mode: 'same-origin',
      cache: 'no-store', signal: AbortSignal.timeout(9000) })
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'login' : 'unavailable')
    const html = await response.text()
    if (html.length > 5_000_000) throw new Error('size')
    // Содержимое шаблона остаётся инертным и никогда не вставляется в страницу.
    const template = document.createElement('template')
    template.innerHTML = html
    if (template.content.querySelector('input[type="password"]')) throw new Error('login')
    return template.content
  }

  function textOf(node, exclude) {
    const copy = node.cloneNode(true)
    copy.querySelectorAll(exclude + ',script,style,form,input,textarea,select').forEach(child => child.remove())
    return copy.textContent.replace(/\s+/g, ' ').trim()
  }

  function gradeTables(root) {
    const output = document.createElement('div')
    const seen = new Set()
    for (const heading of root.querySelectorAll(headings)) {
      const id = heading.getAttribute('data-bs-target').slice(1)
      if (seen.has(id)) continue
      seen.add(id)
      const title = document.createElement('div')
      const panel = document.createElement('div')
      panel.id = 's_ss_' + seen.size
      title.dataset.bsToggle = 'collapse'
      title.dataset.bsTarget = '#' + panel.id
      title.textContent = textOf(heading, '.badge').split(',')[0].trim()
      const table = document.createElement('table')
      const original = root.getElementById(id)?.querySelector('table')
      for (const row of original?.querySelectorAll(':scope > tr, :scope > tbody > tr') ?? []) {
        const tr = table.insertRow()
        for (const cell of row.cells) {
          const td = document.createElement(cell.localName)
          if (cell.colSpan !== 1) td.colSpan = cell.colSpan
          td.textContent = textOf(cell, '[data-bs-toggle="collapse"]')
          tr.append(td)
        }
      }
      panel.append(table)
      output.append(title, panel)
    }
    return seen.size ? '<meta charset="utf-8">' + output.innerHTML : ''
  }

  function attendanceRows(root) {
    const entries = []
    const normal = text => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е')
    for (const table of root.querySelectorAll('table')) {
      const rows = [...table.rows]
      const header = rows.find(row => [...row.cells].some(c => /^(дисциплина|предмет|наименование дисциплины)$/.test(normal(c.textContent))))
      if (!header) continue
      const labels = [...header.cells].map(c => normal(c.textContent))
      const name = labels.findIndex(v => /^(дисциплина|предмет|наименование дисциплины)$/.test(v))
      const held = labels.findIndex(v => /^(проведено занятий|занятий проведено|количество проведенных занятий)$/.test(v))
      const missed = labels.findIndex(v => /^(пропущено занятий|занятий пропущено|количество пропущенных занятий)$/.test(v))
      if (held < 0 || missed < 0 || [...header.cells].some(c => c.colSpan !== 1 || c.rowSpan !== 1)) continue
      for (const row of rows.slice(rows.indexOf(header) + 1)) {
        const cells = [...row.cells]
        if (cells.length !== labels.length || cells.some(c => c.colSpan !== 1 || c.rowSpan !== 1)) continue
        const values = cells.map(c => c.textContent.trim())
        if (!values[name] || !/^\d+$/.test(values[held]) || !/^\d+$/.test(values[missed])) continue
        const total = Number(values[held]), absent = Number(values[missed])
        if (total <= 1_000_000 && absent <= total) entries.push({ name: values[name], held: total, missed: absent })
      }
    }
    return entries
  }

  function semester(root) {
    const choice = root.querySelector('#ddl_StudyFilterSemester, select.ddl_StudyFilterSemester')
    return choice?.selectedOptions[0]?.textContent.trim().replace(/\s+/g, ' ') ?? ''
  }

  async function collect() {
    if (document.querySelector('input[type="password"]')) return { error: 'login' }
    let url = route(location.href, gradesPath) ?? menuLink(document, gradesPath, 'Оценки БАРС')
      ?? new URL('https://bars.mpei.ru/bars_web/ST_Study/Main/Main')
    let grades = await readPage(url)
    if (!grades.querySelector(headings)) {
      const ownMenu = menuLink(grades, gradesPath, 'Оценки БАРС', url.href)
      if (ownMenu && ownMenu.href !== url.href) {
        url = ownMenu
        grades = await readPage(url)
      }
    }
    let rendered = false
    // При выборе семестра БАРС может обновлять таблицу внутри уже открытой страницы.
    if (route(location.href, gradesPath) && document.querySelector(headings)
      && (!grades.querySelector(headings) || (semester(document) && semester(document) !== semester(grades)))) {
      grades = document
      rendered = true
    }
    const html = gradeTables(grades)
    if (!html) return { error: 'open-page' }
    let attendance = []
    const urlVisits = menuLink(grades, attendancePath, 'Посещение занятий', url.href)
    const ownGrades = menuLink(grades, gradesPath, 'Оценки БАРС', url.href) ?? url
    if (urlVisits && urlVisits.searchParams.get('studentID') === ownGrades.searchParams.get('studentID')) {
      try {
        const visits = await readPage(urlVisits)
        if (semester(grades) && semester(grades) === semester(visits)) attendance = attendanceRows(visits)
      } catch { /* Сводка оценок доступна и без таблицы посещений. */ }
    }
    return { html, attendance, rendered }
  }

  api.runtime.onMessage.addListener((request, sender, respond) => {
    if (sender.id !== api.runtime.id || request?.type !== 'unipilot:read-tables') return false
    collect().then(respond, error => respond({ error: ['login', 'size'].includes(error.message) ? error.message : 'unavailable' }))
    return true
  })
})()
