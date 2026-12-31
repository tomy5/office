import { buildServiceWorker } from "@office/core/pwa-worker";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";

test("更新処理は開いている画面に必要な旧版キャッシュを消さない", async () => {
  const scope = "https://example.org/tools/bluut/";
  const old = "bluut-" + scope + "::previous";
  const deleted: string[] = [];
  let activate!: (event: { waitUntil: (p: Promise<void>) => void }) => void;
  let message!: (event: { data: string; waitUntil: (p: Promise<void>) => void }) => void;
  let readers: Response | undefined;
  let clients = [{ id: "old-tab", url: scope }];
  const cache = {
    match: async (url: string) => url === scope ? new Response("previous") : readers?.clone(),
    put: async (_url: string, value: Response) => { readers = value; },
  };
  runInNewContext(buildServiceWorker("src/pwa/sw.js", [""]).source, {
    URL, Response,
    self: {
      registration: { scope },
      clients: { claim: async () => {}, matchAll: async () => clients },
      addEventListener(name: string, fn: typeof activate | typeof message) {
        if (name === "activate") activate = fn as typeof activate;
        if (name === "message") message = fn;
      },
    },
    caches: {
      keys: async () => [old],
      match: async (url: string, options: { cacheName: string }) => {
        expect(options.cacheName).toBe(old);
        return cache.match(url);
      },
      open: async () => cache,
      delete: async (name: string) => deleted.push(name),
    },
  });
  async function update() {
    let done!: Promise<void>;
    activate({ waitUntil(p) { done = p; } });
    await done;
  }
  await update();
  expect(deleted).not.toContain(old);
  // さらに更新されても、あとから開いたタブは旧版の寿命を延ばさない。
  clients.push({ id: "new-tab", url: scope });
  await update();
  expect(deleted).not.toContain(old);
  // 遷移直後には旧タブがまだ見えても、読み込み後の再確認で閉じていれば回収する。
  async function loaded() {
    let done!: Promise<void>;
    message({ data: "bluut:collect-caches", waitUntil(p) { done = p; } });
    await done;
  }
  await loaded();
  expect(deleted).not.toContain(old);
  clients = clients.slice(1);
  await loaded();
  expect(deleted).toEqual([old]);
});

test("配布物が欠けている版には切り替えず、旧画面の記録を残す", async () => {
  const scope = "https://example.org/tools/bluut/";
  const files = ["", "assets/worker.js", "missing.js"];
  const actions: string[] = [];
  let install!: (event: { waitUntil: (p: Promise<void>) => void }) => void;
  runInNewContext(buildServiceWorker("src/pwa/sw.js", files).source, {
    URL, Request,
    self: {
      registration: { scope },
      skipWaiting: () => actions.push("activate"),
      addEventListener(name: string, fn: typeof install) {
        if (name === "install") install = fn;
      },
    },
    caches: {
      open: async () => ({
        addAll: async (requests: Request[]) => {
          expect(requests.map(request => request.url)).toEqual(files.map(file => scope + file));
          expect(requests.every(request => request.cache === "reload")).toBe(true);
          throw new Error("missing.js");
        },
        delete: () => actions.push("delete"),
      }),
    },
  });
  let done!: Promise<void>;
  install({ waitUntil(p) { done = p; } });
  await expect(done).rejects.toThrow("missing.js");
  expect(actions).toEqual([]);
});
