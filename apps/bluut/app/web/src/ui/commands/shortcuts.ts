// ショートカットキーの定義と、画面に出すときの書き方。
//
// 割り当ての決まり：
// - Mac の ⌘ は Windows の Ctrl、⌥ は Alt にあたる
// - ブラウザが使っていてページから止められないキー（⌘N・⌘T・⌘W・⇧⌘N、⌥⌘←→（タブの切り替え）、
//   ⌥⌘I・⌥⌘J・⌥⌘C（開発者ツール）など）は使わない
// - 行（ぎょう）は G、列（れつ）は R。Shift を足すと削除
// - 列を左右へ移すのは ⇧⌥⌘←→（⌥⌘←→ はブラウザのタブの切り替えなので、Shift を足す）
// - 並べ替えは O（order）。Shift を足すと逆（降順）。複数の列で並べ替えるのは ⇧⌥⌘S（S は sort。O は昇順・降順で埋まっていて、
//   ⇧⌘O は Chrome のブックマークマネージャーなので使わない。⌥⌘S はダウンロードなので Shift を足す）
// - 絞り込みは ⇧⌘L（Excel・Google スプレッドシートと同じ）
// - 検索は ⌘F、置換は ⌥⌘F（Windows は Ctrl+H）、次・前へは ⌘G・⇧⌘G（Windows は F3・Shift+F3）。VSCode と同じ
// - 今日の日付は ;、今の日時は :（Excel の Ctrl+;・Ctrl+: と同じキー。2026-12-09 に開発者が決めた）。Windows は Ctrl+;・Ctrl+:。
//   Mac は ⌥⌘;・⌥⌘:（⌘; は日本語キーボードの拡大（⌘+）と重なるので ⌥ を足す）。Windows では Ctrl+; を拡大に使わない。
//   「:」は日本語キーボードでは1つのキー（位置は Quote）、英語キーボードでは Shift+;。Windows は入った文字（e.key）で見て
//   Shift は問わない。Mac は ⌥ で文字が変わるので、キーの位置（日本語の Quote か、英語の Shift+Semicolon）で見る
// - 最後の行まで続きを入れるのは ⌘D（Excel・Google スプレッドシートの「下へコピー」と同じキー。ブラウザのブックマークは止める）
// - テーマの切り替えは ⇧⌥⌘D（D は Dark。⌥⌘D は Mac の Dock の表示・非表示なので Shift を足す）
// - 行と列を入れ替えた表示は ⇧⌥⌘X（X は縦と横が交わる形。⌥⌘X は切り取りの ⌘X と押し間違えやすいので Shift を足す）
// - ⌥ を押すと Mac では e.key が別の文字（⌥G →「©」）になるので、文字のキーは e.code（キーの位置）で見る

import { IS_MAC, OFFICE_SHORTCUTS as office, formatShortcut, type KeyLike, type Shortcut } from "@office/core/keyboard";
import { msg } from "../../shared/i18n";
export { IS_MAC, formatShortcut, matchesShortcut, type Shortcut } from "@office/core/keyboard";

