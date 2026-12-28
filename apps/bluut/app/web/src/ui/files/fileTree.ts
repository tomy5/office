import type { OpenedFile } from "./fileAccess";
import { formatOfName } from "./localFile";

export type Folder = { name: string; list(): Promise<Entry[]> };
export type Entry = Folder | { name: string; open(): Promise<OpenedFile> };

const order = new Intl.Collator(undefined, { numeric: true });
const supported = (name: string) => formatOfName(name) !== null || /\.txt$/i.test(name);

function sorted(entries: Entry[]) {
  return entries.sort((a, b) => Number("list" in b) - Number("list" in a) || order.compare(a.name, b.name));
}

type Directory = {
  kind: "directory";
  name: string;
  values(): AsyncIterable<Directory | FileSystemFileHandle>;
};
type Picker = { showDirectoryPicker?: (options: { mode: "read" }) => Promise<Directory> };

// フォルダーを展開するまで子を列挙せず、ファイルを開くまで内容を読まない。
function folder(handle: Directory): Folder {
  return {
    name: handle.name,
    async list() {
      const entries: Entry[] = [];
      for await (const child of handle.values()) {
        if (child.kind === "directory") entries.push(folder(child));
        else if (supported(child.name)) {
          entries.push({ name: child.name, open: async () => ({ file: await child.getFile(), handle: child }) });
        }
      }
      return sorted(entries);
    },
  };
}

export function pickFolder(): Promise<Folder> | null {
  const picker = window as Picker;
  if (window.bluutFiles || !picker.showDirectoryPicker) return null;
  return picker.showDirectoryPicker({ mode: "read" }).then(folder);
}

// フォルダーのハンドルを使えない環境では、選択時の相対パスから階層を復元する。
export function selectedFolder(files: File[]): Folder | null {
  const name = files[0]?.webkitRelativePath.split("/")[0];
  if (!name) return null;
  type Branch = { folders: Map<string, Branch>; entries: Entry[] };
  const branch = (): Branch => ({ folders: new Map(), entries: [] });
  const root = branch();
  for (const file of files) {
    if (!supported(file.name)) continue;
    let parent = root;
    for (const part of file.webkitRelativePath.split("/").slice(1, -1)) {
      const existing = parent.folders.get(part);
      const child = existing ?? branch();
      if (!existing) {
        parent.folders.set(part, child);
        parent.entries.push({ name: part, list: async () => sorted(child.entries) });
      }
      parent = child;
    }
    parent.entries.push({ name: file.name, open: async () => ({ file, handle: null }) });
  }
  return { name, list: async () => sorted(root.entries) };
}
