import { formulaCellMessage } from "../../shared/formula/formulaMessages";
import { msg } from "../../shared/i18n";
import type { CellRange } from "../../shared/protocol";
import type { Table, TableColumn } from "../store/table";
import { makeSeries, SeriesError } from "../types/series";
import { editText } from "../types/values";
import { CellChanges } from "./cells";
import { combine, EditError } from "./steps";

/** 選択内で値の直後に続く空欄を、表示順でひとまとまりずつ返す。 */
function* blankRuns(table: Table, r: CellRange, { data }: TableColumn) {
  let source = -1;
  for (let row = r.rowStart; row < r.rowEnd; row++) {
    const slot = table.viewSlot(row);
    if (!data.isNull(slot)) {
      source = slot;
    } else if (source !== -1) {
      const start = row;
      while (row + 1 < r.rowEnd && data.isNull(table.viewSlot(row + 1))) row++;
      yield { start, end: row + 1, source };
    }
  }
}

export function* blankInputs(table: Table, r: CellRange, col: number): Generator<string> {
  const column = table.columns[col]!;
  const { meta } = column;
  for (const { source } of blankRuns(table, r, column)) {
    yield editText(meta, column.data.get(source));
  }
}

export function fillBlanksStep(table: Table, r: CellRange) {
  if (r.rowEnd <= r.rowStart || r.colEnd <= r.colStart) return { step: null, filled: 0 };
  const columns = table.columns.slice(r.colStart, r.colEnd);
  const formula = columns.find((c) => c.meta.formula !== undefined);
  if (formula) throw new EditError(formulaCellMessage(formula.meta.name));
  // 補完前は必ず空欄なので、値の前後を保持せず、変える位置だけを列ごとに1ビットで記録する。
  const length = r.rowEnd - r.rowStart;
  const targets = new Map<TableColumn, Uint8Array>();
  let filled = 0;
  for (const column of columns) {
    let bits: Uint8Array | undefined;
    for (const { start, end } of blankRuns(table, r, column)) {
      bits ??= new Uint8Array(Math.ceil(length / 8));
      for (let i = start - r.rowStart; i < end - r.rowStart; i++) bits[i >>> 3]! |= 1 << (i & 7);
      filled += end - start;
    }
    if (bits) targets.set(column, bits);
  }
  if (!filled) return { step: null, filled: 0 };

  // 絞り込みを変えても元の順でやり直せるよう、実行時の表示順を全列で共有する。
  const slots = new Uint32Array(length);
  for (let i = 0; i < length; i++) slots[i] = table.viewSlot(r.rowStart + i);
  const apply = (undo: boolean) => {
    for (const [{ data }, bits] of targets) {
      for (let i = 1; i < length; i++) {
        if (!(bits[i >>> 3]! & (1 << (i & 7)))) continue;
        const slot = slots[i]!;
        data.set(slot, undo ? null : data.get(slots[i - 1]!));
        table.touch(slot);
      }
    }
  };
  const bytes = slots.byteLength + targets.size * Math.ceil(length / 8);
  const undo = () => apply(true);
  const redo = () => apply(false);
  try {
    redo();
  } catch (e) {
    undo();
    throw e;
  }
  return { step: { bytes, undo, redo }, filled };
}

export function* seriesInputs(table: Table, r: CellRange, col: number): Generator<string> {
  const { meta, data } = table.columns[col]!;
  if (r.rowEnd <= r.rowStart || r.rowEnd >= table.viewCount()) return;
  const source = [];
  for (let row = r.rowStart; row < r.rowEnd; row++) source.push(data.value(table.viewSlot(row)));
  try {
    const series = makeSeries(meta, source);
    for (let row = r.rowEnd; row < table.viewCount(); row++) {
      const value = series.at(row - r.rowEnd);
      if (value !== null && data.value(table.viewSlot(row)) !== value) yield editText(meta, value);
    }
  } catch (e) {
    if (e instanceof SeriesError) throw new EditError(e.message);
    throw e;
  }
}

export function fillDownStep(table: Table, r: CellRange, overwrite: boolean) {
  const shown = table.viewCount();
  if (r.rowEnd <= r.rowStart || r.colEnd <= r.colStart) throw new EditError(msg.workbook.fillChooseCells);
  if (r.rowEnd >= shown) throw new EditError(msg.workbook.fillNoRowsBelow);
  const columns = table.columns.slice(r.colStart, r.colEnd);
  const formula = columns.find((c) => c.meta.formula !== undefined);
  if (formula) throw new EditError(formulaCellMessage(formula.meta.name));
  const sourceSlots: number[] = [];
  for (let row = r.rowStart; row < r.rowEnd; row++) sourceSlots.push(table.viewSlot(row));
  if (columns.every((c) => sourceSlots.every((slot) => c.data.isNull(slot)))) {
    throw new EditError(msg.workbook.fillNoValues);
  }
  // 上書きする値のあるセルを数える
  let existing = 0;
  for (const { data } of columns) {
    for (let row = r.rowEnd; row < shown; row++) if (!data.isNull(table.viewSlot(row))) existing++;
  }
  if (existing > 0 && !overwrite) return { step: null, result: { filled: 0, overwrite: existing } };
  const changes = new CellChanges(table);
  try {
    for (const { meta, data } of columns) {
      const series = makeSeries(meta, sourceSlots.map((slot) => data.value(slot)));
      for (let row = r.rowEnd, k = 0; row < shown; row++, k++) {
        const slot = table.viewSlot(row);
        const value = series.at(k);
        if (data.value(slot) !== value) changes.record(data, slot, value);
      }
    }
  } catch (e) {
    changes.undo();
    if (e instanceof SeriesError) throw new EditError(e.message);
    throw e;
  }
  const filled = (shown - r.rowEnd) * columns.length;
  const step = changes.size > 0 ? combine([changes]) : null;
  return { step, result: { filled, overwrite: 0 } };
}
