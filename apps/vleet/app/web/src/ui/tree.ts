'use strict'

type LocalFile = {kind:'file',name:string,getFile:()=>File}
type TreeFile = FileSystemFileHandle | LocalFile
type TreeFolder = FileSystemDirectoryHandle | LocalFolder | typeof VleetSamples.folder
interface LocalFolder {
  name:string
  kind:'directory'
  items:Map<string,LocalFolder | LocalFile>
  values():IterableIterator<LocalFolder | LocalFile>
}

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
  const folder = (name:string):LocalFolder => ({name,kind:'directory',items:new Map(),values(){return this.items.values()}})
  const root = folder(files[0].webkitRelativePath.split('/')[0])
  for (const file of files) {
    const parts = file.webkitRelativePath.split('/').slice(1,-1)
    let node = root
    for (const part of parts) {
      const child = node.items.get(part) ?? folder(part)
      if (child.kind !== 'directory') throw new Error('Invalid directory path')
      node.items.set(part,child)
      node = child
    }
    node.items.set(file.name,{kind:'file',name:file.name,getFile:() => file})
  }
  return root
}
