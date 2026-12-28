import { useEffect, useState } from "react";
import { msg } from "../../shared/i18n";
import { Modal } from "../components/Modal";
import { listBrowserBooks, removeBrowserBook, type BrowserBook } from "../files/browserBooks";
import { message } from "../appText";
import { localDateTime } from "./SnapshotDialogs";
import "../styles/recovery.css";

export function BrowserBooksDialog({ current, onOpen, onClose }: {
  current: string | undefined;
  onOpen: (book: BrowserBook) => void;
  onClose: () => void;
}) {
  const t = msg.browserBooks;
  const [books, setBooks] = useState<BrowserBook[] | null>(null);
  const [name, setName] = useState<string>();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void listBrowserBooks().then(setBooks, e => setError(message(e)));
  }, []);
  const selected = books?.find(b => b.name === name) ?? books?.[0];
  const remove = async (book: BrowserBook) => {
    setBusy(true);
    try {
      await removeBrowserBook(book);
      setBooks(rows => rows!.filter(b => b !== book));
      setName(undefined);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  if (confirm && selected) return (
    <Modal key="remove" title={msg.snapshotDialog.remove} onClose={() => { if (!busy) setConfirm(false); }} footer={<>
      <button type="button" className="btn" data-autofocus disabled={busy} onClick={() => setConfirm(false)}>{msg.snapshotDialog.cancel}</button>
      <button type="button" className="btn danger-outline" disabled={busy} onClick={() => void remove(selected)}>{msg.snapshotDialog.remove}</button>
    </>}>
      <p>{t.remove(selected.name)}</p>
    </Modal>
  );
  return (
    <Modal key="list" title={t.list} onClose={onClose} footer={<>
      <button type="button" className="btn danger-outline modal-left" disabled={!selected || selected.name === current}
        onClick={() => setConfirm(true)}>{msg.snapshotDialog.remove}</button>
      <button type="button" className="btn" onClick={onClose}>{msg.snapshotDialog.close}</button>
      <button type="button" className="btn primary" disabled={!selected} onClick={() => selected && onOpen(selected)}>{msg.commands.open}</button>
    </>}>
      {error && <p role="alert">{error}</p>}
      {books?.length === 0 && <p>{t.empty}</p>}
      <div className="recovery-books">
        {books?.map(book => (
          <label key={book.name} className="recovery-option">
            <input type="radio" name="browser-book" checked={selected === book} onChange={() => setName(book.name)} />
            <span><bdi>{book.name}</bdi><small>{localDateTime(new Date(book.time))}</small></span>
          </label>
        ))}
      </div>
    </Modal>
  );
}
