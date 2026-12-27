import {paragraphTabs} from './paragraph-tabs.mjs'
import {lineBreak,indentLines} from './typing.mjs'
import {repeatHandlers} from './repeat.mjs'
import {formatContext, formatTransaction} from './format.mjs'
import {canSetTitle, styleLines, styleTransaction} from './heading-style.mjs'
import {EditorState, StateField, StateEffect} from '@codemirror/state'
import {EditorView, Decoration, WidgetType, keymap, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyKeymap} from '@codemirror/commands'
import {markdown, markdownLanguage} from '@codemirror/lang-markdown'
import {syntaxHighlighting, HighlightStyle} from '@codemirror/language'
import {tags} from '@lezer/highlight'
import hljs from 'highlight.js/lib/common'

function highlight(text, language) {
  if (!language || !hljs.getLanguage(language)) return ''
  return hljs.highlight(text, {language, ignoreIllegals:true}).value
}
const md = markdownit({html:false, breaks:true, highlight}).use(paragraphTabs)
md.renderer.rules.image = (tokens, index) =>
  md.utils.escapeHtml('[画像：' + (tokens[index].content || '説明なし') + ']')

const colors = HighlightStyle.define([
  {tag:tags.heading, color:'var(--accent)', fontWeight:'bold'},
  {tag:tags.heading2, color:'var(--blue)', fontWeight:'bold'},
  {tag:tags.heading3, color:'var(--green)', fontWeight:'bold'},
  {tag:tags.heading4, color:'var(--orange)', fontWeight:'bold'},
  {tag:[tags.heading5,tags.heading6], color:'var(--rose)', fontWeight:'bold'},
  {tag:tags.strong, color:'var(--accent)', fontWeight:'bold'},
  {tag:tags.emphasis, color:'var(--rose)', fontStyle:'italic'},
  {tag:tags.strikethrough, textDecoration:'line-through'},
  {tag:[tags.url, tags.link], color:'var(--blue)'},
  {tag:tags.quote, color:'var(--quote-text)'},
  {tag:[tags.processingInstruction,tags.meta], color:'var(--rose)'}
])

// Map rendered text nodes back to the source before replacing the preview.
function previewPosition(view, block, from, to, point) {
  if (!point || !block.contains(point.offsetNode)) return null
  const source = view.state.doc.sliceString(from,to)
  const walker = document.createTreeWalker(block,NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = source.indexOf(node.data,offset)
    if (index < 0) continue
    if (node === point.offsetNode) return from + index + point.offset
    offset = index + node.length
  }
  return null
}

