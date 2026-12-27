'use strict'

// Literal, non-overlapping matches. Store offsets only, even for large files.
function findOffsets(text:string,query:string,sensitive:boolean) {
  const positions:number[] = []
  if (!query) return positions
  const literal = query.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')
  const pattern = new RegExp(literal,sensitive ? 'gu' : 'giu')
  let match
  while ((match = pattern.exec(text))) positions.push(match.index)
  return positions
}

function setupSearch() {
  const panel = $('#search')
  const query = $<HTMLInputElement>('#query')
  const replacement = $<HTMLInputElement>('#replacement')
  const sensitive = $<HTMLInputElement>('#caseSensitive')
  const result = $('#matches')
  const toggle = $('#find')
  let positions:number[] = []
  let index = 0
  let timer = 0
  let source = editor.doc
  function show() {
    const count = positions.length
    for (const button of panel.querySelectorAll<HTMLButtonElement>('button:not(#endSearch)')) button.disabled = !count
    result.textContent = count ? (index+1)+' / '+count : query.value ? '0 件' : ''
    editor.highlightMatch(positions[index],query.value.length)
  }
  function refresh(from=0) {
    clearTimeout(timer)
    source = editor.doc
    positions = findOffsets(source.toString(),query.value,sensitive.checked)
    index = Math.max(0,positions.findIndex(pos=>pos>=from))
    show()
  }
  function move(delta:number) {
    if (source!==editor.doc) return refresh()
    if (!positions.length) return
    index = (index+delta+positions.length)%positions.length
    show()
  }
  function replace(all:boolean) {
    if (source!==editor.doc) return refresh()
    if (!positions.length) return
    const from = positions[index], value = replacement.value
    if (all) {
      if (!confirm(positions.length+' 件をすべて置換しますか？')) return
      const parts = []
      let start = 0
      const text = source.toString()
      for (const pos of positions) {
        parts.push(text.slice(start,pos),value)
        start = pos+query.value.length
      }
      parts.push(text.slice(start))
      editor.replace(0,source.length,parts.join(''))
    } else editor.replace(from,from+query.value.length,value)
    refresh(all ? 0 : from+value.length)
  }
  function close() {
    if (panel.hidden) return
    clearTimeout(timer)
    panel.hidden = true
    toggle.setAttribute('aria-expanded','false')
    positions = []
    editor.highlightMatch(undefined,0)
    editor.measure()
  }
  toggle.onclick = () => {
    const selected = editor.selected()
    if (selected && !selected.includes('\n')) query.value = selected
    panel.hidden = false
    toggle.setAttribute('aria-expanded','true')
    query.focus()
    query.select()
    refresh(editor.cursor())
  }
  query.oninput = sensitive.onchange = () => refresh()
  panel.onkeydown = event => {
    if (event.key!=='Enter' || event.isComposing || event.keyCode===229) return
    if (event.target===query || event.target===replacement) {
      event.preventDefault()
      if (event.target===replacement) replace(false)
      else move(event.shiftKey ? -1 : 1)
    }
  }
  $('#previousMatch').onclick = () => move(-1)
  $('#nextMatch').onclick = () => move(1)
  $('#replaceOne').onclick = () => replace(false)
  $('#replaceAll').onclick = () => replace(true)
  $('#endSearch').onclick = () => {
    const pos = source===editor.doc ? positions[index] : undefined
    close()
    editor.focus()
    if (pos!==undefined) editor.jump(pos)
  }
  return {close,changed() {
    if (panel.hidden) return
    clearTimeout(timer)
    timer = window.setTimeout(()=>refresh(editor.cursor()),150)
  }}
}
