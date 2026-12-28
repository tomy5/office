import {useLayoutEffect, useRef} from 'react'
import {DialogActions, OfficeButton} from '@office/core/controls'
import {channel} from './channel'

type Question = {
  title:string
  message:string
  action:string
  cancel?:string
  danger?:boolean
}
type Request = Question & {notice?:boolean, resolve:(accepted:boolean)=>void}
const pending = channel<Request | null>(null)
const notices:Request[] = []

export function notify(message:string,title='お知らせ'):Promise<void> {
  return new Promise(done=>{
    const request={title,message,action:'閉じる',notice:true,resolve:()=>done()}
    if (pending.get()) notices.push(request)
    else pending.set(request)
  })
}

export function ask(question:Question):Promise<boolean> {
  // A second operation cannot inherit an answer meant for the first.
  if (pending.get()) return Promise.resolve(false)
  return new Promise(resolve => pending.set({...question,resolve}))
}

export function Confirmation() {
  const question = pending.useValue()
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (question) dialog.current!.showModal()
  },[question])
  if (!question) return null

  function finish(accepted:boolean) {
    if (!question || pending.get()!==question) return
    dialog.current!.close()
    pending.set(notices.shift() ?? null)
    question.resolve(accepted)
  }
  return (
    <dialog ref={dialog} id="confirmation" aria-labelledby="confirmationTitle" aria-describedby="confirmationText"
      onCancel={event=>{event.preventDefault(); finish(false)}}>
      <h2 id="confirmationTitle">{question.title}</h2>
      <p id="confirmationText">{question.message}</p>
      <DialogActions>
        {!question.notice && <OfficeButton id="confirmCancel" onClick={()=>finish(false)}>{question.cancel ?? 'キャンセル'}</OfficeButton>}
        <OfficeButton id="confirmAccept" data-danger={question.danger} onClick={()=>finish(true)}>{question.action}</OfficeButton>
      </DialogActions>
    </dialog>
  )
}
