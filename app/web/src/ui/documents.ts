'use strict'

// Browser documents live separately from the disposable file-handle history.
type SavedInfo = {name:string,revision:string,time:number}
type SavedDocument = SavedInfo & {contents:string}
function browserDocuments() {
  let connection:Promise<IDBDatabase> | null
  function open() {
    if (!connection) connection = new Promise<IDBDatabase>((resolve,reject) => {
      // 改名前に保存した文書を引き続き開けるようにする。
      const request = indexedDB.open('LeetDocuments',1)
      request.onupgradeneeded = () => request.result.createObjectStore('documents',{keyPath:'name'})
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); connection = null }
        db.onclose = () => { connection = null }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch(error => { connection = null; throw error })
    return connection
  }

  async function transact<T>(mode:IDBTransactionMode,action:(store:IDBObjectStore)=>IDBRequest<T>) {
    const db = await open()
    return new Promise<T>((resolve,reject) => {
      const tx = db.transaction('documents',mode)
      const request = action(tx.objectStore('documents'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error || new Error('保存処理が中断されました。'))
    })
  }

  // Compare and write in one transaction so another tab cannot overwrite a newer edit.
  async function change(name:string,revision:string|undefined,next:SavedDocument|null) {
    let conflict = false
    await transact('readwrite',store => {
      const request = store.get(name)
      request.onsuccess = () => {
        if (request.result?.revision !== revision) conflict = true
        else if (next) store.put(next)
        else store.delete(name)
      }
      return request
    })
    if (conflict) throw new Error(revision
      ? '別のタブで更新または削除されました。'
      : '同じ名前の文書があります。')
  }
  return {
    async list() {
      const items:SavedDocument[] = await transact('readonly',store => store.getAll())
      return items.map(({name,revision,time}) => ({name,revision,time})).sort((a,b) => b.time-a.time)
    },
    get:(name:string) => transact<SavedDocument|undefined>('readonly',store => store.get(name)),
    async save(name:string,contents:string,revision?:string) {
      const next = {name,contents,time:Date.now(),revision:crypto.randomUUID()}
      await change(name,revision,next)
      return next.revision
    },
    remove:({name,revision}:SavedInfo) => change(name,revision,null)
  }
}

function browserError(error:unknown) {
  if (!(error instanceof Error)) return 'ブラウザの保存領域にアクセスできません。'
  if (error.name === 'QuotaExceededError') return 'ブラウザの保存容量が不足しています。'
  return error.name === 'Error' ? error.message : 'ブラウザの保存領域にアクセスできません。'
}

function browserLibrary(documents:ReturnType<typeof browserDocuments>,onOpen:(entry:SavedDocument)=>void) {
  const section = document.querySelector<HTMLElement>('#library')!
  const list = document.querySelector<HTMLElement>('#savedDocuments')!
  let displayed:SavedInfo[]|undefined
  let request = 0
  async function refresh() {
    const id = ++request
    try {
      const items = await documents.list()
      if (id!==request) return
      // Keep the button under the pointer while the window regains focus.
      if (displayed?.length===items.length && displayed.every((item,i)=>
        item.name===items[i].name && item.revision===items[i].revision && item.time===items[i].time)) return
      displayed = items
      list.replaceChildren()
      section.hidden = !items.length
      for (const item of items) {
        const row = document.createElement('div')
        row.className = 'savedRow'
        row.innerHTML = '<button class="recent"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#file"/></svg><span></span><time></time></button><button class="remove">削除</button>'
        row.querySelector('span')!.textContent = item.name
        row.querySelector('time')!.textContent = new Date(item.time).toLocaleDateString('ja-JP')
        row.querySelector('button')!.onclick = async () => {
          try {
            const entry = await documents.get(item.name)
            if (!entry) throw new Error('この文書は削除されました。')
            onOpen(entry)
          } catch (error) { alert(browserError(error)); refresh() }
        }
        const remove = row.querySelector<HTMLElement>('.remove')!
        remove.setAttribute('aria-label',item.name+' を削除')
        remove.onclick = async () => {
          if (!confirm('「'+item.name+'」をこのブラウザから削除しますか？ この操作は取り消せません。')) return
          try { await documents.remove(item) }
          catch (error) { alert(browserError(error)) }
          refresh()
        }
        list.append(row)
      }
    } catch (error) {
      if (id!==request) return
      displayed = undefined
      section.hidden = false
      list.textContent = browserError(error)
    }
  }
  return refresh
}
