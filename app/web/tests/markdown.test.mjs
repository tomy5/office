import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import MarkdownIt from 'markdown-it'
import {characters,parse,updateCharacters,updateMarkdown} from '../src/markdown.ts'

const md = new MarkdownIt({html:false,breaks:true})
function compare(text,changes) {
  const state = EditorState.create({doc:text})
  const tr = state.update({changes})
  const result = updateMarkdown(md,parse(md,state.doc),tr)
  const full = parse(md,tr.newDoc)
  assert.deepEqual(result.blocks,full.blocks)
  assert.deepEqual(result.outline,full.outline)
  assert.equal(updateCharacters(characters(state.doc),tr),Array.from(tr.newDoc.toString()).length)
  return result
}

test('段落、改行、見出し、リスト、参照リンクの変更が全文解析と一致する',()=>{
  const prefix = '# 見出し\n\n- 前\n\n'
  const suffix = '\n\n- 後\n\n## 次\n\n~~~js\nconst x=1\n~~~\n\n[参照][ref]\n'
  for (const value of ['本文','## 見出し','**強調**','一行目\n二行目','']) {
    for (const insert of ['','追記','😀','\n\n分割','\n## 新章','> 引用','    字下げ','~~~','[ref]: https://example.com','- 項目','|a|\n|---|']) {
      compare(prefix+value+suffix,{from:prefix.length,to:prefix.length+value.length,insert})
    }
  }
  compare('本文\n\n## 章\n\n続き',[{from:1,insert:'!'}, {from:9,insert:'変更'}])
  const fence = '~~~js\n未完了\n\n'
  compare(fence,{from:fence.length,insert:'## コード内'})
  compare('a😀b',{from:2,insert:'x'})
  compare('a😀b',{from:1,to:3,insert:'🌸🌸'})
})

test('200万文字の本文編集では変更段落のみ解析し、後続の目次位置を更新する',()=>{
  const doc = '本文です。\n\n## 次の章\n\n'+'文章。'.repeat(666662)
  const state = EditorState.create({doc:doc.padEnd(2000000,'。').slice(0,2000000)})
  const parsed = parse(md,state.doc)
  const tr = state.update({changes:{from:0,insert:'追加😀'},selection:{anchor:4}})
  const short = new MarkdownIt()
  const original = short.parse.bind(short)
  short.parse = (text,env) => {
    assert.ok(text.length < 100)
    return original(text,env)
  }
  const next = updateMarkdown(short,parsed,tr)
  assert.equal(next.plainEdit,true)
  assert.equal(next.outline[0].from,parsed.outline[0].from+4)
  assert.equal(next.blocks.at(-1).to,2000004)
  assert.equal(updateCharacters(characters(state.doc),tr),2000003)
})
