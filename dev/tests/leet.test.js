const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const readExtension = path => fs.readFileSync(require('node:path').resolve(__dirname,'../../extension',path),'utf8')
const files = {TextDecoder}
vm.runInNewContext(readExtension('src/files.js'), files)

test('ツールバーから拡張内のタブを作成する', () => {
  const manifest = require('../../extension/manifest.json')
  let click, opened
  const chrome = {
    action:{onClicked:{addListener(fn){click = fn}}},
    runtime:{getURL:path => 'chrome-extension://test/' + path},
    tabs:{create:({url}) => {opened = url}}
  }
  vm.runInNewContext(readExtension(manifest.background.service_worker), {chrome})
  click()
  assert.equal(opened, 'chrome-extension://test/index.html')
})

test('UTF-8 BOM と CRLF を維持して保存する', async () => {
  const raw = '\uFEFF# 本文\r\n'
  const source = new File([raw], 'test.md')
  const output = []
  const handle = {
    getFile:async () => source,
    createWritable:async () => ({
      write:async text => output.push(text),
      close:async () => output.push('closed')
    })
  }
  const original = await files.readMarkdown(source)
  await files.writeMarkdown(handle, files.serializeMarkdown('# 変更\n', original), original)
  assert.deepEqual(output,['\uFEFF# 変更\r\n','closed'])
})

test('外部で変更された文書に書き込まない', async () => {
  let touched = false
  const handle = {
    getFile:async () => new File(['変更済み'], 'test.md'),
    createWritable:async () => {touched = true}
  }
  await assert.rejects(files.writeMarkdown(handle,'編集','元の内容'), /File changed/)
  assert.equal(touched,false)
})

test('書き込みの確定失敗を呼び出し元に伝える', async () => {
  const handle = {createWritable:async () => ({
    write:async () => {},
    close:async () => {throw Error('disk full')}
  })}
  await assert.rejects(files.writeMarkdown(handle,'新規'), /disk full/)
})

test('別フォルダの同名ファイルを区別して開ける', async () => {
  const context = {}
  vm.runInNewContext(readExtension('src/tree.js'), context)
  const files = ['資料/下書き/README.md','資料/README.md'].map(webkitRelativePath =>
    ({name:'README.md',webkitRelativePath}))
  const root = context.directoryFromFiles(files)
  assert.equal(root.name,'資料')
  assert.equal(root.items.get('下書き').items.get('README.md').getFile(),files[0])
  assert.equal(root.items.get('README.md').getFile(),files[1])
})
