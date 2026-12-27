import {Document, Packer, Paragraph} from 'docx'
import {htmlToContent} from 'docx/html'

const stylesheet = `
  h1,h2,h3,h4,h5,h6 {color:#27292c;font-weight:bold}
  h1 {font-size:22pt}
  nav p {font-size:10.5pt;margin:0 0 4pt}
  nav .toc-title {font-size:14pt;font-weight:bold;color:#27292c;margin:8pt 0}
  a {color:#41648b}
  nav a {text-decoration:none;color:#393b3e}
  nav {margin-bottom:14pt}
  h2 {font-size:17pt}
  h3 {font-size:14pt}
  code,pre {font-family:Consolas;font-size:10pt;background-color:#f3f3f3}
  th,td {border:1px solid #d5d5d5;padding:5pt}
  th {background-color:#efefef;font-weight:bold}
  table.quote {width:100%}
  td.quote-body {
    border:none;border-left:3pt solid #757575;
    background-color:#f5f5f5;color:#333333;padding:8pt 12pt
  }
`

export function createWord(html,title) {
  // A single Word cell keeps the left border continuous across paragraphs.
  // markdown-it escapes raw HTML, so these tags only come from Markdown quotes.
  const content = html.replaceAll('<blockquote>','<table class="quote"><tr><td class="quote-body">')
    .replaceAll('</blockquote>','</td></tr></table>')
  const children = htmlToContent(content,{stylesheet})
  const doc = new Document({
    creator:'Leet', title,
    styles:{default:{document:{
      run:{font:{ascii:'Calibri',hAnsi:'Calibri',eastAsia:'游ゴシック'},size:22,color:'393B3E'},
      paragraph:{spacing:{line:340,after:120}}
    }}},
    sections:[{children:children.length ? children : [new Paragraph('')]}]
  })
  return Packer.toBlob(doc)
}
