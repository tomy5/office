import { expect, test, type Page } from "../fixtures";
import { cellText, clickCell, openApp, ribbonButton } from "../helpers";
import { fs, installFakeFs, setFs } from "./fakeFs";

const status = (page: Page) => page.getByTestId("save-status");
const listTitle = "ブラウザに保存したブック";

async function fileCommand(page: Page, name: string) {
  await page.getByRole("tab", { name: "ファイル", exact: true }).click();
  await page.getByRole("banner").getByRole("button", { name, exact: true }).click();
}

async function edit(page: Page, value: string) {
  await clickCell(page, 0, 0);
  await page.keyboard.type(value);
  await page.keyboard.press("Enter");
  await expect.poll(() => cellText(page, 0, 0)).toBe(value);
  await expect(status(page)).toHaveAttribute("data-status", "unsaved");
}

async function expectSaved(page: Page, name: string) {
  const target = page.getByTestId("save-target");
  await expect(target).toContainText("ブラウザ内");
  await expect(target).toContainText(name);
  await expect(status(page)).toHaveAttribute("data-status", "saved");
}

async function saveInBrowser(page: Page, name: string, copy = false) {
  await fileCommand(page, copy ? "ブラウザに別名で保存" : "ブラウザに保存");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill(name);
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectSaved(page, name);
}

async function listBooks(page: Page) {
  await fileCommand(page, listTitle);
  return page.getByRole("dialog", { name: listTitle });
}

async function openBook(page: Page, name: string, value: string) {
  const list = await listBooks(page);
  await list.getByRole("radio", { name }).check();
  await list.getByRole("button", { name: "開く", exact: true }).click();
  await expect(list).toBeHidden();
  await expectSaved(page, name);
  await expect.poll(() => cellText(page, 0, 0)).toBe(value);
}

test("ファイルを直接書けない環境でもブラウザ内に上書きし、再読み込み後は別名で複製できる", async ({ page }) => {
  await openApp(page);
  await edit(page, "春");
  await saveInBrowser(page, "原本");
  await edit(page, "夏");
  await page.keyboard.press("ControlOrMeta+s");
  await expectSaved(page, "原本");

  await page.reload();
  await expect(page.getByTestId("cell-editor")).toBeFocused();
  await openBook(page, "原本", "夏");
  await saveInBrowser(page, "複製", true);
  await edit(page, "秋");
  await page.keyboard.press("ControlOrMeta+s");
  await expectSaved(page, "複製");
  await openBook(page, "原本", "夏");
  await openBook(page, "複製", "秋");
});

test("開いているブックは削除できず、他のブックは確認した場合だけ削除する", async ({ page }) => {
  await openApp(page);
  await edit(page, "春");
  await saveInBrowser(page, "旧版");
  await saveInBrowser(page, "新版", true);
  const list = await listBooks(page);
  const remove = list.getByRole("button", { name: "削除", exact: true });
  await list.getByRole("radio", { name: "新版" }).check();
  await expect(remove).toBeDisabled();
  const old = list.getByRole("radio", { name: "旧版" });
  await old.check();
  await remove.click();
  const confirm = page.getByRole("dialog").filter({ hasText: "「旧版」を削除" });
  await expect(confirm.getByRole("button", { name: "キャンセル" })).toBeFocused();
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(old).toBeVisible();
  await old.check();
  await remove.click();
  await confirm.getByRole("button", { name: "削除", exact: true }).click();
  // 確認中も一覧は非表示。削除の確定後に一覧が戻り、新版だけが残るまで待つ。
  await expect(list.getByRole("radio", { name: "新版" })).toBeVisible();
  await expect(list.getByRole("radio")).toHaveCount(1);
  await expect(old).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("cell-editor")).toBeFocused();
  await expect((await listBooks(page)).getByRole("radio")).toHaveCount(1);
  await expect(list.getByRole("radio", { name: "新版" })).toBeVisible();
});

test("別タブの更新を上書きせず、未保存の編集も別名で保存できる", async ({ page, context }) => {
  await openApp(page);
  await edit(page, "春");
  await saveInBrowser(page, "原本");
  const other = await context.newPage();
  await openApp(other);
  await openBook(other, "原本", "春");
  await edit(other, "夏");
  await other.keyboard.press("ControlOrMeta+s");
  await expectSaved(other, "原本");

  await page.bringToFront();
  await edit(page, "秋");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("error")).toContainText("上書きできません。別名で保存");
  await expect(status(page)).toHaveAttribute("data-status", "unsaved");
  expect(await cellText(page, 0, 0)).toBe("秋");
  await saveInBrowser(page, "別案", true);
  await openBook(page, "原本", "夏");
  await openBook(page, "別案", "秋");
});

test("ブラウザに保存した後は元のファイルに書き込まず、ファイルに別名保存すると保存先が切り替わる", async ({ page }) => {
  await installFakeFs(page);
  await openApp(page, { fileSave: true });
  await edit(page, "春");
  await setFs(page, { nextSave: "元.bluut" });
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("save-target")).toHaveText("元.bluut");
  const original = (await fs(page)).files["元.bluut"];
  await saveInBrowser(page, "ブラウザ版");
  await edit(page, "夏");
  await page.keyboard.press("ControlOrMeta+s");
  await expectSaved(page, "ブラウザ版");
  expect((await fs(page)).files["元.bluut"]).toEqual(original);
  await setFs(page, { nextSave: "新.bluut" });
  await (await ribbonButton(page, "名前を付けて保存")).click();
  await expect(page.getByTestId("save-target")).toHaveText("新.bluut");
  const written = (await fs(page)).files["新.bluut"]!.bytes;
  await edit(page, "秋");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(status(page)).toHaveAttribute("data-status", "saved");
  expect((await fs(page)).files["新.bluut"]!.bytes).not.toEqual(written);
  await openBook(page, "ブラウザ版", "夏");
});

test("同名の別名保存は上書きせず、直前の保存先を維持する", async ({ page }) => {
  await openApp(page);
  await edit(page, "春");
  await saveInBrowser(page, "原本");
  await saveInBrowser(page, "作業", true);
  await edit(page, "夏");
  await fileCommand(page, "ブラウザに別名で保存");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("原本");
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByTestId("error")).toContainText("同じ名前のブックがあります");
  await expect(status(page)).toHaveAttribute("data-status", "unsaved");
  await page.keyboard.press("ControlOrMeta+s");
  await expectSaved(page, "作業");
  await openBook(page, "原本", "春");
  await openBook(page, "作業", "夏");
});

test("本体書き込み後にトランザクションが失敗しても旧版と未保存の編集を両方残す", async ({ page }) => {
  await openApp(page);
  await edit(page, "春");
  await saveInBrowser(page, "原本");
  await edit(page, "夏");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.name === "files" && this.transaction.db.name.startsWith("bluut.books:")) {
        IDBObjectStore.prototype.put = put;
        request.onsuccess = () => this.transaction.abort();
      }
      return request;
    };
  });
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("error")).toContainText("ブラウザの保存領域");
  await expect(status(page)).toHaveAttribute("data-status", "unsaved");
  expect(await cellText(page, 0, 0)).toBe("夏");
  await saveInBrowser(page, "別案", true);
  await openBook(page, "原本", "春");
});
