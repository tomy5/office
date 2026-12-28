'use strict'

// Store only handles and timestamps. Never cache document contents.
type RecentHandle = FileSystemDirectoryHandle | FileSystemFileHandle
type RecentItem = {handle:RecentHandle,time:number}
function createRecents(reopen:(handle:RecentHandle)=>Promise<void>) {
  const list = document.querySelector<HTMLElement>('#recent')!
  const empty = document.querySelector<HTMLElement>('#empty')!
  const clear = document.querySelector<HTMLElement>('#clearRecent')!
  const note = document.querySelector<HTMLElement>('.welcome small')!
  const database = new Promise<IDBDatabase>((resolve,reject) => {
    // 既存の履歴を引き継ぐため、データベース名は変更しない。
    const request = indexedDB.open('MarkZ',1)
    request.onupgradeneeded = () => request.result.createObjectStore('history')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  function transaction<T>(db:IDBDatabase, mode:IDBTransactionMode, action:(store:IDBObjectStore)=>IDBRequest<T>) {
    return new Promise<T>((resolve,reject) => {
      const tx = db.transaction('history',mode)
      const request = action(tx.objectStore('history'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  }
  function dateLabel(time:number) {
    const now = new Date()
    const then = new Date(time)
    if (now.toDateString() === then.toDateString()) return '今日'
    now.setDate(now.getDate()-1)
    if (now.toDateString() === then.toDateString()) return '昨日'
    return then.toLocaleDateString('ja-JP')
  }
  function render(items:RecentItem[]) {
    list.replaceChildren()
    clear.hidden = !items.length
    empty.hidden = !!items.length
    for (const {handle,time} of items) {
      const button = document.createElement('button')
      button.className = 'recent ' + handle.kind
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use/></svg><span></span><time></time>'
      button.querySelector('use')!.setAttribute('href',handle.kind === 'directory' ? '#folder' : '#file')
      button.querySelector('span')!.textContent = handle.name
      button.querySelector('time')!.textContent = dateLabel(time)
      button.onclick = async () => {
        try {
          if (await handle.requestPermission({mode:'read'}) !== 'granted') return
          await reopen(handle)
        } catch {
          alert('開けませんでした。ファイルまたはフォルダを選び直してください。')
        }
      }
      list.append(button)
    }
  }
  let pending = Promise.resolve()
  function update(handle?:RecentHandle|null, reset = false) {
    pending = pending.then(async () => {
      const db = await database
      let items:RecentItem[] = reset ? [] : await transaction(db,'readonly',store => store.get('recent')) || []
      if (handle) {
        const matches = await Promise.all(items.map(item => handle.isSameEntry(item.handle).catch(() => false)))
        items = [{handle,time:Date.now()}, ...items.filter((_,i) => !matches[i])].slice(0,8)
      }
      if (handle || reset) await transaction(db,'readwrite',store => store.put(items,'recent'))
      render(items)
    }).catch(() => { note.textContent = 'このブラウザでは履歴を保存できませんでした。' })
  }
  clear.onclick = () => update(null,true)
  update()
  return update
}
