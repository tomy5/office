import fs from 'node:fs'
import * as esbuild from 'esbuild'
import wawoff2 from 'wawoff2'

import {CliProc,FontIo,Ot} from 'ot-builder'

// Fontsource splits Japanese and Latin. Word needs both in a single face,
// and PDF can then inherit the family across mixed-language inline runs.
async function face(pkg:string,name:string,weight:number) {
  async function read(subset:string) {
    const file = pkg+'-'+subset+'-'+weight+'-normal.woff2'
    const data = fs.readFileSync('node_modules/@fontsource/'+pkg+'/files/'+file)
    const ttf = Buffer.from(await wawoff2.decompress(data))
    return FontIo.readFont(FontIo.readSfntOtf(ttf),Ot.ListGlyphStoreFactory)
  }
  const font = await read('japanese')
  CliProc.mergeFonts(font,await read('latin'),Ot.ListGlyphStoreFactory)
  CliProc.consolidateFont(font)
  // Static Noto faces retain the original variable font's Thin name.
  if (pkg === 'noto-sans-jp') {
    const style = weight === 700 ? 'Bold' : 'Regular'
    const names:Record<number,string> = {1:name,2:style,4:name+' '+style,6:'NotoSansJP-'+style}
    font.name!.records = font.name!.records.map(r => names[r.nameID] ? {...r,value:names[r.nameID]} : r)
    font.head.macStyle = weight === 700 ? Ot.Head.MacStyle.Bold : Ot.Head.MacStyle.None
    const flags = Ot.Os2.FsSelection
    if (font.os2) font.os2.fsSelection = (font.os2.fsSelection & ~(flags.BOLD|flags.REGULAR)) |
      (weight === 700 ? flags.BOLD : flags.REGULAR)
  }
  return FontIo.writeSfntOtf(FontIo.writeFont(font)).toString('base64')
}

async function build() {
  // Separate scripts keep file:// exports offline and load only the chosen families.
  for (const [pkg,name] of Object.entries({
    'zen-kaku-gothic-new':'Zen Kaku Gothic New','noto-sans-jp':'Noto Sans JP',
    'biz-udpgothic':'BIZ UDPGothic','biz-udpmincho':'BIZ UDPMincho'
  })) {
    const data = {name,normal:await face(pkg,name,400),bold:await face(pkg,name,700)}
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
