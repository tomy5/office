import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import {repeatHandlers} from '../src/repeat.mjs'

function hold(t,options={}) {
  t.mock.timers.enable({apis:['setTimeout']})
  const view = {
    state:EditorState.create({doc:'c',selection:{anchor:1}}), hasFocus:true,
    dispatch(spec) { this.state = this.state.update(spec).state }
  }
  const keys = repeatHandlers()
  const input = {data:'c',inputType:'insertText'}
  keys.keydown({key:'c',...options})
  keys.input(input,view)
  t.mock.timers.tick(0)
  return {keys,view,input,wait:ms => t.mock.timers.tick(ms)}
}

test('長押しした文字を繰り返し、離したら止める',t => {
  const {keys,view,wait} = hold(t)
  wait(549)
  assert.equal(view.state.doc.toString(),'c')
  wait(1)
  wait(50)
  keys.keyup()
  wait(1000)
  assert.equal(view.state.doc.toString(),'ccc')
})
test('OSが繰り返し入力するときは補完しない',t => {
  const {keys,view,wait,input} = hold(t)
  keys.keydown({key:'c',repeat:true})
  keys.input(input,view)
  wait(1000)
  assert.equal(view.state.doc.length,1)
})
for (const action of ['compositionstart','blur','pointerdown','keyup']) {
  test(action+' で繰り返しを止める',t => {
    const {keys,view,wait} = hold(t)
    keys[action]()
    wait(1000)
    assert.equal(view.state.doc.length,1)
  })
}
for (const flag of ['isComposing','metaKey','ctrlKey','altKey']) {
  test(flag+' の入力を繰り返さない', t => {
    const {view,wait} = hold(t,{[flag]:true})
    wait(1000)
    assert.equal(view.state.doc.length,1)
  })
}
