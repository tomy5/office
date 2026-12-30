# office

[English](README.md) · **日本語**

[office を開く](https://unhurriedhelix129.github.io/office/)

[Bluut](apps/bluut/README.md) は表計算、[Vleet](apps/vleet/README.md) は文書作成のアプリです。両方の開発をこのリポジトリの `develop` で行います。

[ライセンス](LICENSE) ・ [著作権表示](NOTICE) ・ [セキュリティと非公開の報告窓口](.github/SECURITY.md) ・ [データの取り扱い](.github/PRIVACY.md)

office の独自コードは Bluut、Vleet、共通パッケージを含めて Apache License 2.0 で提供します。同梱する第三者のコード、フォント、アイコンにはそれぞれのライセンスが適用されます。[Bluut](apps/bluut/NOTICE) と [Vleet](apps/vleet/NOTICE) の配布物にはそれぞれライセンス全文をまとめた `licenses.txt` が入ります。

## 初回の準備

Node.js 26 と npm を使い、office 直下で実行します。

```sh
npm ci --ignore-scripts
npm run setup
npm run build
```

npm workspaces で `apps/bluut`、`apps/vleet` と `packages/` 内の共通パッケージを管理します。それぞれの `app/web` にあるロックファイルで TypeScript、ビルドツール、同梱ライブラリの版を管理します。依存ライブラリを変更するときは対象の `app/web` で作業します。

| 操作 | 両方 | Bluut | Vleet |
| --- | --- | --- | --- |
| Web 依存関係の再インストール | `npm run setup` | `npm run setup -w bluut` | `npm run setup -w vleet` |
| 起動 | 各アプリを別の端末で起動 | `npm run dev -w bluut` | `npm run dev -w vleet` |
| 型チェック | `npm run typecheck` | `npm run typecheck -w bluut` | `npm run typecheck -w vleet` |
| ビルド | `npm run build` | `npm run build -w bluut` | `npm run build -w vleet` |
| ビルド後の Web テスト | `npm test` | `npm test -w bluut` | `npm test -w vleet` |

`npm run check` は両方のビルドと Web テストを順に実行します。Bluut は Vite が表示する URL で開きます。Vleet は Python 3 でビルド済みのサイトを [127.0.0.1:47917](http://127.0.0.1:47917/) に配信します。変更後は再ビルドしてください。以前のサーバーが同じポートを使用中なら、そちらを終了してから起動します。

- [Bluut の開発手順](apps/bluut/app/README.md)と[デスクトップ版](apps/bluut/app/desktop/README.md)
- [Vleet の開発手順とブラウザテスト](apps/vleet/docs/README.md)

## 両アプリに共通する操作

[packages/search](packages/search/) に検索欄、スタイル、正規表現の判定と置換文字列の展開をまとめています。Bluut はセルの照合と移動、Vleet は原文の一致位置と編集履歴をそれぞれ管理します。初回とワークスペース変更後には office 直下で `npm ci --ignore-scripts` を実行してください。

[packages/office](packages/office/) の変更は両アプリに反映されます。

| 変更したいもの | ファイル | アプリごとに決めること |
| --- | --- | --- |
| ブランド書体、ボタン、ツールチップ、ダイアログの操作部 | [controls.tsx](packages/office/controls.tsx)、[controls.css](packages/office/controls.css) | 配色、本文とセルの書体、各操作の説明 |
| タブ選択と並べ替え | [tabs.ts](packages/office/tabs.ts) | Bluut のテーブル一覧は端で停止し、Vleet の文書切り替えは循環する |
| 表示設定の読み書き | [preferences.ts](packages/office/preferences.ts) | 保存キー、旧版からの引き継ぎ、初期値 |
| ショートカットの割り当て、判定、表示 | [keyboard.ts](packages/office/keyboard.ts) | 個別の操作、実行できる場面、互換キー |
| 操作の検索とキーボード選択 | [commands.ts](packages/office/commands.ts)、[palette.tsx](packages/office/palette.tsx) | 候補、表示言語、使えない操作の案内、実行処理 |
| パネルの幅調整 | [panels.tsx](packages/office/panels.tsx) | 最小幅と最大幅、狭い画面での表示 |
| ファイル選択、フォルダの展開、ドロップ、ダウンロード | [files.ts](packages/office/files.ts) | 対応する拡張子、名前の並び順、同時に開く件数 |
| PWA の登録、ファイルの受け取り、オフライン用キャッシュ | [pwa.ts](packages/office/pwa.ts)、[pwa-worker.ts](packages/office/pwa-worker.ts)、[precache.js](packages/office/precache.js) | インストールの案内、更新のタイミング、旧版を保持する条件 |
| ファイル保存、ブラウザ内の保存、下書きの退避 | [storage/browser.ts](packages/office/storage/browser.ts) | ファイル形式、競合判定、データベース名、復元の条件と退避間隔 |

両アプリで ⌘ K（Windows は Ctrl K）を押すと操作を検索できます。操作名を入力し、↑ ↓ で選択、Enter で実行、Esc で閉じます。

設定や文書はアプリごとに保存されます。表計算と文書編集の処理はそれぞれのアプリに置きます。Bluut の計算処理から使える共通部分は、画面に依存しない検索パターンと並べ替えの処理に限ります。

## 開発規模の推移

office 直下で \`npm run stats\` を実行し、\`out/stats.html\` をブラウザで開きます。スライダーかグラフ上のカーソルで同じ日時の3区分を比較できます。

- 「全体」はファイル数と空行を除く行数、「アプリ本体のみ」はテスト・文書・ツール・広報やサンプルを除いた値です。各区分のタブで5分類の内訳を確認できます。
- 「今日の時間別」は日本時間の各時間帯の最後の状態です。日別も時間別も、更新がなければ直前の状態を引き継ぎます。開発開始前は比較画面で0とします。
- 完全な Git 履歴の第1親をたどります。統合前は統合コミットの第1親が Bluut、第2親が Vleet です。未コミットの作業は含みません。
- \`apps/bluut/\` と \`apps/vleet/\` はそれぞれのアプリに、\`packages/\` は共通部分に数えます。ただし \`icons/\` と \`branding/\` 内のアプリ専用ディレクトリは各アプリに含めます。ルートの運用ファイルは対象外です。
- 同名の CSV と、分類・言語別の \`*-detail.csv\` も保存します。全体の日別・時間別の PNG は Bluut の Playwright と Chromium がある場合に生成します。出力先は Git の管理対象外です。

## アイコンの管理

- 保存や検索など、両アプリで使う図形は [icons/common](packages/icons/common/index.tsx) に置きます。操作名やショートカットは各ボタンが指定します。アプリごとの図形と表示方法は [Bluut](packages/icons/bluut/index.tsx) と [Vleet](packages/icons/vleet/index.tsx) に分けています。
- ブランドの原本は [Bluut](packages/branding/bluut/) の `icon.svg` と `file-icon.svg`、[Vleet](packages/branding/vleet/) の `icon.svg` です。`public/` と `site/` のコピーは直接編集しません。
- 原本の変更後はルートで `npm run icons` を実行します。片方だけなら対象の `app/web` で同じコマンドを実行します。Bluut は Playwright の Chromium が必要です。未導入なら Bluut の `app/web` で `npx playwright install chromium` を実行します。
- [共通の生成処理](packages/branding/generate.ts) が PNG の寸法を確認し、各用途のファイルを書き出します。Bluut は Windows 用 ICO と Mac 用素材も生成します。Vleet はサイトの SVG を更新し、オフラインキャッシュも含めて Web 版をビルドします。生成後は Git の差分で原本と配布用画像を一緒に確認します。

## 検証と公開

[検証用ワークフロー](.github/workflows/)は変更したアプリを対象にします。ルートの npm 設定、共通パッケージ用の `packages/`、ワークフローの変更では両方が対象です。Web の成果物は各アプリの `app/web/dist/` に出力します。

[公開用ソースの検証](.github/workflows/export.yml)では、各アプリを別のディレクトリに取り出し、単独でビルド・テストします。office への push だけではアプリ本体は公開されません。

### office の入口ページ

[入口ページ](site/office/) は両アプリとハンドブックへのリンクを掲載します。初回の準備後に `bash tools/build-office.sh` を実行し、`python3 -m http.server 47831 --bind 127.0.0.1 --directory out/office` で確認できます。別の端末から `node tools/check-office.mjs` で表示を検証します。Vleet の Playwright と Chromium を使います。

[office Pages](.github/workflows/office-pages.yml) は入口ページと関連ファイルが `develop` で更新されたとき、検証後に `out/office` のみを配信します。各アプリ本体の公開は別途行います。

### アプリを公開する

Node.js 26、npm、Git、対象リポジトリに書き込める GitHub CLI を使います。Bluut は統合担当の Mac で実行します。先に版番号と変更履歴を更新し、office の `develop` で変更を確定します。

1. `bash tools/release.sh bluut` または `bash tools/release.sh vleet` で公開内容を確認します。両方に反映する場合はそれぞれ実行します。
2. 最初に表示された一時ディレクトリで `git diff --cached origin/main` と `git diff --cached origin/develop` を確認します。公開側だけの変更は先に office に取り込みます。確認用ディレクトリは確認後に削除できます。
3. office 直下で `bash tools/release.sh vleet --publish 確認ID "変更の要約"` のように、アプリ名、表示された確認ID、公開用の要約を指定します。対象のツリーや公開先の先端が変わった場合は再確認が必要です。

[切り出し処理](tools/export.mjs)は選択したアプリ、共通コードと対象アプリ用のアイコン・ブランド原本、必要なライセンス・ポリシーだけを取り出します。公開先のクローンでコミットを作るため、office のコミット履歴やリモート設定は含まれません。公開先の `develop` に検証済みソースを送り、`main` は公開ごとに1コミット進めます。

- [Bluut](https://github.com/unhurriedhelix129/bluut/actions) は `integration/nightly` に候補を登録し、Mac 版と軽量チェックの成功後に夜間統合を起動します。コマンド終了後に全件検査、統合、GitHub Pages の順で成功を確認します。別の未公開候補がある場合は停止します。
- [Vleet](https://github.com/unhurriedhelix129/vleet/actions) は `develop` の検査成功後に `main` を更新し、GitHub Pages の配信まで待ちます。

中断した場合は Actions と各ブランチを確認し、同じ内容で手順1から再開します。反映済みの `main` にはコミットを追加しません。配信だけが失敗した場合は対象の Actions を再実行します。

## 統合時の履歴

`develop` は各アプリの開発履歴、`main` は統合時の各 `origin/main` をまとめた公開版の記録です。Bluut は公開履歴を独立して管理しているため、開発履歴を直接 `main` にマージしません。

| アプリ | 統合直前の develop | 統合時の origin/main |
| --- | --- | --- |
| Bluut | `dca9688779fab5732904890f820abfbd7aee4010` | `0eb8b21489297c1788f1de7d92c23a80c09d8720` |
| Vleet | `57a4138fad7f421c1ce31c282737481bcc444b8d` | `de044863682ba4ff51b30df29531479695db59c2` |

統合前のコミットでは各アプリがリポジトリ直下にあります。たとえば `git show 57a4138f:app/web/package.json` で Vleet の統合前の設定を確認できます。元のリポジトリを残したまま、統合時のファイル一式を取り出すには `git archive -o ../vleet-before-office.zip 57a4138f` のように未使用の出力名を指定します。
