import { msg } from "../shared/i18n";
import { rangeOf } from "./layout/selection";
import { isLocked, type PaintState } from "./paint/paintState";

const limit = 80;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** 長文の末尾まで走査せず、絵文字や結合文字の途中で切らない。 */
export function shortValue(value: string): string {
  if (value.length <= limit) return value;
  let count = 0;
  for (const part of graphemes.segment(value)) {
    if (++count > limit) return msg.gridSpeech.join([value.slice(0, part.index), msg.gridSpeech.omitted]);
  }
  return value;
}

/** 座標は転置前のまま。表示上省略した繰り返しもキャッシュには値がある。 */
export function describeSelection(view: Readonly<PaintState>) {
  const { layout: { table }, cache, sel } = view;
  const t = msg.gridSpeech;
  const { row, col } = sel.anchor;
  const column = table?.columns[col];
  const name = column?.name ?? msg.cellEditor.input;
  const locked = isLocked(view) ? [t.readOnly] : [];
  const range = rangeOf(sel);
  const rows = range.rowEnd - range.rowStart;
  const cols = range.colEnd - range.colStart;
  if (sel.axis || rows > 1 || cols > 1) {
    return { label: t.range(rows, cols), description: t.join(locked), pending: false };
  }
  const inRows = table && row < table.rowCount;
  const stored = inRows && column;
  const fresh = cache.isCurrent(row);
  const number = inRows && table.filter ? (fresh ? cache.getRowNumber(row) : undefined) : row + 1;
  const label = number === undefined ? name : t.cell(name, number);
  const value = stored ? (fresh ? cache.getCell(row, col) : undefined) : "";
  if (number === undefined || value === undefined) return { label, description: t.loading, pending: true };
  const error = stored && cache.getError(row, col);
  // 空白文字だけではアクセシブルな説明が空になる。
  const parts = [error ? t.error(shortValue(error))
    : value === "" ? t.empty
    : value.trim() === "" ? t.whitespace
    : shortValue(value)];
  if (stored && cache.hasViolation(row, col)) parts.push(t.invalid);
  return { label, description: t.join([...parts, ...locked]), pending: false };
}
