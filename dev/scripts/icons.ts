import { readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const source = readFileSync(new URL('../icon.svg', import.meta.url))
for (const size of [16, 32, 48, 128]) {
  const icon = new Resvg(source, { fitTo: { mode: 'width', value: size } })
  writeFileSync(new URL(`../../extension/assets/icons/${size}.png`, import.meta.url), icon.render().asPng())
}
