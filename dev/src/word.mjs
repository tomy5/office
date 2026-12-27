import {Document, Packer, Paragraph} from 'docx'
import {htmlToContent} from 'docx/html'

const stylesheet = `
  h1,h2,h3,h4,h5,h6 {color:#25466e;font-weight:bold}
  h1 {font-size:22pt}
  h2 {font-size:17pt}
  h3 {font-size:14pt}
  blockquote {margin-left:18pt;color:#365a56}
  code,pre {font-family:Consolas;font-size:10pt;background-color:#f0f3f8}
  th,td {border:1px solid #c8d2e1;padding:5pt}
  th {background-color:#eaf0f9;font-weight:bold}
`

export function createWord(html,title) {
  const children = htmlToContent(html,{stylesheet})
  const doc = new Document({
    creator:'Leet', title,
    styles:{default:{document:{
      run:{font:{ascii:'Calibri',hAnsi:'Calibri',eastAsia:'游ゴシック'},size:22,color:'243550'},
      paragraph:{spacing:{line:340,after:120}}
    }}},
    sections:[{children:children.length ? children : [new Paragraph('')]}]
  })
  return Packer.toBlob(doc)
}
