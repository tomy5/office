# office

**English** · [日本語](README.ja.md)

[Open office](https://unhurriedhelix129.github.io/office/)

[Bluut](apps/bluut/README.md) is a spreadsheet app, and [Vleet](apps/vleet/README.md) is a document editor. Both are developed on the `develop` branch of this repository.

[License](LICENSE) · [Copyright notice](NOTICE) · [Security and private vulnerability reporting](.github/SECURITY.md) · [Data handling](.github/PRIVACY.md)

The original code in office, including Bluut, Vleet, and the shared packages, is licensed under Apache License 2.0. Bundled third-party code, fonts, and icons are subject to their respective licenses. The [Bluut](apps/bluut/NOTICE) and [Vleet](apps/vleet/NOTICE) distributions each include a `licenses.txt` file with the full license texts.

<a name="初回の準備"></a>

## Initial setup

Use Node.js 26 and npm. Run the following commands from the office repository root:

```sh
npm ci --ignore-scripts
npm run setup
npm run build
```

The npm workspaces manage `apps/bluut`, `apps/vleet`, and the shared packages under `packages/`. Each app's `app/web` lockfile specifies the versions of TypeScript, build tools, and bundled libraries. When updating dependencies, work in the appropriate `app/web` directory.

| Task | Both apps | Bluut | Vleet |
| --- | --- | --- | --- |
| Reinstall web dependencies | `npm run setup` | `npm run setup -w bluut` | `npm run setup -w vleet` |
| Start the apps | Start each app in a separate terminal | `npm run dev -w bluut` | `npm run dev -w vleet` |
| Type checking | `npm run typecheck` | `npm run typecheck -w bluut` | `npm run typecheck -w vleet` |
| Build | `npm run build` | `npm run build -w bluut` | `npm run build -w vleet` |
| Web tests after building | `npm test` | `npm test -w bluut` | `npm test -w vleet` |

`npm run check` builds both apps and then runs their web tests. Open Bluut at the URL printed by Vite. Vleet uses Python 3 to serve the built site at [127.0.0.1:47917](http://127.0.0.1:47917/). Rebuild after making changes. If a previous server is still using the same port, stop it before starting a new one.

- [Bluut development guide](apps/bluut/app/README.md) and [desktop app guide](apps/bluut/app/desktop/README.md)
- [Vleet development guide and browser tests](apps/vleet/docs/README.md)

<a name="両アプリに共通する操作"></a>

## Shared app features

[packages/search](packages/search/) contains the shared search field, styling, regular expression validation, and replacement string expansion. Bluut manages cell matching and navigation, while Vleet manages match positions in the source text and edit history. Run `npm ci --ignore-scripts` from the office root during initial setup and after changing workspaces.

Changes to [packages/office](packages/office/) affect both apps.

| Feature to change | Files | App-specific responsibilities |
| --- | --- | --- |
| Brand fonts, buttons, tooltips, and dialog controls | [controls.tsx](packages/office/controls.tsx), [controls.css](packages/office/controls.css) | Colors, body and cell fonts, descriptions of individual actions |
| Tab selection and reordering | [tabs.ts](packages/office/tabs.ts) | Bluut stops at the ends of the table list; Vleet cycles through documents |
| Reading and writing display preferences | [preferences.ts](packages/office/preferences.ts) | Storage keys, migration from earlier versions, default values |
| Shortcut assignment, matching, and display | [keyboard.ts](packages/office/keyboard.ts) | Individual actions, contexts where they are available, compatibility keys |
| Command search and keyboard selection | [commands.ts](packages/office/commands.ts), [palette.tsx](packages/office/palette.tsx) | Available commands, display language, explanations of unavailable commands, execution logic |
| Panel width adjustment | [panels.tsx](packages/office/panels.tsx) | Minimum and maximum widths, behavior on narrow screens |
| File selection, folder expansion, drag and drop, and downloads | [files.ts](packages/office/files.ts) | Supported file extensions, name sorting, number of files that can be opened together |
| PWA registration, receiving files, and offline caching | [pwa.ts](packages/office/pwa.ts), [pwa-worker.ts](packages/office/pwa-worker.ts), [precache.js](packages/office/precache.js) | Installation guidance, update timing, conditions for retaining older versions |
| File saving, browser storage, and draft backups | [storage/browser.ts](packages/office/storage/browser.ts) | File formats, conflict detection, database names, recovery conditions and backup intervals |

Press ⌘ K (Ctrl K on Windows) in either app to search for commands. Enter a command name, use ↑ or ↓ to select it, press Enter to run it, or Esc to close the search.

Preferences and documents are stored separately for each app. Spreadsheet and document-editing logic also remain in their respective apps. Bluut's calculation logic may use only the parts of the shared code that handle search patterns and sorting independently of the user interface.

<a name="開発規模の推移"></a>

## Development size over time

Run `npm run stats` from the office root and open `out/stats.html` in a browser. Use the slider or the cursor on the graph to compare all three groups at the same date and time.

- **Overall** (全体) shows the number of files and nonblank lines; **Application code only** (アプリ本体のみ) excludes tests, documentation, tools, promotional materials, and samples. The tabs for each group show a breakdown into five categories.
- **Today by hour** (今日の時間別) shows the last state in each hour in Japan Standard Time. Both daily and hourly views carry forward the most recent state if no changes occurred. On the comparison screen, values before development began are zero.
- The calculation follows the first-parent chain of the complete Git history. Before integration, the first parent of the integration commit is Bluut, and the second is Vleet. Uncommitted work is excluded.
- `apps/bluut/` and `apps/vleet/` count toward their respective apps, and `packages/` counts toward shared code. However, app-specific directories within `icons/` and `branding/` count toward the corresponding apps. Root-level operational files are excluded.
- The corresponding CSV files and `*-detail.csv` files broken down by category and language are also saved. Daily and hourly PNG graphs for the overall view are generated when Bluut's Playwright and Chromium are available. The output directory is not tracked by Git.

<a name="アイコンの管理"></a>

## Icon management

- Icons shared between the apps, such as Save and Search, are defined in [icons/common](packages/icons/common/index.tsx). Each button specifies its own label and shortcut. App-specific icons and rendering are split between [Bluut](packages/icons/bluut/index.tsx) and [Vleet](packages/icons/vleet/index.tsx).
- The brand source files are `icon.svg` and `file-icon.svg` for [Bluut](packages/branding/bluut/) and `icon.svg` for [Vleet](packages/branding/vleet/). Do not edit the copies in `public/` or `site/` directly.
- After changing a source file, run `npm run icons` from the repository root. To update only one app, run the same command from its `app/web` directory. Bluut requires Playwright's Chromium. If it is not installed, run `npx playwright install chromium` from Bluut's `app/web` directory.
- The [shared generation code](packages/branding/generate.ts) checks PNG dimensions and generates files for each purpose. Bluut also generates a Windows ICO and Mac assets. Vleet updates the site SVG and builds the web app, including the offline cache. After generating the assets, review both the source files and the distribution images in the Git diff.

<a name="検証と公開"></a>

## Testing and publishing

The [test workflows](.github/workflows/) run for the apps that have changed. Changes to the root npm configuration, shared packages under `packages/`, or workflows trigger checks for both apps. Web build artifacts are written to each app's `app/web/dist/` directory.

The [public source validation workflow](.github/workflows/export.yml) exports each app to a separate directory and builds and tests it independently. Pushing to office does not publish the apps themselves.

<a name="office-の入口ページ"></a>

### office landing page

The [landing page](site/office/) links to both apps and their handbooks. After initial setup, run `bash tools/build-office.sh` and serve it locally with `python3 -m http.server 47831 --bind 127.0.0.1 --directory out/office`. Run `node tools/check-office.mjs` from another terminal to validate the rendered page. This uses Vleet's Playwright and Chromium.

The [office Pages workflow](.github/workflows/office-pages.yml) validates and publishes only `out/office` when the landing page or related files are updated on `develop`. The apps themselves are published separately.

<a name="アプリを公開する"></a>

### Publish an app

Use Node.js 26, npm, Git, and GitHub CLI with write access to the target repository. Run the Bluut release procedure on the integration maintainer's Mac. Update the version number and changelog first, and finalize the changes on office's `develop` branch.

1. Review what will be published with `bash tools/release.sh bluut` or `bash tools/release.sh vleet`. Run the command for each app if both are to be updated.
2. In the temporary directory printed at the beginning, review `git diff --cached origin/main` and `git diff --cached origin/develop`. Bring any changes found only in the public repository back into office first. You may delete the review directory once you have finished checking it.
3. From the office root, run a command such as `bash tools/release.sh vleet --publish 確認ID "変更の要約"`, specifying the app name, the confirmation ID (確認ID) printed by the script, and a summary of the release changes. Repeat the review if the source tree or the tip of the target repository changes.

The [export script](tools/export.mjs) extracts only the selected app, shared code, the app's icons and brand source assets, and required licenses and policies. Because commits are created in a clone of the target public repository, office's commit history and remote configuration are not included. Verified source is pushed to the target repository's `develop` branch, and `main` advances by one commit per release.

- [Bluut](https://github.com/unhurriedhelix129/bluut/actions) registers a release candidate on `integration/nightly` and triggers the nightly integration after the Mac tests and lightweight checks succeed. After the command returns, verify the full test suite, integration, and GitHub Pages deployment in that order. The procedure stops if a different unpublished candidate exists.
- [Vleet](https://github.com/unhurriedhelix129/vleet/actions) updates `main` after checks on `develop` succeed and waits for the GitHub Pages deployment.

If interrupted, check Actions and the relevant branches, then resume with the same changes from step 1. Do not add another commit to `main` if the changes are already there. If only deployment failed, rerun the relevant Actions workflow.

<a name="統合時の履歴"></a>

## Integration history

`develop` contains the development history of both apps. `main` records the published versions by combining each app's `origin/main` at the time of integration. Bluut manages its public release history separately and does not merge its development history directly into `main`.

| App | develop immediately before integration | origin/main at integration |
| --- | --- | --- |
| Bluut | `dca9688779fab5732904890f820abfbd7aee4010` | `0eb8b21489297c1788f1de7d92c23a80c09d8720` |
| Vleet | `57a4138fad7f421c1ce31c282737481bcc444b8d` | `de044863682ba4ff51b30df29531479695db59c2` |

In pre-integration commits, each app resides at the repository root. For example, use `git show 57a4138f:app/web/package.json` to inspect Vleet's pre-integration configuration. To extract the files as they were at integration without modifying the original repository, specify an unused output name, for example `git archive -o ../vleet-before-office.zip 57a4138f`.
