import * as React from "react";

export function SettingRow({ children }: { children: React.ReactNode }) {
  return <label className="office-setting">{children}</label>;
}

// 入力中の選択を保ち、利用できない操作には理由を返せるボタン。
export function OfficeButton({ blocked, ...props }: React.ComponentProps<"button"> & {
  blocked?: (() => void) | undefined;
}) {
  return React.createElement("button", {
    type: "button", ...props,
    "aria-disabled": blocked ? true : props["aria-disabled"],
    onMouseDown: blocked ? (event: React.MouseEvent) => event.preventDefault() : props.onMouseDown,
    onClick: blocked ?? props.onClick,
  });
}

// 表示中のタブなど、説明が変わるボタンにも対応するため表示時に属性を読む。
export function ShortcutHint({ id, includeHints = false }: { id?: string; includeHints?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const tip = ref.current;
    if (!tip?.showPopover) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let timer = 0;
    let anchor: HTMLElement | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      anchor = null;
      if (tip.matches(":popover-open")) tip.hidePopover();
    };
    const enter = (event: PointerEvent | FocusEvent) => {
      if ("pointerType" in event && event.pointerType === "touch") return;
      const button = event.target instanceof Element && event.target.closest<HTMLElement>(includeHints ? "[data-hint],button[data-keys]" : "button[data-keys]");
      if (!button || anchor === button) return;
      // title がある操作のマウス表示はブラウザに任せ、二重に表示しない。
      if (event.type === "pointerover" && button.title) return;
      if (event.type === "focusin" && !button.matches(":focus-visible")) return;
      hide();
      anchor = button;
      timer = window.setTimeout(() => {
        if ((!button.dataset.keys && !(includeHints && button.dataset.hint)) || !button.getClientRects().length) return;
        tip.querySelector("span")!.textContent = button.dataset.hint ?? button.getAttribute("aria-label");
        const keys = tip.querySelector("kbd")!;
        keys.hidden = !button.dataset.keys;
        keys.textContent = button.dataset.keys ?? "";
        const box = button.getBoundingClientRect();
        tip.showPopover();
        const x = box.left + (box.width - tip.offsetWidth) / 2;
        const below = box.bottom + 7;
        tip.style.left = Math.max(6, Math.min(x, innerWidth - tip.offsetWidth - 6)) + "px";
        tip.style.top = (below + tip.offsetHeight + 6 <= innerHeight ? below : Math.max(6, box.top - tip.offsetHeight - 7)) + "px";
      }, 250);
    };
    function leave(event: MouseEvent | FocusEvent) {
      if (anchor && !(event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget))) hide();
    }
    document.addEventListener("pointerover", enter, { signal });
    document.addEventListener("focusin", enter, { signal });
    document.addEventListener("pointerout", leave, { signal });
    document.addEventListener("focusout", leave, { signal });
    for (const name of ["pointerdown", "keydown", "scroll", "resize", "blur"]) {
      window.addEventListener(name, hide, { capture: true, signal });
    }
    return () => { controller.abort(); hide(); };
  }, [includeHints]);
  return <div className="office-hint" id={id} ref={ref} role="tooltip" popover="manual"><span /><kbd /></div>;
}

export function PanelButton({ open, label, ...props }: React.ComponentProps<typeof OfficeButton> & {
  open: boolean;
  label: string;
}) {
  return <OfficeButton {...props} aria-expanded={open} aria-label={label} data-hint={label} />;
}

/** 下のボタン（「キャンセル」「削除する」など）のあいだを ←→ で移る。端では止まる */
function moveAmongButtons(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.nativeEvent.isComposing || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  e.preventDefault();
  buttons[index + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
}

export function DialogActions({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={"office-actions " + className} onKeyDown={moveAmongButtons}>{children}</div>;
}
