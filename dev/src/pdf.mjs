import pdf from 'pdfmake/build/pdfmake.js'

pdf.addVirtualFileSystem(PDF_FONTS)
pdf.setUrlAccessPolicy(() => false)
function family(name) {
  const normal = name+'400.ttf', bold = name+'700.ttf'
  return {normal,bold,italics:normal,bolditalics:bold}
}
pdf.addFonts({Japanese:family('japanese'),Latin:family('latin')})

const heading = '#27292c'
const line = '#d5d5d5'
// A single cell keeps the quote bar aligned with wrapped and paginated text.
const quoteLayout = {
  hLineWidth:() => 0, vLineWidth:index => index === 0 ? 3 : 0,
  vLineColor:() => '#757575',
  paddingTop:() => 8, paddingBottom:() => 8, paddingLeft:() => 14, paddingRight:() => 14
}
const tableLayout = {
  hLineWidth:() => 0.6, vLineWidth:() => 0.6,
  hLineColor:() => line, vLineColor:() => line,
  paddingTop:() => 4, paddingBottom:() => 4, paddingLeft:() => 6, paddingRight:() => 6
}

// Fontsource separates the Latin and Japanese glyphs into different files.
function runs(node,style={}) {
  if (node.nodeType === 3) {
    const value = node.previousSibling?.nodeName === 'BR' ? node.data.replace(/^\n/,'') : node.data
    return value.split(/([\u0000-\u00ff\u2000-\u206f]+)/).filter(Boolean)
      .map(text => ({text,font:/^[\u0000-\u00ff\u2000-\u206f]/.test(text) ? 'Latin' : 'Japanese',...style}))
  }
  switch (node.tagName) {
    case 'BR': return [{text:'\n'}]
    case 'STRONG': style = {...style,bold:true}; break
    case 'EM': style = {...style,color:'#454545',italics:true}; break
    case 'S': style = {...style,decoration:'lineThrough'}; break
    case 'CODE': style = {...style,background:'#f3f3f3',fontSize:10}; break
    case 'A': {
      const href = node.getAttribute('href')
      style = {...style,color:'#41648b',decoration:'underline'}
      if (/^(https?:\/\/|mailto:)/i.test(href)) style.link = href
      break
    }
  }
  return Array.from(node.childNodes).flatMap(child => runs(child,style))
}

function blocks(root) {
  const result = []
  let inline = []
  function flush() {
    if (inline.length) result.push({text:inline})
    inline = []
  }
  for (const el of root.childNodes) {
    if (el.nodeType === 3 && !el.data.trim() && el.data.includes('\n')) continue
    if (!/^(NAV|P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE|HR)$/.test(el.tagName)) {
      inline.push(...runs(el))
      continue
    }
    flush()
    const margin = [0,0,0,9]
    switch (el.tagName) {
      case 'NAV':
        result.push({toc:{
          title:{text:'目次',font:'Japanese',fontSize:14,bold:true,color:heading,margin:[0,5,0,6]},
          textStyle:{fontSize:10,color:'#393b3e'},numberStyle:{font:'Latin',fontSize:10,color:'#606060'}
        },margin:[0,0,0,16]})
        break
      case 'P': result.push({text:runs(el),preserveLeadingSpaces:true,margin}); break
      case 'UL': case 'OL': {
        const items = Array.from(el.children, li => ({stack:blocks(li),margin:[0,0,0,3]}))
        result.push(el.tagName === 'UL' ? {ul:items,margin} : {ol:items,start:el.start,margin})
        break
      }
      case 'BLOCKQUOTE': {
        const stack = blocks(el)
        const last = stack.at(-1)
        if (last?.margin) last.margin = [...last.margin.slice(0,3),0]
        const cell = {stack,color:'#333333',fillColor:'#f5f5f5'}
        result.push({table:{widths:['*'],body:[[cell]]},layout:quoteLayout,margin})
        break
      }
      case 'PRE':
        result.push({text:runs(el),wordBreak:'break-all',preserveLeadingSpaces:true,margin:[8,4,8,10]})
        break
      case 'TABLE': {
        const body = Array.from(el.rows,row => Array.from(row.cells,cell => ({
          text:runs(cell),wordBreak:'break-all',bold:cell.tagName === 'TH',fillColor:cell.tagName === 'TH' ? '#efefef' : null,
          alignment:cell.style.textAlign || 'left'
        })))
        if (body.length) result.push({table:{headerRows:el.tHead ? 1 : 0,
          widths:body[0].map(() => '*'),body},layout:tableLayout,margin})
        break
      }
      case 'HR':
        result.push({table:{widths:['*'],body:[['']]},layout:{...tableLayout,
          vLineWidth:()=>0,hLineWidth:i=>i===0 ? 1 : 0},margin})
        break
      default: {
        const level = Number(el.tagName[1])
        const entry = el.id ? {id:el.id,tocItem:true,tocMargin:[Math.max(0,level-2)*14,0,0,1]} : {}
        result.push({...entry,text:runs(el),bold:true,color:heading,fontSize:[0,22,17,14,13,12,11][level],
          margin:[0,result.length ? 9 : 0,0,7],headlineLevel:level})
      }
    }
  }
  flush()
  return result
}

export function createPDF(html,title) {
  const root = document.createElement('article')
  root.innerHTML = html
  return pdf.createPdf({
    info:{title,author:'Leet'}, pageSize:'A4',pageMargins:[50,48,50,52],
    defaultStyle:{font:'Latin',fontSize:11,lineHeight:1.35,color:'#393b3e'},
    content:blocks(root),
    footer:(page,total) => total > 1 ? {text:page+' / '+total,alignment:'center',font:'Latin',
      fontSize:9,color:'#606060',margin:[0,14,0,0]} : null,
    pageBreakBefore:(node,following) => !!node.headlineLevel && !following.getFollowingNodesOnPage().length && following.getNodesOnNextPage().length > 0
  }).getBlob()
}
