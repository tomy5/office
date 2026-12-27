'use strict'
function $<T extends HTMLElement = HTMLElement>(selector:string):T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error('Missing element: '+selector)
  return element
}
for (const icon of document.querySelectorAll('svg:not([viewBox])')) {
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
}

setupThemes()
const compact = matchMedia('(max-width: 900px)')
const nav = $('nav')
const message = $('#message')
const stylePanel = $('#styles')
const styleToggle = $('#styleToggle')
const narrow = matchMedia('(max-width: 1080px)')
function showStyles(show:boolean) {
  stylePanel.hidden = !show
  styleToggle.setAttribute('aria-expanded',String(show))
  if (show && compact.matches) sidebar(false)
}
showStyles(!narrow.matches)
narrow.onchange = () => showStyles(!narrow.matches)
styleToggle.onclick = () => showStyles(stylePanel.hidden)
const styleButtons = Array.from({length:7},(_,level) => {
  const button = document.createElement('button')
  button.dataset.level = String(level)
  button.textContent = ['本文','タイトル'][level] ?? '見出し' + level
  button.setAttribute('aria-label',button.textContent)
  button.onmousedown = event => event.preventDefault()
  button.onclick = () => {
    editor.applyStyle(level)
    if (narrow.matches) showStyles(false)
  }
  $('#styleList').append(button)
  return button
})
const formatButtons = stylePanel.querySelectorAll<HTMLButtonElement>('[data-format]')
for (const button of formatButtons) {
  button.onmousedown = event => event.preventDefault()
  button.onclick = () => {
    editor.format(button.dataset.format!)
    if (narrow.matches) showStyles(false)
  }
}
function updateStyle(current:number|null, enabled:boolean, titleAllowed:boolean, context:ReturnType<typeof import('../format.ts').formatContext>) {
  for (const button of formatButtons) {
    const key = button.dataset.format!
    button.disabled = context.code ? !(context.fence && key === 'fence')
      : button.closest('#blocks') ? context.table : context.empty && !context.active.has(key)
    if (button.hasAttribute('aria-label')) {
      button.title = (button.disabled && !context.code ? '文字を選択して' : '') + button.getAttribute('aria-label')
    }
    button.setAttribute('aria-pressed',String(context.active.has(key)))
  }
  styleButtons.forEach((button,level) => {
    button.disabled = !enabled || (level === 1 && !titleAllowed)
    if (level === 1) button.title = titleAllowed ? 'タイトル（見出し1）' : 'タイトルは文書に1つ、1行だけ指定できます'
    button.setAttribute('aria-pressed',String(level === current))
  })
}
const editor = createEditor($('#reader'), '', () => {
  stats()
  outline()
  if (!saving) message.textContent = editor.value === original ? '' : '未保存'
},updateStyle)
let original = editor.value
let raw = original
let filename = 'Untitled.md'
let handle:FileSystemFileHandle|null = null
let browserRevision:string|undefined
let saving = false
let active:Element|undefined

function sidebar(show:boolean) {
  if (show && compact.matches) showStyles(false)
  $('#sidebar').hidden = !show
  $('#toggle').setAttribute('aria-expanded',String(show))
}
sidebar(!compact.matches)
compact.onchange = () => sidebar(!compact.matches)
$('#toggle').onclick = () => sidebar($('#sidebar').hidden)

