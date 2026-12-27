import test from 'node:test'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import {unzipSync,strFromU8} from 'fflate'
import {createWord} from '../src/word.mjs'

test('Wordの引用に段落をまたぐグレーの左罫線を付け、本文と通常の表を分ける',async () => {
  const html = new MarkdownIt({html:false}).render(
    '> 引用の**冒頭**\n>\n> 2段落目\n\n通常の本文\n\n| 項目 |\n|---|\n| 値 |')
  const blob = await createWord(html,'確認')
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const xml = strFromU8(files['word/document.xml'])
  const [quote,rest] = xml.split('</w:tbl>')
  assert.match(quote,/<w:tcBorders>.*<w:left w:val="single" w:color="757575" w:sz="24"/)
  assert.match(quote,/<w:shd w:fill="F5F5F5"/)
  assert.match(quote,/冒頭.*2段落目/)
  assert.match(rest,/通常の本文.*<w:tbl>.*項目.*値/)
  assert.doesNotMatch(rest,/757575/)
})
