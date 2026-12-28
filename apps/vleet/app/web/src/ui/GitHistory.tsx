import {t,locale} from '../i18n'
import {Choice} from '@office/core/controls'
import {useRef,useState} from 'react'
import {ask} from './Confirmation'
import {glyphs} from '@office/icons/common'
import {folder} from './FolderTree'
import type {History,Revision,repository,differences} from './git'

type Session={
  repo:ReturnType<typeof repository>, root:FileSystemDirectoryHandle, file:FileSystemFileHandle|null,
  browser:boolean, path:string, tab:FileTab, log:History|null, limit:number, diff:typeof differences
}
function label(item:Revision) {
  return item.oid.slice(0,7)+'  '+item.message.split('\n')[0]
}
function readable(error:unknown) {
  if(error instanceof Error && /[ぁ-んァ-ヶ一-龠]/.test(error.message)) return error.message
  if(error instanceof Error && error.name==='EmptyCommitError') return '前回から変更はありません。'
  if(error instanceof DOMException && error.name==='NotAllowedError') return 'フォルダへの書き込みを許可してください。'
  return '履歴を処理できませんでした。フォルダの権限と Git の状態を確認してください。'
}
function Diff({changes}: {changes:ReturnType<typeof differences>}) {
  let added=0,removed=0
  const blocks=changes.map((part,i)=>{
    const value=part.value
    const count=(value.match(/\n/g)?.length??0)+(value.endsWith('\n')?0:1)
    if(part.added) added+=count
    if(part.removed) removed+=count
    const lines=value.replace(/\n$/,'').split('\n')
    const short=!part.added&&!part.removed&&count>10
    const shown=short?[...lines.slice(0,3),'… '+(count-6)+' 行を省略 …',...lines.slice(-3)]:lines
    const sign=part.added?'+':part.removed?'−':' '
    return <div key={i} className={part.added?'insert':part.removed?'delete':''}>
      {shown.map(line=>sign+'  '+line).join('\n')}{!value.endsWith('\n') && '  ⏎なし'}
    </div>
  })
  return <>
    <div className="git-summary">{added||removed?'＋ '+added+' 行追加　− '+removed+' 行削除':'差分はありません'}</div>
    {!!(added||removed) && <pre className="git-diff" tabIndex={0}>{blocks}</pre>}
  </>
}

