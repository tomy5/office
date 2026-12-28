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

function setHint(button:HTMLElement,label:string) {
  button.dataset.hint = label
  button.removeAttribute('title')
}

setupThemes()
const compact = matchMedia('(max-width: 900px)')
const nav = $('nav')
const message = $('#message')
const stylePanel = $('#styles')
const styleToggle = $('#styleToggle')
const narrow = matchMedia('(max-width: 1080px)')
function panelDefault(key:string) {
  try { return localStorage.getItem(key) !== 'false' } catch { return true }
}
function togglePanel(button:HTMLElement, panel:HTMLElement, show:boolean, name:string) {
  panel.hidden = !show
  const label = name + (show ? 'を閉じる' : 'を開く')
  button.setAttribute('aria-expanded',String(show))
  button.setAttribute('aria-label',label)
  setHint(button,label)
}
function showStyles(show:boolean) {
  togglePanel(styleToggle,stylePanel,show,'右パネル（スタイル）')
  if (show && compact.matches) sidebar(false)
}
showStyles(!narrow.matches && panelDefault('vleet.styles'))
narrow.onchange = () => showStyles(!narrow.matches && panelDefault('vleet.styles'))
styleToggle.onclick = () => {
  showStyles(stylePanel.hidden)
  if (!narrow.matches) try { localStorage.setItem('vleet.styles',String(!stylePanel.hidden)) } catch {}
}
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
      setHint(button,(button.disabled && !context.code ? '文字を選択して' : '') + button.getAttribute('aria-label'))
    }
    button.setAttribute('aria-pressed',String(context.active.has(key)))
  }
  styleButtons.forEach((button,level) => {
    button.disabled = !enabled || (level === 1 && !titleAllowed)
    if (level === 1) setHint(button,titleAllowed ? 'タイトル（見出し1）' : 'タイトルは文書に1つ、1行だけ指定できます')
    button.setAttribute('aria-pressed',String(level === current))
  })
}
const undoButton = $<HTMLButtonElement>('#undo')
const redoButton = $<HTMLButtonElement>('#redo')
function updateHistoryButtons() {
  undoButton.disabled = !editor.canUndo
  redoButton.disabled = !editor.canRedo
}
const editor = createEditor($('#reader'), '', () => {
  updateHistoryButtons()
  searchPanel.changed()
  const changed = updateCounts()
  updateDraft()
  if (changed) updateLabel()
  outline()
  if (changed && !saving) message.textContent = current.dirty ? '未保存' : ''
},updateStyle)
// Keep the editor selection and live preview stable during toolbar clicks.
for (const button of [undoButton,redoButton]) button.onmousedown = event => event.preventDefault()
undoButton.onclick = () => editor.undo()
redoButton.onclick = () => editor.redo()
const drafts = setupDrafts()
const searchPanel = setupSearch()
const exportFonts = setupFonts()
interface FileTab {
  filename:string
  raw:string
  original:typeof editor.doc
  handle:FileSystemFileHandle|null
  browserRevision?:string
  source?:TreeFile
  snapshot?:ReturnType<typeof editor.snapshot>
  draft:ReturnType<typeof drafts.track>
  recovered:boolean
  dirty:boolean
  placeholder:boolean
  row:HTMLDivElement
  button:HTMLButtonElement
  close:HTMLButtonElement
}
const tabs:FileTab[] = []
const tabList = $('#tabs')
let current:FileTab
let tabId = 0
let saving = false
let active:Element|undefined

