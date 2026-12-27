import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import {styleLines,styleTransaction} from '../src/heading-style.mjs'

function apply(doc, selection, level, blocks = [{from:0,to:doc.length,stylable:true}]) {
  const state = EditorState.create({doc,selection})
  return state.update(styleTransaction(state,styleLines(state,blocks),level)).state
}
test('平文を見出しにしてカーソルを本文の同じ位置に保つ', () => {
  const next = apply('タイトル',{anchor:2},1)
  assert.equal(next.doc.toString(),'# タイトル')
  assert.equal(next.selection.main.head,4)
})
test('見出しの変更と解除で文字列を保つ', () => {
  assert.equal(apply('# タイトル',{anchor:4},2).doc.toString(),'## タイトル')
  assert.equal(apply('## **強調**',{anchor:4},0).doc.toString(),'**強調**')
  assert.equal(apply('#タグ',{anchor:1},1).doc.toString(),'# #タグ')
})
test('新規文書の空行に記号を入れてすぐに書き始められる', () => {
  const next = apply('',{anchor:0},2,[])
  assert.equal(next.doc.toString(),'## ')
  assert.equal(next.selection.main.head,3)
})
test('逆方向の選択でも空行と末尾の未選択行を除外する', () => {
  const next = apply('a\n\nb\nc',{anchor:5,head:0},3)
  assert.equal(next.doc.toString(),'### a\n\n### b\nc')
  assert.ok(next.selection.main.anchor > next.selection.main.head)
})
test('変換対象外のブロックは残す', () => {
  const doc = 'abc\ncode'
  const next = apply(doc,{anchor:0,head:doc.length},1,[{from:0,to:3,stylable:true},{from:4,to:8,stylable:false}])
  assert.equal(next.doc.toString(),'# abc\ncode')
})
