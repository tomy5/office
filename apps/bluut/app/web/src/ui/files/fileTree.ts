import { inputDirectory, listDirectory, pickBrowserFolder, type BrowserDirectory, type InputDirectory, type InputFile } from "@office/core/files";
import type { OpenedFile } from "./fileAccess";
import { formatOfName } from "./localFile";

export type Folder = { name: string; list(): Promise<Entry[]> };
export type Entry = Folder | { name: string; open(): Promise<OpenedFile> };

const order = new Intl.Collator(undefined, { numeric: true });
const supported = (name: string) => formatOfName(name) !== null || /\.txt$/i.test(name);

type TreeEntry = BrowserDirectory | InputDirectory | FileSystemFileHandle | InputFile;

function folder(handle: BrowserDirectory | InputDirectory): Folder {
  return {
    name: handle.name,
    async list() {
      const entries = await listDirectory<TreeEntry>(handle, child => child.kind === "directory" || supported(child.name), order);
      return entries.map(child => child.kind === "directory" ? folder(child) : {
        name: child.name,
        open: async () => ({ file: await child.getFile(), handle: "isSameEntry" in child ? child : null }),
      });
    },
  };
}

export function pickFolder(): Promise<Folder> | null {
  if (window.bluutFiles) return null;
  return pickBrowserFolder()?.then(folder) ?? null;
}

export function selectedFolder(files: File[]): Folder | null {
  const root = inputDirectory(files, supported);
  return root && folder(root);
}