function sidebar(show:boolean) {
  if (show && compact.matches) showStyles(false)
  togglePanel($('#toggle'),$('#sidebar'),show,'左パネル（ファイル・目次）')
}
sidebar(!compact.matches && panelDefault('vleet.sidebar'))
compact.onchange = () => sidebar(!compact.matches && panelDefault('vleet.sidebar'))
$('#toggle').onclick = () => {
  sidebar($('#sidebar').hidden)
  if (!compact.matches) try { localStorage.setItem('vleet.sidebar',String(!$('#sidebar').hidden)) } catch {}
}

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
let displayed:typeof editor.headings = []
function outline() {
  const headings = editor.headings
  if (!headings.length) {
    if (displayed.length || !nav.hasChildNodes()) nav.textContent = '見出しがありません'
    displayed = headings
    active = undefined
    return
  }
  if (!displayed.length) nav.replaceChildren()
  for (let i=0; i<headings.length; i++) {
    const {name,level} = headings[i]
    if (displayed[i]?.name === name && displayed[i].level === level) continue
    let button = nav.children[i] as HTMLButtonElement|undefined
    if (!button) {
      button = document.createElement('button')
      button.onclick = () => {
        editor.jump(editor.headings[i].from)
        highlight(i)
        if (compact.matches) sidebar(false)
      }
      nav.append(button)
    }
    button.textContent = button.title = name
    button.dataset.level = String(level)
    button.style.paddingLeft = 9 + 10 * (level - 1) + 'px'
  }
  while (nav.childElementCount > headings.length) nav.lastElementChild!.remove()
  displayed = headings
  if (!active?.isConnected) highlight(0)
}
$('#reader').onclick = event => {
  if (narrow.matches) showStyles(false)
  if (compact.matches) sidebar(false)
  const link = event.target instanceof Element && event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href') ?? ''
  if (href.startsWith('#')) {
    // Prefer GitHub-style anchors, then accept links made with older Vleet slugs.
    for (const legacy of [false,true]) {
      const ids = new Set<string>()
      for (const {name,from} of editor.headings) {
        const lower = name.toLowerCase()
        const slug = '#' + (legacy ? lower.replace(/\s+/g,'-')
          : lower.replace(/[^\p{L}\p{M}\p{N}_\s-]/gu,'').replace(/\s/g,'-'))
        let id = slug
        for (let i=1; ids.has(id); i++) id = slug + '-' + i
        ids.add(id)
        if (href === id || href === encodeURI(id)) return editor.jump(from)
      }
    }
    alert('リンク先の見出しが見つかりません。')
  } else if (/^(https?:\/\/|mailto:)/i.test(href)) window.open(href,'_blank','noopener,noreferrer')
  else alert('相対パスやローカルファイルへのリンクは開けません。')
}

function togglePreview() {
  editor.preview = !editor.preview
  $('#preview').setAttribute('aria-pressed',String(editor.preview))
  if (!editor.preview) editor.focus()
}
$('#preview').onclick = togglePreview

const tree = createTree($('#tree'), loadFile)
const folderInput = $<HTMLInputElement>('#directory')
const recent = createRecents(async item => {
  if (item.kind === 'directory') showFolder(item)
  else await loadFile(await item.getFile(), item)
})
const documents = browserDocuments()
const refreshLibrary = browserLibrary(documents,entry => {
  const existing = tabs.find(tab => tab.browserRevision && tab.filename === entry.name)
  if (existing) reopenDocument(existing,entry.contents,entry.revision)
  else openDocument(entry.name,entry.contents,undefined,entry.revision)
})
refreshLibrary()
drafts.refresh()
window.addEventListener('visibilitychange',()=>{
  if (document.hidden && tabs.length) current.draft.flush()
})
window.addEventListener('pagehide',()=>{ if (tabs.length) current.draft.flush() })
window.addEventListener('focus',() => {
  if (document.body.classList.contains('home')) {
    refreshLibrary()
    drafts.refresh()
  }
})

