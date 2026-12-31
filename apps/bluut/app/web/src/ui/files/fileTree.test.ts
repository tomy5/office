import { afterEach, expect, it, vi } from "vitest";
import { droppedFiles } from "@office/core/files";
import { pickFolder, selectedFolder } from "./fileTree";

afterEach(() => { vi.unstubAllGlobals(); });

it("相対パスから階層を復元し、対象外のファイルだけの枝を除き、数字順で並べる", async () => {
  const picked = ["図/画像.png", "表10.csv", "明細/表.csv", "表2.CSV", "表.csv"].map(path =>
    Object.defineProperty(new File([path], path.split("/").at(-1)!), "webkitRelativePath", { value: "資料/" + path }));
  const root = selectedFolder(picked);
  expect(root?.name).toBe("資料");
  const entries = await root!.list();
  expect(entries.map(item => item.name)).toEqual(["明細", "表.csv", "表2.CSV", "表10.csv"]);
  const folder = entries[0]!;
  if (!("list" in folder)) throw new Error("明細");
  const [file] = await folder.list();
  if (!file || !("open" in file)) throw new Error("表.csv");
  const opened = await file.open();
  expect(opened.file).toBe(picked[2]);
  expect(opened.handle).toBeNull();
  expect(selectedFolder([])).toBeNull();
});

it("展開まで子を列挙せず、開くときだけ本体を読み、保存用のハンドルを保つ", async () => {
  const file = new File(["表"], "表.csv");
  const handle = { name: file.name, kind: "file", getFile: vi.fn(async () => file), isSameEntry: vi.fn() };
  const child = { name: "明細", kind: "directory", values: vi.fn(async function* () { yield handle; }) };
  vi.stubGlobal("window", { showDirectoryPicker: async () => ({ name: "資料", async *values() { yield child; } }) });
  const root = await pickFolder();
  const [folder] = await root!.list();
  expect(child.values).not.toHaveBeenCalled();
  if (!folder || !("list" in folder)) throw new Error("明細");
  const [item] = await folder.list();
  expect(handle.getFile).not.toHaveBeenCalled();
  if (!item || !("open" in item)) throw new Error("表.csv");
  expect(await item.open()).toEqual({ file, handle });
});

it("複数ドロップは文字列を除き同期的に権限を要求し、拒否されたファイルも読める", async () => {
  const files = [new File([], "1.csv"), new File([], "2.csv")];
  const handle = { kind: "file", name: "1.csv" };
  const first = vi.fn(async () => handle);
  const second = vi.fn(async () => { throw new Error("denied"); });
  const data = { files, items: [{ kind: "string" }, { kind: "file", getAsFileSystemHandle: first },
    { kind: "file", getAsFileSystemHandle: second }] } as unknown as DataTransfer;
  const items = droppedFiles(data);
  expect(first).toHaveBeenCalledOnce();
  expect(second).toHaveBeenCalledOnce();
  expect(items.map(item => item.file)).toEqual(files);
  expect(await Promise.all(items.map(item => item.handle))).toEqual([handle, null]);
  expect(droppedFiles(data, true)).toHaveLength(1);
  expect(second).toHaveBeenCalledOnce();
});
