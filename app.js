'use strict'
const $ = selector => document.querySelector(selector)
for (const icon of document.querySelectorAll('svg:not([viewBox])')) {
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
}

const reader = $('#reader')
const editor = $('textarea')
const article = $('article')
const nav = $('nav')
const compact = matchMedia('(max-width: 900px)')
let original = editor.value
let raw = original
let filename = 'Welcome.md'
let handle = null
let saving = false
let pendingRender
const message = $('#message')
let sample = true
let headings = []
let active
const md = markdownit({html:false, breaks:true})
md.renderer.rules.image = (tokens, index) =>
  md.utils.escapeHtml('[画像：' + (tokens[index].content || '説明なし') + ']')

function sidebar(show) {
  $('aside').hidden = !show
  $('#toggle').setAttribute('aria-expanded', show)
}
sidebar(!compact.matches)
compact.onchange = () => sidebar(!compact.matches)
$('#toggle').onclick = () => sidebar($('aside').hidden)
reader.onclick = event => {
  if (compact.matches) sidebar(false)
  const link = event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href')
  if (href.startsWith('#')) {
    const heading = headings.find(h => encodeURI('#' + h.dataset.slug) === href || '#' + h.dataset.slug === href)
    if (heading) heading.scrollIntoView()
  } else if (/^(https?:\/\/|mailto:)/i.test(href)) {
    window.open(href, '_blank', 'noopener,noreferrer')
  } else {
    alert('相対パスやローカルファイルへのリンクは開けません。')
  }
}

function highlight(index) {
  const next = nav.children[index]
  if (next === active) return
  active?.removeAttribute('aria-current')
  active = next
  active?.setAttribute('aria-current', 'true')
}
reader.onscroll = () => {
  const top = reader.getBoundingClientRect().top + 36
  const bottom = reader.scrollTop > 0 && reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1
  highlight(bottom ? headings.length - 1 : Math.max(0, headings.findLastIndex(h => h.getBoundingClientRect().top <= top)))
}

function render() {
  clearTimeout(pendingRender)
  const scroll = reader.scrollTop
  $('img').hidden = !sample || editor.value !== original
  article.innerHTML = md.render(editor.value)
  headings = [...article.querySelectorAll('h1,h2,h3,h4,h5,h6')]
  nav.replaceChildren()
  const ids = new Set()
  headings.forEach((heading,index) => {
    const name = heading.textContent.trim() || '無題'
    const slug = name.toLowerCase().replace(/\s+/g, '-')
    let id = slug
    for (let i = 1; ids.has(id); i++) id = slug + '-' + i
    ids.add(id)
    heading.dataset.slug = id
    const button = document.createElement('button')
    button.textContent = button.title = name
    button.style.paddingLeft = 12 + 15 * (Number(heading.tagName[1]) - 1) + 'px'
    button.onclick = () => {
      heading.scrollIntoView()
      highlight(index)
      if (compact.matches) sidebar(false)
    }
    nav.append(button)
  })
  if (!headings.length) nav.textContent = '見出しがありません'
  reader.scrollTop = scroll
  reader.onscroll()
}

function stats() {
  const text = editor.value
  $('#stats').textContent = Array.from(text).length + ' 文字　 · 　 ' + text.split('\n').length + ' 行'
  $('#filename span').textContent = filename + (original !== text ? ' *' : '')
  document.title = $('#filename span').textContent + ' — MarkZ'
}
function setEditing(editing) {
  editor.hidden = !editing
  $('main').classList.toggle('editing', editing)
  $('#preview').setAttribute('aria-pressed', !editing)
  $('#source').setAttribute('aria-pressed', editing)
  if (compact.matches) sidebar(false)
  if (editing) editor.focus()
  render()
}
$('#preview').onclick = () => setEditing(false)
$('#source').onclick = () => setEditing(true)
editor.oninput = () => {
  stats()
  if (!saving) message.textContent = editor.value === original ? '' : '未保存'
  clearTimeout(pendingRender)
  pendingRender = setTimeout(() => {
    render()
    followEditor()
  }, 80)
}

