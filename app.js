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
      preview()
      heading.scrollIntoView()
      highlight(index)
      if (compact.matches) sidebar(false)
    }
    nav.append(button)
  })
  if (!headings.length) nav.textContent = '見出しがありません'
  reader.scrollTop = 0
  highlight(0)
}

function stats() {
  const text = editor.value
  $('#stats').textContent = Array.from(text).length + ' 文字　 · 　 ' + text.split('\n').length + ' 行'
  $('#filename span').textContent = filename + (original !== text ? ' *' : '')
  document.title = $('#filename span').textContent + ' — MarkZ'
}
let filename = 'Welcome.md'
let rendered
function preview() {
  editor.hidden = true
  reader.hidden = false
  $('#preview').setAttribute('aria-pressed', true)
  $('#source').setAttribute('aria-pressed', false)
  if (rendered !== editor.value) {
    render()
    rendered = editor.value
  }
}
$('#preview').onclick = preview
$('#source').onclick = () => {
  reader.hidden = true
  editor.hidden = false
  $('#preview').setAttribute('aria-pressed', false)
  $('#source').setAttribute('aria-pressed', true)
  if (compact.matches) sidebar(false)
  editor.focus()
  if (sample && original === editor.value) editor.select()
}
editor.oninput = () => {
  stats()
  nav.textContent = 'プレビューで目次を更新します'
  rendered = undefined
}
$('#theme').onclick = () => {
  const dark = document.body.classList.toggle('dark')
  $('#theme use').setAttribute('href', dark ? '#sun' : '#moon')
  $('#theme').title = dark ? 'ライトモード' : 'ダークモード'
}

async function loadFile(file) {
  if (!file) return
  let text
  try {
    text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer())
    if (text.includes('\0')) throw Error()
  } catch {
    alert('読み込めませんでした。UTF-8 のテキストファイルを選択してください。')
    return
  }
  if (editor.value !== original && !confirm('ソースの編集内容を破棄してファイルを開きますか？')) return
  filename = file.name
  sample = false
  editor.value = text
  original = editor.value
  rendered = undefined
  stats()
  preview()
  if (compact.matches) sidebar(false)
}
const picker = $('input')
$('.open').onclick = $('.drop').onclick = () => picker.click()
picker.onchange = () => {
  loadFile(picker.files[0])
  picker.value = ''
}
window.ondragover = event => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  document.body.classList.add('drag')
}
window.ondragleave = event => {
  if (!event.relatedTarget) document.body.classList.remove('drag')
}
window.ondrop = event => {
  document.body.classList.remove('drag')
  if (!event.dataTransfer.files.length) return
  event.preventDefault()
  loadFile(event.dataTransfer.files[0])
}
window.onkeydown = event => {
  if (event.key === 'Escape' && compact.matches) sidebar(false)
  if (!event.metaKey && !event.ctrlKey) return
  if (event.key.toLowerCase() === 'o') {
    event.preventDefault()
    picker.click()
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    if (editor.hidden) $('#source').click()
    else preview()
  }
}
window.onbeforeunload = event => {
  if (editor.value !== original) {
    event.preventDefault()
    event.returnValue = true
  }
}
stats()
preview()
