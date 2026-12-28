import { expect, test, type Page } from "../fixtures";
import { cellHidden, cellText, clickCell, csv, importCsv, openApp, ribbonButton, startFormulaColumn, waitForGridDrawn } from "../helpers";
import { formulaInput, openSales, panel } from "../formula/formulaHelpers";

const editor = (page: Page) => page.getByTestId("cell-editor");
const speech = (page: Page) => page.locator('.grid-speech[role="status"]');

async function openData(page: Page, text = "商品名,数量\nりんご,3\nみかん,\nりんご,2\n") {
  await openApp(page);
  await importCsv(page, csv("商品.csv", text));
  await waitForGridDrawn(page);
  await clickCell(page, 0, 0);
}

test("移動先の列名と行番号を名前、値を説明にし、空白と範囲、列見出しの型を伝える", async ({ page }) => {
  await openData(page);
  await page.keyboard.press("ArrowRight");
  await expect(editor(page)).toHaveAccessibleName("数量、1行目");
  await expect(editor(page)).toHaveAccessibleDescription("3");
  await expect(speech(page)).toHaveText("数量、1行目、3");
  await page.keyboard.press("ArrowDown");
  await expect(editor(page)).toHaveAccessibleDescription("空白");
  await expect(speech(page)).toHaveText("数量、2行目、空白");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(speech(page)).toContainText("2行、2列を選択");
  await clickCell(page, 0, 1);
  await page.keyboard.press("ArrowUp");
  const header = page.locator("input[data-grid-header]");
  await expect(header).toBeFocused();
  await expect(header).toHaveAccessibleName("数量");
  await expect(header).toHaveAccessibleDescription("数値");
});

test("長文は先頭80文字と省略の案内を伝え、セルの内容は変えない", async ({ page }) => {
  const prefix = "あ".repeat(79) + "🍎";
  await openData(page, "商品名\n短文\n" + prefix + "続き\n");
  await page.keyboard.press("ArrowDown");
  await expect(speech(page)).toContainText("以下省略");
  await expect(speech(page)).toContainText(prefix);
  await expect(speech(page)).not.toContainText("続き");
  expect(await cellText(page, 1, 0)).toBe(prefix + "続き");
});

test("絞り込みとグループ化で表示が省かれても元の行番号と値を伝える", async ({ page }) => {
  await openData(page);
  await page.keyboard.press("ControlOrMeta+Shift+KeyL");
  await page.getByTestId("filter-popover").getByRole("checkbox", { name: /みかん/ }).uncheck();
  await page.getByTestId("filter-apply").click();
  await expect.poll(() => cellText(page, 1, 0)).toBe("りんご");
  await (await ribbonButton(page, "すべての列をグループ化")).click();
  await expect.poll(() => cellHidden(page, 1, 0)).toBe(true);
  await clickCell(page, 0, 0);
  await page.keyboard.press("ArrowDown");
  await expect(editor(page)).toHaveAccessibleName("商品名、3行目");
  await expect(speech(page)).toHaveText("商品名、3行目、りんご");
});

test("行と列を入れ替えて右に進むと元の次の行を読み取り専用として伝える", async ({ page }) => {
  await openData(page);
  await (await ribbonButton(page, "行と列を入れ替え")).click();
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(editor(page)).toHaveAccessibleName("商品名、2行目");
  await expect(speech(page)).toContainText("商品名、2行目、みかん");
  await expect(speech(page)).toContainText("読み取り専用");
});

test("計算できないセルを空白と区別して理由を伝える", async ({ page }) => {
  await openSales(page, { blankPrice: true });
  await clickCell(page, 0, 2);
  await startFormulaColumn(page);
  await formulaInput(page).fill("[単価] * [数量]");
  await expect(panel(page).getByTestId("formula-type")).toHaveText("結果の型：数値");
  await formulaInput(page).press("ControlOrMeta+Enter");
  await expect.poll(() => cellText(page, 0, 3)).toBe("300");
  await clickCell(page, 2, 3);
  await expect(speech(page)).toContainText("エラー");
  await expect(speech(page)).toContainText("[単価] が空のため計算できません");
  await expect(speech(page)).not.toContainText("空白");
});

test("規則を設定する前からある違反をセル移動時に伝える", async ({ page }) => {
  await openData(page, "品名,コード\n鉛筆,旧番号\n消しゴム,A20\n");
  const rect = await page.evaluate(() => window.__bluut!.grid!.headerScreenRect(1)!);
  await page.mouse.click((rect.left + rect.right) / 2, rect.bottom - 14, { button: "right" });
  await page.getByRole("menuitem", { name: "入力規則…" }).click();
  const dialog = page.getByRole("dialog", { name: "入力規則" });
  await dialog.getByRole("textbox", { name: "正規表現" }).fill("A[0-9]{2}");
  await dialog.getByRole("button", { name: "適用" }).click();
  await expect(dialog).toBeHidden();
  await clickCell(page, 0, 1);
  await expect(speech(page)).toContainText("入力規則違反");
  await page.keyboard.press("ArrowDown");
  await expect(speech(page)).toHaveText("コード、2行目、A20");
});

