// Сценарий работает только в верхнем окне локального UniPilot.
(() => {
  const pages = location.origin === 'https://glazactuk.github.io' && location.pathname.startsWith('/UniPlot/')
  if (window !== window.top || (!pages && !['4173', '5173'].includes(location.port))) return
  const api = globalThis.browser ?? globalThis.chrome
  window.addEventListener('message', async event => {
    const request = event.data
    if (event.source !== window || event.origin !== location.origin
      || request?.type !== 'unipilot:sync' || typeof request.id !== 'string') return
    const reply = data => window.postMessage({ id: request.id, ...data }, location.origin)
    reply({ type: 'unipilot:accepted' })
    try {
      const result = await api.runtime.sendMessage({ type: 'unipilot:sync' })
      reply({ type: 'unipilot:result', result })
    } catch {
      reply({ type: 'unipilot:result', result: { error: 'unavailable' } })
    }
  })
})()
