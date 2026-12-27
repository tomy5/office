import test from 'node:test'
import assert from 'node:assert/strict'
import {markdown,markdownLanguage} from '@codemirror/lang-markdown'
import {EditorState} from '@codemirror/state'
import {lineBreak,indentLines} from '../src/typing.mjs'

function create(doc,anchor=doc.length,head=anchor) {
  return EditorState.create({doc,selection:{anchor,head},extensions:markdown({base:markdownLanguage})})
}
function enter(state,block,soft=false) {
  return state.update(lineBreak(state,[{from:0,to:state.doc.length,...block}],soft)).state.doc.toString()
}

test('本文を段落と段落内の改行に分ける',() => {
  const state = create('前半後半',2)
  assert.equal(enter(state,{stylable:true}),'前半\n\n後半')
  assert.equal(enter(state,{stylable:true},true),'前半  \n後半')
  assert.equal(enter(create(''),{}),'\n')
})
test('Shift+Enterでは番号と引用内の箇条書きを増やさない',() => {
  assert.equal(enter(create('10. 項目'),{type:'ordered_list_open'},true),'10. 項目  \n    ')
  assert.equal(enter(create('> - 項目'),{type:'blockquote_open'},true),'> - 項目  \n>   ')
})
test('コード内ではタブを残し改行は1つ',() => {
  for (const soft of [false,true]) {
    assert.equal(enter(create('\t例'),{fence:true},soft),'\t例\n\t')
  }
})
test('TabとShift+Tabは逆方向の選択と次行の先頭を維持する',() => {
  const state = create('あ\nい\nう',4,0)
  const next = state.update(indentLines(state,[],false)).state
  assert.equal(next.doc.toString(),'　あ\n　い\nう')
  assert.equal(next.selection.main.anchor,6)
  const previous = next.update(indentLines(next,[],true)).state
  assert.equal(previous.doc.toString(),state.doc.toString())
  assert.ok(previous.selection.eq(state.selection))
})
test('現在行の全角スペースを1つずつ増減する',() => {
  const state = create('あ\n　い')
  const next = state.update(indentLines(state,[],false)).state
  assert.equal(next.doc.toString(),'あ\n　　い')
  assert.equal(next.selection.main.head,next.doc.length)
  assert.equal(state.update(indentLines(state,[],true)).state.doc.toString(),'あ\nい')
})

test('本文の全角スペースはどちらの改行でも継承し、既存の行末スペースを利用する',() => {
  const p = {stylable:true}
  assert.equal(enter(create('　本文'),p),'　本文\n\n　')
  for (const tail of ['',' ','  ']) {
    assert.equal(enter(create('　本文'+tail),p,true),'　本文  \n　')
  }
})

function indent(doc,type,outdent=false,anchor=doc.length,head=anchor) {
  const state = create(doc,anchor,head)
  const blocks = [{type,from:0,to:doc.length,fence:type==='fence'}]
  return state.update(indentLines(state,blocks,outdent)).state.doc.toString()
}
test('最初の項目はそのままで、子項目と継続行をまとめて移す',() => {
  const doc = '- 親\n- 子\n  続き\n  - 孫'
  const nested = '- 親\n  - 子\n    続き\n    - 孫'
  assert.equal(indent(doc,'bullet_list_open',false,1),doc)
  assert.equal(indent(doc,'bullet_list_open',false,6),nested)
  assert.equal(indent(nested,'bullet_list_open',true,8),doc)
})
test('複数行の番号付き項目は親の番号幅を考慮して階層を下げる',() => {
  const doc = '10. 親\n11. 子\n12. 子'
  const nested = '10. 親\n    11. 子\n    12. 子'
  assert.equal(indent(doc,'ordered_list_open',false,6,doc.length),nested)
  assert.equal(indent(nested,'ordered_list_open',true,6,nested.length),doc)
})
test('コード内はカーソル位置にタブ文字を挿入し、複数行はフェンスを残す',() => {
  const doc = '~~~\nabc\ndef\n~~~'
  assert.equal(indent(doc,'fence',false,5),'~~~\na\tbc\ndef\n~~~')
  const next = indent(doc,'fence',false,0,doc.length)
  assert.equal(next,'~~~\n\tabc\n\tdef\n~~~')
  assert.equal(indent(next,'fence',true,0,next.length),doc)
})
test('本文と空行を一括で字下げしても段落を保つ',() => {
  const doc = 'あ\n\nい'
  assert.equal(indent(doc,'paragraph_open',false,0,doc.length),'　あ\n\n　い')
  assert.equal(indent('　本文','paragraph_open',true),'本文')
  assert.equal(indent('本文','paragraph_open',true),'本文')
})
