import pdf from 'pdfmake/build/pdfmake.js'

pdf.addVirtualFileSystem(PDF_FONTS)
pdf.setUrlAccessPolicy(() => false)
function family(name) {
  const normal = name+'400.ttf', bold = name+'700.ttf'
  return {normal,bold,italics:normal,bolditalics:bold}
}
pdf.addFonts({Japanese:family('japanese'),Latin:family('latin'),Mono:{normal:'mono.ttf'}})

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
function textRuns(value,style={},latin='Latin') {
  return value.split(/([\u0000-\u00ff\u2000-\u206f]+)/).filter(Boolean)
    .map(text => ({text,font:/^[\u0000-\u00ff\u2000-\u206f]/.test(text) ? latin : 'Japanese',...style}))
}

function runs(node,style={}) {
  if (node.nodeType === 3) {
    const value = node.previousSibling?.nodeName === 'BR' ? node.data.replace(/^\n/,'') : node.data
    return textRuns(value,style)
  }
  switch (node.tagName) {
    case 'BR': return [{text:'\n'}]
    case 'STRONG': style = {...style,bold:true}; break
    case 'EM': style = {...style,color:'#454545',italics:true}; break
    case 'S': style = {...style,decoration:'lineThrough'}; break
    case 'CODE': style = {...style,background:'#f3f3f3',fontSize:10}; break
    case 'A': {
      const href = node.getAttribute('href')
      style = {...style,color:'#393b3e',decoration:'underline'}
      if (/^(https?:\/\/|mailto:)/i.test(href)) style.link = href
      break
    }
  }
  return Array.from(node.childNodes).flatMap(child => runs(child,style))
}

const underline = {
  vLineWidth:() => 0, hLineWidth:i => i === 1 ? 0.65 : 0,
  hLineColor:() => line,
  paddingLeft:() => 0, paddingRight:() => 0, paddingTop:() => 0, paddingBottom:() => 0
}

function contents(nav) {
  const rows = [[
    {text:'目次',font:'Japanese',fontSize:14,bold:true,color:heading},
    {text:'ページ',font:'Japanese',fontSize:9,color:'#606060',alignment:'right',margin:[0,7,0,0]}
  ]]
  for (const target of nav.parentElement.querySelectorAll(':scope > [id]')) {
    const id = target.id
    const depth = Math.max(0,Number(target.tagName[1])-2)
    const style = {bold:depth === 0,fontSize:depth ? 10 : 11,color:depth ? '#585b60' : heading}
    rows.push([
      {...style,text:textRuns(target.textContent),linkToDestination:id,margin:[depth*16,0,8,0],wordBreak:'break-all'},
      {...style,pageReference:id,alignment:'right'}
    ])
  }
  return {
    table:{widths:['*',42],headerRows:1,keepWithHeaderRows:1,dontBreakRows:true,body:rows},
    layout:{
      ...underline,
      hLineWidth:i => i === 1 ? 0.8 : i > 1 && (i === rows.length || rows[i][0].bold) ? 0.45 : 0,
      hLineColor:i => i === 1 ? '#b8babc' : '#e1e2e3',
      paddingTop:i => rows[i][0].bold ? 4 : 0,
      paddingBottom:() => 4
    },
    margin:[0,2,0,16]
  }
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
      case 'NAV': result.push(contents(el)); break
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
      case 'PRE': {
        const code = el.textContent.replace(/\n$/,'').replaceAll('\t','    ')
        const cell = {
          text:textRuns(code,{},'Mono'),fontSize:9.5,lineHeight:1.15,bold:false,italics:false,
          wordBreak:'break-all',preserveLeadingSpaces:true,fillColor:'#f5f5f5',color:'#303030'
        }
        result.push({
          table:{widths:['*'],body:[[cell]]},
          layout:{hLineWidth:() => 0,vLineWidth:() => 0,
            paddingLeft:() => 12,paddingRight:() => 12,paddingTop:() => 9,paddingBottom:() => 9},
          margin:[0,2,0,12]
        })
        break
      }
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
        const label = {text:runs(el),bold:true,color:heading,fontSize:[0,22,17,14,13,12,11][level]}
        if (level === 2) label.lineHeight = 1
        if (el.id) label.id = el.id
        const block = level === 2
          ? {table:{widths:['*'],body:[[label]],dontBreakRows:true},layout:underline}
          : label
        result.push({...block,margin:[0,result.length ? 9 : 0,0,7],headlineLevel:level})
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
    pageBreakBefore:(node,following) => {
      if (!node.headlineLevel) return false
      // An underlined heading includes its own text cell in the following nodes.
      return following.getFollowingNodesOnPage().length <= (node.table ? 1 : 0) &&
        following.getNodesOnNextPage().length > 0
    }
  }).getBlob()
}
