interface InstallPrompt extends Event {
  prompt():Promise<unknown>
}
interface Window {
  launchQueue?: {setConsumer(fn:(params:{files:FileSystemFileHandle[]})=>void):void}
}

function setupWebApp() {
  const install = $<HTMLButtonElement>('#installApp')
  const status = $('#offlineStatus')
  window.addEventListener('beforeinstallprompt',event => {
    if (matchMedia('(display-mode: standalone)').matches) return
    event.preventDefault()
    install.hidden = false
    install.onclick = async () => {
      install.hidden = true
      try { await (event as InstallPrompt).prompt() }
      catch { alert('ブラウザのメニューからインストールしてください。') }
    }
  })
  window.addEventListener('appinstalled',() => { install.hidden = true })

  if ('serviceWorker' in navigator && window.isSecureContext) {
    status.textContent = 'オフライン利用の準備中…'
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(registration => {
      const update = () => {
        if (registration.waiting) status.textContent = 'すべてのVleet画面を閉じて開き直すと更新されます。'
        else if (registration.active?.state === 'activated') status.textContent = 'オフラインで使用できます。'
        else if (!registration.installing && !registration.active) status.textContent = 'オフラインの準備ができませんでした。'
      }
      const watch = () => registration.installing?.addEventListener('statechange',update)
      registration.addEventListener('updatefound',watch)
      watch()
      update()
      navigator.serviceWorker.ready.then(update)
    }).catch(() => { status.textContent = 'オフラインの準備ができませんでした。' })
  } else status.textContent = 'この環境ではオフラインで使用できません。'

  window.launchQueue?.setConsumer(async ({files}) => {
    for (const handle of files) {
      try { await loadFile(await handle.getFile(),handle) }
      catch { alert('「'+handle.name+'」を開けませんでした。') }
    }
  })
}
setupWebApp()
