#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "$*" >&2; exit 1; }
app=${1:-}
case "$app" in bluut|vleet) ;; *) stop 'release.sh bluut|vleet [--publish 確認ID 要約]' ;; esac
[[ $# == 1 || ($# == 4 && "$2" == --publish && -n "$4" && "$4" != *$'\n'*) ]] || stop '引数が正しくありません'
[[ $(git branch --show-current) == develop && -z $(git status --porcelain) ]] || stop 'office の develop で変更を確定してください'
repo=unhurriedhelix129/$app
work=$(mktemp -d)
if [[ $# == 4 ]]; then
  trap 'rm -rf "$work"' EXIT
else
  echo "$work/source"
fi
node tools/export.mjs "$app" "$work/source"
git clone -q --no-checkout --no-tags -b develop "https://github.com/$repo.git" "$work/public"
cd "$work/source"
mv ../public/.git .
git read-tree HEAD
git add -Af .
tree=$(git write-tree)
base=$(git rev-parse origin/main)
dev=$(git rev-parse origin/develop)
queue=integration/nightly
candidate=
if [[ $app == bluut ]]; then
  candidate=$(git rev-parse origin/$queue)
  if [[ $candidate != "$base" ]]; then
    [[ $(git rev-parse "$candidate^{tree}") == "$tree" && $(git show -s --format=%P "$candidate") == "$base" &&
       $(git rev-parse "$dev^{tree}") == "$tree" ]] || stop '別の公開候補があります'
  fi
fi
if [[ $(git rev-parse "$base^{tree}") == "$tree" ]]; then
  echo 'main に反映済みです。配信状況は Actions で確認してください。'
  exit 0
fi
id=$(echo "$repo $base $dev $candidate $tree" | git hash-object --stdin)
git diff --cached --stat origin/main
git diff --cached --shortstat origin/develop
echo "確認ID $id"
[[ $# == 4 ]] || exit 0
[[ "$3" == "$id" ]] || stop '公開内容または公開先が変わりました'
if [[ $app == bluut ]]; then
  [[ $(uname -s) == Darwin && $(node -p 'process.versions.node.split(".")[0]') == 26 ]] || stop 'macOS と Node.js 26 が必要です'
  [[ $(gh api user --jq .login) == unhurriedhelix129 ]] || stop '統合担当のアカウントで実行してください'
  old=$(git show "$base:app/web/package.json" | node -p 'JSON.parse(require("fs").readFileSync(0)).version')
  node -e '
    const next = require("./app/web/package.json").version
    const old = process.argv[1].split(".").map(Number)
    if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(next) ||
        !(next.split(".").map((part,i) => Number(part) - old[i]).find(Boolean) > 0)) process.exit(1)
  ' "$old" || stop 'Bluut のバージョンと変更履歴を更新してください'
fi
npm run setup
npm run build
if [[ $app == vleet ]]; then
  npm test
else
  (cd app/web && ./node_modules/.bin/vitest run tests/unit/architecture tests/unit/distribution)
fi
git diff --exit-code --quiet || stop 'ビルドでソースが変わりました'
[[ $(git write-tree) == "$tree" ]] || stop '公開内容が変わりました'
check_ref() {
  [[ $(git ls-remote --exit-code origin "refs/heads/$1" | cut -f1) == "$2" ]] || stop "$1 が変わりました"
}
check_ref main "$base"
check_ref develop "$dev"
if [[ $app == bluut ]]; then check_ref "$queue" "$candidate"; fi
if [[ $(git rev-parse "$dev^{tree}") != "$tree" ]]; then
  git commit -qm "$4"
  [[ $(git rev-parse 'HEAD^{tree}') == "$tree" ]] || stop 'コミット内容が変わりました'
  git push origin HEAD:refs/heads/develop
fi
source_sha=$(git rev-parse HEAD)
wait_check() {
  local workflow=$1 branch=$2 sha=$3 result
  for ((i=0; i<120; i++)); do
    result=$(gh api "repos/$repo/actions/workflows/$workflow.yml/runs?branch=$branch&event=push&head_sha=$sha&per_page=1" --jq '.workflow_runs[0].conclusion // "pending"')
    case "$result" in success) return ;; pending) sleep 10 ;; *) stop "$workflow $result" ;; esac
  done
  stop "$workflow timeout"
}
if [[ $app == vleet ]]; then
  wait_check vleet develop "$source_sha"
  check_ref develop "$source_sha"
  sha=$(git commit-tree "$tree" -p "$base" -m "$4" -m "Source: $source_sha")
  git push origin "$sha:refs/heads/main"
  wait_check vleet main "$sha"
else
  if [[ $candidate == "$base" ]]; then
    candidate=$(bash .github/scripts/release-candidate.sh "$4")
    git push origin "$candidate:refs/heads/$queue"
  fi
  echo "Bluut $candidate"
  bash app/desktop/scripts/test-mac.sh "$candidate"
  wait_check quick "$queue" "$candidate"
  wait_check ci "$queue" "$candidate"
  [[ $(gh api "repos/$repo/git/ref/heads/$queue" --jq .object.sha) == "$candidate" ]] || stop '候補が変わりました'
  gh workflow run nightly.yml --repo "$repo" --ref main
  echo '夜間統合を起動しました。統合と GitHub Pages の完了を Actions で確認してください。'
fi
