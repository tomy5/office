'use strict'

type Draft = {id:string,owner:string,name:string,contents:string,time:number,revision:string}

// Each page owns its records while it is alive. A browser crash releases
// the lock without requiring an unload handler to run.
function setupDrafts() {
  const token = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  const owner = 'vleet-drafts-'+token()
  const locks = navigator.locks
  if (locks) void locks.request(owner,()=>new Promise<void>(()=>{})).catch(()=>{})
  let connection:Promise<IDBDatabase>|undefined
  function database() {
    return connection ??= new Promise<IDBDatabase>((resolve,reject)=>{
      const request = indexedDB.open('VleetDrafts',1)
      request.onupgradeneeded = () => request.result.createObjectStore('drafts',{keyPath:'id'})
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); connection = undefined }
        db.onclose = () => { connection = undefined }
        resolve(db)
      }
    }).catch(error=>{ connection = undefined; throw error })
  }
  async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>) {
    const db = await database()
    return new Promise<T>((resolve,reject)=>{
      const tx = db.transaction('drafts',mode)
      const request = run(tx.objectStore('drafts'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  }
  const status = $('#draftStatus')
  function failed() {
    status.hidden = false
    status.textContent = '下書きの退避に失敗しました。文書を保存してください。'
  }
  function track(restored?:Draft) {
    const id = restored?.id ?? token()
    let stored = !!restored
    let pending:(()=>{name:string,contents:string})|undefined
    let timer = 0
    function flush() {
      clearTimeout(timer)
      timer = 0
      if (!pending) return
      const data:Draft = {...pending(),owner,id,time:Date.now(),revision:token()}
      pending = undefined
      stored = true
      void transaction('readwrite',s=>s.put(data)).catch(failed)
    }
    function schedule(read:NonNullable<typeof pending>) {
      pending = read
      // Throttle rather than debounce so continuous typing also gets backed up.
      if (!timer) timer = window.setTimeout(flush,800)
    }
    function clear() {
      clearTimeout(timer)
      timer = 0
      pending = undefined
      if (!stored) return
      stored = false
      void transaction('readwrite',s=>s.delete(id)).catch(failed)
    }
    return {schedule,flush,clear}
  }

  const panel = $('#recovery')
  const list = $('#draftList')
  let generation = 0
  async function refresh() {
    const version = ++generation
    try {
      const items:Draft[] = await transaction('readonly',s=>s.getAll())
      const active = new Set((await locks?.query())?.held?.map(lock=>lock.name))
      if (generation!==version) return
      const drafts = items.filter(item=>item.owner!==owner && !active.has(item.owner)).sort((a,b)=>b.time-a.time)
      const signature = drafts.map(item=>item.revision).join(',')
      if (list.dataset.version===signature) return
      list.dataset.version = signature
      panel.hidden = !drafts.length
      list.replaceChildren()
      for (const item of drafts) {
        const row = document.createElement('div')
        row.className = 'savedRow'
        row.innerHTML = '<button class="recent"><span></span><time></time>復元</button><button class="remove">破棄</button>'
        row.querySelector('span')!.textContent = item.name
        row.querySelector('time')!.textContent = new Date(item.time).toLocaleString('ja-JP')
        row.querySelector('button')!.onclick = () => take(item,true)
        row.querySelector<HTMLButtonElement>('.remove')!.onclick = () => {
          if (confirm('「'+item.name+'」の下書きを破棄しますか？')) take(item,false)
        }
        list.append(row)
      }
    } catch {
      panel.hidden = false
      delete list.dataset.version
      list.textContent = 'この環境では下書きの自動退避を利用できません。'
    }
  }

  // Changing ownership and removing the old key are one atomic operation.
  // A stale recovery list cannot delete a newer revision or restore it twice.
  async function take(item:Draft,restore:boolean) {
    const next = {...item,id:token(),owner,revision:token()}
    try {
      const actual:Draft|undefined = await transaction('readwrite',s=>{
        const request = s.get(item.id)
        request.onsuccess = () => {
          if (request.result?.revision!==item.revision) return
          if (restore) s.add(next)
          s.delete(item.id)
        }
        return request
      })
      if (actual?.revision!==item.revision) alert('この下書きは別の画面で更新または復元されました。')
      else if (restore && !openDocument(item.name,item.contents,undefined,undefined,false,next)) {
        await transaction('readwrite',s=>s.put({...next,owner:item.owner}))
      }
    } catch { alert('下書きを処理できませんでした。もう一度お試しください。') }
    refresh()
  }
  return {track,refresh}
}
