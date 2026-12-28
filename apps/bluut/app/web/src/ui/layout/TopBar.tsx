import type { ReactNode } from "react";

import { UpdateButton } from "./UpdateButton";
import { LOCALES, msg, type Locale } from "../../shared/i18n";
import type { BookInfo, SaveStatus } from "../../shared/protocol";
import { saveLabel } from "../appText";
import type { ColorScheme } from "../preferences/colorScheme";
import type { Busy } from "../actions/context";
import type { BookFilesState } from "../files/bookFiles";
import { GearIcon, GlobeIcon, MoonIcon, CommandPaletteIcon, SunIcon } from "../components/icons";
import { HeaderMenu } from "../menus/HeaderMenu";
import { palettes, type Palette } from "../preferences/palettes";
import { ShortcutHint } from "@office/core/controls";
import { SHORTCUTS, formatShortcut, withShortcut } from "../commands/shortcuts";

function BrandIcon({ palette, size }: { palette: Palette; size: number }) {
  if (!palette.icon) {
    return <img src={`${import.meta.env.BASE_URL}icon.svg`} width={size} height={size} alt="" />;
  }
  const [background, bookmark, upper, lower] = palette.icon;
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true">
      <rect width="128" height="128" rx="29" fill={background} />
      <path fill={lower} d="M84 66L98 58L105 62C119 69 116 85 104 91L64 110L16 86V75L64 98L100 80Q105 77 100 74L84 66Z" />
      <path fill={upper} d="M16 41L64 17L105 37C119 44 116 60 104 66L64 85L16 61V48L64 71L100 54Q105 51 100 48L64 65Z" />
      <path fill={background} transform="matrix(1 -.5 1 .5 32 41)" d="M0 0H12V13H0ZM18 0H32V13H18ZM0 19H12V32H0ZM18 19H32V32H18Z" />
      <path fill={bookmark} d="M26 52.79L41 59.98V84L33.5 75L26 77Z" />
    </svg>
  );
}

