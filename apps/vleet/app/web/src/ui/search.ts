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
  let positions:number[] = []
  let index = 0
  let timer = 0
  let source = editor.doc
  function show() {
    const count = positions.length
    const result = count ? (index+1)+' / '+count : query.value ? '0 件' : ''
    VleetUI.search.set({count,result})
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
    VleetUI.searchOpen.set(false)
    positions = []
    editor.highlightMatch(undefined,0)
    editor.measure()
  }
  function open() {
    const selected = editor.selected()
    if (selected && !selected.includes('\n')) query.value = selected
    VleetUI.searchOpen.set(true)
    refresh(editor.cursor())
    query.focus()
    query.select()
  }
  function key(event:KeyboardEvent) {
    if (event.key!=='Enter' || event.isComposing || event.keyCode===229) return
    if (event.target===query || event.target===replacement) {
      event.preventDefault()
      if (event.target===replacement) replace(false)
      else move(event.shiftKey ? -1 : 1)
    }
  }
  function finish() {
    const pos = source===editor.doc ? positions[index] : undefined
    close()
    editor.focus()
    if (pos!==undefined) editor.jump(pos)
  }
  return {close,open,refresh,replace,key,move,finish,changed() {
    if (panel.hidden) return
    clearTimeout(timer)
    timer = window.setTimeout(()=>refresh(editor.cursor()),150)
  }}
}
