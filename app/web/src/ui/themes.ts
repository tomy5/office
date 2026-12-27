function setupThemes() {
  const mode = document.querySelector<HTMLButtonElement>('#theme')!
  // 改名前の表示設定を引き継ぐ。
  const preference = 'leet.appearance'
  function read() {
    try { return JSON.parse(localStorage.getItem(preference) ?? 'null')?.dark === true }
    catch { return false }
  }
  function apply(dark:boolean) {
    document.body.classList.toggle('dark',dark)
    mode.querySelector('use')!.setAttribute('href',dark ? '#sun' : '#moon')
    const label = dark ? 'ライトモード' : 'ダークモード'
    setHint(mode,label)
    mode.setAttribute('aria-label',label)
  }
  mode.onclick = () => {
    const dark = !document.body.classList.contains('dark')
    apply(dark)
    try { localStorage.setItem(preference,JSON.stringify({dark})) } catch {}
  }
  window.addEventListener('storage',event => {
    if (event.key === preference || event.key === null) apply(read())
  })
  apply(read())
}

function setupFonts() {
  const choices = new Map([
    ['ゴシック体',{pkg:'zen-kaku-gothic-new',css:'var(--ui)'}],
    ['明朝体',{pkg:'zen-old-mincho',css:'"Zen Old Mincho Latin","Zen Old Mincho","Noto Sans JP",serif'}]
  ])
  const dialog = $<HTMLDialogElement>('#settings')
  const apply = $<HTMLButtonElement>('#applySettings')
  function bind(id:string, property:string, initial:'明朝体'|'ゴシック体') {
    const select = $<HTMLSelectElement>('#'+id)
    for (const name of choices.keys()) select.add(new Option(name,name))
    select.value = initial
    const key = 'vleet.'+id
    try {
      const stored = localStorage.getItem(key)
      // 旧設定の書体名も明朝体とゴシック体の区分で引き継ぐ。
      if (stored) select.value = stored.endsWith('明朝') || stored === '明朝体' ? '明朝体' : 'ゴシック体'
    } catch {}
    let saved = select.value
    function render() {
      $('#reader').style.setProperty(property,choices.get(saved)!.css)
    }
    render()
    return {
      pkg:() => choices.get(saved)!.pkg,
      changed:() => saved !== select.value,
      reset() { select.value = saved },
      commit() {
        saved = select.value
        render()
        try { localStorage.setItem(key,saved) } catch {}
      }
    }
  }
  const heading = bind('headingFont','--heading-font','明朝体')
  const body = bind('bodyFont','--body','ゴシック体')
  $('#openSettings').onclick = () => {
    heading.reset()
    body.reset()
    apply.disabled = true
    dialog.showModal()
  }
  dialog.onchange = () => { apply.disabled = !heading.changed() && !body.changed() }
  $('#cancelSettings').onclick = () => dialog.close()
  apply.onclick = () => {
    heading.commit()
    body.commit()
    dialog.close()
    editor.measure()
  }
  document.fonts.addEventListener('loadingdone',() => editor.measure())

  window.VleetFontData = {}
  const loading = new Map<string,Promise<ExportFamily>>()
  function load(pkg:string) {
    const cached = loading.get(pkg)
    if (cached) return cached
    const pending = loadScript('font-'+pkg).then(() => {
      const data = window.VleetFontData[pkg]
      if (!data) throw new Error('Missing font: '+pkg)
      return data
    }).catch(error => {
      loading.delete(pkg)
      throw error
    })
    loading.set(pkg,pending)
    return pending
  }
  return async ():Promise<ExportFonts> => {
    const [h,b] = await Promise.all([load(heading.pkg()),load(body.pkg())])
    return {heading:h,body:b}
  }
}
