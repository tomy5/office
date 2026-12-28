import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "../fixtures";
import { gridCanvas, cellText, csv, headerButton, importCsv, openApp } from "../helpers";

const button = (page: Page, name: string) => page.locator(".sidebar").getByRole("button", { name, exact: true });

test("ファイル、テーブル、定数を独立して開閉し、パネルを開き直しても維持する", async ({ page }) => {
  await openApp(page);
  const files = button(page, "ファイル");
  const tables = button(page, "テーブル");
  const constants = button(page, "定数");
  await expect(files).toHaveAttribute("aria-expanded", "false");
  await expect(constants).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".table-item")).toBeVisible();
  await tables.press("Enter");
  await expect(page.locator(".table-item")).toBeHidden();
  await files.click();
  await constants.click();
  await page.getByTestId("sidebar-toggle").click();
  await page.getByTestId("sidebar-toggle").click();
  await expect(button(page, "フォルダーを選択")).toBeVisible();
  await expect(constants).toHaveAttribute("aria-expanded", "false");
  await button(page, "新しい定数").click();
  await expect(page.locator(".constant-item")).toBeVisible();
  await constants.click();
  await expect(page.locator(".constant-item")).toBeHidden();
  await expect(tables).toHaveAttribute("aria-expanded", "false");
  await tables.click();
  await expect(page.locator(".table-item")).toBeVisible();
});

test("フォルダーからダブルクリックで開き、未保存時のキャンセルで元の値が残る", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const file = (name: string) => ({
      kind: "file", name, getFile: async () => new File(["品名,数量\nりんご,3\n"], name),
    });
    Object.assign(window, { showDirectoryPicker: async () => ({
      name: "資料",
      async *values() {
        yield file("画像.png");
        yield file("一覧.csv");
        yield { kind: "directory", name: "月別", async *values() { yield file("売上.CSV"); } };
      },
    }) });
  });
  await page.keyboard.type("123");
  await page.keyboard.press("Enter");
  await button(page, "ファイル").click();
  await button(page, "フォルダーを選択").click();
  await expect(page.locator(".file-tree .file-entry")).toHaveText(["資料", "月別", "一覧.csv"]);
  await button(page, "月別").click();
  const file = button(page, "売上.CSV");
  await file.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await file.dblclick();
  await page.getByRole("dialog").getByRole("button", { name: "キャンセル" }).click();
  await expect.poll(() => cellText(page, 0, 0)).toBe("123");
  await file.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "保存しない" }).click();
  await expect.poll(() => cellText(page, 0, 0)).toBe("りんご");
  await button(page, "月別").click();
  await expect(file).toBeHidden();
});

test("フォルダー選択欄の相対パスを使い、同名の別フォルダーに切り替える", async ({ page }, testInfo) => {
  await openApp(page);
  await page.evaluate(() => { Object.defineProperty(window, "showDirectoryPicker", { value: undefined }); });
  await button(page, "ファイル").click();
  for (const name of ["前.tsv", "後.tsv"]) {
    const chooser = page.waitForEvent("filechooser");
    await button(page, "フォルダーを選択").click();
    const root = testInfo.outputPath(name, "資料");
    await mkdir(root + "/明細", { recursive: true });
    await writeFile(root + "/明細/" + name, "品名\t数量\nみかん\t1\n");
    await (await chooser).setFiles(root);
    await button(page, "明細").click();
    await expect(button(page, name)).toBeVisible();
  }
  await expect(button(page, "前.tsv")).toHaveCount(0);
  await button(page, "後.tsv").dblclick();
  await expect.poll(() => cellText(page, 0, 0)).toBe("みかん");
});

test("英語表示でフォルダーへのアクセス拒否を知らせ、選び直せる", async ({ page }) => {
  await page.goto("/?debug&lang=en");
  await page.evaluate(() => {
    let first = true;
    Object.assign(window, { showDirectoryPicker: async () => {
      if (first) {
        first = false;
        throw new DOMException("", "NotAllowedError");
      }
      return { name: "Empty", async *values() {} };
    } });
  });
  await button(page, "File").click();
  await button(page, "Choose folder").click();
  await expect(page.locator(".file-tree [role=alert]")).toHaveText("Unable to read. Choose the folder again.");
  await button(page, "Choose folder").click();
  await expect(page.locator(".file-tree")).toContainText("No supported files");
  await expect(page.locator(".file-tree [role=alert]")).toHaveCount(0);
});

