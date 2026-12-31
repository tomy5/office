import { expect, test, type Page } from "../fixtures";
import { cellText, clickCell, openApp } from "../helpers";

const entry = (page: Page, name: string) => page.locator(".file-tree").getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const file = (name: string, value: string) => ({
      name, kind: "file", getFile: async () => new File(["商品,数量\n" + value + ",3\n"], name),
    });
    let refreshed = false;
    Object.assign(window, { showDirectoryPicker: async () => ({
      name: "資料",
      async *values() {
        yield { kind: "directory", name: "昨年", async *values() { yield file("商品.csv", "みかん"); } };
        yield file("商品.csv", "りんご");
        yield file("記録.bluut", "");
        if (refreshed) yield file("追加.csv", "ぶどう");
        refreshed = true;
      },
    }) });
  });
  await page.getByRole("button", { name: "フォルダーを選択" }).click();
  await expect(entry(page, "商品.csv")).toBeVisible();
});

test("ファイル名に開き方と取り込みの可否を表示する", async ({ page }) => {
  const title = await entry(page, "商品.csv").getAttribute("data-hint");
  expect.soft(title).toContain("ダブルクリック");
  expect.soft(title).toContain("Enter");
  expect.soft(title).toContain("ドラッグ");
  expect(await entry(page, "記録.bluut").getAttribute("data-hint")).toContain("取り込め");
});

test.describe("タッチ操作", () => {
  test.use({ hasTouch: true });
  test("ファイルを1回タップして開ける", async ({ page }) => {
    await entry(page, "商品.csv").tap();
    await expect.poll(() => cellText(page, 0, 0)).toBe("りんご");
  });
});

test("一覧でのTab移動は1回で抜け、矢印キーで階層をたどれる", async ({ page }) => {
  const root = entry(page, "資料");
  await root.focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".file-tree :focus")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(root).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const folder = entry(page, "昨年");
  await expect(folder).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await expect(entry(page, "商品.csv")).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  await expect(entry(page, "商品.csv").first()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(folder).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ArrowUp");
  await expect(root).toBeFocused();
});

test("フォルダーを開き直すと新しいファイルが一覧に現れる", async ({ page }) => {
  await expect(entry(page, "追加.csv")).toHaveCount(0);
  const folder = entry(page, "資料");
  await folder.click();
  await folder.click();
  await expect(entry(page, "追加.csv")).toBeVisible();
});

test("表に移っても開いたファイルだけに印が残り、同名の別ファイルと区別できる", async ({ page }) => {
  await entry(page, "商品.csv").press("Enter");
  await expect.poll(() => cellText(page, 0, 0)).toBe("りんご");
  await entry(page, "昨年").click();
  await expect(entry(page, "商品.csv")).toHaveCount(2);
  await clickCell(page, 0, 0);
  await expect(entry(page, "商品.csv").last()).toHaveAttribute("aria-current", "true");
  await expect(entry(page, "商品.csv").first()).not.toHaveAttribute("aria-current", "true");
  await clickCell(page, 0, 1);
  await page.keyboard.type("123");
  await page.keyboard.press("Enter");
  await expect.poll(() => cellText(page, 0, 1)).toBe("123");
  await entry(page, "商品.csv").first().press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "キャンセル" }).click();
  await expect(entry(page, "商品.csv").last()).toHaveAttribute("aria-current", "true");
  await expect.poll(() => cellText(page, 0, 1)).toBe("123");
  await expect(page.locator('.file-entries button[tabindex="0"]')).toHaveCount(1);
});