function highlight(index:number) {
  const next = nav.children[index]
  if (next === active) return
  active?.removeAttribute('aria-current')
  active = next
  active?.setAttribute('aria-current','true')
}
editor.scroll.onscroll = () => {
  const top = editor.top()
  highlight(Math.max(0,editor.headings.findLastIndex(h => h.from <= top)))
}
function outline() {
  nav.replaceChildren()
  editor.headings.forEach(({from,name,level},index) => {
    const button = document.createElement('button')
    button.textContent = button.title = name
    button.dataset.level = String(level)
    button.style.paddingLeft = 9 + 10 * (level - 1) + 'px'
    button.onclick = () => {
      editor.jump(from)
      highlight(index)
      if (compact.matches) sidebar(false)
    }
    nav.append(button)
  })
  if (!editor.headings.length) nav.textContent = '見出しがありません'
  highlight(0)
}
$('#reader').onclick = event => {
  if (narrow.matches) showStyles(false)
  if (compact.matches) sidebar(false)
  const link = event.target instanceof Element && event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href') ?? ''
  if (href.startsWith('#')) {
    const ids = new Set()
    for (const {name,from} of editor.headings) {
      const slug = '#' + name.toLowerCase().replace(/\s+/g,'-')
      let id = slug
      for (let i=1; ids.has(id); i++) id = slug + '-' + i
      ids.add(id)
      if (href === id || href === encodeURI(id)) return editor.jump(from)
    }
  } else if (/^(https?:\/\/|mailto:)/i.test(href)) window.open(href,'_blank','noopener,noreferrer')
  else alert('相対パスやローカルファイルへのリンクは開けません。')
}

function togglePreview() {
  editor.preview = !editor.preview
  $('#preview').setAttribute('aria-pressed',String(editor.preview))
  if (!editor.preview) editor.focus()
}
$('#preview').onclick = togglePreview

const tree = createTree($('#tree'), (file,item) => loadFile(file,'createWritable' in item ? item : null))
const folderInput = $<HTMLInputElement>('#directory')
const recent = createRecents(async item => {
  if (item.kind === 'directory') showFolder(item)
  else await loadFile(await item.getFile(), item)
})
const documents = browserDocuments()
const refreshLibrary = browserLibrary(documents,entry => {
  replaceDocument(entry.name,entry.contents,null,entry.revision)
})
refreshLibrary()
window.addEventListener('focus',() => {
  if (document.body.classList.contains('home')) refreshLibrary()
})

function enterWorkspace() {
  document.body.classList.remove('home')
  document.title = filename + ' — Vleet'
}
function showFolder(folder:FileSystemDirectoryHandle|LocalFolder) {
  if (document.body.classList.contains('home')) {
    replaceDocument('Untitled.md','',null)
  }
  if ('isSameEntry' in folder) recent(folder)
  tree.open(folder)
  sidebar(true)
}
$('#folderOpen').onclick = async () => {
  if (!window.showDirectoryPicker) return folderInput.click()
  try { showFolder(await window.showDirectoryPicker()) }
  catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) folderInput.click() }
}
folderInput.onchange = () => {
  if (folderInput.files?.length) showFolder(directoryFromFiles(folderInput.files))
  folderInput.value = ''
}
function stats() {
  $('#browserBadge').hidden = !browserRevision
  $('#saveBrowser').textContent = browserRevision ? 'ブラウザに別名で保存' : 'ブラウザに保存'
  $('#save').title = (browserRevision ? 'ブラウザに保存' : '保存')+' (⌘/Ctrl S)'
  const text = editor.value
  $('#stats').textContent = Array.from(text).length + ' 文字　 · 　 ' + text.split('\n').length + ' 行'
  $('#filename span').textContent = filename + (original !== text ? ' *' : '')
  document.title = $('#filename span').textContent + ' — Vleet'
}
function replaceDocument(name:string, contents:string, nextHandle:FileSystemFileHandle|null, revision?:string) {
  if (saving || (editor.value !== original && !confirm('未保存の編集内容を破棄しますか？'))) return
  enterWorkspace()
  editor.value = contents.replace(/^\uFEFF/, '')
  filename = name
  browserRevision = revision
  handle = nextHandle
  if (handle) recent(handle)
  raw = contents
  original = editor.value
  tree.clear()
  message.textContent = ''
  stats()
  outline()
  if (compact.matches) sidebar(false)
  return true
}

async function loadFile(file:File|undefined, nextHandle:FileSystemFileHandle|null = null) {
  if (!file) return
  try {
    return replaceDocument(file.name, await readMarkdown(file), nextHandle)
  } catch {
    alert('読み込めませんでした。UTF-8 のテキストファイルを選択してください。')
  }
}