function showFolder(folder:FileSystemDirectoryHandle|LocalFolder) {
  if (!tabs.length) openDocument('Untitled.md','',undefined,undefined,true)
  else if (document.body.classList.contains('home')) activate(current)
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
  $('#browserBadge').hidden = !current.browserRevision
  $('#saveBrowser').textContent = current.browserRevision ? 'ブラウザに別名で保存' : 'ブラウザに保存'
  setHint($('#save'),current.browserRevision ? 'ブラウザに保存' : '保存')
  updateCounts()
  updateLabel()
}
function updateDraft() {
  if (!current.dirty) return current.draft.clear()
  current.draft.schedule(()=>({
    name:current.filename,
    contents:serializeMarkdown(editor.value,current.raw,editor.endings)
  }))
}
function updateCounts() {
  $('#stats').textContent = editor.characters + ' 文字　 · 　 ' + editor.doc.lines + ' 行'
  const wasDirty = current.dirty
  current.dirty = current.recovered || !current.original.eq(editor.doc)
  return wasDirty !== current.dirty
}
function updateLabel() {
  if (current.dirty || current.handle || current.browserRevision) current.placeholder = false
  const label = current.filename + (current.dirty ? ' *' : '')
  if (current.button.textContent !== current.filename) current.button.textContent = current.filename
  current.row.classList.toggle('dirty',current.dirty)
  current.button.setAttribute('aria-label',current.filename + (current.dirty ? ' 未保存' : ''))
  current.button.title = label
  current.close.setAttribute('aria-label',current.filename+' を閉じる')
  document.title = label + ' — Vleet'
}

function showHome() {
  if (saving) return
  searchPanel.close()
  document.body.classList.add('home')
  document.title = 'Vleet'
  $('#resume').hidden = !tabs.length
  $('#resume').textContent = tabs.length ? '編集に戻る（'+tabs.length+' タブ）' : ''
  recent()
  refreshLibrary()
  drafts.refresh()
  $('#startNew').focus()
}
$('#resume').onclick = () => activate(current)

function activate(tab:FileTab) {
  if (saving || browserDialog.open || !tabs.includes(tab)) return false
  searchPanel.close()
  document.body.classList.remove('home')
  if (current !== tab || tab.snapshot) {
    if (current !== tab && tabs.includes(current)) {
      current.draft.flush()
      current.snapshot = editor.snapshot()
      current.button.setAttribute('aria-selected','false')
      current.button.tabIndex = -1
      current.row.classList.remove('current')
    }
    current = tab
    if (tab.snapshot) {
      editor.restore(tab.snapshot)
      tab.snapshot = undefined
    } else {
      editor.value = tab.raw.replace(/^\uFEFF/, '')
      tab.original = editor.doc
    }
  }
  updateHistoryButtons()
  tab.button.setAttribute('aria-selected','true')
  tab.button.tabIndex = 0
  tab.row.classList.add('current')
  $('#reader').setAttribute('aria-labelledby',tab.button.id)
  tree.select(tab.source)
  message.textContent = tab.dirty ? '未保存' : ''
  stats()
  tab.row.scrollIntoView({block:'nearest',inline:'nearest'})
  outline()
  highlight(0)
  if (compact.matches) sidebar(false)
  return true
}

function removeTab(tab:FileTab) {
  const index = tabs.indexOf(tab)
  tabs.splice(index,1)
  tab.row.remove()
  return index
}
// Keep snapshots only in this page. The persisted recovery copy is cleared
// when a user intentionally closes a document.
const closedTabs:{tab:FileTab,index:number}[] = []
const reopenButton = $<HTMLButtonElement>('#reopen')
const startReopen = $<HTMLButtonElement>('#startReopen')
function updateReopen() {
  for (const button of [reopenButton,startReopen]) {
    button.disabled = button.hidden = !closedTabs.length
  }
}
startReopen.onclick = () => reopenButton.click()
reopenButton.onclick = async () => {
  const last = closedTabs.at(-1)
  if (!last || saving || browserDialog.open) return
  const {tab,index} = last
  const source = tab.handle ?? tab.source
  const existing = source ? await findOpenFile(source).catch(()=>true)
    : tabs.some(t=>t.filename===tab.filename && (tab.browserRevision ? t.browserRevision : !t.handle && !t.browserRevision))
  if (last!==closedTabs.at(-1) || saving || browserDialog.open) return
  // Never give two tabs the same save target, even after a manual reopen.
  if (existing) {
    tab.recovered = !!source || !!tab.browserRevision || tab.recovered
    tab.handle = null
    tab.source = undefined
    tab.browserRevision = undefined
    tab.filename = restoredCopyName(tab.filename)
  }
  closedTabs.pop()
  updateReopen()
  tabList.insertBefore(tab.row,tabs[index]?.row ?? null)
  tabs.splice(index,0,tab)
  activate(tab)
  updateDraft()
  editor.focus()
}

