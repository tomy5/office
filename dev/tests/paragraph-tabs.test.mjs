import test from 'node:test'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import {paragraphTabs} from '../src/paragraph-tabs.mjs'

const md = new MarkdownIt({breaks:true}).use(paragraphTabs)
test('タブを保持して読み直した本文はコードにならず、改行・段落・強調を保つ',() => {
  const html = md.render('\t**本文**  \n\t続き\n\n\t\t次の段落')
  assert.doesNotMatch(html,/<pre>|<code>/)
  assert.equal(html.match(/<p>/g).length,2)
  assert.match(html,/<strong>本文<\/strong><br>/)
  assert.equal(html.match(/class="paragraph-tab"/g).length,3)
  assert.ok(html.includes('\u00a0'.repeat(8)))
})
test('スペースによるコード、フェンス内のタブ、入れ子のリストには干渉しない',() => {
  const standard = new MarkdownIt({breaks:true})
  for (const input of ['    code','~~~js\n\tconst x = 1\n~~~','- 親\n\t- 子','本文\tの途中']) {
    assert.equal(md.render(input),standard.render(input))
  }
})
