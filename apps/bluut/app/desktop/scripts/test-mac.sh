#!/bin/bash
# 統合担当の Mac で、登録済みの候補だけを検査する。
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[[ $(uname -s) == Darwin && $(node -p 'process.versions.node.split(".")[0]') == 26 ]] ||
  { echo "macOS と Node.js 26 が必要です。" >&2; exit 1; }
repo=repos/unhurriedhelix129/bluut
[[ $# == 1 && "$1" =~ ^[0-9a-f]{40}$ ]] ||
  { echo "確認済みの候補の完全な SHA を指定してください。" >&2; exit 1; }
sha=$1
[[ "$(git rev-list --parents -1 "$sha")" == "$sha $(git rev-parse origin/main)" ]] ||
  { echo "候補の親が origin/main だけになっていません。" >&2; exit 1; }
source=$(git show -s --format='%(trailers:key=Source,valueonly)' "$sha")
[[ "$source" =~ ^[0-9a-f]{40}$ ]] && git merge-base --is-ancestor "$source" develop &&
  [[ "$(git rev-parse "$source^{tree}")" == "$(git rev-parse "$sha^{tree}")" ]] ||
  { echo "候補と develop の開発元が一致しません。" >&2; exit 1; }
[[ $(gh api user --jq .login) == unhurriedhelix129 ]] ||
  { echo "統合担当のアカウントで実行してください。" >&2; exit 1; }
[[ $(gh api "$repo/git/ref/heads/integration/nightly" --jq .object.sha) == "$sha" ]] ||
  { echo "検査対象と夜間統合候補が一致しません。" >&2; exit 1; }

status() {
  gh api "$repo/statuses/$sha" -f context='desktop (local macOS)' -f state="$1" \
    -f description="Mac / Node.js 26 / app/desktop npm test" --silent
}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$sha" app/desktop app/web/package.json app/web/package-lock.json | tar -x -C "$work"
status pending
if (cd "$work/app/desktop" && npm test); then
  status success
else
  status failure
  exit 1
fi
