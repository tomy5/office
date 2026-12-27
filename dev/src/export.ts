import type {MarkdownIt} from 'markdown-it'
// Only export adds navigation. Give repeated headings distinct destinations.
export function exportHtml(md:MarkdownIt,source:string) {
  const env = {}
  const tokens = md.parse(source,env)
  const title = tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1'
  const start = title ? 3 : 0
  const entries:string[] = []
  for (let i = start; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.type !== 'heading_open' || token.level !== 0) continue
    const text = tokens[i+1].children!.map(t => t.content).join('').trim()
    if (!text) continue
    const id = 'LeetSection'+(entries.length+1)
    token.attrSet('id',id)
    const depth = Math.max(0,Number(token.tag[1])-2)
    entries.push('<p style="margin-left:'+depth*14+'pt"><a href="#'+id+'">'+md.utils.escapeHtml(text)+'</a></p>')
  }
  const render = (part:typeof tokens) => md.renderer.render(part,md.options,env)
  if (!entries.length) return render(tokens)
  const toc = '<nav><p class="toc-title">目次</p>'+entries.join('')+'</nav>'
  return render(tokens.slice(0,start))+toc+render(tokens.slice(start))
}
