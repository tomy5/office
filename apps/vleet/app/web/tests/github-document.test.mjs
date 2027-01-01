import test from 'node:test'
import assert from 'node:assert/strict'
import {githubDocument} from '../src/github-document.ts'

test('GitHub の公開 Markdown のみを Raw に変換し、クエリと見出しは送信しない',()=>{
  const base='https://raw.githubusercontent.com/org/repo/main/'
  assert.deepEqual(githubDocument('https://github.com/org/repo/blob/main/章%201.md?token=secret#hello'),
    {url:base+'%E7%AB%A0%201.md',name:'章 1.md',anchor:'#hello'})
  assert.equal(githubDocument('../README.md',base+'docs/start.md').url,base+'README.md')
  assert.equal(githubDocument('x.md',base+'docs/start.md').url,base+'docs/x.md')
  assert.equal(githubDocument('.github/SECURITY.md',base+'README.md').url,base+'.github/SECURITY.md')
  for (const url of ['https://github.com.evil.test/org/repo/blob/main/x.md','http://github.com/org/repo/blob/main/x.md',
    'https://name:secret@github.com/org/repo/blob/main/x.md','https://github.com/org/repo/tree/main/x.md',
    base+'a%2Fb.md',base+'a.png','file:///etc/test.md']) assert.equal(githubDocument(url),undefined)
  for (const path of ['../other.md','%2e%2e/a.md','//host/x.md','/x.md']) assert.equal(githubDocument(path,base+'start.md'),undefined)
})

test('公開ファイルの上限を超えたら読み取りを止める',async t=>{
  const {downloadGitHub}=await import('../src/github-document.ts')
  let cancelled=false
  t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
    start(controller){ controller.enqueue(new Uint8Array(8*1024*1024+1)) },
    cancel(){ cancelled=true }
  })))
  const doc=githubDocument('https://github.com/org/repo/blob/main/book.md')
  await assert.rejects(downloadGitHub(doc,new AbortController().signal),/size/)
  assert.equal(cancelled,true)
})
