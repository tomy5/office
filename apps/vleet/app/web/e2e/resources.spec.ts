import {test,expect} from '@playwright/test'
import {unzipSync} from 'fflate'

test('フォルダ内の画像と文書リンク、検索、PDF と Word 埋込',async({page})=>{
  const external:string[]=[]
  page.on('request',r=>{if(r.url().startsWith('https://'))external.push(r.url())})
  await page.goto('/dist/')
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=32
    const image=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!)))
    const file=(name:string,data:Blob|string)=>({kind:'file',name,getFile:()=>new File([data],name)})
    const files=[file('画像.png',image),file('文書 A.md','## 見出し\n\nApple\n\nBANANA'),
      file('入口.md','![写真](画像.png)\n\n![拒否](https://example.org/no.png)\n\n[次へ](文書%20A.md#見出し)')]
    showFolder({name:'資料',kind:'directory',values:()=>files.values()})
  })
  await page.getByRole('button',{name:'入口.md',exact:true}).click()
  await expect(page.locator('.illustration img')).toHaveCount(1)
  await expect(page.locator('.illustration')).toHaveCount(2)
  await page.getByRole('link',{name:'次へ'}).click()
  await expect(page.locator('.cm-content')).toContainText('Apple')
  await page.click('#folderSearch')
  await page.fill('[name=term]','ban.na')
  await page.check('[name=regex]')
  await page.fill('[name=path]',' A.md')
  await page.locator('.document-tool[open] form button').first().click()
  await page.click('.file-hit')
  await expect.poll(()=>page.evaluate(()=>editor.cursor())).toBe('## 見出し\n\nApple\n\n'.length)
  await page.getByRole('tab',{name:'入口.md'}).click()
  const docx=await page.evaluate(async()=>{
    const html=await VleetUI.embedImages(editor.html.replace(/<span [^>]*>[^<]*拒否[^<]*<\/span>/,''),current.source)
    const word=await (await loadConverter('Word'))(html,'test')
    const pdf=await (await loadConverter('PDF'))(html,'test',await fontSettings.exportFonts())
    if(!/\/Subtype\s*\/Image/.test(await pdf.text()))throw Error('PDF image')
    return Array.from(new Uint8Array(await word.arrayBuffer()))
  })
  expect(Object.keys(unzipSync(Uint8Array.from(docx))).some(k=>/^word\/media\/.+png$/.test(k))).toBeTruthy()
  expect(external).toEqual([])
})

test('画像の貼り付けとドロップを原文に保存し、破損画像を拒否する',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  for(const method of ['paste','drop','broken']){
    const previous=await page.evaluate(()=>editor.value)
    await page.evaluate(async method=>{
      const data=new DataTransfer()
      const image=await new Promise<Blob>(resolve=>document.createElement('canvas').toBlob(b=>resolve(b!)))
      data.items.add(new File([method==='broken'?'invalid':image],'図.png',{type:'image/png'}))
      document.querySelector('.cm-content')!.dispatchEvent(method==='drop'?
        new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}):
        new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    },method)
    if(method==='broken'){
      await expect(page.locator('#confirmationText')).toBeVisible()
      expect(await page.evaluate(()=>editor.value)).toBe(previous)
    }else await expect.poll(()=>page.evaluate(()=>editor.value.split('data:image/png;base64,').length)).toBe(method==='paste'?2:3)
  }
})

test('フォルダ検索を中断すると次のファイルを読まない',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{
    newTab()
    const files=Array.from({length:25},(_,n)=>({kind:'file',name:n+'.md',getFile:async()=>{
      document.body.dataset.lastRead=String(n)
      if(n===1)await new Promise<void>(resolve=>window.addEventListener('finishRead',()=>resolve(),{once:true}))
      return new File(['literal (a+)+'],n+'.md')
    }}))
    showFolder({name:'資料',kind:'directory',values:()=>files.values()})
  })
  await page.click('#folderSearch')
  await page.fill('[name=term]','(a+)+')
  await page.locator('.document-tool[open] form button').first().click()
  await expect(page.locator('.document-tool[open] [role=status]')).toContainText('1.md')
  await page.getByRole('button',{name:'中断'}).click()
  await page.evaluate(()=>window.dispatchEvent(new Event('finishRead')))
  await expect(page.locator('.document-tool[open] [role=status]')).toContainText('中断')
  await expect(page.locator('.file-hit')).toHaveCount(1)
  await expect(page.locator('body')).toHaveAttribute('data-last-read','1')
})

