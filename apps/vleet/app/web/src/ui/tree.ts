'use strict'

type LocalFile = import('@office/core/files').InputFile
type LocalFolder = import('@office/core/files').InputDirectory
type TreeFile = FileSystemFileHandle | LocalFile
type TreeFolder = FileSystemDirectoryHandle | LocalFolder | typeof VleetSamples.folder

function createTree(openFile:(file:File,item:TreeFile)=>Promise<boolean|undefined>) {
  function select(item?:TreeFile) {
    VleetUI.selectedFile.set(item)
  }
  return {
    select,
    clear() { select() },
    open(handle:TreeFolder,current?:TreeFile) {
      select(current)
      VleetUI.folder.set({handle,openFile,version:(VleetUI.folder.get()?.version ?? 0)+1})
    }
  }
}

// Build the same hierarchy for browsers offering only a directory input.
function directoryFromFiles(files:FileList) {
  return VleetUI.inputDirectory(files)
}

async function linkSource(tab:FileTab) {
  const source=tab.source ?? tab.handle
  if (!source && (tab.browserRevision || !tab.raw)) throw Error('file')
  if (source && VleetUI.hasFolder(source)) return source
  const active=()=>current===tab && tabs.includes(tab) && !saving && (tab.source ?? tab.handle)===source
  const root=VleetUI.folder.get()?.handle
  if (root && 'resolve' in root && source && 'isSameEntry' in source &&
      await VleetUI.locateDocument(root,source,tab.raw)) return source
  if (!active() || !await VleetUI.ask({title:'リンク先を開く',action:'フォルダを開く',
    message:VleetUI.t('「{0}」が入っているフォルダを選んでください。選んだフォルダ内のリンクを開けます。',tab.filename)})) return
  const folder=await chooseLinkFolder()
  if (!folder || !active()) return
  const found=await VleetUI.locateDocument(folder,source ?? tab.filename,tab.raw)
  if (!found) throw Error('folder')
  if (!active()) return
  tab.source=found
  return found
}

async function chooseLinkFolder() {
  const selected=VleetUI.pickBrowserFolder()
  if (selected) return selected
  // Keep cancellation separate from the sidebar's ordinary folder picker.
  const input=folderInput.cloneNode() as HTMLInputElement
  return new Promise<LocalFolder|null>(resolve=>{
    input.oncancel=()=>resolve(null)
    input.onchange=()=>resolve(input.files && directoryFromFiles(input.files))
    input.click()
  })
}