function restoredCopyName(name:string) {
  const stem = name.replace(/\.(md|mdown|markdown|txt)$/i,'')
  let copy = stem+' のコピー.md'
  for (let i=2;tabs.some(tab=>tab.filename===copy);i++) copy = stem+' のコピー '+i+'.md'
  return copy
}

function closeTab(tab:FileTab) {
  if (saving || browserDialog.open || !tabs.includes(tab)) return
  if (tab.dirty && !confirm('「'+tab.filename+'」を保存せずに閉じますか？ 下書きは削除されますが、この画面では最近閉じたタブを復元できます。')) return
  if (tab===current) {
    searchPanel.close()
    tab.snapshot = editor.snapshot()
  }
  tab.draft.clear()
  const index = removeTab(tab)
  closedTabs.push({tab,index})
  if (closedTabs.length>10) closedTabs.shift()
  updateReopen()
  if (tab !== current) return
  if (tabs.length) activate(tabs[index] ?? tabs[index-1])
  else {
    tree.clear()
    showHome()
    editor.value = ''
  }
}

function openDocument(filename:string,raw:string,source?:TreeFile,revision?:string,placeholder=false,restored?:Draft) {
  if (saving || browserDialog.open) return false
  const existing = source && tabs.find(tab => tab.source === source)
  if (existing) return activate(existing)
  if (tabs.length && current.placeholder && !current.dirty) removeTab(current)
  const row = document.createElement('div')
  const button = document.createElement('button')
  const close = document.createElement('button')
  const tab:FileTab = {
    filename, raw, original:editor.doc, source, browserRevision:revision,
    handle:source && 'createWritable' in source ? source : null,
    draft:drafts.track(restored), recovered:!!restored,
    dirty:false, placeholder, row, button, close
  }
  row.className = 'fileTab'
  row.setAttribute('role','presentation')
  button.id = 'fileTab' + (++tabId)
  button.setAttribute('role','tab')
  button.setAttribute('aria-controls','reader')
  button.onclick = () => activate(tab)
  close.className = 'closeTab'
  close.textContent = '×'
  close.title = '閉じる'
  close.tabIndex = -1
  close.onclick = () => closeTab(tab)
  button.onkeydown = event => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    const i = tabs.indexOf(tab)
    const n = tabs.length
    const targets:Record<string,number> = {ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}
    if (event.key === 'Delete' || event.key === 'Backspace') closeTab(tab)
    else if (event.key in targets) activate(tabs[targets[event.key]])
    else return
    event.preventDefault()
    if (tabs.length) current.button.focus()
  }
  row.append(button,close)
  tabList.append(row)
  tabs.push(tab)
  if (tab.handle) recent(tab.handle)
  return activate(tab)
}

async function findOpenFile(source:TreeFile) {
  for (const tab of tabs) {
    if (tab.source === source || tab.handle === source) return tab
    if (tab.handle && 'isSameEntry' in source && await source.isSameEntry(tab.handle)) return tab
  }
}
function reopenDocument(tab:FileTab,raw:string,revision?:string) {
  if (!activate(tab)) return false
  if (tab.raw===raw) {
    tab.browserRevision = revision
    return true
  }
  if (tab.dirty && !confirm('「'+tab.filename+'」が外部で更新されました。\nOK で未保存の編集を破棄して最新の内容を読み込みます。\nキャンセルで編集内容を残します。')) return true
  tab.draft.clear()
  editor.value = raw.replace(/^\uFEFF/,'')
  tab.original = editor.doc
  tab.raw = raw
  tab.browserRevision = revision
  return activate(tab)
}

