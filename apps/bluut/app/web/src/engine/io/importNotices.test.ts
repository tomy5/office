import { expect, it } from "vitest";
import { importCsv, previewCsv } from "./csv/csvLoader";
import { CELL_JPY, CELL_USD, SheetGrid, regionToTable } from "./excel/sheetGrid";
import { importNotices } from "./importNotices";

const ctx = { currentYear: 2026 };

it("円未満の金額を読み込んだ列と件数を知らせ、元の値を保持する", async () => {
  const file = new Blob(["金額,個数\n100.5円,1\n-0.1円,2\n10円,3\n"]);
  const preview = await previewCsv(file, ctx);
  const result = await importCsv(file, preview.columns, { id: "t1", name: "例", ctx });
  expect(result.table.readRows(0, 1)[0]).toEqual(["¥101"]);
  expect(result.table.columns[0]!.data.get(0)).toBe(100.5);
  expect(result.table.columns[0]!.data.get(1)).toBe(-0.1);
  expect(importNotices([result], false)).toEqual({ list: ["「金額」の2件に1円未満の端数があります。表示だけを整数に丸めています"] });
});

it("整数円、ドル、ユーロ、通貨を指定しない小数には円の端数を通知しない", async () => {
  const file = new Blob(["金額,ドル,ユーロ,数量\n100.00円,$1.25,€2.3,0.8\n"]);
  const { columns } = await previewCsv(file, ctx);
  const result = await importCsv(file, columns, { id: "t1", name: "例", ctx });
  expect(importNotices([result], false)).toEqual({ list: [] });
});

it("Excel では円の列ごとに端数を数え、同じ名前の列をテーブル名で区別する", () => {
  const parts = ["売上", "仕入"].map((tableName, index) => {
    const grid = new SheetGrid(tableName, [], false);
    grid.setText(0, 0, "金額");
    grid.setText(0, 1, "ドル");
    grid.set(1, 0, CELL_JPY, 100.5);
    grid.set(2, 0, CELL_JPY, index === 0 ? 10 : -0.5);
    grid.set(1, 1, CELL_USD, 1.25);
    const result = regionToTable(grid, grid.regions()[0]!, { id: `t${index}`, ctx });
    expect(result.table.columns[0]!.data.get(0)).toBe(100.5);
    return { ...result, tableName };
  });
  expect(importNotices(parts, false)).toEqual({ list: ["「売上」の「金額」の1件、「仕入」の「金額」の2件に1円未満の端数があります。表示だけを整数に丸めています"] });
});
