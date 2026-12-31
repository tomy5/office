// Git の履歴から日別グラフと日別・時間別の詳細 CSV を out/ に出力する。
// 集計時点と対象は docs/design/architecture.md を参照。

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDate } from "../packaging/buildDate.ts";

import { groups, LANGUAGES, parseCommits, chartDays, lastPerDay, localDate, statePerHour,
  toCsv, createCounter, categoryColumns, writeChart, type Count, type Commit, type Snapshot } from "../../../../../../tools/metrics/core.ts";
export * from "../../../../../../tools/metrics/core.ts";

type Group = keyof typeof groups;

async function writeCharts(prefix: string, days: Snapshot[]) {
  if (!days.length) return;
  const html = writeChart(prefix, "Bluut", categoryColumns(days));
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ headless: true }).catch((cause: unknown) => {
    throw new Error("PNG を生成できません。Playwright の Chromium を npx playwright install chromium で準備してください。", { cause });
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1140, height: 960 }, deviceScaleFactor: 2 });
    await page.setContent(html);
    await page.locator("svg").first().waitFor({ timeout: 5000 });
    await page.locator("#picture").screenshot({ path: prefix + ".png" });
    console.log(`日別グラフの画像を出力しました：${prefix}.png`);
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  const root = resolve(fileURLToPath(new URL("../../../../", import.meta.url)));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 1 << 30 });
  const prefix = git("rev-parse", "--show-prefix").trim();
  // 統合後は Bluut に差分がある履歴だけをたどる。統合コミットの第1親が元の Bluut。
  const integrated = new Set<string>();
  function history(chart: boolean) {
    const log = (...args: string[]) => parseCommits(execFileSync("git", [
      "log", "--format=%cd %h", "--date=format-local:%Y-%m-%d %H:%M:%S",
      ...(chart ? ["--first-parent"] : []), ...args,
    ], { cwd: root, encoding: "utf8", env: chart ? { ...process.env, TZ: "Asia/Tokyo" } : process.env }));
    if (!prefix) return log();
    const recent = log("--", ".");
    for (const item of recent) integrated.add(item.commit);
    const first = recent[0];
    if (!first || !git("show", "-s", "--format=%P", first.commit).trim()) return recent;
    return [...log(first.commit + "^1"), ...recent];
  }
  const commits = history(false);
  const count = createCounter(root, path => path, commit =>
    integrated.has(commit) ? commit + ":" + prefix.slice(0, -1) : commit);
  const countAll = async (targets: Commit[]): Promise<Snapshot[]> => {
    const rows: Snapshot[] = [];
    for (const target of targets) rows.push(await count(target));
    return rows;
  };
  const days = await countAll(lastPerDay(commits));
  const now = new Date();
  const hours = await countAll(statePerHour(commits, localDate(now), now.getHours()));
  mkdirSync(`${root}/out`, { recursive: true });
  writeFileSync(`${root}/out/stats.csv`, toCsv(days));
  writeFileSync(`${root}/out/stats-today.csv`, toCsv(hours));
  process.stdout.write(`\r${days.length}日分を ${root}/out/stats.csv に書きました\n`);
  console.log(hours.length > 0 ? `今日の${hours.length}時間分を ${root}/out/stats-today.csv に書きました` : `今日のコミットはまだないので、${root}/out/stats-today.csv は見出しだけです`);
  const last = days.at(-1);
  if (last) {
    const show = (label: string, c: Count) => `${label} ${c.files}ファイル・${c.lines}行`;
    console.log(`${last.time}：` + (Object.keys(groups) as Group[]).map(k => show(groups[k], last.totals[k])).join("、"));
    console.log(`言語別：` + LANGUAGES.filter((l) => last.languages[l.id].files > 0).map((l) => show(l.label, last.languages[l.id])).join("、"));
  }
  // マージ前の別ブランチの作業を、その日の本体の状態として表示しない。
  const today = buildDate(now);
  await writeCharts(root + "/out/stats-categories", await countAll(chartDays(history(true), today)));
}

if (import.meta.main) {
  main().catch((e: unknown) => {
    console.error(`\n数えられませんでした：${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
