# リポジトリ概要（Claude 向けメモ）

IIBC Backlog の **夕方残タスクチェック（平日 16:00 JST）** を Claude のクラウド環境で実行するためのリポジトリ。
Genspark から移設した通知処理。朝アラート（9:30）の夕方版にあたる。

**重要**: 顧客方針により Backlog の API 利用は禁止。課題取得は **画面操作（Playwright + Chromium）** で行う。

## この環境の前提

- ネットワークは egress 許可リスト制。`iibc.backlog.jp` / `hooks.slack.com` が未許可だと `403 host_not_allowed`。
- Chromium はプリインストール済み（`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`）。
- TLS 傍受プロキシのため、ブラウザは `ignoreHTTPSErrors: true`（`--ignore-certificate-errors`）で起動する。
- Slack は MCP（`slack_send_message`）でも送信可能。Webhook を使わない場合はこちら。

## スケジュール実行時の手順

平日 16:00 JST（cron `0 7 * * 1-5` / UTC）に起動し、以下を行う:

1. `node src/evening-check.mjs --dry-run` を実行し、生成メッセージを取得する。
   - `BACKLOG_EMAIL` / `BACKLOG_PASSWORD`（または `BACKLOG_STORAGE_STATE`）が必要。
2. 出力されたメッセージを Slack の `#sol-prj-iibc-op`（`C09CYQLNQNR`）へ投稿する。
   - Slack MCP の `slack_send_message`、または `SLACK_WEBHOOK_URL` を設定して `node src/evening-check.mjs`。

## 抽出条件（夕方チェック）

- 期限日 = 当日（Asia/Tokyo）
- 担当者 = 100inc メンバー
- ステータス = 「処理済み・完了」以外

## 主要ファイル

- `src/evening-check.mjs` … エントリポイント（取得・抽出・整形・送信）
- `src/backlog.mjs` … 画面操作（Playwright）での課題取得。`SELECTORS`・URL は実画面で確定する
- `src/format.mjs` … Slack メッセージ整形
- `src/config.mjs` … 設定値（環境変数で上書き）

## 未確定（実画面到達後に確定）

- `src/backlog.mjs` の `SELECTORS`（ログインフォーム・課題行）と課題一覧 URL。
  egress 許可後に dry-run を実行し、失敗時ダンプ（`/tmp/backlog-*.png|.html`）を見て調整する。
- IIBC Backlog が Nulab Account（SSO）/2FA を使う場合、フォームログインではなく `BACKLOG_STORAGE_STATE` 方式に切り替える。
