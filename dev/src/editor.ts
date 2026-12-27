import type {Text as CMText,SelectionRange,TransactionSpec} from '@codemirror/state'
import type {Heading,MarkdownBlock} from './model.ts'
import {exportHtml} from './export.ts'
import {lineBreak,indentLines} from './typing.ts'
import {repeatHandlers} from './repeat.ts'
import {formatContext, formatTransaction} from './format.ts'
import {canSetTitle, styleLines, styleTransaction} from './heading-style.ts'
import {EditorState, StateField, StateEffect} from '@codemirror/state'
import {EditorView, Decoration, WidgetType, keymap, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyKeymap} from '@codemirror/commands'
import {markdown, markdownLanguage} from '@codemirror/lang-markdown'
import {syntaxHighlighting, HighlightStyle} from '@codemirror/language'
import {tags} from '@lezer/highlight'
import hljs from 'highlight.js/lib/common'

function highlight(text:string, language:string) {
  if (!language || !hljs.getLanguage(language)) return ''
  return hljs.highlight(text, {language, ignoreIllegals:true}).value
}
const md = markdownit({html:false, breaks:true, highlight})
md.renderer.rules.image = (tokens, index) =>
  md.utils.escapeHtml('[画像：' + (tokens[index].content || '説明なし') + ']')

const colors = HighlightStyle.define([
  {tag:tags.heading, color:'var(--heading)', fontWeight:'bold'},
  {tag:tags.strong, fontWeight:'bold'},
  {tag:tags.emphasis, fontStyle:'italic'},
  {tag:tags.strikethrough, textDecoration:'line-through'},
  {tag:[tags.url, tags.link], color:'var(--link)'},
  {tag:tags.quote, color:'var(--quote-text)'},
  {tag:[tags.processingInstruction,tags.meta], color:'var(--muted)'}
])

// Map rendered text nodes back to the source before replacing the preview.
function previewPosition(view:EditorView, block:HTMLElement, from:number, to:number, point:CaretPosition|null) {
  if (!point || !block.contains(point.offsetNode)) return null
  const source = view.state.doc.sliceString(from,to)
  const walker = document.createTreeWalker(block,NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let node = walker.nextNode() as Text|null; node; node = walker.nextNode() as Text|null) {
    const index = source.indexOf(node.data,offset)
    if (index < 0) continue
    if (node === point.offsetNode) return from + index + point.offset
    offset = index + node.length
  }
  return null
}

class Block extends WidgetType {
  constructor(readonly html:string, readonly from:number, readonly to:number) {
    super()
  }
  eq(other:Block) {
    return this.html === other.html && this.from === other.from && this.to === other.to
  }
  toDOM(view:EditorView) {
    const block = document.createElement('article')
    block.innerHTML = this.html
    block.onmousedown = event => {
      if (event.button || (event.target instanceof Element && event.target.closest('a'))) return
      event.preventDefault()
      const doc = view.state.doc
      const first = doc.lineAt(this.from).number
      const last = doc.lineAt(this.to).number
      const rect = block.getBoundingClientRect()
      const ratio = (event.clientY - rect.top) / rect.height
      const line = doc.line(Math.min(last, first + Math.floor(ratio * (last-first+1))))
      const point = (e:MouseEvent) => document.caretPositionFromPoint?.(e.clientX,e.clientY)
      const start = point(event)
      const anchor = previewPosition(view,block,this.from,this.to,start) ?? line.to
      const controller = new AbortController()
      const options = {signal:controller.signal}
      let head = anchor
      function cleanup() {
        controller.abort()
        CSS.highlights?.delete('vleet-selection')
      }
      function move(this:Block,e:MouseEvent) {
        const end = point(e)
        if (!start || !end || !block.contains(end.offsetNode)) return
        const position = previewPosition(view,block,this.from,this.to,end)
        if (position == null) return
        head = position
        if (!CSS.highlights) return
        const range = new Range()
        const [a,b] = anchor <= head ? [start,end] : [end,start]
        range.setStart(a.offsetNode,a.offset)
        range.setEnd(b.offsetNode,b.offset)
        CSS.highlights.set('vleet-selection',new Highlight(range))
      }
      window.addEventListener('mousemove',move.bind(this),options)
      window.addEventListener('blur',cleanup,options)
      window.addEventListener('mouseup',e => {
        move.call(this,e)
        cleanup()
        if (doc !== view.state.doc) return
        view.dispatch({selection:{anchor:event.shiftKey ? view.state.selection.main.anchor : anchor,head}})
        view.focus()
      },options)
    }
    return block
  }
}

