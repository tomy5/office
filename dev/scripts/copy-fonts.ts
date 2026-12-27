// Copy only the WOFF2 faces used by style.css, with each family's license.
import {copyFileSync} from 'node:fs'
const bizFaces = ['japanese-400-normal','japanese-700-normal','latin-400-normal','latin-700-normal']
const families = {
  '@fontsource/outfit': ['latin-700-normal'],
  '@fontsource-variable/inter': ['latin-wght-normal', 'latin-wght-italic'],
  '@fontsource-variable/jetbrains-mono': ['latin-wght-normal', 'latin-wght-italic'],
  '@fontsource/biz-udpgothic': bizFaces,
  '@fontsource/biz-udpmincho': bizFaces,
  '@fontsource-variable/noto-sans-jp': ['japanese-wght-normal'],
  '@fontsource/zen-kaku-gothic-new': ['japanese-400-normal', 'japanese-500-normal', 'japanese-700-normal']
}
for (const [pkg, faces] of Object.entries(families)) {
  const name = pkg.split('/')[1]
  const dir = 'node_modules/' + pkg
  copyFileSync(dir + '/LICENSE', '../extension/vendor/' + name + '-LICENSE.txt')
  for (const face of faces) {
    const file = name + '-' + face + '.woff2'
    copyFileSync(dir + '/files/' + file, '../extension/vendor/' + file)
  }
}
