import { msg } from "../shared/i18n";
import { describeSelection } from "./cellSpeech";
import type { PaintState } from "./paint/paintState";

let nextId = 0;

/** 入力先の説明は再確認用。通知は表にフォーカスがあるときだけ、最後の選択にまとめる。 */
export class GridSpeech {
  private readonly description = document.createElement("span");
  private readonly live = document.createElement("span");
  private timer?: number;
  private waiting = false;
  private composing = false;
  private editMessage = "";

  constructor(
    private readonly view: Readonly<PaintState>,
    private readonly input: HTMLTextAreaElement,
    private readonly header: HTMLInputElement,
    private readonly editing: () => boolean,
  ) {
    this.description.hidden = true;
    this.description.id = "grid-description-" + ++nextId;
    this.live.className = "visually-hidden grid-speech";
    this.live.setAttribute("role", "status");
    this.live.setAttribute("aria-atomic", "true");
    input.after(this.description, this.live);
    for (const field of [input, header]) {
      field.addEventListener("compositionstart", () => {
        this.composing = true;
        clearTimeout(this.timer);
      }, true);
      field.addEventListener("compositionend", () => {
        this.composing = false;
        this.update();
      });
      if (field === input) field.addEventListener("focus", () => this.update());
      field.addEventListener("blur", () => {
        clearTimeout(this.timer);
        this.editMessage = "";
        if (!this.composing) this.live.textContent = "";
      });
    }
    input.setAttribute("aria-describedby", this.description.id);
  }

  headerLabel(col: number): void {
    const column = this.view.layout.table?.columns[col];
    if (!column || this.composing) return;
    this.header.setAttribute("aria-label", column.name);
    const type = msg.types[column.type];
    this.header.setAttribute("aria-description", type);
    this.notify(this.header, msg.gridSpeech.join([column.name, type]));
  }

  /** スクロールで他の行を取得しても、選択セルを待っていなければ何もしない。 */
  loaded(): void {
    if (this.waiting && this.view.cache.isCurrent(this.view.sel.anchor.row)) this.update();
  }

  editStatus(message: string): void {
    this.editMessage = document.activeElement === this.input ? message : "";
    this.update();
  }

  update(): void {
    if (this.composing) return;
    clearTimeout(this.timer);
    this.waiting = false;
    if (this.editing()) {
      if (this.editMessage) this.notify(this.input, this.editMessage);
      return;
    }
    const table = this.view.layout.table;
    if (!table) {
      this.input.setAttribute("aria-label", msg.cellEditor.input);
      this.description.textContent = "";
      this.live.textContent = "";
      return;
    }
    const { row, col } = this.view.sel.anchor;
    if (document.activeElement === this.header) {
      this.headerLabel(col);
      return;
    }
    const { label, description, pending } = describeSelection(this.view);
    if (this.input.getAttribute("aria-label") !== label) this.input.setAttribute("aria-label", label);
    if (this.description.textContent !== description) this.description.textContent = description;
    if (pending) {
      this.waiting = true;
      if (document.activeElement === this.input) this.view.cache.prefetch(row, row + 1, table.rowCount);
      return;
    }
    this.notify(this.input, msg.gridSpeech.join([this.editMessage, label, description].filter(Boolean)));
  }

  private notify(field: HTMLElement, text: string): void {
    if (document.activeElement !== field || this.live.textContent === text) return;
    this.timer = window.setTimeout(() => {
      if (!this.composing && document.activeElement === field) {
        this.live.textContent = text;
        this.editMessage = "";
      }
    }, 100);
  }

  destroy(): void {
    this.waiting = false;
    clearTimeout(this.timer);
  }
}
