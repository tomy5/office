import type {EditorState, ChangeSpec} from '@codemirror/state'
import type {MarkdownBlock} from './model.ts'
import {EditorSelection} from '@codemirror/state'
import {syntaxTree} from '@codemirror/language'
import {isolateHistory} from '@codemirror/commands'

const marks = {
  bold:['StrongEmphasis','**'],
  italic:['Emphasis','*'],
  strike:['Strikethrough','~~'],
  inline:['InlineCode','`']
}
const prefixes = {
  bullet:/^[-*+](?:[ \t]+|$)/,
  ordered:/^\d+[.)](?:[ \t]+|$)/,
  quote:/^>[ \t]?/
}

function transaction(state:EditorState, edits:ChangeSpec, selection?:EditorSelection) {
  const changes = state.changes(edits)
  const {anchor,head} = state.selection.main
  return {
    changes,
    selection:selection ?? EditorSelection.single(changes.mapPos(anchor,1),changes.mapPos(head,1)),
    annotations:isolateHistory.of('full'), scrollIntoView:true
  }
}

function enclosing(state:EditorState, type:string, from:number, to:number) {
  let node:import("@lezer/common").SyntaxNode | null = syntaxTree(state).resolveInner(from,1)
  while (node) {
    if (node.name === type && node.to >= to) return node
    node = node.parent
  }
}

function inlineEdit(state:EditorState, key:keyof typeof marks, from:number, to:number) {
  const [type,mark] = marks[key]
  const {doc} = state
  const node = enclosing(state,type,from,to)
  if (node && node.firstChild && node.lastChild) {
    const left = node.firstChild.to, right = node.lastChild.from
    if (from === to || (from === left && to === right) || (from === node.from && to === node.to)) {
      return {remove:true as const, edits:[{from:node.from,to:left},{from:right,to:node.to}]}
    }
  }
  if (key !== 'inline' && enclosing(state,'InlineCode',from,to)) return null
  const value = doc.sliceString(from,to)
  let wrap = mark
  if (key === 'inline' && value.includes('`')) {
    wrap = '`'.repeat(Math.max(...value.match(/`+/g)!.map(run => run.length))+1)
  }
  const pad = key === 'inline' && /^`|`$/.test(value) ? ' ' : ''
  return {remove:false as const,edits:[{from,to,insert:wrap+pad+value+pad+wrap}],start:from+wrap.length+pad.length,length:value.length}
}

export function formatContext(state:EditorState, blocks:MarkdownBlock[]) {
  const {doc,selection} = state
  const {from,to,empty} = selection.main
  const first = doc.lineAt(from), last = doc.lineAt(empty ? to : to-1)
  const touched = blocks.filter(b => b.to >= first.from && b.from <= last.to)
  const fence = touched.length === 1 && touched[0].fence ? touched[0] : null
  const code = touched.some(b => b.fence || b.type === 'code_block')
  const table = touched.some(b => b.type === 'table_open')
  const lines = []
  for (let n = first.number; n <= last.number; n++) {
    const line = doc.line(n)
    if (first.number !== last.number && !line.text.trim()) continue
    const indent = line.text.match(/^[ \t]*/)![0].length
    lines.push({pos:line.from+indent,text:line.text.slice(indent),line})
  }
  const active = new Set<string>()
  for (const [key,re] of Object.entries(prefixes)) {
    if (lines.length && lines.every(l => re.test(l.text))) active.add(key)
  }
  if (fence) active.add('fence')
  for (const [key,[type]] of Object.entries(marks)) {
    if (enclosing(state,type,from,to)) active.add(key)
  }
  return {first,last,lines,fence,code,table,active,empty}
}

function inlineTransaction(state:EditorState, key:keyof typeof marks, ctx:ReturnType<typeof formatContext>) {
  if (ctx.code || (ctx.empty && !ctx.active.has(key))) return
  const {from,to,empty,anchor,head} = state.selection.main
  const parts = []
  for (const {line} of ctx.lines) {
    let start = Math.max(from,line.from), end = Math.min(to,line.to)
    if (!empty) {
      const prefix = line.text.match(/^[ \t]*(?:(?:#{1,6}|[-+*]|\d+[.)]|>)[ \t]+)*/)![0]
      start = Math.max(start,line.from+prefix.length)
      if (start >= end) continue
      const text = state.doc.sliceString(start,end)
      start += text.length-text.trimStart().length
      end -= text.length-text.trimEnd().length
      if (start >= end) continue
    }
    const part = inlineEdit(state,key,start,end)
    if (part) parts.push(part)
  }
  if (!parts.length) return
  const remove = parts.every(part => part.remove)
  const edits = parts.filter(part => !!part.remove === remove).flatMap(part => part.edits)
  if (parts.length === 1 && !parts[0].remove) {
    const {start,length} = parts[0]
    const end = start+length
    return transaction(state,edits,anchor <= head ? EditorSelection.single(start,end) : EditorSelection.single(end,start))
  }
  // Preserve the entire selection for repeated multi-line commands.
  const changes = state.changes(edits)
  const a = changes.mapPos(from,-1), b = changes.mapPos(to,1)
  return transaction(state,edits,anchor <= head ? EditorSelection.single(a,b) : EditorSelection.single(b,a))
}

function fenceTransaction(state:EditorState, ctx:ReturnType<typeof formatContext>) {
  const {doc} = state
  const {first,last,fence} = ctx
  if (fence) {
    const open = doc.lineAt(fence.from), close = doc.lineAt(fence.to)
    const marker = open.text.trimStart().match(/^`+|^~+/)?.[0]
    if (!marker || open.number === close.number || !close.text.trim().startsWith(marker) ||
        [...close.text.trim()].some(c => c !== marker[0])) return
    if (open.number+1 === close.number) return transaction(state,[{from:open.from,to:close.to}])
    return transaction(state,[{from:open.from,to:open.to+1},{from:close.from-1,to:close.to}])
  }
  if (ctx.code || ctx.table) return
  const content = doc.sliceString(first.from,last.to)
  const runs = content.match(/`+/g) || []
  const marker = '`'.repeat(runs.reduce((size,run) => Math.max(size,run.length+1),3))
  const offset = marker.length+1
  const {anchor,head} = state.selection.main
  return transaction(state,[{from:first.from,to:last.to,insert:marker+'\n'+content+'\n'+marker}],
    EditorSelection.single(anchor+offset,head+offset))
}

export function formatTransaction(state:EditorState, blocks:MarkdownBlock[], key:string) {
  const ctx = formatContext(state,blocks)
  if (key in marks) return inlineTransaction(state,key as keyof typeof marks,ctx)
  if (key === 'fence') return fenceTransaction(state,ctx)
  if (ctx.code || ctx.table) return
  const remove = ctx.active.has(key)
  const edits = ctx.lines.map(({pos,text},i) => {
    const prefix = key === 'quote' ? prefixes.quote : /^([-+*]|\d+[.)])(?:[ \t]+|$)/
    const existing = text.match(prefix)?.[0] ?? ''
    const insert = remove ? '' : key === 'ordered' ? (i+1)+'. ' : key === 'bullet' ? '- ' : '> '
    return {from:pos,to:pos+existing.length,insert}
  })
  return transaction(state,edits)
}
