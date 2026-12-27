import {EditorSelection} from '@codemirror/state'

// The Markdown keymap handles Enter in lists and quotes before this command.
export function lineBreak(state,blocks,withinParagraph) {
  const {from} = state.selection.main
  const line = state.doc.lineAt(from)
  const before = line.text.slice(0,from-line.from)
  const block = blocks.find(b => b.from <= from && from <= b.to)
  const listOrQuote = ['bullet_list_open','ordered_list_open','blockquote_open'].includes(block?.type)
  // Markdown hard breaks also work in readers that collapse single newlines.
  const hardBreak = withinParagraph && before.trim() && !block?.heading && (block?.stylable || listOrQuote)
  const spaces = hardBreak ? 2 - before.match(/ {0,2}$/)[0].length : 0
  let insert = ' '.repeat(spaces)+'\n'
  if (block?.fence || block?.type === 'code_block') {
    insert += before.match(/^[ \t]*/)[0]
  } else if (withinParagraph && listOrQuote) {
    // Continue inside the current item, without adding another bullet or number.
    const [,prefix,marker] = before.match(/^((?:[ \t]*>[ \t]?)*[ \t]*)((?:[-+*]|\d+[.)])[ \t]+)?/)
    insert += prefix + (marker || '').replace(/[^\t]/g,' ')
  } else if (block?.stylable && before.trim()) {
    if (!withinParagraph) insert += '\n'
    insert += before.match(/^\t*/)[0]
  }
  return {...state.replaceSelection(insert),scrollIntoView:true,userEvent:'input.type'}
}

export function indentLines(state,outdent) {
  const {doc,selection} = state
  const {from,to,empty,anchor,head} = selection.main
  const last = doc.lineAt(empty ? to : to-1).number
  const edits = []
  for (let n = doc.lineAt(from).number; n <= last; n++) {
    const line = doc.line(n)
    if (!outdent) edits.push({from:line.from,insert:'\t'})
    else {
      const indent = line.text.match(/^(?:\t| {1,4})/)
      if (indent) edits.push({from:line.from,to:line.from+indent[0].length})
    }
  }
  const changes = state.changes(edits)
  return {
    changes, selection:EditorSelection.single(changes.mapPos(anchor,1),changes.mapPos(head,1)),
    scrollIntoView:true,userEvent:outdent ? 'delete.dedent' : 'input.indent'
  }
}