const picker = $<HTMLInputElement>('#picker')
const types:FilePickerAcceptType[] = [{description:'Markdown', accept:{'text/markdown':['.md','.markdown','.mdown','.txt']}}]
$('.open').onclick = async () => {
  if (saving) return
  if (!window.showOpenFilePicker) return picker.click()
  try {
    const [selected] = await window.showOpenFilePicker({types})
    await loadFile(await selected.getFile(), selected)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) picker.click()
  }
}
picker.onchange = () => {
  loadFile(picker.files?.[0])
  picker.value = ''
}
$('#new').onclick = () => replaceDocument('Untitled.md', '', null)

function download(name:string,blob:Blob) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

const browserDialog = $<HTMLDialogElement>('#browserDialog')
const browserName = $<HTMLInputElement>('#browserName')
$('#saveBrowser').onclick = () => {
  $('#options').hidePopover()
  if (saving) return
  const title = editor.headings.find(item => item.level === 1)?.name
  browserName.value = browserRevision ? exportName()+' のコピー' :
    filename === 'Untitled.md' && title ? title : exportName()
  $('#browserWarning').textContent = ''
  browserDialog.showModal()
  browserName.select()
}
$<HTMLButtonElement>('#cancelBrowser').onclick = () => browserDialog.close()
browserDialog.oncancel = event => { if (saving) event.preventDefault() }
$('#browserForm').onsubmit = event => {
  event.preventDefault()
  const name = browserName.value.trim()
  if (!name || /[/\\]/.test(name)) {
    $('#browserWarning').textContent = '文書名を入力してください。スラッシュとバックスラッシュは使えません。'
    return
  }
  saveBrowser(/\.(md|markdown|mdown|txt)$/i.test(name) ? name : name+'.md')
}

async function saveBrowser(name:string,revision?:string) {
  if (saving) return
  const text = editor.value
  const contents = serializeMarkdown(text,raw)
  saving = true
  message.textContent = '保存中…'
  browserName.disabled = $<HTMLButtonElement>('#confirmBrowser').disabled = $<HTMLButtonElement>('#cancelBrowser').disabled = true
  try {
    browserRevision = await documents.save(name,contents,revision)
    filename = name
    handle = null
    original = text
    raw = contents
    tree.clear()
    if (browserDialog.open) browserDialog.close()
    stats()
    message.textContent = editor.value === original ? 'ブラウザに保存しました' : '未保存'
  } catch (error) {
    message.textContent = editor.value === original ? '' : '未保存'
    if (browserDialog.open) $('#browserWarning').textContent = browserError(error)
    else alert(browserError(error)+' 編集内容は残っています。別名で保存してください。')
  } finally {
    saving = false
    browserName.disabled = $<HTMLButtonElement>('#confirmBrowser').disabled = $<HTMLButtonElement>('#cancelBrowser').disabled = false
  }
}

