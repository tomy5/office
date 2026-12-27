// Keep literal tabs in the Markdown source. Only relax the indented-code
// rule at the top level, leaving fenced code and list nesting to markdown-it.
export function paragraphTabs(md) {
  md.block.ruler.before('code','paragraph_tabs',(state,line,end,silent) => {
    if (!silent && !state.level && state.src[state.bMarks[line]] === '\t') {
      state.sCount[line] = 0
    }
    return false
  })

  // Markdown trims indentation at paragraph starts and after line breaks.
  // Put it back as a separate token so inline markup still parses normally.
  md.core.ruler.after('inline','restore_tabs',state => {
    if (!state.src.includes('\t')) return
    const lines = state.src.split('\n')
    for (const token of state.tokens) {
      if (token.type !== 'inline' || token.level !== 1 || !token.map) continue
      let line = token.map[0]
      const children = []
      function indent() {
        const prefix = lines[line]?.match(/^\t+/)?.[0]
        if (!prefix) return
        const tab = new state.Token('paragraph_tab','',0)
        tab.content = prefix
        children.push(tab)
      }
      indent()
      for (const child of token.children) {
        children.push(child)
        if (child.type === 'softbreak' || child.type === 'hardbreak') {
          line++
          indent()
        }
      }
      token.children = children
    }
  })
  md.renderer.rules.paragraph_tab = (tokens,index) =>
    '<span class="paragraph-tab">'+'\u00a0'.repeat(4*tokens[index].content.length)+'</span>'
}
