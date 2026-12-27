import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import {lineBreak,indentLines} from '../src/typing.mjs'

function create(doc,anchor=doc.length,head=anchor) {
  return EditorState.create({doc,selection:{anchor,head}})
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
  const next = state.update(indentLines(state,false)).state
  assert.equal(next.doc.toString(),'\tあ\n\tい\nう')
  assert.equal(next.selection.main.anchor,6)
  const previous = next.update(indentLines(next,true)).state
  assert.equal(previous.doc.toString(),state.doc.toString())
  assert.ok(previous.selection.eq(state.selection))
})
test('現在行だけ字下げし、全角スペースは残す',() => {
  const state = create('あ\n　い')
  const next = state.update(indentLines(state,false)).state
  assert.equal(next.doc.toString(),'あ\n\t　い')
  assert.equal(next.selection.main.head,next.doc.length)
  assert.equal(state.update(indentLines(state,true)).state.doc.toString(),'あ\n　い')
})

test('本文のタブはどちらの改行でも継承し、既存の行末スペースを利用する',() => {
  const p = {stylable:true}
  assert.equal(enter(create('\t本文'),p),'\t本文\n\n\t')
  for (const tail of ['',' ','  ']) {
    assert.equal(enter(create('\t本文'+tail),p,true),'\t本文  \n\t')
  }
})
