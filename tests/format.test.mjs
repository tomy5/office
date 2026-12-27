import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import {markdown,markdownLanguage} from '@codemirror/lang-markdown'
import {formatTransaction} from '../src/format.mjs'
import {canSetTitle} from '../src/heading-style.mjs'

function create(doc,anchor=0,head=doc.length) {
  return EditorState.create({doc,selection:{anchor,head},extensions:markdown({base:markdownLanguage})})
}
function apply(state,key,blocks=[]) {
  const spec = formatTransaction(state,blocks,key)
  assert.ok(spec)
  return state.update(spec).state
}

for (const [key,mark] of Object.entries({bold:'**',italic:'*',strike:'~~',inline:'`'})) {
  test(key+' は選択方向を維持し、同じボタンで解除できる', () => {
    const doc = '検索結果にメモの件数を表示する。'
    for (const [a,b] of [[5,10],[10,5]]) {
      const formatted = apply(create(doc,a,b),key)
      assert.equal(formatted.doc.toString(),'検索結果に'+mark+'メモの件数'+mark+'を表示する。')
      assert.equal(formatted.selection.main.anchor,a+mark.length)
      assert.equal(formatted.selection.main.head,b+mark.length)
      assert.equal(apply(formatted,key).doc.toString(),doc)
    }
  })
}

test('行頭の記号や空行を残して太字を切り替える', () => {
  const doc = '## 章\n\n- 項目'
  const bold = apply(create(doc),'bold')
  assert.equal(bold.doc.toString(),'## **章**\n\n- **項目**')
  assert.equal(apply(bold,'bold').doc.toString(),doc)
})

test('次の行頭までの選択はその行を含めない', () => {
  const doc = 'あ\nい\nう'
  const bullet = apply(create(doc,0,4),'bullet')
  assert.equal(bullet.doc.toString(),'- あ\n- い\nう')
  assert.equal(apply(bullet,'bullet').doc.toString(),doc)
  const ordered = apply(bullet,'ordered')
  assert.equal(ordered.doc.toString(),'1. あ\n2. い\nう')
  const quote = apply(apply(ordered,'ordered'),'quote')
  assert.equal(quote.doc.toString(),'> あ\n> い\nう')
  assert.equal(apply(quote,'quote').doc.toString(),doc)
})

test('本文中のバッククォートより長いフェンスで囲み、解除しても内容を保つ', () => {
  const doc = '例 ```\n次の行'
  const state = apply(create(doc),'fence')
  assert.equal(state.doc.toString(),'````\n'+doc+'\n````')
  const blocks = [{from:0,to:state.doc.length,fence:true}]
  assert.equal(formatTransaction(state,blocks,'bold'),undefined)
  assert.equal(apply(state,'fence',blocks).doc.toString(),doc)
})

test('文字未選択の平文や表の行には不要な記号を挿入しない', () => {
  assert.equal(formatTransaction(create('',0,0),[],'strike'),undefined)
  assert.equal(formatTransaction(create('|a|'),[{type:'table_open',from:0,to:3}],'bullet'),undefined)
})

test('タイトルは単一行に限り、別の行に見出し1があれば指定できない', () => {
  const line = {lineStart:3}
  const title = {level:1,from:3}
  assert.equal(canSetTitle([line],[{level:2,from:0}]),true)
  assert.equal(canSetTitle([line],[title]),true)
  assert.equal(canSetTitle([{lineStart:0}],[title]),false)
  assert.equal(canSetTitle([line,{lineStart:0}],[]),false)
  assert.equal(canSetTitle([line],[title,{level:1,from:0}]),false)
})
