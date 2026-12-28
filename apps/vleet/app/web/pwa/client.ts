interface InstallPrompt extends Event {
  prompt():Promise<unknown>
}
interface Window {
  launchQueue?: {setConsumer(fn:(params:{files:FileSystemFileHandle[]})=>void):void}
}

function setupWebApp() {
  window.addEventListener('beforeinstallprompt',event => {
    if (matchMedia('(display-mode: standalone)').matches) return
    event.preventDefault()
    VleetUI.installPrompt.set(event as InstallPrompt)
  })
  window.addEventListener('appinstalled',() => VleetUI.installPrompt.set(null))

  if ('serviceWorker' in navigator && window.isSecureContext) {
    VleetUI.offline.set('オフライン利用の準備中…')
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(registration => {
      const update = () => {
        if (registration.waiting) VleetUI.offline.set('すべてのVleet画面を閉じて開き直すと更新されます。')
        else if (registration.active?.state === 'activated') VleetUI.offline.set('オフラインで使用できます。')
        else if (!registration.installing && !registration.active) VleetUI.offline.set('オフラインの準備ができませんでした。')
      }
      const watch = () => registration.installing?.addEventListener('statechange',update)
      registration.addEventListener('updatefound',watch)
      watch()
      update()
      navigator.serviceWorker.ready.then(update)
    }).catch(() => { VleetUI.offline.set('オフラインの準備ができませんでした。') })
  } else VleetUI.offline.set('この環境ではオフラインで使用できません。')

  window.launchQueue?.setConsumer(async ({files}) => {
    for (const handle of files) {
      try { await loadFile(await handle.getFile(),handle) }
      catch { alert('「'+handle.name+'」を開けませんでした。') }
    }
  })
}
setupWebApp()