async function loadFile(file:File|undefined, source?:TreeFile) {
  if (!file) return
  try {
    const existing = source && await findOpenFile(source)
    if (existing) {
      const original = existing.original
      const raw = await readMarkdown(file)
      // A save or a different reopen may have finished during the read.
      if (existing.original !== original || saving || !tabs.includes(existing)) return false
      existing.source = source
      return reopenDocument(existing,raw)
    }
    return openDocument(file.name, await readMarkdown(file),source)
  } catch {
    alert('読み込めませんでした。UTF-8 のテキストファイルを選択してください。')
  }
}

const picker = $<HTMLInputElement>('#picker')
$('.open').onclick = async () => {
  if (saving) return
  if (!window.showOpenFilePicker) return picker.click()
  try {
    const selected = await window.showOpenFilePicker({types,multiple:true})
    for (const item of selected) await loadFile(await item.getFile(),item)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) picker.click()
  }
}
picker.onchange = async () => {
  const files = Array.from(picker.files ?? [])
  picker.value = ''
  for (const file of files) await loadFile(file)
}
$('#tabStrip').ondblclick = event => {
  if (event.target === tabList || event.target === event.currentTarget) $('#new').click()
}
$('#new').onclick = () => {
  let name = 'Untitled.md'
  for (let n=2;tabs.some(tab => tab.filename === name);n++) name = 'Untitled '+n+'.md'
  openDocument(name,'')
}

const types:FilePickerAcceptType[] = [{description:'Markdown', accept:{'text/markdown':['.md','.markdown','.mdown','.txt']}}]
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
  browserName.value = current.browserRevision ? exportName()+' のコピー' :
    /^Untitled(?: \d+)?\.md$/.test(current.filename) && title ? title : exportName()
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
  const saved = editor.doc
  const text = saved.toString()
  const contents = serializeMarkdown(text,current.raw,editor.endings)
  saving = true
  message.textContent = '保存中…'
  browserName.disabled = $<HTMLButtonElement>('#confirmBrowser').disabled = $<HTMLButtonElement>('#cancelBrowser').disabled = true
  try {
    current.browserRevision = await documents.save(name,contents,revision)
    current.filename = name
    current.handle = null
    current.recovered = false
    current.original = saved
    current.raw = contents
    current.source = undefined
    tree.clear()
    if (browserDialog.open) browserDialog.close()
    stats()
    updateDraft()
    message.textContent = !current.dirty ? 'ブラウザに保存しました' : '未保存'
  } catch (error) {
    message.textContent = current.dirty ? '未保存' : ''
    if (browserDialog.open) $('#browserWarning').textContent = browserError(error)
    else alert(browserError(error)+' 編集内容は残っています。別名で保存してください。')
  } finally {
    saving = false
    browserName.disabled = $<HTMLButtonElement>('#confirmBrowser').disabled = $<HTMLButtonElement>('#cancelBrowser').disabled = false
  }
}

