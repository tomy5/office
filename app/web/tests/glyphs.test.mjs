import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {FontIo,Ot} from 'ot-builder'

for (const name of ['zen-kaku-gothic-new','zen-old-mincho']) {
  const window = {VleetFontData:{}}
  runInNewContext(readFileSync('dist/vendor/font-'+name+'.js','utf8'),{window})
  const family = window.VleetFontData[name]
  for (const weight of ['normal','bold']) test(name+' '+weight+' の書き出し用文字',async () => {
    const font = FontIo.readFont(FontIo.readSfntOtf(Buffer.from(family[weight],'base64')),Ot.ListGlyphStoreFactory)
    const required = '①②※→←⇒■□△○★℃㎡㈱～髙﨑αβД├└│─☑✓𠮷'
    assert.equal([...required].filter(c=>!font.cmap.unicode.get(c.codePointAt(0))?.geometry).join(''),'')
    const {unsupported} = await import('../src/glyphs.ts')
    assert.deepEqual(unsupported(required+'\n😀😀\t',family.coverage[weight]),['😀'])
  })
}
