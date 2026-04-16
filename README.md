# Personal Mobile Calendar

個人利用向けのスマホ中心カレンダーWebアプリです。Vueで作り、バックエンドなしで動作します。予定データはブラウザのIndexedDBに保存します。

## 機能

- 月表示カレンダー
- カレンダー表示と入力済み予定リストの切り替え
- 日付タップで予定一覧を表示
- 土日と祝日の色分け
- 予定の追加、編集、削除
- モーダルでの予定入力
- IndexedDBへのローカル保存
- Service Workerによる静的ファイルキャッシュ
- PWA向けmanifestとiPhone Safari向けmeta設定
- iPhoneホーム画面追加用のPNGアイコン

## 起動手順

```bash
npm install
npm run dev
```

表示されたローカルURLをスマホやPCのブラウザで開きます。

開発サーバーはViteの依存最適化キャッシュを毎回作り直すため、`npm run dev` に `--force` を付けています。白画面で `504 (Outdated Optimize Dep)` が出る場合は、ブラウザを強制リロードしてください。

本番ビルド確認:

```bash
npm run build
npm run preview
```

## データ保存

予定はIndexedDBの `personal-calendar` データベース、`events` ストアに保存されます。

予定データの形:

```json
{
  "id": "uuid",
  "date": "2026-04-14",
  "title": "予定タイトル",
  "time": "09:00",
  "memo": "メモ",
  "createdAt": "ISO datetime",
  "updatedAt": "ISO datetime"
}
```

将来のJSONエクスポート/インポートは、この配列を読み書きする形で追加しやすい構成です。

## オフライン対応の範囲

- 一度オンラインで開いた後、Service Workerがアプリ本体をキャッシュします。
- キャッシュ済みのアプリはオフラインでも起動できます。
- 保存済み予定はIndexedDBから読み込むため、オフラインでも閲覧できます。
- 予定の追加、編集、削除もIndexedDBに直接保存するため、通常はオフラインでも利用できます。
- 初回アクセス前、またはブラウザがキャッシュ/IndexedDBを削除した場合はオフライン起動できません。

## 祝日表示

祝日はアプリ内の静的データとして同梱しています。現在は内閣府の公開情報をもとに、2026年と2027年の国民の祝日・休日を登録しています。

外部APIを使わないためオフラインでも表示できますが、2028年以降の祝日や法改正があった場合は `src/holidays.js` の更新が必要です。

## GitHub Pages公開メモ

`vite.config.js` の `base: './'` により、リポジトリ直下でもサブパスでも動きやすい設定にしています。

このリポジトリにはGitHub Actionsの公開ワークフローを用意しています。

公開手順:

1. 変更を `main` ブランチへコミットします。
2. GitHubへpushします。
3. GitHubのリポジトリ画面で `Settings` → `Pages` を開きます。
4. `Build and deployment` の `Source` を `GitHub Actions` にします。
5. `Actions` タブで `Deploy to GitHub Pages` が成功するのを待ちます。

ローカルで事前確認する場合:

```bash
npm run build
```

GitHub Pagesでは、GitHub Actionsが `dist` の内容を公開します。

追加で検討するとよい設定:

- カスタムドメインを使う場合は `public/CNAME` を追加

## 今後追加しやすい機能

- JSONエクスポート/インポート
- 予定検索
- 繰り返し予定
- 色ラベル
- 週表示
- iCloud Driveなどへの手動バックアップ補助
- 通知。ただし通知はブラウザ権限と対応状況の確認が必要です。
