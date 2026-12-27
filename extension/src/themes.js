'use strict'

// The toolbar, tab and in-app logos share the same 1337 mark.
function drawLeetMark(canvas,color) {
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width/64,canvas.height/64)
  ctx.beginPath()
  ctx.roundRect(0,0,64,64,15)
  ctx.clip()
  ctx.fillStyle = color
  ctx.fillRect(0,0,64,64)
  const shade = ctx.createLinearGradient(0,0,64,64)
  shade.addColorStop(0,'rgba(255,255,255,.24)')
  shade.addColorStop(1,'rgba(0,0,0,.24)')
  ctx.fillStyle = shade
  ctx.fillRect(0,0,64,64)
  function shape(points) {
    ctx.beginPath()
    for (const [x,y] of points) ctx.lineTo(x,y)
    ctx.fill()
  }
  ctx.fillStyle = '#fff'
  shape([[8,17],[16,11],[23,11],[23,43],[53,43],[49,53],[13,53],[13,23],[8,26]])
  ctx.fillStyle = 'rgba(255,255,255,.78)'
  shape([[28,12],[56,12],[56,17],[49,37],[41,37],[47,19],[28,19]])
  for (const y of [24,29,34]) for (const x of [27,34]) ctx.fillRect(x,y,5,3)
  return canvas
}

const palettes = [
  ['sage','セージグリーン','#356e55'],
  ['plum','プラム','#874d80'],
  ['terra','テラコッタ','#9e5137'],
  ['ocean','オーシャン','#315b9b'],
  ['teal','ティール','#16747b'],
  ['iris','アイリス','#6651a2'],
  ['rose','ローズ','#a14463'],
  ['amber','アンバー','#946019'],
  ['graphite','グラファイト','#545456']
]

function setupThemes() {
  const mode = document.querySelector('#theme')
  const toggle = document.querySelector('#palette')
  const menu = document.querySelector('#paletteMenu')
  const custom = document.querySelector('#customColor')
  const choices = document.querySelector('#paletteChoices')
  const preference = 'leet.appearance'
  const validColor = value => /^#[0-9a-f]{6}$/i.test(value)
  function read() {
    try { return JSON.parse(localStorage.getItem(preference)) || {} }
    catch { return {} }
  }
  function mark(size,color) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    return drawLeetMark(canvas,color)
  }
  function updateLogo(color) {
    const url = mark(128,color).toDataURL()
    for (const logo of document.querySelectorAll('.brand img,.welcome h1 img')) logo.src = url
    document.querySelector('link[rel="icon"]').href = url
    if (globalThis.chrome?.action?.setIcon) {
      const imageData = {}
      for (const size of [16,32,48]) imageData[size] = mark(size,color).getContext('2d').getImageData(0,0,size,size)
      chrome.action.setIcon({imageData}).catch(() => {})
    }
  }
  function apply({id,dark,customColor}) {
    if (validColor(customColor)) custom.value = customColor
    const selected = id === 'custom' ? ['custom','カスタム',custom.value] :
      palettes.find(item => item[0] === id) || palettes[0]
    const [key,name,color] = selected
    const body = document.body
    body.classList.toggle('dark',!!dark)
    body.dataset.palette = key
    body.style.setProperty('--seed',color)
    mode.querySelector('use').setAttribute('href',dark ? '#sun' : '#moon')
    mode.title = (dark ? 'ライトモード' : 'ダークモード')+' (Ctrl+Shift+L)'
    mode.setAttribute('aria-label',dark ? 'ライトモード' : 'ダークモード')
    toggle.title = 'カラーテーマ（'+name+'） Ctrl+Shift+K'
    for (const button of menu.querySelectorAll('[data-choice]')) {
      button.setAttribute('aria-pressed',button.dataset.choice === key)
    }
    updateLogo(key === 'custom' ? normalizeLogo(color) : color)
  }
  function choose(id,dark=document.body.classList.contains('dark')) {
    const settings = {id,dark,customColor:custom.value}
    apply(settings)
    try { localStorage.setItem(preference,JSON.stringify(settings)) } catch {}
  }
  for (const [id,name,color] of palettes) {
    const button = document.createElement('button')
    button.dataset.choice = id
    button.append(mark(44,color),name)
    button.onclick = () => {
      choose(id)
      menu.hidePopover()
      toggle.focus()
    }
    choices.append(button)
  }
  choices.onkeydown = event => {
    const step = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[event.key]
    if (!step || event.isComposing) return
    event.preventDefault()
    const buttons = Array.from(choices.children)
    buttons[(buttons.indexOf(event.target)+step+buttons.length)%buttons.length].focus()
  }
  custom.oninput = () => choose('custom')
  mode.onclick = () => choose(document.body.dataset.palette,!document.body.classList.contains('dark'))
  window.addEventListener('storage',event => {
    if (event.key === preference || event.key === null) apply(read())
  })
  window.addEventListener('keydown',event => {
    if (event.isComposing || event.repeat || !event.ctrlKey || !event.shiftKey || event.metaKey ||
        event.altKey || document.querySelector('dialog[open]') || event.keyCode === 229) return
    if (!['KeyK','KeyL'].includes(event.code)) return
    event.preventDefault()
    if (event.code === 'KeyL') mode.click()
    else {
      toggle.focus()
      toggle.click()
      if (menu.matches(':popover-open')) (menu.querySelector('[aria-pressed=true]') || custom).focus()
    }
  },true)
  apply(read())
}

// Keep the white logo readable even for very pale custom colors.
function normalizeLogo(color) {
  const rgb = color.slice(1).match(/../g).map(part => parseInt(part,16))
  const scale = Math.min(1,115/(rgb[0]*.3+rgb[1]*.59+rgb[2]*.11))
  return 'rgb('+rgb.map(n => Math.round(n*scale)).join(',')+')'
}