test("未取得の行へ移動して矢印を連打したとき、取得後に最後のセルだけを伝える", async ({ page }) => {
  const rows = Array.from({ length: 1200 }, (_, i) => "商品" + (i + 1));
  await openData(page, "商品名\n" + rows.join("\n"));
  await expect(speech(page)).toHaveText("商品名、1行目、商品1");
  // 遠くの行が届く前に選択を移動できるよう、Worker への取得要求だけを保留する。
  const pending = await page.evaluateHandle(() => {
    const original = Worker.prototype.postMessage;
    const requests: Array<() => void> = [];
    Worker.prototype.postMessage = new Proxy(original, {
      apply(post, worker, args) {
        if (args[0]?.type !== "getRows") return Reflect.apply(post, worker, args);
        requests.push(() => Reflect.apply(post, worker, args));
      },
    });
    const region = document.querySelector(".grid-speech")!;
    const messages: string[] = [];
    const observer = new MutationObserver(() => messages.push(region.textContent ?? ""));
    observer.observe(region, { childList: true, subtree: true, characterData: true });
    const cell = { row: 999, col: 0 };
    window.__bluut!.grid!.select({ anchor: cell, focus: cell });
    return {
      requests, messages, observer,
      resume() {
        Worker.prototype.postMessage = original;
        for (const send of requests) send();
      },
    };
  });
  await expect.poll(() => pending.evaluate(p => p.requests.length)).toBeGreaterThan(0);
  expect(await cellText(page, 999, 0)).toBeUndefined();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await pending.evaluate(p => p.resume());
  await expect(speech(page)).toHaveText("商品名、1002行目、商品1002");
  const messages = await pending.evaluate(p => {
    p.observer.disconnect();
    return p.messages;
  });
  expect(messages.join("\n")).not.toMatch(/商品100[01]|空白/);
});

test("編集の開始と取り消しを伝え、入力不可の理由はアラートで伝える", async ({ page }) => {
  await openData(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("F2");
  await expect(speech(page)).toContainText("編集中");
  await editor(page).fill("abc");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("数値として読めません：「abc」");
  await page.keyboard.press("Escape");
  await expect(speech(page)).toContainText("編集を取り消しました");
  expect(await cellText(page, 0, 1)).toBe("3");
});

test("日本語の変換中は名前・説明・通知を変更せず、編集の確定を伝える", async ({ page }) => {
  await openData(page);
  await expect(speech(page)).toHaveText("商品名、1行目、りんご");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "いちご", selectionStart: 3, selectionEnd: 3 });
  await expect(editor(page)).toHaveValue("いちご");
  await expect(editor(page)).toHaveAccessibleName("商品名、1行目");
  await expect(editor(page)).toHaveAccessibleDescription("りんご");
  await expect(speech(page)).toHaveText("商品名、1行目、りんご");
  await cdp.send("Input.insertText", { text: "苺" });
  await page.keyboard.press("Enter");
  await expect.poll(() => cellText(page, 0, 0)).toBe("苺");
  await expect(speech(page)).toContainText("確定");
});

test("スクロールで別の行を読み込んでも選択の説明と通知を書き換えない", async ({ page }) => {
  await openData(page, "商品名\n" + Array.from({ length: 1200 }, (_, i) => "商品" + (i + 1)).join("\n"));
  await expect(speech(page)).toHaveText("商品名、1行目、商品1");
  const changes = await editor(page).evaluateHandle(input => {
    let count = 0;
    const observer = new MutationObserver(records => count += records.length);
    observer.observe(input, { attributeFilter: ["aria-label", "aria-describedby"] });
    for (const node of [document.querySelector(".grid-speech")!, document.getElementById(input.getAttribute("aria-describedby")!)!]) {
      observer.observe(node, { childList: true, subtree: true, characterData: true });
    }
    window.__bluut!.grid!.scrollTo(0, 28 * 999);
    return () => { observer.disconnect(); return count; };
  });
  await expect.poll(() => cellText(page, 999, 0)).toBe("商品1000");
  expect(await changes.evaluate(read => read())).toBe(0);
});

test("空白文字だけのテキストと未入力のセルを区別する", async ({ page }) => {
  await openData(page, '品名,番号\nりんご,1\n"　",2\n,3\n');
  await page.keyboard.press("ArrowDown");
  await expect(editor(page)).toHaveAccessibleDescription("空白文字のみ");
  await expect(speech(page)).toHaveText("品名、2行目、空白文字のみ");
  await page.keyboard.press("ArrowDown");
  await expect(editor(page)).toHaveAccessibleDescription("空白");
  await expect(speech(page)).toHaveText("品名、3行目、空白");
});
