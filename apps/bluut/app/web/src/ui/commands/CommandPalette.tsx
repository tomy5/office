import { useContext, useId } from "react";
import { Palette } from "@office/core/palette";
import { ShowReason } from "../components/ActionButton";
import type { Command } from "./commandSearch";
import { shortcutTip } from "./shortcuts";
import { msg } from "../../shared/i18n";

export type { Command };

/**
 * 操作を名前で探して実行する画面（⌘K / Ctrl+K）。打つと絞り込み、↑↓で選び、Enter で実行、Esc で閉じる。
 * ショートカットキーのない操作も含め、すべての操作をキーボードだけで行えるようにする。
 * 使えない操作を選ぶと、閉じて理由を下の欄に出す（右クリックのメニューと同じ）
 */
export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const showReason = useContext(ShowReason);
  const titleId = useId();
  const { title, list, placeholder, hint, none } = msg.palette;
  const run = (command: Command) => {
    onClose();
    if (command.disabledReason) {
      showReason(command.label, command.disabledReason);
      return;
    }
    // 画面を閉じてから実行する（実行した操作がフォーカスを移せるように）
    setTimeout(() => void command.run());
  };

  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal palette" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} className="visually-hidden">
          {title}
        </h2>
        <Palette commands={commands} labels={{ title, list, placeholder, hint, none }} hint={shortcutTip} onClose={onClose} run={run} />
      </div>
    </div>
  );
}