export function TopBar({
  actions,
  book,
  ready,
  save,
  saveBlocked,
  canWriteInPlace,
  fileTarget,
  downloaded,
  savingInBackground,
  headerTask,
  colorScheme,
  palette,
  onChoosePalette,
  localeChoices,
  uiLocale,
  onPalette,
  onToggleColorScheme,
  onLocale,
  onSettings,
  focusGrid,
}: {
  actions: ReactNode;
  book: BookInfo;
  /** 計算エンジンの準備ができたか（できるまで保存の状態は出さない） */
  ready: boolean;
  save: SaveStatus;
  saveBlocked: { reason: string; attempt: number } | null;
  /** 手元のファイルに直接保存できるか（Chrome・Edge） */
  canWriteInPlace: boolean;
  fileTarget: BookFilesState["target"];
  downloaded: boolean;
  savingInBackground: boolean;
  /** 保存の状態の所に出す、時間のかかる処理 */
  headerTask: Busy | null;
  colorScheme: ColorScheme;
  palette: Palette;
  onChoosePalette: (next: Palette) => void;
  localeChoices: readonly Locale[];
  uiLocale: Locale;
  onPalette: () => void;
  onToggleColorScheme: () => void;
  onLocale: (locale: Locale) => void;
  onSettings: () => void;
  focusGrid: () => void;
}) {
  const language = LOCALES.find((item) => item.id === uiLocale)?.name ?? uiLocale;
  const state = headerTask || savingInBackground ? "saving" : saveBlocked ? "blocked" : save;
  return (
    <div className="topbar">
      <h1 className="app-title" aria-label="Bluut">
        <BrandIcon palette={palette} size={30} />
        <span>Bluut</span>
      </h1>
      {actions}
      <div className="book-info">
        {book.named && !fileTarget?.browser && (
          <span className="book-title" data-testid="book-name" data-hint={`${book.name}\n${msg.app.bookName}`}>
            {book.name}
          </span>
        )}
        {ready && (
          <>
            {fileTarget?.browser && (
              <span className="save-target" data-testid="save-target" data-hint={fileTarget.browser.name}>
                {msg.browserBooks.target} · <bdi>{fileTarget.browser.name}</bdi>
              </span>
            )}
            {canWriteInPlace && fileTarget?.handle && (
              <span className="save-target" data-testid="save-target" data-hint={msg.app.saveTarget(fileTarget.name)}>
                {fileTarget.name}
              </span>
            )}
            <span key={saveBlocked?.attempt} className={`save-status ${state}`} data-hint={state === "blocked" ? saveBlocked?.reason : undefined} data-testid="save-status" data-status={state} role={state === "blocked" ? "alert" : undefined}>
              {/* 保存先のファイルがなく、まだ保存（ダウンロード）していないブックで、変更がなければ何も出さない */}
              {headerTask
                ? headerTask.label + (headerTask.total > 0 && headerTask.loaded < headerTask.total ? ` ${Math.floor((headerTask.loaded / headerTask.total) * 100)}%` : "")
                : savingInBackground
                  ? msg.app.savingProgress
                  : saveBlocked?.reason ?? (save === "saved" && !fileTarget?.handle && !fileTarget?.browser && !downloaded ? "" : saveLabel(save))}
            </span>
            {headerTask?.cancel && <button type="button" className="task-cancel" onClick={headerTask.cancel}>{msg.filter.cancel}</button>}
          </>
        )}
      </div>
      <span className="spacer" />
      {window.bluutUpdates && <UpdateButton />}
      <ShortcutHint />
      <button type="button" data-keys={formatShortcut(SHORTCUTS.commandPalette)} className="palette-button" aria-label={msg.palette.title} onClick={onPalette}>
        <CommandPaletteIcon />
        <span>{msg.palette.title}</span>
        <kbd>{formatShortcut(SHORTCUTS.commandPalette)}</kbd>
      </button>
      {/* テーマのスイッチ。左が太陽（ライト）、右が月（ダーク）で、つまみが今のテーマの上に乗る */}
      <div className="theme-controls">
        <button
          type="button"
          className="theme-button"
          role="switch"
          aria-checked={colorScheme === "dark"}
          aria-label={msg.app.theme}
          data-keys={formatShortcut(SHORTCUTS.toggleTheme)}
          data-theme-value={colorScheme}
          data-hint={withShortcut(msg.app.theme, "toggleTheme")}
          onClick={() => {
            onToggleColorScheme();
            focusGrid();
          }}
        >
          <span className={`theme-switch ${colorScheme}`} aria-hidden="true">
            <span className="theme-switch-knob" />
            <SunIcon size={14} />
            <MoonIcon size={14} />
          </span>
        </button>
        <HeaderMenu
          current={palette.id}
          choices={palettes}
          label={msg.app.colorTheme}
          title={msg.app.labeled(msg.app.colorTheme, palette.name)}
          testId="color-theme-button"
          swatch={(item) => <BrandIcon palette={item} size={22} />}
          onChoose={(item) => {
            onChoosePalette(item);
            focusGrid();
          }}
          onDone={focusGrid}
        />
      </div>
      {/* 言語の切り替え。言語の名前はそれぞれの言語で書く（どの言語の画面からでも自分の言語を見つけられるように） */}
      {localeChoices.length > 1 && (
        <HeaderMenu
          current={uiLocale}
          choices={LOCALES.filter((l) => localeChoices.includes(l.id))}
          label={msg.language.label}
          buttonLabel={msg.app.labeled(msg.language.label, language)}
          title={msg.language.title}
          testId="locale-button"
          trigger={<><GlobeIcon size={16} /><span>{language}</span></>}
          onChoose={(item) => onLocale(item.id)}
          onDone={focusGrid}
        />
      )}
      <button type="button" className="header-menu-button settings-button" aria-haspopup="dialog"
        aria-label={msg.ribbon.settings} data-hint={msg.ribbon.settings} onClick={onSettings}>
        <GearIcon size={18} />
      </button>
    </div>
  );
}
