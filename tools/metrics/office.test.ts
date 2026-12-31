import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, scopePath } from "./office.ts";
import { classify, type Snapshot } from "./core.ts";

test("アプリ固有ファイルと共通部分は重複しない", () => {
  for (const [path, owner] of [
    ["apps/bluut/app/web/src/shared/types.ts", "bluut"],
    ["apps/vleet/app/web/src/ui/view.tsx", "vleet"],
    ["packages/icons/bluut/index.tsx", "bluut"],
    ["packages/branding/vleet/index.ts", "vleet"],
    ["packages/icons/common/index.tsx", "common"],
    ["packages/search/pattern.ts", "common"],
    ["packages/office/controls.tsx", "common"],
    ["tools/export.mjs", null],
  ] as const) {
    const scopes = (["bluut", "vleet", "common"] as const).filter(s => scopePath(s, path));
    assert.deepEqual(scopes, owner ? [owner] : [], path);
  }
  assert.equal(classify("app/web/tests/workspace.test.html"), "unit");
  assert.equal(classify("app/web/pwa/sw.js"), "app");
  assert.equal(classify("app/web/public/vendor/REACT-LICENSES.txt"), null);
  assert.equal(classify("licenses/EDITOR-LICENSES.txt"), null);
  assert.equal(classify("public/vendor/THIRD-PARTY.txt"), null);
  assert.equal(classify("vendor/markdown-it.min.js"), null);
});

test("統合前は各履歴の時点を保持し、統合後は同じコミットを一度だけ表示する", () => {
  function point(time: string, commit: string): Snapshot {
    return { time, commit, totals: { app: { files: 2, lines: 9 }, docs: { files: 1, lines: 4 } } } as Snapshot;
  }
  const merged = point("03", "ccc");
  const data = { bluut: [point("01", "aaa"), point("02", "aaa"), merged],
    vleet: [point("02", "bbb"), merged], common: [merged] };
  assert.deepEqual(compare(data, false).rows, [
    ["01", "aaa", 3, 13, 0, 0, 0, 0],
    ["02", "aaa / bbb", 3, 13, 3, 13, 0, 0],
    ["03", "ccc", 3, 13, 3, 13, 3, 13],
  ]);
  assert.deepEqual(compare(data, true).rows[2], ["03", "ccc", 2, 9, 2, 9, 2, 9]);
});