// Keep the Markdown document as the only editable value. Widgets only change its presentation.
function parse(doc:CMText) {
  const env = {}
  const tokens = md.parse(doc.toString(), env)
  const blocks:MarkdownBlock[] = [], outline:Heading[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token.map) continue
    const from = doc.line(token.map[0]+1).from
    if (token.type === 'heading_open') {
      const name = tokens[i+1].children!.map(t => t.content).join('') || '無題'
      outline.push({name, level:Number(token.tag[1]), from})
    }
    if (token.level || token.nesting < 0) continue
    let end = i+1
    if (token.nesting) {
      while (end < tokens.length && tokens[end].level) end++
      end++
    }
    const to = doc.line(token.map[1]).to
    // Keep ordinary text in CodeMirror so moving the caret cannot reflow it.
    if (token.type === 'paragraph_open' &&
        tokens[i+1].children!.every(t => t.type === 'text' || t.type === 'softbreak') &&
        tokens[i+1].children!.map(t => t.type === 'softbreak' ? '\n' : t.content).join('') === doc.sliceString(from,to)) {
      blocks.push({from,to,type:token.type,stylable:true})
      continue
    }
    const html = md.renderer.render(tokens.slice(i,end),md.options,env)
    const heading = token.type === 'heading_open' && token.markup.startsWith('#')
    const stylable = heading || token.type === 'paragraph_open'
    blocks.push({from,to,html,type:token.type,fence:token.type === 'fence',stylable,heading:heading && token.tag})
  }
  return {blocks,outline}
}

function codeMarks(block:MarkdownBlock, doc:CMText) {
  if (block.marks) return block.marks
  const marks:NonNullable<MarkdownBlock["marks"]> = []
  block.marks = marks
  const container = document.createElement('div')
  container.innerHTML = block.html!
  const first = doc.lineAt(block.from)
  if (first.to >= block.to) return marks
  let pos = first.to + 1
  function visit(node:Node) {
    const start = pos
    if (node instanceof Text) pos += node.length
    else for (const child of node.childNodes) visit(child)
    if (node instanceof HTMLElement && node.tagName === 'SPAN' && pos > start && pos <= block.to) {
      marks.push(Decoration.mark({class:node.className}).range(start,pos))
    }
  }
  const code = container.querySelector('code')
  if (code && doc.sliceString(pos,block.to).startsWith(code.textContent!.trimEnd())) visit(code)
  return marks
}

const focus = StateEffect.define<boolean>()
const toggle = StateEffect.define<boolean>()
function present(doc:CMText, parsed:ReturnType<typeof parse>, preview:boolean, focused:boolean, selection:SelectionRange) {
  const ranges = []
  for (const block of parsed.blocks) {
    const {from,to,html} = block
    if (html == null) continue
    if (preview && !(focused && selection.from <= to && selection.to >= from)) {
      ranges.push(Decoration.replace({block:true,widget:new Block(html,from,to)}).range(from,to))
    } else if (preview && block.heading) {
      ranges.push(Decoration.line({class:'editing-' + block.heading}).range(from))
    } else if (block.fence || block.type === 'code_block') {
      if (preview) {
        const last = doc.lineAt(to).number
        for (let n = doc.lineAt(from).number; n <= last; n++) {
          ranges.push(Decoration.line({class:'editing-code'}).range(doc.line(n).from))
        }
      }
      if (block.fence) ranges.push(...codeMarks(block,doc))
    }
  }
  return {...parsed,preview,focused,decorations:Decoration.set(ranges,true)}
}

const live = StateField.define<ReturnType<typeof present>>({
  create(state) { return present(state.doc,parse(state.doc),true,false,state.selection.main) },
  update(value,tr) {
    let {preview,focused} = value
    for (const effect of tr.effects) {
      if (effect.is(focus)) focused = effect.value
      if (effect.is(toggle)) preview = effect.value
    }
    if (!tr.docChanged && !tr.selection && preview === value.preview && focused === value.focused) return value
    return present(tr.newDoc,tr.docChanged ? parse(tr.newDoc) : value,preview,focused,tr.newSelection.main)
  },
  provide:field => EditorView.decorations.from(field,value => value.decorations)
})

