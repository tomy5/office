import {useRef,useState} from 'react'
import {githubDocument,downloadGitHub} from '../github-document'
import {t} from '../i18n'

export function githubURL(tab:FileTab) {
  const source=tab.source
  return source && 'github' in source && typeof source.github==='string' ? source.github : undefined
}

export function showGitHub(link?:string) {
  const dialog=$<HTMLDialogElement>('#githubReader')
  const input=$<HTMLInputElement>('#githubAddress')
  input.value=link ?? ''
  dialog.showModal()
  input.focus()
  if (link) input.form!.requestSubmit()
}

export function GitHubReader() {
  const request=useRef<AbortController|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  function cancel() {
    request.current?.abort()
    request.current=null
    setBusy(false)
    setError('')
  }
  return <dialog id="githubReader" className="document-tool" aria-labelledby="githubTitle" onCancel={cancel} onClose={()=>{$<HTMLInputElement>('#githubAddress').value=''}}>
    <form noValidate onSubmit={async event=>{
      event.preventDefault()
      if (request.current) return
      const dialog=$<HTMLDialogElement>('#githubReader')
      const doc=githubDocument($<HTMLInputElement>('#githubAddress').value)
      if (!doc) return setError(t('GitHub の Markdown ファイルの URL を入力してください。'))
      const controller=new AbortController()
      request.current=controller
      setBusy(true)
      setError('')
      try {
        const existing=tabs.find(tab=>githubURL(tab)===doc.url)
        if (existing) {
          if (!activate(existing)) throw Error()
        } else {
          const file=await downloadGitHub(doc,AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]))
          const raw=await readMarkdown(file)
          if (controller.signal.aborted) return
          const source={kind:'file' as const,name:doc.name,github:doc.url,getFile:()=>file}
          if (!openDocument(doc.name,raw,source)) throw Error()
        }
        dialog.close()
        if (doc.anchor) jumpAnchor(doc.anchor)
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error && reason.message==='size'
          ? t('8 MB 以下のファイルを選んでください。')
          : t('開けませんでした。公開ファイルの URL と接続を確認してください。'))
      } finally {
        if (request.current===controller) {
          request.current=null
          setBusy(false)
        }
      }
    }}>
      <h2 id="githubTitle">{t('GitHub から開く')}</h2>
      <label htmlFor="githubAddress">{t('公開 Markdown ファイルの URL')}</label>
      <input id="githubAddress" type="url" dir="ltr" autoComplete="off" spellCheck={false} readOnly={busy}
        placeholder="https://github.com/owner/repo/blob/main/README.md" />
      {error && <span role="alert">{error}</span>}
      <button type="button" onClick={()=>{cancel();$<HTMLDialogElement>('#githubReader').close()}}>{t('キャンセル')}</button>
      <button type="submit" disabled={busy}>{busy?t('読み込み中…'):t('開く')}</button>
    </form>
  </dialog>
}
