import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const require=createRequire(new URL('../apps/vleet/app/web/package.json',import.meta.url))
const {chromium}=require('@playwright/test')
const browser=await chromium.launch()
try {
  const page=await browser.newPage({viewport:{width:1200,height:780},locale:'ja-JP'})
  const errors=[]
  page.on('response',r=>{if(!r.ok() && r.status()>=400)errors.push(r.url())})
  await page.goto(process.argv[2] || 'http://127.0.0.1:47831/')
  await page.evaluate(()=>document.fonts.ready)
  const cards=page.locator('section')
  const bounds=async()=>cards.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
  const links=await page.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))
  assert.deepEqual(links,['https://github.com/unhurriedhelix129/office',...['bluut','vleet'].flatMap(app=>['','docs/'].map(path=>'https://unhurriedhelix129.github.io/'+app+'/'+path))])
  assert(await page.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
  for(const href of links){
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(()=>document.activeElement.href),href)
  }
  await page.keyboard.press('Tab')
  const snap=name=>page.screenshot({path:'out/'+name+'.png',fullPage:true})
  const [a,b]=await bounds()
  assert.equal(a.y,b.y)
  assert.equal(a.width,b.width)
  const original=await snap('wide')
  for(const width of [960,768,390,320]){
    await page.setViewportSize({width,height:650})
    const [a,b]=await bounds()
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(width<=760)assert(a.bottom<b.top)
    else assert(a.right<b.left)
    if(width===390)await snap('phone')
    await cards.last().scrollIntoViewIfNeeded()
    for(const link of await page.locator('.actions a').all()){
      await link.click({trial:true})
    }
  }
  await page.setViewportSize({width:1200,height:780})
  await page.mouse.move(0,0)
  await page.evaluate(()=>scrollTo(0,0))
  assert(original.equals(await snap('returned')))
  await page.emulateMedia({colorScheme:'dark'})
  await snap('night')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
