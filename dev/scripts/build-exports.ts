import fs from 'node:fs'
import * as esbuild from 'esbuild'
import wawoff2 from 'wawoff2'
import {CliProc,FontIo,Ot} from 'ot-builder'

// Fontsource splits Japanese and Latin. Word needs both in a single face,
// and PDF can then inherit the family across mixed-language inline runs.
async function face(pkg:string,weight:number) {
  async function read(subset:string) {
    const file = pkg+'-'+subset+'-'+weight+'-normal.woff2'
    const data = fs.readFileSync('node_modules/@fontsource/'+pkg+'/files/'+file)
    const ttf = Buffer.from(await wawoff2.decompress(data))
    return FontIo.readFont(FontIo.readSfntOtf(ttf),Ot.ListGlyphStoreFactory)
  }
  const font = await read('japanese')
  CliProc.mergeFonts(font,await read('latin'),Ot.ListGlyphStoreFactory)
  CliProc.consolidateFont(font)
  return FontIo.writeSfntOtf(FontIo.writeFont(font)).toString('base64')
}

async function build() {
  // Separate scripts keep file:// exports offline and load only the chosen families.
  for (const [pkg,name] of Object.entries({
    'zen-kaku-gothic-new':'Zen Kaku Gothic New',
    'zen-old-mincho':'Zen Old Mincho'
  })) {
    const data = {name,normal:await face(pkg,400),bold:await face(pkg,700)}
    fs.writeFileSync('../extension/vendor/font-'+pkg+'.js',
      'window.VleetFontData["'+pkg+'"]='+JSON.stringify(data)+';\n')
  }
  const mono = fs.readFileSync('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')
  const monoFont = Buffer.from(await wawoff2.decompress(mono)).toString('base64')
  await esbuild.build({
    entryPoints:['src/word.ts'], bundle:true,minify:true,globalName:'VleetWord',
    define:{WORD_MONO:JSON.stringify(monoFont)}, outfile:'../extension/vendor/word.min.js'
  })
  await esbuild.build({
    entryPoints:['src/pdf.ts'], bundle:true,minify:true,globalName:'VleetPDF',
    define:{PDF_MONO:JSON.stringify(monoFont)}, outfile:'../extension/vendor/pdf.min.js'
  })
}
build().catch(error => { console.error(error); process.exitCode = 1 })
