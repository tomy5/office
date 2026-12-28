// クリップボードには表示文字とコピーごとの識別子だけを載せる。元の値はこのタブの直近1回に限る。
export type CurrencySource = { columns: boolean[]; transposed?: boolean };
export type CellCopy = { text: string; exact: string | undefined; source?: CurrencySource | undefined };
export type CellPaste = string | { text: string; source: CurrencySource };
let latest: (CellCopy & { id: string }) | undefined;

export function rememberCopy(id: string, data: CellCopy) {
  latest = data.exact === undefined ? undefined : { ...data, id };
}

export function pastedCells(text: string, html: string): CellPaste {
  if (!latest || !html.includes(`data-bluut-copy="${latest.id}"`)) return text;
  // Windows のクリップボードで変わる改行コードだけを正規化する。
  const normalize = (s: string) => s.replaceAll("\r\n", "\n");
  if (normalize(text) !== normalize(latest.text) || latest.exact === undefined) return text;
  return latest.source ? { text: latest.exact, source: latest.source } : latest.exact;
}