export function GitHistory() {
  const dialog=useRef<HTMLDialogElement>(null)
  const [session,setSession]=useState<Session>()
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [problem,setProblem]=useState('')
  const [description,setDescription]=useState('')
  const [left,setLeft]=useState<Revision>()
  const [right,setRight]=useState<Revision>()
  const [changes,setChanges]=useState<ReturnType<typeof differences>>([])
  const [amount,setAmount]=useState(1)
  const [remote,setRemote]=useState(false)
  const [destination,setDestination]=useState('')
  const [branch,setBranch]=useState('')
  const token=useRef<HTMLInputElement>(null)
  const transfer=useRef<AbortController|null>(null)
  const tree=folder.useValue()
  const log=session?.log
  const enabled=!!log?.ref&&!busy
  async function run(fn:()=>Promise<void>) {
    if(busy) return
    setProblem('')
    setNotice('')
    setBusy(true)
    try { await fn() }
    catch(error) { setProblem(readable(error)) }
    finally { setBusy(false) }
  }
  function active(s:Session) {
    if(s.tab!==current || s.file!==current.handle || saving || (s.browser ? !current.browserRevision || current.filename!==s.path : folder.get()?.handle!==s.root)) {
      throw Error('文書が切り替わりました。開き直してください。')
    }
    return serializeMarkdown(editor.value,current.raw,editor.endings)
  }
  async function compare(s:Session,a?:Revision,b?:Revision) {
    const before=a?await s.repo.text(a.blob):''
    const after=b?await s.repo.text(b.blob):active(s)
    const result=before===after?[]:s.diff(before,after)
    setLeft(a)
    setRight(b)
    setChanges(result)
  }
  async function refresh(s:Session) {
    const next={...s,log:await s.repo.inspect(s.limit)}
    setSession(next)
    if(!s.log) setBranch(next.log?.ref.replace('refs/heads/','')??'')
    setAmount(1)
    if(s.path) await compare(next,next.log?.entries[0])
    else if(!s.log && next.log) setRemote(true)
  }
  function open() {
    if(busy) return
    // close イベントは次の描画まで届かないことがある。前の文書の候補を残さない。
    clear()
    setDescription('')
    dialog.current!.showModal()
    void run(async()=>{
      const tab=current, file=tab.handle
      const {repository,differences}=await import('./git.js')
      if(tab.browserRevision) {
        if(!navigator.locks || !navigator.storage?.getDirectory) throw Error('このブラウザでは文書の履歴管理を利用できません。')
        const path=tab.filename
        const root=await navigator.locks.request('vleet-local-git',()=>documents.history(path,tab.browserRevision!))
        const repo=repository(root,path,{
          async read() {
            const item=await documents.get(path)
            if(!item || item.revision!==tab.browserRevision) throw Error('文書が更新または削除されました。開き直してください。')
            return item.contents
          },
          async write(value) {
            if(tab!==current || tab.dirty || !tab.browserRevision) throw Error('編集内容を保存してから Pull してください。')
            const revision=await documents.save(path,value,tab.browserRevision)
            reopenDocument(tab,value,revision)
          }
        })
        await refresh({root,file,tab,path,browser:true,repo,limit:100,log:null,diff:differences})
        return
      }
      if(!tree) throw Error('「ブラウザに保存」で文書を保存するか、「フォルダを開く」から文書を選んでください。')
      const root=tree.handle
      if(!('resolve' in root)) throw Error('ローカルフォルダの読み書きが必要です。Chrome または Edge で端末のフォルダを開いてください。')
      const names=file && await root.resolve(file)
      const path=names?.join('/')??''
      await refresh({root,file,tab,path,browser:false,repo:repository(root,path),diff:differences,limit:100,log:null})
    })
  }
  async function write(s:Session) {
    const count=amount
    if(count>1 && !await ask({title:t('記録をまとめますか？'),action:t('まとめる'),danger:true,
      message:'最新の '+count+' 件を 1 件にまとめ、履歴を書き換えます。元の履歴は退避ブランチに残ります。共有済みの履歴には使用しないでください。'})) return
    if(!s.browser && s.root.requestPermission && await s.root.requestPermission({mode:'readwrite'})!=='granted') throw Error('フォルダの書き込み権限が必要です。')
    await navigator.locks.request('vleet-local-git',async()=>{
      active(s)
      if(!s.log) {
        await s.repo.start()
        setNotice(s.path?'履歴管理を開始しました。説明を入力して最初の記録を作成してください。':'履歴管理を開始しました。')
      } else if(count>1) {
        const backup=await s.repo.combine(s.log,count,description)
        setNotice('記録をまとめました。元の履歴は '+backup+' に残っています。')
      } else {
        if(current.dirty) {
          await save(false)
          if(current.dirty) throw Error('保存できなかったため記録していません。')
        }
        await s.repo.record(s.log,active(s),description)
        setNotice('変更を記録しました。')
      }
      setDescription('')
      await refresh(s)
    })
  }
  async function restore(s:Session,item:Revision) {
    const raw=await s.repo.text(item.blob)
    active(s)
    if(!await ask({title:t('この記録を復元しますか？'),action:t('復元'),
      message:'「'+label(item)+'」を編集画面に復元します。保存するまで文書は変わりません。'+(current.dirty?' 今の編集は「元に戻す」で戻せます。':'')})) return
    active(s)
    dialog.current!.close()
    editor.replace(0,editor.doc.length,raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'))
    editor.focus()
  }
  async function sync(s:Session,direction:'push'|'pull') {
    if(!s.log) return
    const expected=s.log
    const abort=new AbortController()
    transfer.current=abort
    const connection={repository:destination,branch,token:token.current?.value??'',signal:abort.signal}
    let affected=new Set<string>()
    const guard=async(deleted:string[],paths:string[]=[])=>{
      if(s.browser) {
        active(s)
        if(current.dirty) throw Error('編集内容を保存してから Pull してください。')
        return
      }
      affected=new Set(paths)
      active(s)
      for(const tab of tabs) {
        if(!tab.handle) continue
        const path=(await s.root.resolve(tab.handle))?.join('/')
        if(path && (tab.dirty||deleted.includes(path))) throw Error('未保存の文書を保存し、削除対象のタブを閉じてください。')
      }
    }
    try {
      if(direction==='pull') {
        if(!s.browser && s.root.requestPermission && await s.root.requestPermission({mode:'readwrite'})!=='granted') throw Error('フォルダの書き込み権限が必要です。')
        await guard([])
      }
      await navigator.locks.request('vleet-local-git',{signal:abort.signal},async()=>{
        active(s)
        const result=await s.repo.sync(expected,connection,direction,summary=>ask(direction==='push'
          ? {title:t('GitHub に送信しますか？'),message:summary,action:'Push'}
          : {title:t('GitHub から取り込みますか？'),message:summary,action:'Pull'}),guard)
        if(!result) return
        setNotice(result)
        if(direction==='pull' && s.browser) await refresh(s)
        else if(direction==='pull') {
          tree && folder.set({...tree,version:tree.version+1})
          for(const tab of tabs) {
            if(!tab.handle || tab.dirty) continue
            const path=(await s.root.resolve(tab.handle))?.join('/')
            if(!path || !affected.has(path)) continue
            const raw=await readMarkdown(await tab.handle.getFile())
            if(raw===tab.raw) continue
            if(tab===current) reopenDocument(tab,raw)
            else { tab.raw=raw; tab.snapshot=undefined }
          }
          await refresh(s)
        }
      })
    } finally { transfer.current=null }
  }
  function clear() {
    setRemote(false)
    setDestination('')
    setBranch('')
    setSession(undefined)
    setLeft(undefined)
    setRight(undefined)
    setChanges([])
  }
  return <>
    <button id="gitOpen" onClick={open}><svg viewBox="0 0 24 24" aria-hidden="true">{glyphs.history}</svg>{t('変更履歴')}</button>
    <dialog aria-busy={busy} onClose={()=>{if(!dialog.current?.open) clear()}} ref={dialog} id="gitHistory" aria-labelledby="gitTitle" onCancel={e=>{if(busy)e.preventDefault()}}>
      <div className="git-top"><div><h2 id="gitTitle">{t('変更履歴')}</h2>
        <small>{session?.browser && "ブラウザ内 · "}{session?.path||session?.root.name} {log && ' · '+(log.ref.replace('refs/heads/','')||t('読み取り専用'))}</small></div>
        <div className="git-tools">
          {log && <button type="button" disabled={busy} aria-expanded={remote} onClick={()=>setRemote(!remote)}>GitHub</button>}
          {busy && transfer.current && <button type="button" onClick={()=>transfer.current?.abort()}>{t('通信を中止')}</button>}
          <button disabled={busy} onClick={()=>dialog.current!.close()}>{t('閉じる')}</button>
        </div>
      </div>
      {session && !log && <div className="git-start">
        {session.browser ? <p>{t('この文書の Git 履歴をブラウザ内に保存します。文書やサイトデータを削除すると、履歴も消えます。')}</p> :
        <p>「{session.root.name}」に Git の管理フォルダ（.git）を作成します。選んだ文書だけを端末内で記録します。</p>}
        <button className="git-primary" disabled={busy} onClick={()=>run(()=>write(session))}>{t('履歴管理を開始')}</button>
      </div>}
      {session && log && <>
        {remote && <div className="git-remote">
          <div className="git-tools">
            <label>{t('GitHub のリポジトリ')}<input autoComplete="off" placeholder={t('所有者/リポジトリ')} value={destination} disabled={busy} onChange={e=>setDestination(e.target.value)}/></label>
            <label>{t('接続先ブランチ')}<input autoComplete="off" value={branch} disabled={busy} onChange={e=>setBranch(e.target.value)}/></label>
            <label>{t('アクセストークン')}<input autoComplete="off" type="password" ref={token} disabled={busy} placeholder={t('公開先の Pull は省略可')}/></label>
            <button disabled={!enabled||!destination||!branch} type="button" onClick={()=>run(()=>sync(session,'pull'))}>↓ Pull</button>
            <button disabled={!enabled||!log.head||!destination||!branch} type="button" onClick={()=>run(()=>sync(session,'push'))}>↑ Push</button>
          </div>
          <small>{t('対象はブランチ全体です。Push は記録済みの内容だけを送信します。トークンはこの欄を閉じると消えます。')}</small>
        </div>}
        {!session.path && <p>このフォルダに GitHub から Pull できます。文書ごとの履歴を見るには、左のツリーで文書を開いてください。</p>}
        {session.path && <><form className="git-form" onSubmit={e=>{e.preventDefault(); if(enabled&&description.trim()) void run(()=>write(session))}}>
          <Choice label={t('記録の操作')} value={String(amount)} disabled={!enabled} onChange={value=>setAmount(Number(value))}
            options={Array.from({length:Math.max(1,log.combinable)},(_,i)=>({
              value:String(i+1),label:i===0?t('新しい記録'):t('最新 {0} 件をまとめる',String(i+1))
            }))}/>
          <input placeholder={amount>1?t('まとめた記録の説明'):t('変更の説明')} aria-label={t('記録の説明')} value={description}
            onChange={e=>setDescription(e.target.value)} disabled={!enabled} maxLength={240}/>
          <button className="git-primary" disabled={!enabled||!description.trim()}>{amount>1?t('まとめる'):session.tab.dirty?t('保存して記録'):t('変更を記録')}</button>
        </form>
        {log.entries.length>=2 && log.combinable<2 && <small>ほかの文書の変更やマージを含む記録はまとめられません。</small>}
        {amount>1 && <p>対象　{log.entries[amount-1]?.oid.slice(0,7)} 〜 {log.head.slice(0,7)}（現在の編集は含みません）</p>}
        <div className="git-body">
          <div className="git-list">
            {!log.entries.length && <p>{t('この文書の記録はまだありません。')}</p>}
            {log.entries.map(item=><button key={item.oid} aria-pressed={item===left} disabled={busy}
              onClick={()=>run(()=>compare(session,item,right===item?undefined:right))}>
              <strong>{item.message.split('\n')[0]}</strong>
              <small>{new Date(item.time).toLocaleString(locale,{dateStyle:'short',timeStyle:'short'})}</small>
              <small>{item.author} · {item.oid.slice(0,7)}</small>
            </button>)}
            {log.more && <button disabled={busy} onClick={()=>run(()=>refresh({...session,limit:session.limit+100}))}>{t('さらに読み込む')}</button>}
          </div>
          <div className="git-comparison">
            <div className="git-target">
              <span data-hint={left?.message}>{left?left.oid.slice(0,7):t('空の文書')} →</span>
              <Choice label={t('比較先')} value={right?.oid??''} disabled={busy||!left}
                options={[{value:'',label:t('現在の編集内容')},...log.entries.map(item=>({
                  value:item.oid,label:label(item),disabled:item===left
                }))]} onChange={value=>{
                  const target=log.entries.find(item=>item.oid===value)
                  void run(()=>compare(session,left,target))
                }}/>
              {left && <button disabled={busy} onClick={()=>run(()=>restore(session,left))}>{t('選択した記録を復元')}</button>}
            </div>
            <Diff changes={changes}/>
          </div>
        </div>
        </>}
      </>}
      <div role="status">{busy?'処理中…':notice}</div>
      {problem && <p role="alert">{problem}</p>}
    </dialog>
  </>
}
