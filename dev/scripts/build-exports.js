const fs = require('node:fs')
const esbuild = require('esbuild')
const {decompress} = require('wawoff2')

// Word and PDF readers need TrueType, not the WOFF2 files used by the editor.
// Keep the fonts in the lazy bundle so offline file:// use needs no fetch.
async function build() {
  const fonts = {}
  for (const subset of ['japanese','latin']) {
    for (const weight of [400,700]) {
      const face = 'zen-kaku-gothic-new-'+subset+'-'+weight+'-normal.woff2'
      const data = fs.readFileSync('node_modules/@fontsource/zen-kaku-gothic-new/files/'+face)
      fonts[subset+weight+'.ttf'] = Buffer.from(await decompress(data)).toString('base64')
    }
  }
  const mono = fs.readFileSync('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')
  fonts['mono.ttf'] = Buffer.from(await decompress(mono)).toString('base64')
  await esbuild.build({
    entryPoints:['src/word.mjs'], bundle:true,minify:true,globalName:'LeetWord',
    define:{WORD_MONO:JSON.stringify(fonts['mono.ttf'])}, outfile:'../extension/vendor/word.min.js'
  })
  await esbuild.build({
    entryPoints:['src/pdf.mjs'], bundle:true,minify:true,globalName:'LeetPDF',
    define:{PDF_FONTS:JSON.stringify(fonts)}, outfile:'../extension/vendor/pdf.min.js'
  })
}
build().catch(error => { console.error(error); process.exitCode = 1 })
