import {test,expect} from '@playwright/test'
import {languages,messages} from '../src/i18n'
for(const [index,lang] of Object.keys(languages).entries())test(lang+' 起動と本文の保護',async({page})=>{
  await page.goto('/dist/?lang='+lang)
  await expect(page.locator('html')).toHaveAttribute('lang',lang)
  await expect(page.locator('#startNew')).toHaveText(index?messages['新規作成'][index-1]:'新規作成')
  await page.click('#startNew')
  await page.keyboard.insertText('新規作成 مرحبا 👩‍💻')
  expect(await page.evaluate(()=>editor.value)).toBe('新規作成 مرحبا 👩‍💻')
})

test('表を追加し一度で元に戻す。折りたたみは原文を変えない',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  await page.click('#editTable')
  const tool=page.locator('.document-tool[open]')
  await tool.getByText('行を追加').click()
  await tool.getByText('列を追加').click()
  await tool.getByText('適用').click()
  expect(await page.evaluate(()=>editor.value.split('\n').length)).toBe(4)
  await page.click('#undo')
  expect(await page.evaluate(()=>editor.value)).toBe('')
  await page.evaluate(()=>editor.replace(0,0,'# 表題\n\n本文\n\n# 次'))
  await page.click('#fold')
  await expect(page.locator('.cm-foldPlaceholder')).toBeVisible()
  await page.click('#fold')
  await expect(page.locator('.cm-foldPlaceholder')).toHaveCount(0)
  expect(await page.evaluate(()=>editor.value)).toBe('# 表題\n\n本文\n\n# 次')
})

test('別タブの未保存の本文と比較し編集内容を保持する',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{newTab();editor.replace(0,0,'元の案');newTab();editor.replace(0,0,'新案')})
  await page.click('#compare')
  await page.getByText('差分を見る',{exact:true}).click()
  await expect(page.locator('.compare > pre')).toContainText('+ 元の案')
  await expect(page.locator('.compare > pre')).toContainText('− 新案')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(()=>editor.value)).toBe('新案')
})

test('言語メニューをキーボードで開き、配色と選択の保持を確認する',async({page})=>{
  await page.goto('/dist/')
  const chooser=page.locator('.language select')
  await chooser.press('Enter')
  const list=page.getByRole('listbox',{name:'言語'})
  await expect(list).toBeVisible()
  expect(await list.evaluate(menu=>{
    const css=getComputedStyle(menu)
    return css.backgroundColor!=='rgba(0, 0, 0, 0)' && css.boxShadow!=='none' && css.borderTopWidth!=='0px'
  })).toBeTruthy()
  await list.getByRole('option',{name:'English'}).press('Enter')
  await expect(page.locator('#startNew')).toHaveText('New')
  await page.goto('/dist/')
  await expect(chooser).toHaveValue('en')
  await expect(page.locator('#startNew')).toHaveText('New')
})
