import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const [app, output] = process.argv.slice(2)
if (!['bluut', 'vleet'].includes(app) || !output) throw Error('node tools/export.mjs bluut|vleet <新しいディレクトリ>')
const out = resolve(output)
process.chdir(join(import.meta.dirname, '..'))
const shared = ['packages/office', 'packages/search']
const workspaces = [...shared, 'packages/icons', 'packages/branding']
const paths = ['apps/' + app, ...shared, 'package-lock.json',
  'packages/icons/package.json', 'packages/icons/common', 'packages/icons/' + app,
  'packages/branding/package.json', 'packages/branding/generate.ts', 'packages/branding/' + app]
if (app === 'bluut') paths.push('tools/metrics/core.ts', 'tools/metrics/stats.html')
if (app === 'vleet') paths.push('LICENSE', '.github/PRIVACY.md', '.github/SECURITY.md')

// Only committed, ordinary files from the selected paths may cross the boundary.
const entries = execFileSync('git', ['ls-tree', '-r', 'HEAD', '--', ...paths], {encoding:'utf8'})
if (/^(?!100(?:644|755) blob ).+/m.test(entries)) throw Error('リンクまたはサブモジュールを含んでいます')
mkdirSync(out)
const tmp = mkdtempSync(join(dirname(out), '.source-'))
const read = path => readFileSync(path, 'utf8')
function edit(file, ...pairs) {
  const path = join(out, file)
  let text = read(path)
  for (const [from, to] of pairs) {
    const updated = text.replaceAll(from, to)
    if (updated === text) throw Error('公開用の変換箇所を確認してください ' + file)
    text = updated
  }
  writeFileSync(path, text)
}
try {
  execFileSync('git', ['archive', '-o', join(tmp,'source.tar'), 'HEAD', '--', ...paths])
  execFileSync('tar', ['-xf', 'source.tar'], {cwd: tmp})
  renameSync(join(tmp,'apps',app), out)
  const web = join(out,'app/web')
  renameSync(join(tmp,'packages'), join(web,'packages'))
  const lock = JSON.parse(read(join(tmp,'package-lock.json'))).packages
  const manifest = JSON.parse(read(join(web,'package.json')))
  const local = JSON.parse(read(join(web,'package-lock.json')))
  manifest.workspaces = local.packages[''].workspaces = workspaces
  for (const path of workspaces) {
    const link = 'node_modules/' + lock[path].name
    if (!lock[link]?.link || lock[link].resolved !== path) throw Error(path)
    local.packages[path] = lock[path]
    local.packages[link] = lock[link]
  }
  for (const [file, data] of [['package.json',manifest], ['package-lock.json',local]]) {
    writeFileSync(join(web,file), JSON.stringify(data,null,2) + '\n')
  }

  const iconDocs = app === 'bluut'
    ? ['app/README.md', 'docs/design/distribution.md', 'docs/design/screen.md']
    : ['docs/README.md']
  for (const file of iconDocs) edit(file, [/packages\/(branding|icons)\//g, 'app/web/packages/$1/'])

  const setup = ['初回は office 直下で `npm ci --ignore-scripts` を実行して共通の検索パッケージをリンクします。', '共通コードは `app/web/packages/` に同梱しています。']
  if (app === 'bluut') {
    for (const file of ['core.ts', 'stats.html']) {
      renameSync(join(tmp,'tools/metrics',file), join(web,'tools/metrics',file))
    }
    edit('app/web/tools/metrics/stats.ts', ['../../../../../../tools/metrics/core.ts','./core.ts'])
    edit('app/web/src/ui/app.css', ['../../../../../../packages/', '../../packages/'])
    edit('app/web/tests/unit/architecture/engine-boundary.test.ts', ['../../../../../packages/', '../packages/'])
    edit('app/README.md', ['office の GitHub Actions](../../../.github/workflows/bluut.yml','GitHub Actions](../.github/workflows/ci.yml'],
      [setup[0].replace('実行して','実行し、'), setup[1]], ['office 内の `apps/bluut/`','リポジトリ直下'])
  } else {
    renameSync(join(tmp,'LICENSE'), join(out,'LICENSE'))
    for (const file of ['PRIVACY.md','SECURITY.md']) {
      renameSync(join(tmp,'.github',file), join(out,'.github',file))
      edit('.github/'+file, ['../apps/bluut/.github/SECURITY.md','https://github.com/unhurriedhelix129/bluut/security/policy'])
    }
    edit('.github/PRIVACY.md', ['../apps/vleet/README.ja.md','../README.ja.md'])
    for (const file of ['README.md', 'README.ja.md']) {
      edit(file, ['../../LICENSE','LICENSE'], ['../../.github/', '.github/'])
    }
    edit('docs/README.md', setup, ['`apps/vleet/`','リポジトリ直下'], ['office の `.github/', '`.github/'],
      ['office からの自動公開は設定していません。','main の更新時に GitHub Pages に配信します。'])
    edit('app/web/tools/build-web.ts', ['../../../../packages/', './packages/'], ['../../../../LICENSE','../../LICENSE'])
    edit('app/web/tests/pwa.test.mjs', ['../../../../LICENSE','../../LICENSE'])
  }
} finally {
  rmSync(tmp, {recursive:true, force:true})
}