function followEditor() {
  const range = editor.scrollHeight - editor.clientHeight
  if (range > 0) reader.scrollTop = editor.scrollTop / range * (reader.scrollHeight - reader.clientHeight)
}
editor.onscroll = followEditor
$('#theme').onclick = () => {
  const dark = document.body.classList.toggle('dark')
  $('#theme use').setAttribute('href', dark ? '#sun' : '#moon')
  $('#theme').title = dark ? 'ライトモード' : 'ダークモード'
}

function replaceDocument(name, contents, nextHandle) {
  if (saving || (editor.value !== original && !confirm('未保存の編集内容を破棄しますか？'))) return
  filename = name
  handle = nextHandle
  sample = false
  raw = contents
  editor.value = raw.replace(/^\uFEFF/, '')
  original = editor.value
  editor.scrollTop = 0
  message.textContent = ''
  stats()
  setEditing(!contents)
  reader.scrollTop = 0
}

async function loadFile(file, nextHandle = null) {
  if (!file) return
  try {
    replaceDocument(file.name, await readMarkdown(file), nextHandle)
  } catch {
    alert('読み込めませんでした。UTF-8 のテキストファイルを選択してください。')
  }
}

const picker = $('input')
const types = [{description:'Markdown', accept:{'text/markdown':['.md','.markdown','.mdown','.txt']}}]
$('.open').onclick = $('.drop').onclick = async () => {
  if (saving) return
  if (!window.showOpenFilePicker) return picker.click()
  try {
    const [selected] = await window.showOpenFilePicker({types})
    await loadFile(await selected.getFile(), selected)
  } catch (error) {
    if (error.name !== 'AbortError') picker.click()
  }
}
picker.onchange = () => {
  loadFile(picker.files[0])
  picker.value = ''
}
$('#new').onclick = () => replaceDocument('Untitled.md', '', null)

async function save(asCopy) {
  if (saving) return
  const text = editor.value
  const contents = serializeMarkdown(text, raw)
  const suggestedName = sample ? 'Untitled.md' : filename
  saving = true
  message.textContent = '保存中…'
  try {
    let target = asCopy ? null : handle
    if (!target && !window.showSaveFilePicker) {
      const link = document.createElement('a')
      link.download = suggestedName
      link.href = URL.createObjectURL(new Blob([contents], {type:'text/markdown;charset=utf-8'}))
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      message.textContent = 'ダウンロードを確認してください'
      return
    }
    target ??= await window.showSaveFilePicker({suggestedName, types})
    const same = handle && (target === handle || await target.isSameEntry(handle))
    await writeMarkdown(target, contents, same ? raw : undefined)
    handle = target
    filename = target.name
    raw = contents
    original = text
    sample = false
    $('img').hidden = true
    stats()
    message.textContent = editor.value === original ? '保存しました' : '未保存'
  } catch (error) {
    message.textContent = editor.value === original ? '' : '未保存'
    if (error.name !== 'AbortError') {
      alert('保存できませんでした。ファイルの変更や書き込み権限を確認し、「名前を付けて保存」で別の場所に保存してください。編集内容は残っています。')
    }
  } finally {
    saving = false
  }
}
$('#save').onclick = () => save(false)
$('#saveAs').onclick = () => {
  $('#options').hidePopover()
  save(true)
}

window.ondragover = event => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  document.body.classList.add('drag')
}
window.ondragleave = event => {
  if (!event.relatedTarget) document.body.classList.remove('drag')
}
window.ondrop = async event => {
  document.body.classList.remove('drag')
  const file = event.dataTransfer.files[0]
  if (!file) return
  event.preventDefault()
  const item = [...event.dataTransfer.items].find(item => item.kind === 'file')
  const dropped = await item?.getAsFileSystemHandle?.().catch(() => null)
  loadFile(file, dropped?.kind === 'file' ? dropped : null)
}
window.onkeydown = event => {
  if (event.key === 'Escape' && compact.matches) sidebar(false)
  if (!event.metaKey && !event.ctrlKey) return
  switch (event.key.toLowerCase()) {
    case 'o': event.preventDefault(); $('.open').click(); break
    case 's': event.preventDefault(); save(event.shiftKey); break
    case 'enter': event.preventDefault(); setEditing(editor.hidden); break
  }
}
window.onbeforeunload = event => {
  if (saving || editor.value !== original) {
    event.preventDefault()
    event.returnValue = true
  }
}
stats()
render()
