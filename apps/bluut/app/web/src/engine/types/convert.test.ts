import { expect, it } from "vitest";
import { meta, testTable } from "../../../tests/unit/engine/tableFixtures";
import { DEFAULT_FORMAT, type ColumnFormat, type ColumnType } from "../../shared/schema";
import { Workbook } from "../workbook";
import { convertColumn } from "./convert";
import { daysFromYmd, parseDatetime, parseCurrency } from "./values";

const ctx = { currentYear: 2026 };

function book(type: ColumnType, values: (string | number)[], format: Partial<ColumnFormat> = {}) {
  const wb = new Workbook(() => ctx);
  wb.addTable(testTable("t1", "表", [[meta("c1", "値", type, { format: { ...DEFAULT_FORMAT, ...format } }), values]]));
  return wb;
}

it.each([
  ["JPY", "€20"], ["JPY", "$12.50"], ["EUR", "¥500"], ["USD", "$5円"],
] as const)("指定した通貨 %s と異なる入力 %s は拒否し、元の金額を残す", (currency, input) => {
  const wb = book("currency", [100], { currency });
  expect(() => wb.setCell("t1", 0, "c1", input)).toThrow("通貨");
  expect(wb.table("t1").columns[0]!.data.get(0)).toBe(100);
});

it("貼り付けは通貨が一致しないセルだけを拒否する", () => {
  const wb = book("currency", [100, 200, 300, 400]);
  expect(wb.pasteCells("t1", 0, 0, [["€20"], ["¥5円"], ["$5円"], ["15"]])).toMatchObject({ rejected: 2, applied: 2 });
  expect(wb.table("t1").readRows(0, 4)).toEqual([["¥100", "¥5", "¥300", "¥15"]]);
});

it("定数にも指定した通貨と異なる金額を入力できない", () => {
  const wb = book("currency", [100]);
  const id = wb.addConstant();
  expect(() => wb.updateConstant(id, { type: "currency", currency: "EUR", value: "¥500" })).toThrow("通貨");
});

it("通貨記号と円の矛盾は推定時にも受け付けない", () => {
  expect(parseCurrency("$5円", true)).toBeNull();
  expect(parseCurrency("￥5円", true)?.value).toBe(5);
});

it("通貨への型変更では桁を丸める場合も異なる通貨を失敗として数える", () => {
  const wb = book("text", ["$20", "€30", "¥100", "$5円", "€0.12345678912", "50円", "5", "¥0.12345678912"]);
  expect(wb.previewTypeChange("t1", "c1", "currency")).toMatchObject({ failures: 4, rounded: 1 });
});

it.each<[ColumnType, Partial<ColumnFormat>, number[], string[]]>([
  ["date", { datePattern: "yyyy" }, [daysFromYmd(2024, 12, 5)!], ["2024-12-05"]],
  ["datetime", {}, [parseDatetime("2026-12-05 09:30:15", ctx)!], ["2026-12-05 09:30:15"]],
  ["number", { decimals: 0 }, [1.234, 1.4], ["1.234", "1.4"]],
  ["number", { decimals: 0, percent: true }, [0.12345], ["12.345%"]],
  ["currency", {}, [100.5, -100.5], ["¥100.5", "-¥100.5"]],
])("%s をテキストや選択肢にするとき表示で省略された桁を保持する", (type, format, values, expected) => {
  const table = book(type, values, format).table("t1");
  const text = convertColumn(table, 0, "text", ctx);
  expect(values.map((_, i) => text.data.get(i))).toEqual(expected);
  const choices = convertColumn(table, 0, "choice", ctx);
  expect(choices.meta.options.map(o => o.label)).toEqual(expected);
  expect(choices.failures).toBe(0);
  expect(values.map((_, i) => choices.data.get(i))).toEqual(choices.meta.options.map(o => o.id));
});
