import fs from 'node:fs'
import * as esbuild from 'esbuild'
import wawoff2 from 'wawoff2'

// Word and PDF readers need TrueType, not the WOFF2 files used by the editor.
// Keep the fonts in the lazy bundle so offline file:// use needs no fetch.
async function build() {
  const fonts:Record<string,string> = {}
  for (const subset of ['japanese','latin']) {
    for (const weight of [400,700]) {
      const face = 'zen-kaku-gothic-new-'+subset+'-'+weight+'-normal.woff2'
      const data = fs.readFileSync('node_modules/@fontsource/zen-kaku-gothic-new/files/'+face)
      fonts[subset+weight+'.ttf'] = Buffer.from(await wawoff2.decompress(data)).toString('base64')
    }
  }
  const mono = fs.readFileSync('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')
  fonts['mono.ttf'] = Buffer.from(await wawoff2.decompress(mono)).toString('base64')
  await esbuild.build({
    entryPoints:['src/word.ts'], bundle:true,minify:true,globalName:'VleetWord',
    define:{WORD_MONO:JSON.stringify(fonts['mono.ttf'])}, outfile:'../extension/vendor/word.min.js'
  })
  await esbuild.build({
    entryPoints:['src/pdf.ts'], bundle:true,minify:true,globalName:'VleetPDF',
    define:{PDF_FONTS:JSON.stringify(fonts)}, outfile:'../extension/vendor/pdf.min.js'
  })
}
build().catch(error => { console.error(error); process.exitCode = 1 })
