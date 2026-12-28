import { msg } from "../../shared/i18n";
import { decodeWebAddress } from "../../shared/links";
import type { CellRange } from "../../shared/protocol";
import type { Table } from "../store/table";
import { CellChanges } from "./cells";
import { combine } from "./steps";

export function* decodedInputs(table: Table, r: CellRange, col: number): Generator<string> {
  const { meta, data } = table.columns[col]!;
  if (meta.type !== "text") return;
  for (let row = r.rowStart; row < r.rowEnd; row++) {
    const slot = table.viewSlot(row);
    if (data.isNull(slot)) continue;
    const result = decodeWebAddress(data.get(slot) as string);
    if (result !== "unchanged" && result !== "failed") yield result;
  }
}

export function decodeUrlsStep(table: Table, r: CellRange) {
  const changes = new CellChanges(table);
  let failed = 0;
  let firstFailed: string | null = null;
  for (let c = r.colStart; c < r.colEnd; c++) {
    const { meta, data } = table.columns[c]!;
    if (meta.type !== "text" || meta.formula !== undefined) continue;
    for (let row = r.rowStart; row < r.rowEnd; row++) {
      const slot = table.viewSlot(row);
      if (data.isNull(slot)) continue;
      const result = decodeWebAddress(data.get(slot) as string);
      if (result === "unchanged") continue;
      if (result === "failed") {
        failed++;
        firstFailed ??= msg.workbook.cellAt((table.viewPosition(row) + 1).toLocaleString("ja-JP"), meta.name);
        continue;
      }
      changes.record(data, slot, result);
    }
  }
  const step = changes.size > 0 ? combine([changes]) : null;
  return { step, result: { decoded: changes.size, failed, firstFailed } };
}
