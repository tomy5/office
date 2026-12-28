#!/bin/bash
# develop の確定済みツリーを、公開履歴の次の1コミットとして組み立てる。push は別操作。
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
stop() { echo "$1" >&2; exit 1; }
[[ $# == 1 && -n "$1" && "$1" != *$'\n'* ]] || stop '引数にリリースの要約を1行で指定してください。'
[[ $(git branch --show-current) == develop && -z $(git status --porcelain) ]] || stop 'develop で変更を確定してください。'
base=$(git rev-parse origin/main)
source=$(git rev-parse HEAD)
[[ "$source" == "$(git rev-parse origin/develop)" ]] || stop 'origin/develop と HEAD が一致しません。'
version() {
  git show "$1:app/web/package.json" | node -p 'JSON.parse(require("node:fs").readFileSync(0,"utf8")).version'
}
old=$(version "$base")
new=$(version "$source")
node -e '
  const [old, next] = process.argv.slice(1);
  if (![old, next].every(v => /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(v))) process.exit(1);
  const [a,b,c] = old.split(".").map(Number);
  const [x,y,z] = next.split(".").map(Number);
  if (!(x > a || x === a && (y > b || y === b && z > c))) process.exit(1);
' "$old" "$new" || stop '公開済みの版より新しいバージョンが必要です。'
git commit-tree "$source^{tree}" -p "$base" -m "$new $1" -m "Source: $source"
