import { getPreference, safeStorage, setPreference } from "@office/core/preferences";
import { readPreference } from "./readPreference";
import type { HealthDots } from "../../grid/gridTypes";

/** localStorage のキー */
export const RIBBON_COLLAPSED_KEY = "bluut.ribbonCollapsed";
const KEEP_BLANK_ROWS_KEY = "bluut.keepBlankRows";
const ACTIVE_BANDS_KEY = "bluut.activeBands";
export const SIDEBAR_COLLAPSED_KEY = "bluut.sidebarCollapsed";

export function loadRibbonCollapsed(storage: Pick<Storage, "getItem"> | null = safeStorage()): boolean {
  try {
    return readPreference(storage, RIBBON_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveRibbonCollapsed(collapsed: boolean, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  setPreference(RIBBON_COLLAPSED_KEY, String(collapsed), storage);
}

export function loadKeepBlankRows(): boolean {
  return getPreference(KEEP_BLANK_ROWS_KEY) === "true";
}

export function saveKeepBlankRows(enabled: boolean): void {
  setPreference(KEEP_BLANK_ROWS_KEY, String(enabled));
}

export function loadActiveBands(): boolean {
  return getPreference(ACTIVE_BANDS_KEY) === "true";
}

export function saveActiveBands(enabled: boolean): void {
  setPreference(ACTIVE_BANDS_KEY, String(enabled));
}

/** 左サイドパネルを閉じているか。読めなければ開いている */
export function loadSidebarCollapsed(storage: Pick<Storage, "getItem"> | null = safeStorage()): boolean {
  try {
    return readPreference(storage, SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  setPreference(SIDEBAR_COLLAPSED_KEY, String(collapsed), storage);
}

export type ChoiceDetection = { file: boolean; paste: boolean; colors: boolean };
const CHOICE_DETECTION_KEY = "bluut.choiceDetection";

export function loadChoiceDetection(storage: Pick<Storage, "getItem"> | null = safeStorage()): ChoiceDetection {
  try {
    const saved = JSON.parse(storage?.getItem(CHOICE_DETECTION_KEY) ?? "null");
    return { file: saved?.file !== false, paste: saved?.paste === true, colors: saved?.colors !== false };
  } catch {
    return { file: true, paste: false, colors: true };
  }
}

export function saveChoiceDetection(settings: ChoiceDetection): void {
  setPreference(CHOICE_DETECTION_KEY, JSON.stringify(settings));
}

const HEALTH_DOTS_KEY = "bluut.healthDots";

export function loadHealthDots(storage: Pick<Storage, "getItem"> | null = safeStorage()): HealthDots {
  try {
    const saved = JSON.parse(storage?.getItem(HEALTH_DOTS_KEY) ?? "null");
    return { duplicate: saved?.duplicate === true, empty: saved?.empty === true };
  } catch {
    return { duplicate: false, empty: false };
  }
}

export function saveHealthDots(dots: HealthDots): void {
  setPreference(HEALTH_DOTS_KEY, JSON.stringify(dots));
}
