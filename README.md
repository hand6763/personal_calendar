# Personal Mobile Calendar

個人利用向けのスマホ中心カレンダーWebアプリです。Vueで作成し、バックエンドなしで動作します。予定データはブラウザのIndexedDBに保存し、GitHub Pagesで静的公開できる構成にしています。

## コンセプト

- スマホで予定をすぐ確認できることを優先
- ログインやサーバーなしで個人利用できることを重視
- オフラインでも保存済み予定を確認できるPWA構成
- メンテナンスしやすいよう、画面、日付処理、保存処理を分離
- JSONバックアップで、端末保存データを自分で保管できる設計

## 主な機能

- これからの予定リスト
- 月表示カレンダー
- カレンダー表示と予定リスト表示の切り替え
- 日付タップでその日の予定一覧を表示
- 予定の追加、編集、削除
- ToDoタブで、タイトルだけの追加、メモの編集、完了・未完了の切り替え、削除
- モーダルでの予定入力
- 日付と時刻の入力
- 時刻は10分単位
- 今日、選択中の日付、土日祝の視覚的な区別
- IndexedDBへのローカル保存
- JSONファイルでのバックアップ書き出し、読み込み
- Service Workerによる静的ファイルキャッシュ
- PWA manifest
- iPhoneホーム画面追加用PNGアイコン
- PC幅で表示されるポートフォリオ向けNote

## 技術構成

- Vue 3
- Vite
- IndexedDB
- Service Worker
- PWA manifest
- GitHub Actions
- GitHub Pages

バックエンド、サーバーAPI、外部DB、ログイン機能は使っていません。

## 起動手順

```bash
npm install
npm run dev
```

ローカルURL:

```text
http://127.0.0.1:5173/
```

開発中は、過去にlocalhostへ登録されたService Workerとアプリ用キャッシュを自動解除します。

白画面で `504 (Outdated Optimize Dep)` が出る場合は、開発サーバーを止めて次を実行してください。

```bash
npm run dev:force
```

## ビルド確認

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
  "date": "2026-04-16",
  "title": "予定タイトル",
  "time": "09:00",
  "memo": "メモ",
  "createdAt": "ISO datetime",
  "updatedAt": "ISO datetime"
}
```

予定データはJSON化しやすいフラットな構造にしています。バックアップや将来の拡張をしやすくするためです。

## バックアップ

ヘッダー右側のバックアップアイコンから、予定とToDoをまとめてJSONファイルとして書き出せます。機種変更、ブラウザデータ削除、別端末への移動に備えて、定期的に保管できます。

読み込み方法:

- `追加・更新する`: 現在のデータにバックアップ内の予定とToDoを追加または更新します。
- `すべて置き換える`: バックアップ内容で現在のデータを置き換えます。実行前に確認ダイアログを表示します。旧形式の予定のみのバックアップでは、現在のToDoを保持します。

バックアップファイルは端末内で扱うJSONです。サーバーには送信しません。

## iPhone Safari対応

iPhone Safariでは `input type="date"` や `input type="time"` の表示がOS標準UIに依存します。このアプリではSafari標準の入力体験を活かすため、ネイティブの日付・時刻入力を使っています。

- スマホではモーダル内の入力欄を1列にしています。
- 日付・時刻入力欄は親幅に収まるように調整しています。
- 時刻は10分単位で選択できます。
- PWA向けmeta設定とホーム画面用PNGアイコンを用意しています。

内部データは `YYYY-MM-DD` と `HH:mm` の文字列で保存します。

## オフライン対応

- 一度オンラインで開いた後、Service Workerがアプリ本体をキャッシュします。
- キャッシュ済みのアプリはオフラインでも起動できます。
- 保存済み予定はIndexedDBから読み込むため、オフラインでも閲覧できます。
- 予定の追加、編集、削除もIndexedDBに直接保存するため、通常はオフラインでも利用できます。
- 初回アクセス前、またはブラウザがキャッシュやIndexedDBを削除した場合はオフライン起動できません。

## 祝日表示

祝日はアプリ内の静的データとして同梱しています。現在は内閣府の公開情報をもとに、2026年と2027年の国民の祝日・休日を登録しています。

外部APIを使わないためオフラインでも表示できますが、2028年以降の祝日や法改正があった場合は [src/holidays.js](src/holidays.js) の更新が必要です。

## GitHub Pages公開

`vite.config.js` の `base: './'` により、リポジトリ直下でもサブパスでも動きやすい設定にしています。

このリポジトリにはGitHub Actionsの公開ワークフローを用意しています。

公開手順:

1. 変更を `main` ブランチへコミットします。
2. GitHubへpushします。
3. GitHubのリポジトリ画面で `Settings` → `Pages` を開きます。
4. `Build and deployment` の `Source` を `GitHub Actions` にします。
5. `Actions` タブで `Deploy to GitHub Pages` が成功するのを待ちます。

公開URLの例:

```text
https://hand6763.github.io/personal_calendar/
```

GitHub Pagesでは、GitHub Actionsが `dist` の内容を公開します。カスタムドメインを使う場合は `public/CNAME` を追加します。

## メンテナンス方針

- 日付処理は [src/date.js](src/date.js)
- IndexedDB処理は [src/db.js](src/db.js)
- 祝日データは [src/holidays.js](src/holidays.js)
- 画面とUI操作は [src/App.vue](src/App.vue)
- デザイン調整は [src/styles.css](src/styles.css)
- PWAキャッシュ処理は [public/sw.js](public/sw.js)

色や余白はCSS変数で管理し、デザイン変更を小さな修正で行えるようにしています。

## 今後の改善候補

- 祝日データの年次更新
- バックアップJSONのバージョン移行処理
- 端末移行手順の説明強化
- より詳細なアクセシビリティ確認
- iPhone実機でのPWA挙動確認
