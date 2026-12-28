import { useCallback, useEffect, useState } from "react";
import type { BookScripts } from "../../shared/protocol";
import type { RecoveryDraft } from "../../shared/recovery";

type Panel = { scripts: BookScripts; offline: boolean; draft?: RecoveryDraft };

export function useMacroPanel(scripts: BookScripts | undefined) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [busy, setBusy] = useState(false);

  // ブックを切り替えても編集中の内容を残し、別のブックへの書き込みを防ぐ。
  const disconnect = useCallback(() => {
    setPanel(current => current && { ...current, offline: true });
  }, []);

  useEffect(() => {
    if (panel && !panel.offline &&
        JSON.stringify(panel.scripts.macros) !== JSON.stringify(scripts?.macros ?? [])) {
      setPanel({ ...panel, offline: true });
    }
  }, [scripts, panel]);

  function open(source?: BookScripts, draft?: RecoveryDraft) {
    setMinimized(false);
    setPanel({ scripts: source ?? { functions: "", macros: [] }, offline: false, ...(draft && { draft }) });
  }

  function close() {
    setMinimized(false);
    setPanel(null);
  }

  return {
    panel, minimized, busy, setBusy, open, close, disconnect,
    saved: (saved: BookScripts) => setPanel({ scripts: saved, offline: false }),
    minimize: () => setMinimized(true),
    restore: () => setMinimized(false),
  };
}
