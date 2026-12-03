const api = globalThis.browser ?? globalThis.chrome
const portal = 'https://bars.mpei.ru/bars_web/'
const gradesPath = '/bars_web/st_study/main/main'
const localOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'])

async function readPortal(owner) {
  const candidates = await api.tabs.query({ url: portal + '*', windowId: owner.windowId })
  const tabs = candidates.filter(tab => !owner.cookieStoreId || tab.cookieStoreId === owner.cookieStoreId)
  const gradeTabs = tabs.filter(tab => new URL(tab.url).pathname.toLowerCase().replace(/\/$/, '') === gradesPath)
  // В разных вкладках могут быть разные семестры или учётные записи.
  if (gradeTabs.length > 1) return { error: 'multiple' }
  let tab = gradeTabs[0] ?? tabs.find(tab => tab.active) ?? tabs[0]
  if (!tab) {
    // Для отдельного контейнера Firefox студент открывает БАРС в этом же контейнере.
    if (owner.cookieStoreId?.startsWith('firefox-container-')) return { error: 'open-page' }
    tab = await api.tabs.create({ url: portal, active: false, windowId: owner.windowId })
  }
  // Только что открытая вкладка может ещё проходить обычный вход в БАРС.
  for (let attempt = 0; attempt < 16; attempt++) {
    try {
      return await api.tabs.sendMessage(tab.id, { type: 'unipilot:read-tables' }, { frameId: 0 })
    } catch {
      await new Promise(resolve => setTimeout(resolve, 450))
    }
  }
  return { error: 'open-page' }
}

const pending = new Map()
api.runtime.onMessage.addListener((request, sender, respond) => {
  if (request?.type !== 'unipilot:sync' || sender.id !== api.runtime.id || sender.frameId !== 0
    || !Number.isInteger(sender.tab?.windowId) || !sender.url || !(localOrigins.has(new URL(sender.url).origin) || sender.url.startsWith('https://glazactuk.github.io/UniPlot/'))) return false
  const key = sender.tab.windowId + '/' + (sender.tab.cookieStoreId ?? '')
  if (!pending.has(key)) pending.set(key, readPortal(sender.tab).finally(() => pending.delete(key)))
  pending.get(key).then(respond, () => respond({ error: 'unavailable' }))
  return true
})
