// Bundle as text so the samples also work offline when opening index.html directly.
import intro from './Markdown入門.md'
import minutes from './議事録.md'
import notes from './開発メモ.md'

const entries = [intro,minutes,notes].map((text,index) => {
  const name = ['Markdown入門.md','議事録.md','開発メモ.md'][index]
  return {kind:'file' as const,name,text,getFile:() => new File([text],name,{type:'text/markdown'})}
})
export const folder = {name:'サンプル',kind:'directory' as const,values:() => entries.values()}
export const first = entries[0]
