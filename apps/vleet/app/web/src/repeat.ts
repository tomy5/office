import type {EditorState} from '@codemirror/state'
import type {EditorView} from '@codemirror/view'
// Some keyboards deliver only the initial character while a key is held.
// Start only after a real text insertion and yield to native repeat immediately.
export function repeatHandlers() {
  let held:{key:string,started?:boolean,state?:EditorState} | undefined
  let timer:ReturnType<typeof setTimeout> | undefined
  function stop() {
    clearTimeout(timer)
    held = undefined
  }
  function insert(view:EditorView) {
    if (!held || !view.hasFocus || view.composing || view.state !== held.state ||
        !view.state.selection.main.empty) return stop()
    view.dispatch({...view.state.replaceSelection(held.key),userEvent:'input.type',scrollIntoView:true})
    if (!held) return
    held.state = view.state
    timer = setTimeout(() => insert(view),50)
  }
  return {
    keydown(event:KeyboardEvent) {
      if (event.repeat && event.key === held?.key && !event.isComposing &&
          !event.ctrlKey && !event.altKey && !event.metaKey) return
      stop()
      if (event.repeat || event.isComposing || event.keyCode === 229 ||
          event.ctrlKey || event.altKey || event.metaKey || !/^[!-~]$/.test(event.key)) return
      held = {key:event.key}
    },
    input(event:Event & Partial<InputEvent>,view:EditorView) {
      if (!held || held.started || event.isComposing || event.inputType !== 'insertText' ||
          event.data !== held.key) return stop()
      const current = held
      current.started = true
      // Wait for CodeMirror to commit the browser's first input.
      timer = setTimeout(() => {
        if (held !== current) return
        current.state = view.state
        timer = setTimeout(() => insert(view),550)
      },0)
    },
    keyup:stop, blur:stop, compositionstart:stop, pointerdown:stop
  }
}
