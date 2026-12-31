import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { categoryColumns, chartDays, createCounter, parseCommits, statePerHour, toCsv, writeChart,
  type Commit, type Snapshot } from "./core.ts";

const root = resolve(import.meta.dirname, "../..");
const names = { bluut: "Bluut", vleet: "Vleet", common: "共通部分" };
type Scope = keyof typeof names;
const scopes = Object.keys(names) as Scope[];

// アプリ固有の素材や部品は配置場所にかかわらずそのアプリに一度だけ計上する。
export function scopePath(scope: Scope, path: string): string | null {
  const app = /^apps\/(bluut|vleet)\/(.+)$/.exec(path);
  if (app) return scope === app[1] ? app[2]! : null;
  if (!path.startsWith("packages/")) return null;
  const owner = /^packages\/(?:icons|branding)\/(bluut|vleet)\//.exec(path)?.[1] ?? "common";
  if (owner !== scope) return null;
  if (path.startsWith("packages/branding/") || path.endsWith("/package.json")) return path;
  return "src/" + path;
}

function history() {
  const log = (...args: string[]) => parseCommits(execFileSync("git", [
    "log", "--first-parent", "--format=%cd %h", "--date=format-local:%Y-%m-%d %H:%M:%S", ...args,
  ], { cwd: root, encoding: "utf8", env: { ...process.env, TZ: "Asia/Tokyo" } }));
  // 統合時の第1親が Bluut、第2親が Vleet。統合後は同じ系列を使う。
  const merge = log("--", "apps/vleet")[0]?.commit;
  if (!merge || merge !== log("--", "apps/bluut")[0]?.commit) {
    throw Error("統合履歴が見つかりません。office の develop と過去の履歴が必要です。");
  }
  const office = log(merge + "^1..HEAD");
  return {
    integrated: new Set(office.map(row => row.commit)),
    bluut: [...log(merge + "^1"), ...office],
    vleet: [...log(merge + "^2"), ...office],
    common: office,
  };
}

type Series = Record<Scope, Snapshot[]>;
export function compare(series: Series, appOnly: boolean) {
  const timeline = new Map<string, Map<Scope, Snapshot>>();
  for (const scope of scopes) {
    for (const point of series[scope]) {
      if (!timeline.has(point.time)) timeline.set(point.time, new Map());
      timeline.get(point.time)!.set(scope, point);
    }
  }
  const rows = [...timeline.keys()].sort().map(time => {
    const points = timeline.get(time)!;
    const commits = [...new Set([...points.values()].map(row => row.commit))].join(" / ");
    return [time, commits, ...scopes.flatMap(scope => {
      const totals = points.get(scope)?.totals;
      if (!totals) return [0, 0];
      if (appOnly) return [totals.app.files, totals.app.lines];
      return Object.values(totals).reduce(([f, l], count) =>
        [f + count.files, l + count.lines] as [number, number], [0, 0] as [number, number]);
    })];
  });
  return { labels: Object.values(names), rows };
}

async function main() {
  const now = new Date();
  const japan = new Date(now.getTime() + 9 * 3600000);
  const today = japan.toISOString().slice(0, 10);
  const commits = history();
  const out = resolve(root, "out");
  mkdirSync(out, { recursive: true });
  const daily = {} as Series;
  const hourly = {} as Series;
  for (const scope of scopes) {
    const count = createCounter(root, (path, sha) => commits.integrated.has(sha) ? scopePath(scope, path) : path);
    async function collect(points: Commit[]) {
      const result: Snapshot[] = [];
      for (const point of points) result.push(await count(point));
      return result;
    }
    daily[scope] = await collect(chartDays(commits[scope], today));
    hourly[scope] = await collect(statePerHour(commits[scope], today, japan.getUTCHours()));
    writeFileSync(out + "/" + scope + "-detail.csv", toCsv(daily[scope]));
    writeFileSync(out + "/" + scope + "-today-detail.csv", toCsv(hourly[scope]));
  }

  const views = { stats: "全体", code: "アプリ本体のみ", ...names };
  const file = (key: string, hour: boolean) => key + (hour ? "-today" : "");
  for (const hourlyView of [false, true]) {
    const series = hourlyView ? hourly : daily;
    for (const [key, label] of Object.entries(views)) {
      const data = key === "stats" || key === "code" ? compare(series, key === "code")
        : categoryColumns(series[key as Scope]);
      const link = (k: string, text: string, hour: boolean) =>
        '<a href="' + file(k, hour) + '.html"' + (key === k && hour === hourlyView ? ' aria-current="page"' : '') + '>' + text + '</a>';
      const nav = '<nav>' + Object.entries(views).map(([k, text]) => link(k, text, hourlyView)).join("")
        + link(key, hourlyView ? "日別に戻る" : "今日の時間別", !hourlyView) + '</nav>';
      writeChart(out + "/" + file(key, hourlyView), "office ｜ " + label, data, nav, hourlyView);
    }
  }
  console.log("\n" + out + "/stats.html");
  for (const scope of scopes) {
    const totals = daily[scope].at(-1)!.totals;
    console.log(names[scope], Object.values(totals).reduce((n, c) => n + c.lines, 0), "行（本体", totals.app.lines, "行）");
  }

  // HTML と CSV は Node と Git だけで生成できる。画像には既存の Chromium を利用する。
  const require = createRequire(resolve(root, "apps/bluut/app/web/package.json"));
  try {
    const { chromium } = require("@playwright/test");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1140, height: 960 }, deviceScaleFactor: 2 });
      for (const name of ["stats", "stats-today"]) {
        await page.goto(new URL("../../out/" + name + ".html", import.meta.url).href);
        await page.locator("#graphs svg").first().waitFor({ timeout: 5000 });
        await page.locator("#picture").screenshot({ path: out + "/" + name + ".png" });
      }
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.warn("PNG の生成を省略しました。", error);
  }
}

if (import.meta.main) await main();
