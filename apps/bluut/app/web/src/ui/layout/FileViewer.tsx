import { memo, useEffect, useRef, useState } from "react";
import { msg } from "../../shared/i18n";
import type { OpenedFile } from "../files/fileAccess";
import { formatOfName } from "../files/localFile";
import { pickFolder, selectedFolder, type Entry, type Folder } from "../files/fileTree";
import { ChevronDownIcon, ChevronRightIcon, FileIcon, OpenIcon, TableIcon } from "../components/icons";
import { SectionToggle } from "./SectionToggle";

// ドラッグ中にファイル名や内容を他のアプリへ渡さず、ドロップ時にだけ読む。
export const VIEWER_DRAG = "application/x-bluut-viewer-entry";
export type ViewerFile = Extract<Entry, { open: unknown }>;
type DragProps = { onDragFile: (entry: ViewerFile | null) => void };
type Props = DragProps & {
  current: string | undefined;
  path: string;
  onOpen: (read: ViewerFile["open"], key: string) => Promise<void>;
};

// フォーカス移動だけでは一覧を再描画しない。閉じた階層の子は DOM から外しておく。
function navigate(event: React.KeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement) || event.altKey || event.ctrlKey || event.metaKey) return;
  const item = event.target;
  const expanded = item.getAttribute("aria-expanded");
  const walker = document.createTreeWalker(event.currentTarget, NodeFilter.SHOW_ELEMENT, {
    acceptNode: node => node instanceof HTMLButtonElement ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
  });
  walker.currentNode = item;
  let next: Node | null | undefined;
  switch (event.key) {
    case "ArrowDown": next = walker.nextNode(); break;
    case "ArrowUp": next = walker.previousNode(); break;
    case "ArrowRight":
      if (expanded === "false") item.click();
      else if (expanded === "true") next = item.nextElementSibling?.querySelector("button");
      break;
    case "ArrowLeft":
      if (expanded === "true") item.click();
      else next = item.parentElement?.previousElementSibling;
      break;
    default: return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (next instanceof HTMLButtonElement) next.focus();
}

function FolderView({ folder, onOpen, onDragFile, current, path, depth = 0 }: Props & { folder: Folder; depth?: number }) {
  const [expanded, setExpanded] = useState(depth === 0);
  const touch = useRef(false);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!expanded || entries) return;
    let active = true;
    folder.list().then(
      (items) => { if (active) setEntries(items); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [expanded, entries, folder]);

  return (
    <>
      <button type="button" className="file-entry" aria-expanded={expanded} tabIndex={depth === 0 ? 0 : -1} data-hint={folder.name}
        style={{ paddingLeft: Math.min(depth, 5) * 12 + 4 }}
        onClick={event => {
          event.currentTarget.focus();
          setFailed(false);
          setEntries(null);
          setExpanded(!expanded);
        }}>
        {expanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        <span>{folder.name}</span>
      </button>
      <div hidden={!expanded} aria-busy={expanded && !entries && !failed}>
        {failed && <p role="alert" className="sidebar-empty">{msg.app.folderError}</p>}
        {entries?.length === 0 && <p className="sidebar-empty">{msg.app.noFiles}</p>}
        {entries?.map((entry) => {
          const key = path + "/" + entry.name;
          if ("list" in entry) return (
            <FolderView key={key} folder={entry} onOpen={onOpen} onDragFile={onDragFile} depth={depth + 1} current={current} path={key} />
          );
          const canImport = formatOfName(entry.name) !== "bluut";
          const hint = canImport ? msg.app.fileOpenHint : msg.app.bookOpenHint;
          return (
            <button key={key} type="button" className="file-entry" tabIndex={-1}
              data-hint={entry.name + "\n" + hint} aria-description={hint} aria-current={key === current || undefined}
              style={{ paddingLeft: Math.min(depth + 1, 6) * 12 + 4 }}
              draggable={canImport}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "copy";
                event.dataTransfer.setData(VIEWER_DRAG, "import");
                onDragFile(entry);
              }}
              onDragEnd={() => onDragFile(null)}
              onPointerDown={event => { touch.current = event.pointerType === "touch"; }}
              onClick={(event) => {
                event.currentTarget.focus();
                // マウスはダブルクリック、タッチ・キーボード・支援技術は1回で開く。
                if (event.detail === 0 || (touch.current && event.detail === 1)) void onOpen(entry.open, key);
              }}
              onDoubleClick={() => { if (!touch.current) void onOpen(entry.open, key); }}>
              <TableIcon size={14} /><span>{entry.name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// 同名の別フォルダーを選び直した場合も、以前の印を引き継がない。
let folderRevision = 0;

// 表のスクロールやセルの選択で一覧全体を描き直さない。表示言語の変更には追従する。
export const FileViewer = memo(function FileViewer({ onOpen, onDragFile, current }: DragProps & {
  current: string | undefined;
  onOpen: (picked: OpenedFile) => Promise<void>;
  locale: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [root, setRoot] = useState<{ folder: Folder; revision: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [alternate, setAlternate] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(false);

  async function open(read: () => Promise<OpenedFile>, viewerKey: string) {
    if (pending.current) return;
    pending.current = true;
    setFailed(false);
    try {
      await onOpen({ ...(await read()), viewerKey });
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
    }
  }

  function show(folder: Folder) {
    setAlternate(false);
    setRoot({ folder, revision: ++folderRevision });
    setExpanded(true);
    setFailed(false);
  }

  async function choose() {
    try {
      const picked = pickFolder();
      if (picked) show(await picked);
      else input.current?.click();
    } catch (error) {
      // 保護された場所の選択とキャンセルは同じ AbortError。別の選択画面は自動で開かない。
      setAlternate(true);
      setFailed(!(error instanceof DOMException && error.name === "AbortError"));
      setExpanded(true);
    }
  }

  return (
    <div className="file-viewer">
      <div className="sidebar-heading">
        <SectionToggle expanded={expanded} onToggle={() => setExpanded(!expanded)}>
          <FileIcon />{msg.ribbon.tabs.file}
        </SectionToggle>
        <button type="button" className="btn icon" data-hint={msg.app.chooseFolder}
          aria-label={msg.app.chooseFolder} onClick={choose}>
          <OpenIcon size={16} />
        </button>
      </div>
      <input type="file" hidden multiple ref={input} {...{ webkitdirectory: "" }}
        onChange={(event) => {
          const folder = selectedFolder(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
          if (folder) show(folder);
        }} />
      <div className="file-tree" hidden={!expanded}>
        {failed && <p role="alert" className="sidebar-empty">{msg.app.folderError}</p>}
        {!root && !alternate && <p className="sidebar-empty">{msg.app.noFolder}</p>}
        {alternate && (
          <button type="button" className="file-entry" onClick={() => input.current?.click()}>
            {msg.app.chooseFolderAlternate}
          </button>
        )}
        {root && (
          <div key={root.revision} className="file-entries" onKeyDown={navigate}
            onFocus={event => {
              const previous = event.currentTarget.querySelector<HTMLButtonElement>('button[tabindex="0"]');
              if (previous) previous.tabIndex = -1;
              event.target.tabIndex = 0;
            }}>
            <FolderView current={current} path={String(root.revision)} folder={root.folder} onOpen={open} onDragFile={onDragFile} />
          </div>
        )}
      </div>
    </div>
  );
});
