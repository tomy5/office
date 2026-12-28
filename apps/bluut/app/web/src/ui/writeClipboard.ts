import { pastedCells, rememberCopy, type CellCopy, type CellPaste } from "../shared/cellClipboard";

// Safari でも操作直後に書き込みを開始できるよう、Worker の応答は ClipboardItem 内で待つ。
export async function writeCells(data: Promise<CellCopy>): Promise<boolean> {
  if (typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function" && typeof crypto.randomUUID === "function") {
    const id = crypto.randomUUID();
    try {
      await writeClipboardTable(data.then(({ text }) => {
        const escaped = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
        return { text, html: `<pre data-bluut-copy="${id}">${escaped}</pre>` };
      }));
      rememberCopy(id, await data);
      return true;
    } catch {
      // HTML を書けない場合もコピーは可能。表示で精度が落ちるときは切り取らない。
    }
  }
  const { text, exact } = await data;
  await navigator.clipboard.writeText(text);
  return exact === undefined;
}

export async function readCells(): Promise<CellPaste> {
  if (!navigator.clipboard.read) return navigator.clipboard.readText();
  const items = await navigator.clipboard.read();
  const item = items.find(i => i.types.includes("text/plain"));
  if (!item) return "";
  const text = await (await item.getType("text/plain")).text();
  const html = item.types.includes("text/html") ? await (await item.getType("text/html")).text() : "";
  return pastedCells(text, html);
}

/** テーブルをまるごとクリップボードに書く（タブ区切りのテキストと、Bluut のテーブルを埋めた HTML） */
export async function writeClipboardTable(data: Promise<{ text: string; html: string }>): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    await navigator.clipboard.writeText((await data).text);
    return;
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      "text/plain": data.then((d) => new Blob([d.text], { type: "text/plain" })),
      "text/html": data.then((d) => new Blob([d.html], { type: "text/html" })),
    }),
  ]);
}