class Block extends WidgetType {
  constructor(html, from, to) {
    super()
    Object.assign(this, {html, from, to})
  }
  eq(other) {
    return this.html === other.html && this.from === other.from && this.to === other.to
  }
  toDOM(view) {
    const block = document.createElement('article')
    block.innerHTML = this.html
    block.onmousedown = event => {
      if (event.button || event.target.closest('a')) return
      event.preventDefault()
      const doc = view.state.doc
      const first = doc.lineAt(this.from).number
      const last = doc.lineAt(this.to).number
      const rect = block.getBoundingClientRect()
      const ratio = (event.clientY - rect.top) / rect.height
      const line = doc.line(Math.min(last, first + Math.floor(ratio * (last-first+1))))
      const point = e => document.caretPositionFromPoint?.(e.clientX,e.clientY)
      const start = point(event)
      const anchor = previewPosition(view,block,this.from,this.to,start) ?? line.to
      const controller = new AbortController()
      const options = {signal:controller.signal}
      let head = anchor
      function cleanup() {
        controller.abort()
        CSS.highlights?.delete('leet-selection')
      }
      function move(e) {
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
        CSS.highlights.set('leet-selection',new Highlight(range))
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
function parse(doc) {
  const env = {}
  const tokens = md.parse(doc.toString(), env)
  const blocks = [], outline = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token.map) continue
    const from = doc.line(token.map[0]+1).from
    if (token.type === 'heading_open') {
      const name = tokens[i+1].children.map(t => t.type === 'paragraph_tab' ? '' : t.content).join('') || '無題'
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
        tokens[i+1].children.every(t => t.type === 'text' || t.type === 'paragraph_tab' || t.type === 'softbreak') &&
        tokens[i+1].children.map(t => t.type === 'softbreak' ? '\n' : t.content).join('') === doc.sliceString(from,to)) {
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

function codeMarks(block, doc) {
  if (block.marks) return block.marks
  const marks = block.marks = []
  const container = document.createElement('div')
  container.innerHTML = block.html
  const first = doc.lineAt(block.from)
  if (first.to >= block.to) return marks
  let pos = first.to + 1
  function visit(node) {
    const start = pos
    if (node.nodeType === Node.TEXT_NODE) pos += node.length
    else for (const child of node.childNodes) visit(child)
    if (node.tagName === 'SPAN' && pos > start && pos <= block.to) {
      marks.push(Decoration.mark({class:node.className}).range(start,pos))
    }
  }
  const code = container.querySelector('code')
  if (code && doc.sliceString(pos,block.to).startsWith(code.textContent.trimEnd())) visit(code)
  return marks
}

const focus = StateEffect.define()
const toggle = StateEffect.define()
function present(doc, parsed, preview, focused, selection) {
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

const live = StateField.define({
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

function typingCommand(edit,shift) {
  return view => {
    if (view.composing || view.state.readOnly) return false
    view.dispatch(edit(view.state,shift))
    return true
  }
}
const enter = (state,shift) => lineBreak(state,state.field(live).blocks,shift)
const typingKeys = [
  {key:'Enter',run:typingCommand(enter,false),shift:typingCommand(enter,true)},
  {key:'Tab',run:typingCommand(indentLines,false),shift:typingCommand(indentLines,true)}
]

window.createEditor = (parent, initial, onChange, onStyle) => {
  function lines(state) { return styleLines(state,state.field(live).blocks) }
  function reportStyle(state) {
    const targets = lines(state)
    const {outline,blocks} = state.field(live)
    const levels = new Set(targets.map(line => line.level))
    onStyle(levels.size === 1 ? [...levels][0] : null, levels.size > 0,
      canSetTitle(targets,outline), formatContext(state,blocks))
  }
  const extensions = [
    EditorView.domEventObservers(repeatHandlers()),
    EditorState.tabSize.of(4),
    history(), keymap.of([...typingKeys,...historyKeymap,...defaultKeymap]), markdown({base:markdownLanguage,extensions:{remove:['IndentedCode']}}), syntaxHighlighting(colors),
    EditorView.lineWrapping, placeholder('Markdown を入力してください'),
    EditorView.contentAttributes.of({'aria-label':'Markdown エディター',spellcheck:'false'}),
    live, EditorView.editorAttributes.from(live, value => ({class:value.preview ? 'live-preview' : ''})),
    EditorView.focusChangeEffect.of((state,focused) => focus.of(focused)),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onChange()
      if (update.docChanged || update.selectionSet) reportStyle(update.state)
    })
  ]
  const state = doc => EditorState.create({doc,extensions})
  const view = new EditorView({parent,state:state(initial)})
  return {
    get value() { return view.state.doc.toString() },
    get html() { return md.render(view.state.doc.toString()) },
    get headings() { return view.state.field(live).outline },
    get preview() { return view.state.field(live).preview },
    set preview(enabled) { view.dispatch({effects:toggle.of(enabled)}) },
    set value(text) {
      const enabled = this.preview
      view.contentDOM.blur()
      view.setState(state(text))
      reportStyle(view.state)
      this.preview = enabled
      view.scrollDOM.scrollTop = 0
      if (!text) view.focus()
    },
    format(key) {
      const spec = formatTransaction(view.state,view.state.field(live).blocks,key)
      if (spec) view.dispatch(spec)
      view.focus()
    },
    applyStyle(level) {
      const targets = lines(view.state)
      if (!targets.length || (level === 1 && !canSetTitle(targets,this.headings))) return
      view.dispatch(styleTransaction(view.state,targets,level))
      view.focus()
    },
    focus() { view.focus() },
    jump(pos) { view.dispatch({selection:{anchor:pos},effects:EditorView.scrollIntoView(pos,{y:'start',yMargin:24})}) },
    get scroll() { return view.scrollDOM },
    top() { return view.lineBlockAtHeight(view.scrollDOM.scrollTop + 28 - view.documentPadding.top).from }
  }
}
