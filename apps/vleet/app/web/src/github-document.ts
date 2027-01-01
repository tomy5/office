const host='https://raw.githubusercontent.com/'
const markdown=/\.(md|mdown|markdown)$/i
export type GitHubDocument={url:string,name:string,anchor:string}

// Rebuild a public raw URL from path segments. Never forward query strings,
// credentials or fragments (including temporary GitHub download tokens).
export function githubDocument(input:string,base?:string):GitHubDocument|undefined {
  try {
    const text=input.trim()
    if (!text || /[\\\x00-\x1f]/.test(text)) return
    const relative=base && !/^[a-z][a-z0-9+.-]*:/i.test(text)
    const url=new URL(relative ? base : text)
    if (url.username || url.password || url.port || url.protocol!=='https:') return
    const parts=url.pathname.slice(1).split('/').map(decodeURIComponent)
    const [owner,repo]=parts.splice(0,2)
    if (!owner || !repo || !/^[a-z0-9-]+$/i.test(owner) || !/^[\w.-]+$/.test(repo) || /^\.+$/.test(repo)) return
    if (url.hostname==='github.com') {
      if (parts.shift()!=='blob') return
    } else if (url.hostname!=='raw.githubusercontent.com') return
    if (parts.some(p=>!p || p==='.' || p==='..' || /[\/\\\x00-\x1f]/.test(p))) return
    const ref=parts.splice(0,parts[0]==='refs' && ['heads','tags'].includes(parts[1]) ? 3 : 1)
    let path=parts,anchor=url.hash
    if (relative) {
      const hash=text.indexOf('#')
      anchor=hash<0?'':text.slice(hash)
      // Public repositories often keep policies in .github/. No local
      // directory is involved, and the repository and ref stay fixed.
      path=parts.slice(0,-1)
      for (const part of text.split(/[?#]/)[0].split('/')) {
        const segment=decodeURIComponent(part)
        if (!segment || /[\/\\\x00-\x1f]/.test(segment)) return
        if (segment==='..') {
          if (!path.pop()) return
        } else if (segment!=='.') path.push(segment)
      }
    }
    const name=path.at(-1)
    if (!ref.length || !name || !markdown.test(name)) return
    return {url:host+[owner,repo,...ref,...path].map(encodeURIComponent).join('/'),name,anchor}
  } catch { return }
}

export async function downloadGitHub(doc:GitHubDocument,signal:AbortSignal) {
  const response=await fetch(doc.url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal})
  if (!response.ok || !response.body) throw Error('download')
  const reader=response.body.getReader()
  const chunks:BlobPart[]=[]
  let size=0
  for (;;) {
    const {value,done}=await reader.read()
    if (done) break
    size+=value.byteLength
    if (size>8*1024*1024) {
      await reader.cancel()
      throw Error('size')
    }
    chunks.push(value)
  }
  return new File(chunks,doc.name)
}
