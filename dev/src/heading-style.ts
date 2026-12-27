import type {EditorState} from '@codemirror/state'
import type {MarkdownBlock, Heading} from './model.ts'
import {EditorSelection} from '@codemirror/state'
import {isolateHistory} from '@codemirror/commands'

// Only change ordinary paragraphs, ATX headings and a single empty line.
// Markdown-it ranges keep fenced code, lists, tables and quotes intact.
export function styleLines(state:EditorState, blocks:MarkdownBlock[]) {
  const {doc, selection} = state
  const {from, to, empty} = selection.main
  const first = doc.lineAt(from).number
  const last = doc.lineAt(empty ? to : to - 1).number
  let index = 0
  const lines = []
  for (let n = first; n <= last; n++) {
    const line = doc.line(n)
    while (index < blocks.length && blocks[index].to < line.from) index++
    const block = blocks[index]
    if (block && block.from <= line.from) {
      if (!block.stylable) continue
    } else if (line.text) continue
    if (!line.text.trim() && (first !== last || line.text)) continue
    const match = /^( {0,3})(?:(#{1,6})(?:[ \t]+|$))?/.exec(line.text)!
    lines.push({
      lineStart:line.from,
      from:line.from + match[1].length,
      to:line.from + match[0].length,
      level:match[2]?.length ?? 0
    })
  }
  return lines
}

export function styleTransaction(state:EditorState, lines:ReturnType<typeof styleLines>, level:number) {
  const insert = level ? '#'.repeat(level) + ' ' : ''
  const changes = state.changes(lines.filter(line => line.level !== level)
    .map(({from,to}) => ({from,to,insert})))
  const {anchor,head} = state.selection.main
  return {
    changes,
    selection:EditorSelection.single(changes.mapPos(anchor,1), changes.mapPos(head,1)),
    annotations:isolateHistory.of('full'),
    scrollIntoView:true
  }
}

export function canSetTitle(lines:ReturnType<typeof styleLines>, outline:Heading[]) {
  return lines.length === 1 && outline.every(h => h.level !== 1 || h.from === lines[0].lineStart)
}
