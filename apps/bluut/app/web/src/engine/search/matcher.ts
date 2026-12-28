// 検索と置換の照らし合わせ。エンジンの Worker と、正規表現を受け持つ検索用の Worker の両方で使う。
//
// - 照らし合わせるのは「編集用の文字」（セルを直すときに入力欄に出る文字。数値は 1200、日付は 2026-12-06）
// - 大文字と小文字、全角と半角の英数字・記号・空白は区別しない。全角の英数字・記号（！〜～）と全角の空白は、
//   1文字ずつ半角に置き換えてから照らし合わせる。1文字が1文字になるので、見つかった位置は元の文字の位置と同じ
//   （置換で元の文字を切り貼りできる）。半角カナは区別する（濁点で文字の数が変わるため）
// - 正規表現の文法は JavaScript のもの（u フラグ付き）。^ と $ は行ごと（セルの中の改行で区切る）

import { MAX_QUERY_LENGTH, hasNestedRepeat, searchPattern, expandReplacement } from "@office/search/pattern";
export { MAX_QUERY_LENGTH };
import { msg } from "../../shared/i18n";
import type { FindQuery } from "../../shared/protocol";

export type SearchOptions = FindQuery & {
  validation?: boolean;
};

export type Matcher = {
  /** 文字に当たる所があるか */
  test(text: string): boolean;
  /** 当たる所をすべて置き換えた文字。当たる所がなければ null */
  replace(text: string, replacement: string): string | null;
};

export type CompileResult = { ok: true; matcher: Matcher } | { ok: false; message: string };

/** 全角の英数字・記号と全角の空白を半角にする（1文字を1文字に） */
export function foldWidth(text: string): string {
  // 長い本文は変換対象がある場合だけ1文字ずつ処理する。
  if (text.length > 16 && !/[\uff01-\uff5e\u3000]/.test(text)) return text;
  let out: string[] | null = null;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let folded = -1;
    if (code >= 0xff01 && code <= 0xff5e) folded = code - 0xfee0;
    else if (code === 0x3000) folded = 0x20;
    if (folded < 0) {
      if (out) out.push(text[i]!);
      continue;
    }
    out ??= Array.from(text.slice(0, i));
    out.push(String.fromCharCode(folded));
  }
  return out ? out.join("") : text;
}

export function regexDanger(source: string): string | null {
  return hasNestedRepeat(source) ? msg.check.nestedRepeat : null;
}

/** 探す文字から、照らし合わせの道具を作る。正規表現が書き間違いや危ない形なら、理由を返す */
export function compileSearch({ query, regex, validation, matchMode = "contains" }: SearchOptions): CompileResult {
  if (query === "") return { ok: false, message: msg.check.emptyQuery };
  if (query.length > MAX_QUERY_LENGTH) {
    return { ok: false, message: msg.check.queryTooLong(MAX_QUERY_LENGTH.toLocaleString("ja-JP")) };
  }
  // 入力規則は検索と異なり、全半角・大文字小文字を区別して値全体に照合する。
  if (validation) {
    if (regexDanger(query)) return { ok: false, message: msg.validation.unsafe };
    try {
      // 外側の括弧が不正な式を補ってしまわないよう、単独でも構文を調べる。
      new RegExp(query, "u");
      const pattern = new RegExp("^(?:" + query + ")$", "u");
      return { ok: true, matcher: { test: (text) => pattern.test(text), replace: () => null } };
    } catch {
      return { ok: false, message: msg.validation.badRegex };
    }
  }
  const source = foldWidth(query);
  if (regex) {
    const danger = regexDanger(source);
    if (danger) return { ok: false, message: danger };
  }
  let pattern: RegExp;
  try {
    pattern = searchPattern(source, regex, false, matchMode);
  } catch (e) {
    const detail = e instanceof Error ? e.message.replace(/^Invalid regular expression: /, "") : String(e);
    return { ok: false, message: msg.check.badRegex(detail) };
  }
  const tester = new RegExp(pattern.source, "imu");
  return {
    ok: true,
    matcher: {
      test: (text) => tester.test(foldWidth(text)),
      replace(text, replacement) {
        const folded = foldWidth(text);
        let out = "";
        let last = 0;
        let found = false;
        for (const m of folded.matchAll(pattern)) {
          found = true;
          const start = m.index, end = start + m[0].length;
          out += text.slice(last, start) + (regex ? expandReplacement(replacement, text, m) : replacement);
          last = end;
          if (matchMode !== "contains") break;
        }
        return found ? out + text.slice(last) : null;
      },
    },
  };
}