async function save(asCopy:boolean) {
  if (saving || browserDialog.open || !tabs.length) return
  if (!asCopy && current.browserRevision) return saveBrowser(current.filename,current.browserRevision)
  const saved = editor.doc
  const text = saved.toString()
  const contents = serializeMarkdown(text,current.raw,editor.endings)
  const suggestedName = current.filename
  saving = true
  message.textContent = '保存中…'
  const picked = asCopy || !current.handle
  try {
    let target = asCopy ? null : current.handle
    if (!target && !window.showSaveFilePicker) {
      download(suggestedName,new Blob([contents], {type:'text/markdown;charset=utf-8'}))
      message.textContent = 'ダウンロードを確認してください'
      return
    }
    target ??= await window.showSaveFilePicker({suggestedName, types})
    const same = current.handle && (target === current.handle || await target.isSameEntry(current.handle))
    const other = !same && await findOpenFile(target)
    if (other) {
      message.textContent = current.dirty ? '未保存' : ''
      // Save pickers can truncate an existing file before returning its handle.
      const warning = '保存先は別のタブで開いています。別のファイル名を選んでください。'
      try {
        if (other.raw && (await target.getFile()).size === 0) {
          await writeMarkdown(target,other.raw,'')
          alert(warning+' 別タブで最後に読み込んだ、または保存した内容を復元しました。外部での変更は復元できない場合があります。')
        } else alert(warning)
      } catch {
        alert(warning+' 保存先を復元できませんでした。空になっている可能性があります。別タブの内容を別名で保存してください。')
      }
      return
    }
    await writeMarkdown(target, contents, picked ? undefined : current.raw)
    current.browserRevision = undefined
    current.handle = target
    current.filename = target.name
    current.raw = contents
    current.recovered = false
    current.original = saved
    recent(current.handle)
    if (!same) {
      current.source = undefined
      tree.clear()
    }
    stats()
    updateDraft()
    message.textContent = !current.dirty ? '保存しました' : '未保存'
  } catch (error) {
    message.textContent = current.dirty ? '未保存' : ''
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      alert(picked
        ? '保存できませんでした。選択したファイルが空になっている可能性があります。編集内容は残っています。別名で保存してください。'
        : '保存できませんでした。ファイルの変更や書き込み権限を確認し、「名前を付けて保存」で別の場所に保存してください。編集内容は残っています。')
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
  return current.filename.replace(/\.(md|mdown|markdown|txt)$/i,'') || 'Untitled'
}

// Load the converter only when its export format is requested.
type ExportFormat = 'Word' | 'PDF'
function loadScript(file:string) {
  return new Promise<void>((resolve,reject) => {
    const script = document.createElement('script')
    script.src = 'vendor/'+file+'.js'
    script.onload = () => resolve()
    script.onerror = reject
    document.head.append(script)
  })
}
async function loadConverter(format:ExportFormat) {
  const get = () => format === 'Word' ? window.VleetWord?.createWord : window.VleetPDF?.createPDF
  const cached = get()
  if (cached) return cached
  await loadScript(format.toLowerCase()+'.min')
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
      const [converter,fonts] = await Promise.all([loadConverter(format),exportFonts()])
      const file = await converter(html,name,fonts)
      if (file) download(name+'.'+extension,file)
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
  const transfer = event.dataTransfer
  if (!transfer?.files.length) return
  event.preventDefault()
  event.stopPropagation()
  const files = Array.from(transfer.files)
  const handles = [...transfer.items].filter(item => item.kind === 'file')
    .map(item => item.getAsFileSystemHandle?.().catch(() => null))
  for (const [index,file] of files.entries()) {
    const dropped = await handles[index] as RecentHandle|null|undefined
    if (dropped?.kind === 'directory') showFolder(dropped)
    else await loadFile(file, dropped?.kind === 'file' ? dropped : undefined)
  }
}, true)
window.onbeforeunload = event => {
  if (tabs.length) current.draft.flush()
  if (saving || tabs.some(tab => tab.dirty)) {
    event.preventDefault()
    event.returnValue = true
  }
}

$('#startSample').onclick = () => {
  const {folder,first} = VleetSamples
  if (!openDocument(first.name,first.text,first)) return
  tree.open(folder,first)
  if (!compact.matches) sidebar(true)
}
$('#startNew').onclick = () => $('#new').click()
$('#startFile').onclick = $('#dropZone').onclick = () => $('.open').click()
$('#startFolder').onclick = () => $('#folderOpen').click()
$('.brand').onclick = showHome