function typingCommand(edit:(state:EditorState,blocks:MarkdownBlock[],shift:boolean)=>TransactionSpec,shift:boolean) {
  return (view:EditorView) => {
    if (view.composing || view.state.readOnly) return false
    view.dispatch(edit(view.state,view.state.field(live).blocks,shift))
    return true
  }
}
const typingKeys = [
  {key:'Enter',run:typingCommand(lineBreak,false),shift:typingCommand(lineBreak,true)},
  {key:'Tab',run:typingCommand(indentLines,false),shift:typingCommand(indentLines,true)}
]

export function createEditor(parent:HTMLElement, initial:string, onChange:()=>void,
  onStyle:(level:number|null, enabled:boolean, titleAllowed:boolean, context:ReturnType<typeof formatContext>)=>void) {
  function lines(state:EditorState) { return styleLines(state,state.field(live).blocks) }
  function reportStyle(state:EditorState) {
    const targets = lines(state)
    const {outline,blocks} = state.field(live)
    const levels = new Set(targets.map(line => line.level))
    onStyle(levels.size === 1 ? [...levels][0] : null, levels.size > 0,
      canSetTitle(targets,outline), formatContext(state,blocks))
  }
  const extensions = [
    EditorView.domEventObservers(repeatHandlers()),
    EditorState.tabSize.of(4),
    history(), keymap.of([...typingKeys,...historyKeymap,...defaultKeymap]), markdown({base:markdownLanguage}), syntaxHighlighting(colors),
    EditorView.lineWrapping, placeholder('Markdown を入力してください'),
    EditorView.contentAttributes.of({'aria-label':'Markdown エディター',spellcheck:'false'}),
    live, EditorView.editorAttributes.from(live, value => ({class:value.preview ? 'live-preview' : ''})),
    EditorView.focusChangeEffect.of((state,focused) => focus.of(focused)),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onChange()
      if (update.docChanged || update.selectionSet) reportStyle(update.state)
    })
  ]
  const state = (doc:string) => EditorState.create({doc,extensions})
  const view = new EditorView({parent,state:state(initial)})
  return {
    snapshot() {
      return {state:view.state, scroll:view.scrollSnapshot()}
    },
    restore(saved:{state:EditorState,scroll:StateEffect<unknown>}) {
      const enabled = this.preview
      view.contentDOM.blur()
      view.setState(saved.state)
      view.dispatch({effects:[focus.of(false),toggle.of(enabled),saved.scroll]})
      reportStyle(view.state)
    },
    get value() { return view.state.doc.toString() },
    get exportHtml() { return exportHtml(md,view.state.doc.toString()) },
    get html() { return md.render(view.state.doc.toString()) },
    get headings() { return view.state.field(live).outline },
    get preview() { return view.state.field(live).preview },
    set preview(enabled:boolean) { view.dispatch({effects:toggle.of(enabled)}) },
    set value(text:string) {
      const enabled = this.preview
      view.contentDOM.blur()
      view.setState(state(text))
      reportStyle(view.state)
      this.preview = enabled
      view.scrollDOM.scrollTop = 0
      if (!text) view.focus()
    },
    format(key:string) {
      const spec = formatTransaction(view.state,view.state.field(live).blocks,key)
      if (spec) view.dispatch(spec)
      view.focus()
    },
    applyStyle(level:number) {
      const targets = lines(view.state)
      if (!targets.length || (level === 1 && !canSetTitle(targets,this.headings))) return
      view.dispatch(styleTransaction(view.state,targets,level))
      view.focus()
    },
    focus() { view.focus() },
    jump(pos:number) { view.dispatch({selection:{anchor:pos},effects:EditorView.scrollIntoView(pos,{y:'start',yMargin:24})}) },
    get scroll() { return view.scrollDOM },
    top() { return view.lineBlockAtHeight(view.scrollDOM.scrollTop + 28 - view.documentPadding.top).from }
  }
}

window.createEditor = createEditor
