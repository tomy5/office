import { expect, it } from "vitest";
import { pastedCells, rememberCopy } from "./cellClipboard";

it("同じタブで直近の識別子と範囲全体が一致した場合だけ元の精度を使う", () => {
  const html = '<pre data-bluut-copy="a">¥101\n¥102</pre>';
  const text = "¥101\n¥102";
  const exact = "¥100.5\n¥102";
  rememberCopy("a", { text, exact });
  expect(pastedCells("¥101\r\n¥102", html)).toBe(exact);
  expect(pastedCells("¥101\n¥103", html)).toBe("¥101\n¥103");
  expect(pastedCells(text, "")).toBe(text);
  rememberCopy("b", { text, exact: "¥101.1\n¥102" });
  expect(pastedCells(text, html)).toBe(text);
});

it("通貨列の情報は識別子と表示文字の両方が一致したときだけ使う", () => {
  const source = { columns: [true, false], transposed: true };
  const html = '<pre data-bluut-copy="amount"></pre>';
  const text = "¥33\n備考";
  const exact = "¥33.3333333333333\n備考";
  rememberCopy("amount", { text, exact, source });
  expect(pastedCells(text, html)).toEqual({ text: exact, source });
  expect(pastedCells(text, "")).toBe(text);
  expect(pastedCells("¥34", html)).toBe("¥34");
});
