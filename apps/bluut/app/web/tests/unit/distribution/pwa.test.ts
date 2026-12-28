import { onLaunchFiles, registerWebApp } from "@office/core/pwa";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

test("PWA の関連付けではフォルダを除いてファイルを元の順で受け渡す", () => {
  const setConsumer = vi.fn();
  const open = vi.fn();
  vi.stubGlobal("window", { launchQueue: { setConsumer } });
  onLaunchFiles(open);
  const consume = setConsumer.mock.calls[0]![0];
  const files = [{ kind: "file", name: "A" }, { kind: "file", name: "B" }];
  consume({ files: [{ kind: "directory" }] });
  consume({ files: [{ kind: "directory" }, ...files] });
  expect(open).toHaveBeenCalledExactlyOnceWith(files);
});

test("オフライン対応後、新版を待機中と通知し、自動では切り替えない", async () => {
  const status = vi.fn();
  const registration = Object.assign(new EventTarget(), {
    active: { state: "activated" },
    installing: new EventTarget(),
    waiting: null as EventTarget | null,
  });
  const register = vi.fn(async () => registration);
  vi.stubGlobal("window", { isSecureContext: true });
  vi.stubGlobal("navigator", { serviceWorker: { register, ready: Promise.resolve(registration) } });
  await registerWebApp("./", status);
  expect(register).toHaveBeenCalledExactlyOnceWith("./sw.js", { scope: "./", updateViaCache: "none" });
  expect(status).toHaveBeenNthCalledWith(1, "preparing");
  expect(status).toHaveBeenLastCalledWith("ready");
  registration.installing = new EventTarget();
  registration.dispatchEvent(new Event("updatefound"));
  registration.waiting = registration.installing;
  registration.installing.dispatchEvent(new Event("statechange"));
  expect(status).toHaveBeenLastCalledWith("waiting");
});

test("安全なコンテキスト以外では登録を試みない", async () => {
  vi.stubGlobal("window", { isSecureContext: false });
  const status = vi.fn();
  await registerWebApp("./", status);
  expect(status).toHaveBeenCalledExactlyOnceWith("unsupported");
});
