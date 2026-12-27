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
  h2 {font-size:17pt;line-height:1;border-bottom:0.625pt solid #d5d5d5;padding-bottom:0;margin:9pt 0 7pt}
  h3 {font-size:14pt}
  code {font-family:Consolas;font-size:10pt;background-color:#f3f3f3}
  th,td {border:1px solid #d5d5d5;padding:5pt}
  th {background-color:#efefef;font-weight:bold}
  table.quote,table.code-block {width:100%}
  tr.short-code {break-inside:avoid}
  td.code-body {border:none;background-color:#f5f5f5;padding:9pt 12pt}
  pre {
    font-family:"JetBrains Mono";font-size:9.5pt;line-height:1.38;
    color:#303030;white-space:pre-wrap;margin:0
  }
  td.quote-body {
    border:none;border-left:3pt solid #757575;
    background-color:#f5f5f5;color:#333333;padding:8pt 12pt
  }
`

export function createWord(html:string,title:string) {
  // A single Word cell keeps the left border continuous across paragraphs.
  // markdown-it escapes raw HTML, so these tags only come from Markdown quotes.
  const content = html.replaceAll('<blockquote>','<table class="quote"><tr><td class="quote-body">')
    .replaceAll('</blockquote>','</td></tr></table>')
    .replace(/<pre><code\b[^>]*>([\s\S]*?)<\/code><\/pre>/g,(_,code) => {
      // Keep the escaped text, without the browser's highlighting spans.
      const text = code.replace(/<\/?span\b[^>]*>/g,'').replace(/\n$/,'').replaceAll('\t','    ')
      // Keep short examples together, but let large blocks span pages.
      const row = text.split('\n').length <= 12 && text.length <= 900 ? '<tr class="short-code">' : '<tr>'
      return '<table class="code-block">'+row+'<td class="code-body"><pre>'+text+'</pre></td></tr></table>'
    })
  const children = htmlToContent(content,{stylesheet})
  const doc = new Document({
    creator:'Leet', title,
    // docx types require Node Buffer, but the browser packer accepts Uint8Array.
    fonts:html.includes('<pre>') && typeof WORD_MONO !== 'undefined'
      ? [{name:'JetBrains Mono',data:Uint8Array.from(atob(WORD_MONO),c => c.charCodeAt(0)) as Buffer}]
      : [],
    styles:{default:{document:{
      run:{font:{ascii:'Calibri',hAnsi:'Calibri',eastAsia:'游ゴシック'},size:22,color:'393B3E'},
      paragraph:{spacing:{line:340,after:120}}
    }}},
    sections:[{children:children.length ? children : [new Paragraph('')]}]
  })
  return Packer.toBlob(doc)
}