test("保護されたフォルダーの選択が中断されたら、明示的に別の方法で一覧を読み込める", async ({ page }, testInfo) => {
  await openApp(page);
  await page.evaluate(() => {
    Object.assign(window, { showDirectoryPicker: async () => { throw new DOMException("", "AbortError"); } });
  });
  await button(page, "ファイル").click();
  const alternate = button(page, "別の方法で選択");
  await expect(alternate).toHaveCount(0);
  for (const name of ["Desktop", "Downloads"]) {
    const root = testInfo.outputPath(name);
    await mkdir(root, { recursive: true });
    await writeFile(root + "/" + name + ".csv", "商品,個数\n" + name + ",1\n");
    await button(page, "フォルダーを選択").click();
    await expect(alternate).toBeVisible();
    await expect(page.locator(".file-tree [role=alert]")).toHaveCount(0);
    if (name === "Downloads") await expect(button(page, "Desktop.csv")).toBeVisible();
    const chooser = page.waitForEvent("filechooser");
    await alternate.click();
    await (await chooser).setFiles(root);
    await expect(alternate).toHaveCount(0);
    await button(page, name + ".csv").dblclick();
    await expect.poll(() => cellText(page, 0, 0)).toBe(name);
  }
});

test("一覧から表へドラッグすると今のブックに取り込み、元に戻しても元の編集が残る", async ({ page }) => {
  await openApp(page);
  await importCsv(page, csv("売上.csv", "店舗,金額\n東京,100\n"));
  await page.keyboard.type("123");
  await page.keyboard.press("Enter");
  await expect.poll(() => cellText(page, 0, 0)).toBe("123");
  await page.evaluate(() => {
    Object.assign(window, { showDirectoryPicker: async () => ({
      name: "資料",
      async *values() {
        yield { kind: "file", name: "商品.csv", getFile: async () => new File(["商品,数量\n鉛筆,2\n"], "商品.csv") };
        yield { kind: "file", name: "削除済.csv", getFile: async () => { throw new DOMException("", "NotFoundError"); } };
        yield { kind: "file", name: "資料.bluut" };
      },
    }) });
  });
  await button(page, "ファイル").click();
  await button(page, "フォルダーを選択").click();
  await expect(button(page, "資料.bluut")).toHaveJSProperty("draggable", false);
  const grid = gridCanvas(page, "表");
  const tables = page.getByRole("navigation", { name: "テーブル" }).getByRole("button");
  await button(page, "削除済.csv").dragTo(grid);
  await expect(page.getByTestId("error")).toContainText("フォルダーを選び直してください");
  await expect(tables).toHaveText(["売上"]);
  await button(page, "商品.csv").dragTo(grid);
  await expect(tables).toHaveText(["売上", "商品"]);
  await expect(page.getByTestId("book-name")).toHaveText("売上");
  await expect.poll(() => cellText(page, 0, 0)).toBe("鉛筆");
  await headerButton(page, "元に戻す").click();
  await expect(tables).toHaveText(["売上"]);
  await expect.poll(() => cellText(page, 0, 0)).toBe("123");
  await headerButton(page, "やり直す").click();
  await expect(tables).toHaveText(["売上", "商品"]);
});

test("起動直後に見出しのアイコンからフォルダーを選ぶと一覧が開く", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    Object.assign(window, { showDirectoryPicker: async () => ({
      name: "資料",
      async *values() { yield { kind: "file", name: "集計.csv" }; },
    }) });
  });
  const files = button(page, "ファイル");
  const choose = button(page, "フォルダーを選択");
  await expect(files).toHaveAttribute("aria-expanded", "false");
  await expect(choose.locator("svg")).toBeVisible();
  await choose.click();
  await expect(files).toHaveAttribute("aria-expanded", "true");
  await expect(button(page, "集計.csv")).toBeVisible();
  await files.click();
  await expect(choose).toBeVisible();
  await expect(button(page, "集計.csv")).toBeHidden();
});
