import { openDatabase, runTransaction } from "@office/core/storage/browser";
import { msg } from "../../shared/i18n";

export type BrowserBook = { name: string; revision: string; time: number };

// 一覧では大きなブックの本体を読まない。更新・削除は版の照合と両ストアの変更を一括で確定する。
async function transact<T>(mode: IDBTransactionMode, start: (
  index: IDBObjectStore, files: IDBObjectStore, done: (result: T) => void, reject: (reason: string) => void,
) => void): Promise<T> {
  const db = await openDatabase("bluut.books:" + new URL(".", location.href).pathname, db => {
    db.createObjectStore("index");
    db.createObjectStore("files");
  }).catch(() => { throw new Error(msg.browserBooks.failure); });
  let reason = msg.browserBooks.failure;
  try {
    return await runTransaction(db, ["index", "files"], mode, tx => {
      let value: T;
      start(tx.objectStore("index"), tx.objectStore("files"), result => { value = result; },
        error => { reason = error; tx.abort(); });
      return () => value;
    });
  } catch {
    throw new Error(reason);
  } finally {
    db.close();
  }
}

export function listBrowserBooks() {
  return transact<BrowserBook[]>("readonly", (index, _, done) => {
    const rows = index.getAll();
    rows.onsuccess = () => done(rows.result.sort((a: BrowserBook, b: BrowserBook) => b.time - a.time));
  });
}

export function readBrowserBook(book: BrowserBook) {
  return transact<File>("readonly", (index, files, done, fail) => {
    const row = index.get(book.name);
    const body = files.get(book.name);
    body.onsuccess = () => {
      if (row.result?.revision !== book.revision || !(body.result instanceof Blob)) return fail(msg.browserBooks.conflict);
      done(new File([body.result], book.name + ".bluut", { lastModified: book.time }));
    };
  });
}

export function writeBrowserBook(name: string, blob: Blob, previous?: BrowserBook) {
  const book = { name, revision: crypto.getRandomValues(new Uint32Array(4)).join("-"), time: Date.now() };
  return transact<BrowserBook>("readwrite", (index, files, done, fail) => {
    const row = index.get(name);
    row.onsuccess = () => {
      if (previous ? row.result?.revision !== previous.revision : row.result !== undefined) {
        return fail(previous ? msg.browserBooks.conflict : msg.browserBooks.duplicate);
      }
      files.put(blob, name);
      index.put(book, name);
      done(book);
    };
  });
}

export function removeBrowserBook(book: BrowserBook) {
  return transact<void>("readwrite", (index, files, done, fail) => {
    const row = index.get(book.name);
    row.onsuccess = () => {
      if (row.result?.revision !== book.revision) return fail(msg.browserBooks.conflict);
      files.delete(book.name);
      index.delete(book.name);
      done();
    };
  });
}
