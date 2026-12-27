import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {dirname} from 'node:path'
import {Resvg} from '@resvg/resvg-js'
import {build} from 'esbuild'
import {unzipSync} from 'fflate'

// Use the packaged editor as the single source of assets. Only Pages needs the PWA.
const site = '../dist/site'
const files:Record<string,Uint8Array> = unzipSync(readFileSync('../dist/Vleet.zip'))
delete files['manifest.json']
delete files['src/background.js']
const bytes = (value:string) => Buffer.from(value)
const manifest = readFileSync('pwa/manifest.webmanifest')
files['manifest.webmanifest'] = manifest
const source = readFileSync('icon.svg','utf8')
function icon(svg:string,size:number) {
  return new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng()
}
for (const size of [180,192,512]) files['assets/icons/'+size+'.png'] = icon(source,size)
const maskable = source.replace('rx="29"','rx="0"').replace('<path','<g transform="translate(16 16) scale(.75)"><path').replace('</svg>','</g></svg>')
files['assets/icons/maskable.png'] = icon(maskable,512)
const html = Buffer.from(files['index.html']).toString()
  .replace('<title>',`<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="assets/icons/180.png">
<meta name="theme-color" content="${JSON.parse(manifest.toString()).theme_color}">
<title>`)
  .replace('<body class="home">','<script defer src="src/pwa.js"></script>\n<body class="home">')
  .replace('<button id="theme"', '<button id="installApp" hidden>インストール</button>\n<button id="theme"')
  .replace('<h3>フォント</h3>','<p id="offlineStatus" role="status"></p>\n<h3>フォント</h3>')
files['index.html'] = bytes(html)
files['src/style.css'] = bytes(Buffer.from(files['src/style.css']).toString() + `
.home header #installApp{display:flex;background:var(--bg);border:1px solid var(--line);font-size:13px;border-radius:20px;padding:8px 14px}
body:not(.home) #installApp{display:none}
#settings #offlineStatus{border-bottom:1px solid var(--line);padding-bottom:14px}
@media(max-width:560px){.home .welcome{padding-top:76px}}
`)
files['src/pwa.js'] = (await build({entryPoints:['pwa/client.ts'],bundle:true,write:false,charset:'utf8'})).outputFiles[0].contents
const paths = Object.keys(files).sort()
const hash = createHash('sha256')
for (const path of paths) hash.update(path).update(files[path])
hash.update(readFileSync('pwa/sw.js'))
const version = hash.digest('hex').slice(0,20)
files['sw.js'] = (await build({entryPoints:['pwa/sw.js'],write:false,define:{
  __FILES__:JSON.stringify(paths),__VERSION__:JSON.stringify(version)
}})).outputFiles[0].contents
rmSync(site,{recursive:true,force:true})
for (const [path,data] of Object.entries(files)) {
  mkdirSync(dirname(site+'/'+path),{recursive:true})
  writeFileSync(site+'/'+path,data)
}
console.log('Vleet PWA',version,paths.length,'files')
