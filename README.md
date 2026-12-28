# office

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

## 検証と公開

[検証用ワークフロー](.github/workflows/)は変更したアプリを対象にします。ルートの npm 設定、共通パッケージ用の `packages/`、ワークフローの変更では両方が対象です。Web の成果物は各アプリの `app/web/dist/` に出力します。

公開先と配信設定は従来の各リポジトリに残しています。各アプリ内の `.github/` は移行元の設定で、office では実行されません。office からの自動公開はありません。

## 統合時の履歴

`develop` は各アプリの開発履歴、`main` は統合時の各 `origin/main` をまとめた公開版の記録です。Bluut は公開履歴を独立して管理しているため、開発履歴を直接 `main` にマージしません。

| アプリ | 統合直前の develop | 統合時の origin/main |
| --- | --- | --- |
| Bluut | `dca9688779fab5732904890f820abfbd7aee4010` | `0eb8b21489297c1788f1de7d92c23a80c09d8720` |
| Vleet | `57a4138fad7f421c1ce31c282737481bcc444b8d` | `de044863682ba4ff51b30df29531479695db59c2` |

統合前のコミットでは各アプリがリポジトリ直下にあります。たとえば `git show 57a4138f:app/web/package.json` で Vleet の統合前の設定を確認できます。元のリポジトリを残したまま、統合時のファイル一式を取り出すには `git archive -o ../vleet-before-office.zip 57a4138f` のように未使用の出力名を指定します。
