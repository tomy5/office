import { msg } from "../../shared/i18n";
import { foreignUsersOf } from "../formula/recalc";
import type { Table } from "../store/table";
import { EditError } from "./steps";

/** 集計表を差し替える前に他表の参照を検査し、列 ID と表示設定を引き継ぐ。 */
export function prepareGroupReplacement(tables: readonly Table[], previous: Table, table: Table): void {
  // 他表の式で参照中の列を消したり、異なる型に置き換えたりしない。
  const byName = new Map(table.columns.map(c => [c.meta.name, c]));
  for (const old of previous.columns) {
    const next = byName.get(old.meta.name);
    if (next && next.meta.type === old.meta.type) {
      next.meta.width = old.meta.width;
      continue;
    }
    const users = foreignUsersOf(tables, previous, old.meta.id);
    if (users.length) {
      const names = users.slice(0, 3).map(u => msg.workbook.usedByColumn(u.table.name, u.column.meta.name)).join(msg.workbook.listSeparator);
      throw new EditError(msg.workbook.columnUsedByOtherTables(old.meta.name, users.length, names, users.length > 3));
    }
  }
  // 集計条件を変えたとき、削除した列の絞り込みを別の列に適用しない。
  table.savedFilters = previous.savedFilters;
  table.nextColumnId = previous.nextColumnId;
  const oldByName = new Map(previous.columns.map(c => [c.meta.name, c.meta]));
  for (const column of table.columns) {
    const old = oldByName.get(column.meta.name);
    column.meta.id = old && old.type === column.meta.type ? old.id : table.newColumnId();
  }
  table.rowStripes = previous.rowStripes;
  table.columnStripes = previous.columnStripes;
  table.frozenColumns = Math.min(previous.frozenColumns, table.columns.length);
}
