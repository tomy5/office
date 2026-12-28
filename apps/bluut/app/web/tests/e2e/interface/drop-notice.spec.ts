import { expect, test } from "../fixtures";
import { clickCell, openApp } from "../helpers";

test("表以外でも外部ファイルのドラッグとドロップでブラウザにファイルを開かせない", async ({ page }) => {
  await openApp(page);
  for (const selector of [".file-viewer", ".constant-list", ".app-header", ".statusbar"]) {
    const prevented = await page.locator(selector).evaluate((target) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(["商品,数量\n鉛筆,1\n"], "明細.csv"));
      return ["dragover", "drop"].map((type) => {
        const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      });
    });
    expect.soft(prevented, selector).toEqual([true, true]);
    await expect(page.getByTestId("notice")).toContainText("表にドロップ");
  }
});

test("空の列の自動判定は変更後の型を知らせて3秒後に消える", async ({ page }) => {
  await openApp(page);
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 60000));
  await clickCell(page, 0, 0);
  await page.keyboard.type("12/5");
  await page.keyboard.press("Enter");
  const notice = page.getByTestId("notice");
  await expect(notice).toContainText("日付の列にしました");
  await page.clock.fastForward(2999);
  await expect(notice).toContainText("日付の列にしました");
  await page.clock.fastForward(1);
  await expect(notice).toHaveCount(0);
});
