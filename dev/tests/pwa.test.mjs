import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source = path => readFileSync(new URL('../pwa/'+path,import.meta.url),'utf8')
const scope = 'https://example.test/vleet/'
const manifest = JSON.parse(source('manifest.webmanifest'))

test('PWAは公開先を基準に単独起動し、Markdownを開く',() => {
  for (const url of [manifest.id,manifest.scope,manifest.start_url,manifest.file_handlers[0].action]) {
    assert.equal(new URL(url,scope).href,scope)
  }
  assert.equal(manifest.display,'standalone')
  assert.ok(manifest.file_handlers[0].accept['text/markdown'].includes('.md'))
  for (const size of ['192x192','512x512']) assert.ok(manifest.icons.some(icon => icon.sizes === size))
})

test('オフライン用の保存と更新をVleetの配布ファイルに限定する',async () => {
  const listeners = {}
  const deleted = []
  const cached = new Set()
  const prefix = 'vleet:'+scope+':'
  const files = ['index.html','src/app.js','vendor/pdf.min.js','vendor/word.min.js']
  let claimed = false
  const caches = {
    open:async name => {
      assert.equal(name,prefix+'new')
      return {addAll:async requests => requests.forEach(req => cached.add(req.url))}
    },
    keys:async () => [prefix+'new',prefix+'old','vleet:https://example.test/other/:old','bluut'],
    delete:async name => deleted.push(name),
    match:async (key,opt) => opt.cacheName === prefix+'new' && cached.has(key) ? key : undefined
  }
  const self = {
    registration:{scope},clients:{claim:async () => {claimed = true}},
    addEventListener:(type,fn) => {listeners[type] = fn}
  }
  runInNewContext(source('sw.js'),{self,caches,URL,Request,__FILES__:files,__VERSION__:'new'})
  function send(type,request) {
    let result
    const accept = promise => { result = promise }
    listeners[type]({request,waitUntil:accept,respondWith:accept})
    return result
  }
  await send('install')
  assert.deepEqual([...cached],files.map(file => scope+file))
  await send('activate')
  assert.ok(claimed)
  assert.deepEqual(deleted,[prefix+'old'])
  assert.equal(await send('fetch',new Request(scope+'?from=app')),scope+'index.html')
  for (const file of files) assert.equal(await send('fetch',new Request(scope+file)),scope+file)
  for (const url of [scope+'note.md','https://example.test/other/index.html','https://other.test/vleet/index.html']) {
    assert.equal(send('fetch',new Request(url)),undefined)
  }
  assert.equal(send('fetch',new Request(scope,{method:'POST'})),undefined)
})
