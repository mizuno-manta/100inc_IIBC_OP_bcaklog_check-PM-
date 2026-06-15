# リポジトリ概要（Claude 向けメモ）

IIBC Backlog の **夕方残タスクチェック（平日 16:00 JST）** を Claude のクラウド環境で実行するためのリポジトリ。
Genspark から移設した通知処理。朝アラート（9:30）の夕方版にあたる。

**重要**: 顧客方針により Backlog の API 利用は禁止。課題取得は **画面操作（Playwright + Chromium）** で行う。

## この環境の前提

- ネットワークは egress 許可リスト制。`iibc.backlog.jp` / `hooks.slack.com` が未許可だと `403 host_not_allowed`。
  - **Nulab SSO ログイン（既定）には `apps.nulab.com`（+ `*.nulab.com`）の egress 許可も必須**。
    未許可だとサインイン画面に到達できず `Host not in allowlist: apps.nulab.com`。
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

## 実画面で確定済み（egress 反映後）

- ログイン画面は `/login`（**404**）ではなく **`/LoginDisplay.action`**。未認証で
  `/dashboard` を開くと Nulab 認証ハンドラ経由でここへ遷移する（実ブラウザでも到達確認済み）。
- 同画面に **2 つのログイン手段が併存**:
  - ネイティブのフォームログイン: `#userId` / `#password` / `#submit`（POST `/Login.action`）
  - Nulab アカウント（SSO）ログイン: `#NulabAccountAuthentication_submit`
- IIBC は Nulab アカウント認証のため、既定ログイン方式は **`nulab`**
  （`BACKLOG_LOGIN_METHOD=nulab`）。Nulab ボタン押下 → `apps.nulab.com` でメール/パスワード入力。
  ネイティブフォームを使う場合は `BACKLOG_LOGIN_METHOD=form`。
  2FA が有効な場合は自動ログイン不可のため `BACKLOG_STORAGE_STATE`（保存 Cookie）が確実。

## 未確定（要・egress + 認証情報）

- `apps.nulab.com` サインイン画面の入力欄セレクタ（`backlog.mjs` の `nulabEmail`/
  `nulabPassword`/`nulabNext`/`nulabSubmit`）。`apps.nulab.com` の egress 許可後に実画面で確定する
  （現状は複数候補のフォールバック実装。メール→次へ→パスワードの 2 段階にも対応）。
- 課題一覧ページ（`/find/{key}`）の DOM と課題行 `SELECTORS.issueRow`・各項目の取得。
  ログインが必要なため、`BACKLOG_EMAIL`/`BACKLOG_PASSWORD`（+ `apps.nulab.com` egress）か
  `BACKLOG_STORAGE_STATE` を設定して `node src/evening-check.mjs --dry-run` を実行 →
  失敗時ダンプ（`/tmp/backlog-*.png|.html`）を見て確定する。
