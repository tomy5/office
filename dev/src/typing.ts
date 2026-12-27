import type {EditorState, ChangeSpec, Line} from '@codemirror/state'
import type {MarkdownBlock} from './model.ts'
import {syntaxTree} from '@codemirror/language'
import {EditorSelection,countColumn} from '@codemirror/state'

// The Markdown keymap handles Enter in lists and quotes before this command.
export function lineBreak(state:EditorState,blocks:MarkdownBlock[],withinParagraph:boolean) {
  const {from} = state.selection.main
  const line = state.doc.lineAt(from)
  const before = line.text.slice(0,from-line.from)
  const block = blocks.find(b => b.from <= from && from <= b.to)
  const listOrQuote = ['bullet_list_open','ordered_list_open','blockquote_open'].includes(block?.type ?? '')
  // Markdown hard breaks also work in readers that collapse single newlines.
  const hardBreak = withinParagraph && before.trim() && !block?.heading && (block?.stylable || listOrQuote)
  const spaces = hardBreak ? 2 - before.match(/ {0,2}$/)![0].length : 0
  let insert = ' '.repeat(spaces)+'\n'
  if (block?.fence || block?.type === 'code_block') {
    insert += before.match(/^[ \t]*/)![0]
  } else if (withinParagraph && listOrQuote) {
    // Continue inside the current item, without adding another bullet or number.
    const [,prefix,marker] = before.match(/^((?:[ \t]*>[ \t]?)*[ \t]*)((?:[-+*]|\d+[.)])[ \t]+)?/)!
    insert += prefix + (marker || '').replace(/[^\t]/g,' ')
  } else if (block?.stylable && before.trim()) {
    if (!withinParagraph) insert += '\n'
    insert += before.match(/^\u3000*/)![0]
  }
  return {...state.replaceSelection(insert),scrollIntoView:true,userEvent:'input.type'}
}

// Align the marker with the preceding item's content, including wide numbers.
function moveItem(state:EditorState,line:Line,outdent:boolean,edits:ChangeSpec[]) {
  const {doc,tabSize} = state
  const start = line.from + line.text.match(/^[ \t]*/)![0].length
  let item:import("@lezer/common").SyntaxNode | null = syntaxTree(state).resolveInner(start,1)
  while (item && item.name !== 'ListItem') item = item.parent
  if (!item) return line.number
  const first = doc.lineAt(item.from)
  const last = doc.lineAt(item.to).number
  const target = outdent ? item.parent?.parent : item.prevSibling
  if (target?.name !== 'ListItem') return last
  const parent = doc.lineAt(target.from)
  const prefix = parent.text.slice(0,target.from-parent.from)
  const marker = parent.text.slice(target.from-parent.from).match(/^(?:[-+*]|\d+[.)])(?:[ \t]+|$)/)?.[0]
  if (!marker) return last
  const column = countColumn(outdent ? prefix : prefix+marker,tabSize)
  const delta = column - countColumn(first.text.slice(0,item.from-first.from),tabSize)
  for (let n = first.number; n <= last; n++) {
    const child = doc.line(n)
    if (!child.text.trim()) continue
    const indent = child.text.match(/^[ \t]*/)![0]
    const width = Math.max(0,countColumn(indent,tabSize)+delta)
    edits.push({from:child.from,to:child.from+indent.length,insert:' '.repeat(width)})
  }
  return last
}

export function indentLines(state:EditorState,blocks:MarkdownBlock[],outdent:boolean) {
  const {doc,selection} = state
  const {from,to,empty,anchor,head} = selection.main
  const last = doc.lineAt(empty ? to : to-1).number
  const edits:ChangeSpec[] = []
  let index = 0
  for (let n = doc.lineAt(from).number; n <= last; n++) {
    const line = doc.line(n)
    while (index < blocks.length && blocks[index].to < line.from) index++
    const block = blocks[index]?.from <= line.from ? blocks[index] : null
    if (block?.type === 'bullet_list_open' || block?.type === 'ordered_list_open') {
      n = moveItem(state,line,outdent,edits)
    } else if (block?.fence || block?.type === 'code_block') {
      // Never indent the delimiters themselves.
      if (block.fence && (line.from === block.from ||
          (line.to === block.to && /^ {0,3}(`{3,}|~{3,})\s*$/.test(line.text)))) continue
      if (!outdent) edits.push({from:empty ? from : line.from,insert:'\t'})
      else {
        const indent = line.text.match(/^(?:\t| {1,4})/)
        if (indent) edits.push({from:line.from,to:line.from+indent[0].length})
      }
    } else if (!block || block.type === 'paragraph_open') {
      if (!empty && !line.text.length) continue
      if (!outdent) edits.push({from:line.from,insert:'\u3000'})
      else if (line.text.startsWith('\u3000')) edits.push({from:line.from,to:line.from+1})
    }
  }
  const changes = state.changes(edits)
  return {
    changes, selection:EditorSelection.single(changes.mapPos(anchor,1),changes.mapPos(head,1)),
    scrollIntoView:true,userEvent:outdent ? 'delete.dedent' : 'input.indent'
  }
}