async function save(asCopy:boolean) {
  if (saving || browserDialog.open) return
  if (!asCopy && browserRevision) return saveBrowser(filename,browserRevision)
  const text = editor.value
  const contents = serializeMarkdown(text, raw)
  const suggestedName = filename
  saving = true
  message.textContent = '保存中…'
  try {
    let target = asCopy ? null : handle
    if (!target && !window.showSaveFilePicker) {
      download(suggestedName,new Blob([contents], {type:'text/markdown;charset=utf-8'}))
      message.textContent = 'ダウンロードを確認してください'
      return
    }
    target ??= await window.showSaveFilePicker({suggestedName, types})
    const same = handle && (target === handle || await target.isSameEntry(handle))
    await writeMarkdown(target, contents, same ? raw : undefined)
    browserRevision = undefined
    handle = target
    filename = target.name
    raw = contents
    original = text
    recent(handle)
    if (!same) tree.clear()
    stats()
    message.textContent = editor.value === original ? '保存しました' : '未保存'
  } catch (error) {
    message.textContent = editor.value === original ? '' : '未保存'
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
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

function exportName() {
  return filename.replace(/\.(md|mdown|markdown|txt)$/i,'') || 'Untitled'
}

// Load converters on demand, including when the editor is opened via file://.
type ExportFormat = 'Word' | 'PDF'
async function loadConverter(format:ExportFormat) {
  const get = () => format === 'Word' ? window.VleetWord?.createWord : window.VleetPDF?.createPDF
  const cached = get()
  if (cached) return cached
  await new Promise<void>((resolve,reject) => {
    const script = document.createElement('script')
    script.src = 'vendor/'+format.toLowerCase()+'.min.js'
    script.onload = () => resolve()
    script.onerror = reject
    document.head.append(script)
  })
  const convert = get()
  if (!convert) throw new Error('Missing converter: '+format)
  return convert
}

for (const [format,extension] of [['Word','docx'],['PDF','pdf']] as const) {
  const button = $<HTMLButtonElement>('#'+format.toLowerCase())
  button.onclick = async () => {
    $('#options').hidePopover()
    const name = exportName()
    button.disabled = true
    try {
      const html = $<HTMLInputElement>('#includeToc').checked ? editor.exportHtml : editor.html
      const converter = await loadConverter(format)
      const file = await converter(html,name)
      download(name+'.'+extension,file)
    } catch {
      alert(format+' ファイルを作成できませんでした。編集内容は残っています。')
    } finally {
      button.disabled = false
    }
  }
}

// CodeMirror renders only the viewport. Print the entire Markdown snapshot.
window.addEventListener('beforeprint',() => {
  if (document.body.classList.contains('home')) return
  $('#printDocument').innerHTML = editor.html
  document.title = exportName()
})
window.addEventListener('afterprint',() => {
  $('#printDocument').replaceChildren()
  if (!document.body.classList.contains('home')) stats()
})

window.ondragover = event => {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  document.body.classList.add('drag')
}
window.ondragleave = event => {
  if (!event.relatedTarget) document.body.classList.remove('drag')
}
window.addEventListener('drop', async event => {
  document.body.classList.remove('drag')
  const file = event.dataTransfer?.files[0]
  if (!file) return
  event.preventDefault()
  event.stopPropagation()
  const item = [...event.dataTransfer!.items].find(item => item.kind === 'file')
  const dropped = await item?.getAsFileSystemHandle?.().catch(() => null) as RecentHandle|null|undefined
  if (dropped?.kind === 'directory') return showFolder(dropped)
  loadFile(file, dropped?.kind === 'file' ? dropped : null)
}, true)
window.addEventListener('keydown', event => {
  if (browserDialog.open) {
    if ((event.ctrlKey || event.metaKey) && ['s','o'].includes(event.key.toLowerCase())) event.preventDefault()
    return
  }
  if (event.key === 'Escape' && narrow.matches) showStyles(false)
  if (event.key === 'Escape' && compact.matches) sidebar(false)
  if (!event.metaKey && !event.ctrlKey) return
  if (document.body.classList.contains('home') && event.key.toLowerCase() !== 'o') return
  if (!['o','s','enter'].includes(event.key.toLowerCase())) return
  event.preventDefault()
  event.stopPropagation()
  switch (event.key.toLowerCase()) {
    case 'o': $('.open').click(); break
    case 's': save(event.shiftKey); break
    case 'enter': togglePreview(); break
  }
}, true)
window.onbeforeunload = event => {
  if (saving || editor.value !== original) {
    event.preventDefault()
    event.returnValue = true
  }
}

$('#startSample').onclick = () => {
  const {folder,first} = VleetSamples
  if (!replaceDocument(first.name,first.text,null)) return
  tree.open(folder,first)
  if (!compact.matches) sidebar(true)
}
$('#startNew').onclick = () => $('#new').click()
$('#startFile').onclick = $('#dropZone').onclick = () => $('.open').click()
$('#startFolder').onclick = () => $('#folderOpen').click()
$('.brand').onclick = () => {
  if (!replaceDocument('Untitled.md','',null)) return
  document.body.classList.add('home')
  document.title = 'Vleet'
  recent()
  refreshLibrary()
  $('#startNew').focus()
}
