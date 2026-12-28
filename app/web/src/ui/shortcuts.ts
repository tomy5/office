'use strict'

function setupShortcuts() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const dialog = $<HTMLDialogElement>('#keys')
  const commands = $('#commands')
  const home = () => document.body.classList.contains('home')
  const bindings = new Map<string,{run:()=>void,global:boolean}>()
  const rows: Array<{row:HTMLButtonElement,enabled:()=>boolean}> = []
  const symbols:Record<string,string> = {Meta:'⌘',Alt:'⌥',Shift:'⇧',ArrowUp:'↑',ArrowDown:'↓',Backspace:'⌫',Control:'Ctrl'}
  function group(title:string) {
    const heading = document.createElement('h3')
    heading.textContent = title
    commands.append(heading)
  }
  function bind(keys:string,label:string,action:string|(()=>void),global=false,aliases='') {
    const target = typeof action === 'string' ? $<HTMLButtonElement>(action) : null
    const run = typeof action === 'function' ? action : () => target!.click()
    const shortcuts = keys.split(' ')
    for (const key of shortcuts) bindings.set(key,{run,global})
    const aria = shortcuts.map(key => key.replace('Mod',mac ? 'Meta' : 'Control'))
    const hint = aria.map(key => key.split('+').map(part =>
      mac ? symbols[part] ?? part : part === 'Control' ? 'Ctrl' : part
    ).join(mac ? '' : '+')).join(' / ')
    const controls = aliases ? Array.from(document.querySelectorAll<HTMLElement>(aliases)) : []
    if (target) controls.push(target)
    for (const control of controls) {
      control.dataset.keys = hint
      control.setAttribute('aria-keyshortcuts',aria.join(' '))
      const name = control.dataset.hint || control.title || label
      if (!control.textContent?.trim() && !control.hasAttribute('aria-label')) control.setAttribute('aria-label',name)
      setHint(control,name)
    }
    const row = document.createElement('button')
    const badge = document.createElement('kbd')
    badge.textContent = hint
    row.append(label,badge)
    row.onclick = () => {
      dialog.close()
      if (target?.id !== 'helpKeys') run()
    }
    commands.append(row)
    rows.push({row,enabled:() => (global || !home()) && !target?.disabled})
  }
  function switchTab(delta:number,move=false) {
    if (tabs.length < 2 || saving) return
    const index = tabs.indexOf(current)
    const next = index + delta
    if (move) {
      if (!tabs[next]) return
      tabs.splice(index,1)
      tabs.splice(next,0,current)
      tabList.insertBefore(current.row,tabs[next+1]?.row ?? null)
      current.row.scrollIntoView({block:'nearest',inline:'nearest'})
    } else {
      activate(tabs[(next+tabs.length)%tabs.length])
    }
    editor.focus()
  }
  group('編集')
  bind('Mod+F','検索と置換','#find')
  bind('Mod+Z','元に戻す','#undo')
  bind(mac ? 'Mod+Shift+Z' : 'Mod+Y Mod+Shift+Z','やり直す','#redo')
  group('タブ')
  bind('Mod+Alt+Shift+T','閉じたタブを復元','#reopen',true,'#startReopen')
  bind('Mod+Alt+T Mod+Alt+N','タブを追加','#new',true,'#startNew')
  bind('Mod+Alt+ArrowUp','前のタブ',() => switchTab(-1))
  bind('Mod+Alt+ArrowDown','次のタブ',() => switchTab(1))
  bind('Mod+Alt+Shift+ArrowUp','タブを左へ移動',() => switchTab(-1,true))
  bind('Mod+Alt+Shift+ArrowDown','タブを右へ移動',() => switchTab(1,true))
  bind('Mod+Alt+Backspace','現在のタブを閉じる',() => {
    closeTab(current)
    if (tabs.length) editor.focus()
  },false,'#tabs')
  group('表示')
  bind('Mod+Alt+1','左パネル（ファイル・目次）','#toggle')
  bind('Mod+Alt+2','右パネル（スタイル）','#styleToggle')
  bind('Mod+Enter','プレビュー','#preview')
  bind('Mod+Alt+Shift+D Control+Shift+L','ライト・ダーク切替','#theme',true)
  bind('Mod+Alt+Shift+M','起動画面と編集画面の切替',() => {
    if (!home()) showHome()
    else if (tabs.length) activate(current)
  },true,'.brand,#resume')
  bind('Mod+K','ショートカット','#helpKeys',true)
  group('ファイル')
  bind('Mod+O','ファイルを開く','.open',true,'#startFile,#dropZone')
  bind('Mod+Alt+O','フォルダを開く','#folderOpen',true,'#startFolder')
  bind('Mod+Alt+Shift+N','サンプルを開く','#startSample',true)
  bind('Mod+S','保存','#save')
  bind('Mod+Shift+S','名前を付けて保存','#saveAs')
  bind('Mod+Alt+S','ブラウザに保存','#saveBrowser')
  bind('Mod+Alt+Shift+S','保存メニュー','#more')
  bind('Mod+Alt+Shift+W','Word で保存','#word')
  bind('Mod+Alt+Shift+P','PDF で保存','#pdf')
  group('書式')
  bind('Mod+B','太字','[data-format=bold]')
  bind('Mod+I','斜体','[data-format=italic]')
  bind('Mod+Shift+X','取り消し線','[data-format=strike]')
  bind('Mod+Alt+Shift+E','インラインコード','[data-format=inline]')
  bind('Mod+Shift+8','箇条書き','[data-format=bullet]')
  bind('Mod+Shift+7','番号付きリスト','[data-format=ordered]')
  bind('Mod+Alt+Q','引用','[data-format=quote]')
  bind('Mod+Alt+Shift+C','コードブロック','[data-format=fence]')
  styleButtons.forEach((button,index) => bind('Mod+Alt+Shift+'+index,button.textContent!,'[data-level="'+index+'"]'))

  $('#helpKeys').onclick = () => {
    for (const {row,enabled} of rows) row.disabled = !enabled()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  $('#dismissKeys').onclick = () => dialog.close()
  setupShortcutHints()
  document.addEventListener('contextmenu',event => event.preventDefault())
  window.addEventListener('keydown',event => {
    if (event.isComposing || event.keyCode === 229 || event.defaultPrevented || event.getModifierState('AltGraph')) return
    if (document.querySelector('dialog[open]')) return
    if (event.key === 'Escape' && !$('#search').hidden) {
      event.preventDefault()
      event.stopPropagation()
      $('#endSearch').click()
      return
    }
    if (event.target instanceof HTMLInputElement && event.target.closest('#search') &&
        ['z','y','b','i'].includes(event.key.toLowerCase())) return
    if (event.key === 'Escape') {
      if (narrow.matches) showStyles(false)
      if (compact.matches) sidebar(false)
      return
    }
    if (event.metaKey === event.ctrlKey) return
    // Option on macOS changes event.key even for letter and number shortcuts.
    const key = /^(Key[A-Z]|Digit\d)$/.test(event.code) ? event.code.slice(-1)
      : event.key.length === 1 ? event.key.toUpperCase() : event.key
    const chord = (event.altKey ? 'Alt+' : '') + (event.shiftKey ? 'Shift+' : '') + key
    const legacy = event.ctrlKey && chord === 'Shift+L'
    if (mac && event.ctrlKey && !legacy && !['S','Shift+S','O','Enter'].includes(chord)) return
    const command = bindings.get((legacy ? 'Control+' : 'Mod+')+chord)
    if (!command || (!command.global && home())) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) command.run()
  },true)
  // Let the editor handle its own bindings before cancelling browser defaults.
  const browserKeys = new Set([
    'R','Shift+R','P','Shift+P','D','Shift+D','F','G','Shift+G',
    'H','J','Shift+J','L','K','U','O','S','Shift+S','Shift+B','Shift+O'
  ])
  window.addEventListener('keydown',event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.getModifierState('AltGraph')) return
    const backOrForward = mac
      ? event.metaKey && ['BracketLeft','BracketRight'].includes(event.code)
      : event.altKey && ['ArrowLeft','ArrowRight'].includes(event.key)
    if (backOrForward || ['BrowserBack','BrowserForward','F5','F3'].includes(event.key)) {
      event.preventDefault()
      return
    }
    if (event.altKey || !(mac ? event.metaKey : event.ctrlKey)) return
    const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(-1) : event.key.toUpperCase()
    if (key === 'P' && !event.shiftKey && !home() && !document.querySelector('dialog[open]')) return
    if (browserKeys.has((event.shiftKey ? 'Shift+' : '') + key)) event.preventDefault()
  })
}
function setupShortcutHints() {
  const tip = $('#shortcutHint')
  const label = $('#shortcutHint span')
  const keys = $('#shortcutHint kbd')
  let anchor:HTMLElement|null = null
  let timer = 0
  function hide() {
    clearTimeout(timer)
    anchor = null
    if (tip.matches(':popover-open')) tip.hidePopover()
  }
  function show(button:HTMLElement) {
    const close = button.matches('.current .closeTab')
    const source = close ? tabList : button
    if (!source.dataset.keys || !button.getClientRects().length) return
    label.textContent = close ? '現在のタブを閉じる' : button.dataset.hint!
    keys.textContent = source.dataset.keys
    const box = button.getBoundingClientRect()
    tip.showPopover()
    const x = box.left + (box.width-tip.offsetWidth)/2
    const below = box.bottom+7
    tip.style.left = Math.max(6,Math.min(x,innerWidth-tip.offsetWidth-6))+'px'
    tip.style.top = (below+tip.offsetHeight+6 <= innerHeight ? below : Math.max(6,box.top-tip.offsetHeight-7))+'px'
  }
  document.addEventListener('pointerover',event => {
    if (event.pointerType === 'touch' || !(event.target instanceof Element)) return
    const next = event.target.closest<HTMLElement>('button[data-keys],.current .closeTab')
    if (next === anchor) return
    hide()
    if (next) {
      anchor = next
      timer = window.setTimeout(() => show(next),250)
    }
  })
  document.addEventListener('pointerout',event => {
    if (anchor && !(event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget))) hide()
  })
  for (const event of ['pointerdown','keydown','scroll','resize','blur']) window.addEventListener(event,hide,true)
}
setupShortcuts()