export const SHORTCUTS = {
  commandPalette: office.commandPalette,
  find: office.find,
  replace: office.replace,
  findNext: office.findNext,
  findPrevious: office.findPrevious,
  openSample: office.openSample,
  open: office.open,
  newBook: office.newDocument,
  save: office.save,
  saveAs: office.saveAs,
  download: { keys: ["KeyS"], mod: true, alt: true },
  undo: office.undo,
  redo: office.redo,
  cut: { keys: ["KeyX"], mod: true },
  copy: { keys: ["KeyC"], mod: true },
  paste: { keys: ["KeyV"], mod: true },
  addRowsAbove: { keys: ["KeyA"], mod: true, alt: true, shift: true },
  addRows: { keys: ["KeyG"], mod: true, alt: true },
  deleteRows: { keys: ["KeyG"], mod: true, alt: true, shift: true },
  removeDuplicates: { keys: ["KeyU"], mod: true, alt: true, shift: true },
  promoteHeaders: { keys: ["KeyP"], mod: true, alt: true, shift: true },
  dataCheck: { keys: ["KeyH"], mod: true, alt: true, shift: true },
  addColumnsLeft: { keys: ["KeyL"], mod: true, alt: true, shift: true },
  addColumns: { keys: ["KeyR"], mod: true, alt: true },
  deleteColumns: { keys: ["KeyR"], mod: true, alt: true, shift: true },
  customFunctions: { keys: ["KeyF"], mod: true, alt: true, shift: true },
  macros: { keys: ["KeyM"], mod: true, alt: true, shift: true },
  columnSettings: { keys: ["KeyE"], mod: true, alt: true },
  textPanel: { keys: ["KeyP"], mod: true, alt: true },
  moveColumnsLeft: { keys: ["ArrowLeft"], mod: true, alt: true, shift: true },
  moveColumnsRight: { keys: ["ArrowRight"], mod: true, alt: true, shift: true },
  sortAscending: { keys: ["KeyO"], mod: true, alt: true },
  sortDescending: { keys: ["KeyO"], mod: true, alt: true, shift: true },
  sortMulti: { keys: ["KeyS"], mod: true, alt: true, shift: true },
  filter: { keys: ["KeyL"], mod: true, shift: true },
  fillDown: { keys: ["KeyD"], mod: true },
  insertToday: { keys: ["Semicolon"], mod: true, alt: true, macOnly: true, windows: { keys: ["Semicolon"], mod: true } },
  insertNow: {
    keys: ["Quote"],
    mod: true,
    alt: true,
    macOnly: true,
    label: ":",
    also: [{ keys: ["Semicolon"], mod: true, alt: true, shift: true, macOnly: true }],
    windows: { keys: [":"], mod: true, anyShift: true },
  },
  newTable: office.newTab,
  previousTable: office.previousTab,
  nextTable: office.nextTab,
  moveTableUp: office.moveTabBackward,
  moveTableDown: office.moveTabForward,
  zoomIn: {
    keys: ["Equal", "NumpadAdd"],
    mod: true,
    macOnly: true,
    windows: { keys: ["Equal"], mod: true, label: "=" },
    also: [{ keys: ["Equal", "Semicolon"], mod: true, anyShift: true, macOnly: true }],
  },
  zoomOut: { keys: ["Minus", "NumpadSubtract"], mod: true },
  zoomReset: { keys: ["Digit0", "Numpad0"], mod: true },
  toggleTheme: office.toggleTheme,
  transpose: { keys: ["KeyX"], mod: true, alt: true, shift: true },
  toggleSidebar: office.toggleSidebar,
  togglePanelCollapsed: office.togglePanel,
  activeBands: { keys: ["KeyX"], mod: true, alt: true },
  rowStripes: { keys: ["Digit3"], mod: true, alt: true },
  columnStripes: { keys: ["Digit4"], mod: true, alt: true },
  addSnapshot: { keys: ["Digit1"], mod: true, alt: true, shift: true },
  snapshots: { keys: ["Digit2"], mod: true, alt: true, shift: true },
  copyWithoutHistory: { keys: ["Digit3"], mod: true, alt: true, shift: true },
  thousands: { keys: ["Digit5"], mod: true, alt: true },
  percent: { keys: ["Digit6"], mod: true, alt: true },
  fitColumns: { keys: ["Digit7"], mod: true, alt: true },
  freezeColumns: { keys: ["Digit8"], mod: true, alt: true },
  hideRepeatsAll: { keys: ["Digit0"], mod: true, alt: true },
  newConstant: { keys: ["KeyK"], mod: true, alt: true, shift: true },
  toggleRibbon: { keys: ["F1"], mod: true },
} as const satisfies Record<string, Shortcut>;

export type ShortcutId = keyof typeof SHORTCUTS;

// Excel の挿入は Mac でも Control。日本語配列の「＋」は Shift+; で入力する。
export const INSERT_SHORTCUT = IS_MAC ? "⌃⇧+" : "Ctrl+Shift++";
export function matchesInsertShortcut(e: KeyLike, mac = IS_MAC): boolean {
  if (!e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.code === "NumpadAdd" || e.key === "+") return true;
  // Mac の日本語配列では Control と併用しても「＋」の文字が届くとは限らない。
  // Windows の英語配列では Ctrl+Shift+; が日時入力なので区別する。
  return e.shiftKey && (e.code === "Equal" || (mac && (e.code === "Semicolon" || e.key === ";")));
}

/** ボタンの名前にキーを添える形：「保存（⌘S）」 */
export function withShortcut(label: string, id: ShortcutId): string {
  return msg.common.withKey(label, formatShortcut(SHORTCUTS[id]));
}

/** メニューのツールチップにはキーだけを表示する。説明と使えない理由は読み上げ用に渡す。 */
export function shortcutTip(id: ShortcutId | undefined): string | undefined {
  return id ? formatShortcut(SHORTCUTS[id]) : undefined;
}

/** アイコンだけのボタンの説明：1行目に名前とキー、2行目に説明。押せないときは説明を理由に置き換える */
export function iconButtonTip({ name, reason, note, shortcut }: { name: string; reason?: string | null | undefined; note?: string | undefined; shortcut?: ShortcutId | undefined }): string {
  const first = shortcut ? withShortcut(name, shortcut) : name;
  if (reason) return `${first}\n${reason}`;
  return note !== undefined && note !== name ? `${first}\n${note}` : first;
}