test('単独で開いた文書からフォルダを選び、別の章と元の未保存タブを往復する',async({page},info)=>{
  const {mkdir,writeFile}=await import('node:fs/promises')
  const dir=info.outputPath('本')
  await mkdir(dir+'/資料',{recursive:true})
  const start='[次の章](資料/第%202章.md#概要)\n\n本文'
  await writeFile(dir+'/入口.md',start)
  await writeFile(dir+'/資料/第 2章.md','[戻る](../入口.md)\n\n'+'段落\n\n'.repeat(40)+'## 概要\n\n到着')
  await page.goto('/dist/')
  await page.evaluate(()=>{window.showDirectoryPicker=undefined})
  await page.setInputFiles('#picker',dir+'/入口.md')
  const next=page.getByRole('link',{name:'次の章'})
  await expect(next).toBeVisible()
  await page.evaluate(()=>editor.replace(editor.value.length,editor.value.length,'を編集中'))
  await next.click()
  const modal=page.locator('#confirmation')
  await expect(page.locator('#confirmAccept')).toHaveText('フォルダを開く',{timeout:3000})
  await page.evaluate(()=>document.fonts.ready)
  const capture=(name:string)=>modal.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'})
  const initial=await capture('folder')
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
  await next.click()
  await page.setViewportSize({width:390,height:720})
  await capture('narrow')
  expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth)).toBe(true)
  await page.setViewportSize({width:1280,height:720})
  expect((await capture('returned')).equals(initial)).toBe(true)
  const choose=page.waitForEvent('filechooser')
  await page.click('#confirmAccept')
  await (await choose).setFiles(dir)
  await expect(page.locator('.cm-content')).toContainText('到着')
  await expect(page.locator('#reader .editing-h2')).toBeInViewport()
  expect(await page.evaluate(()=>editor.value.slice(editor.cursor(),editor.cursor()+2))).toBe('概要')
  await page.screenshot({path:info.outputPath('chapter.png')})
  await page.locator('#reader .cm-scroller').evaluate(el=>el.scrollTop=0)
  await page.getByRole('link',{name:'戻る'}).click()
  await expect(page.locator('.cm-content')).toContainText('編集中')
  await next.click()
  await expect(page.locator('.cm-content')).toContainText('到着')
  await expect(page.getByRole('tab')).toHaveCount(2)
})

test('ファイルハンドルで元文書を識別し、別フォルダの同名文書や範囲外には移動しない',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(async()=>{
    const root=await navigator.storage.getDirectory()
    const folder=await root.getDirectoryHandle('資料',{create:true})
    const other=await root.getDirectoryHandle('別',{create:true})
    const write=async(dir:FileSystemDirectoryHandle,name:string,text:string)=>{
      const handle=await dir.getFileHandle(name,{create:true})
      const stream=await handle.createWritable()
      await stream.write(text)
      await stream.close()
      return handle
    }
    const contents='[同じ階層](./次.md)\n\n[外](../外.md)'
    const start=await write(folder,'入口.md',contents)
    await write(other,'入口.md',contents)
    await write(other,'次.md','別のフォルダ')
    await write(folder,'次.md','目的の文書')
    await write(root,'外.md','選択範囲外')
    const choices=[other,folder]
    window.showDirectoryPicker=async()=>choices.shift()!
    await loadFile(await start.getFile(),start)
  })
  const link=page.getByRole('link',{name:'同じ階層'})
  await link.click()
  await page.click('#confirmAccept')
  await expect(page.locator('#confirmationTitle')).toHaveText('リンクを開けません')
  await page.click('#confirmAccept')
  await expect(page.getByRole('tab')).toHaveCount(1)
  await link.click()
  await page.click('#confirmAccept')
  await expect(page.locator('.cm-content')).toContainText('目的の文書')
  await page.getByRole('tab',{name:'入口.md'}).click()
  await page.getByRole('link',{name:'外',exact:true}).click()
  await expect(page.locator('#confirmationTitle')).toHaveText('リンクを開けません')
  await expect(page.getByRole('tab')).toHaveCount(2)
})
