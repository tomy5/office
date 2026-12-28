import { msg } from "../../shared/i18n";
import { TYPE_LABELS, type ColumnMeta } from "../../shared/schema";
import { FormulaError, todayDays } from "../formula/compile";
import { referencedNames } from "../formula/parse";
import { checkFormula, checkSummaryFormula, dependentsOf, foreignUsersOf } from "../formula/recalc";
import { updateChoiceFilters } from "../query/filterPresets";
import { swapBytes, type Column } from "../store/column";
import type { BookConstant } from "../store/constant";
import type { Table, TableColumn } from "../store/table";
import { EditError, restoreMeta, type Step } from "./steps";

export function changeTypeStep(
  { tables, constants }: { tables: readonly Table[]; constants: readonly BookConstant[] },
  table: Table, column: TableColumn, meta: ColumnMeta, data: Column,
): Step {
  const before = { meta: column.meta, data: column.data };
  const after = { meta, data };
  const type = meta.type;
  const apply = (state: { meta: ColumnMeta; data: Column }) => {
    restoreMeta(column, state.meta, state === before ? after.meta.width : before.meta.width);
    column.data = state.data;
  };
  apply(after);
  // この列を使っている数式が成り立たなくなるなら、型を変えない
  const today = todayDays();
  for (const id of dependentsOf(table, column.meta.id)) {
    const user = table.columns.find((c) => c.meta.id === id)!;
    try {
      checkFormula(table, user, user.meta.formula!, today, constants, tables);
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e;
      apply(before);
      throw new EditError(msg.workbook.typeUsedInFormula(column.meta.name, user.meta.name, TYPE_LABELS[type], e.message));
    }
  }
  // ほかのテーブルの数式（LOOKUP・EXISTS）が成り立たなくなるときも変えない
  for (const user of foreignUsersOf(tables, table, column.meta.id)) {
    try {
      if (user.column.meta.formula !== undefined) checkFormula(user.table, user.column, user.column.meta.formula, today, constants, tables);
      if (user.column.meta.summaryFormula !== undefined) checkSummaryFormula(user.table, user.column.meta.summaryFormula, today, constants, tables);
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e;
      apply(before);
      throw new EditError(msg.workbook.typeUsedInOtherTable(column.meta.name, user.table.name, user.column.meta.name, TYPE_LABELS[type], e.message));
    }
  }
  for (const user of table.columns) {
    if (user.meta.summaryFormula === undefined || !referencedNames(user.meta.summaryFormula).includes(column.meta.name)) continue;
    try {
      checkSummaryFormula(table, user.meta.summaryFormula, today, constants, tables);
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e;
      apply(before);
      throw new EditError(msg.workbook.typeUsedInSummary(column.meta.name, user.meta.name, TYPE_LABELS[type], e.message));
    }
  }
  const filters = updateChoiceFilters(table, before.meta, after.meta);
  return {
    bytes: swapBytes(before.data, after.data),
    undo: () => { apply(before); filters?.undo(); },
    redo: () => { apply(after); filters?.redo(); },
  };
}
