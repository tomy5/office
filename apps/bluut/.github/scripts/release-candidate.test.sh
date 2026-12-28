#!/bin/bash
# 開発履歴と公開履歴を分けた小さなリポジトリで、未公開候補の差し替えまで確認する。
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/release-candidate.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git init -q -b develop "$work"
cd "$work"
git config user.name Test
git config user.email test@example.invalid
mkdir -p app/web
commit_version() {
  printf '{"version":"%s"}\n' "$1" > app/web/package.json
  git add app/web/package.json
  git commit -qm "$1"
  git update-ref refs/remotes/origin/develop HEAD
}
commit_version 0.7.50
base=$(git commit-tree HEAD^{tree} -m 0.7.50)
git update-ref refs/remotes/origin/main "$base"
if bash "$script" 同じ版; then exit 1; fi
commit_version 0.7.51
first=$(bash "$script" 初回)
echo fix > fix
git add fix
git commit -qm fix
if bash "$script" 未送信; then exit 1; fi
git update-ref refs/remotes/origin/develop HEAD
second=$(bash "$script" 差し替え)
[[ "$first" != "$second" ]]
for sha in "$first" "$second"; do
  [[ "$(git rev-list --parents -1 "$sha")" == "$sha $base" ]]
done
[[ "$(git show -s --format='%(trailers:key=Source,valueonly)' "$second")" == "$(git rev-parse HEAD)" ]]
git diff --exit-code HEAD "$second"
