# リポジトリ概要（Claude 向けメモ）

IIBC Backlog の **夕方残タスクチェック（平日 16:00 JST）** を Claude のクラウド環境で実行するためのリポジトリ。
Genspark から移設した通知処理。朝アラート（9:30）の夕方版にあたる。

## スケジュール実行時の手順

平日 16:00 JST（cron `0 7 * * 1-5` / UTC）に起動し、以下を行う:

1. `node src/evening-check.mjs --dry-run` を実行し、生成メッセージを取得する。
   - `BACKLOG_API_KEY` 環境変数が必要。
2. 出力されたメッセージを Slack の `#sol-prj-iibc-op`（`C09CYQLNQNR`）へ投稿する。
   - Slack MCP の `slack_send_message` を使う（朝アラートと同じ運用）。
   - もしくは `SLACK_WEBHOOK_URL` を設定し `node src/evening-check.mjs`（`--dry-run` なし）で自動送信。

## 抽出条件（夕方チェック）

- 期限日 = 当日（Asia/Tokyo）
- 担当者 = 100inc メンバー
- ステータス = 「処理済み・完了」以外

## 主要ファイル

- `src/evening-check.mjs` … エントリポイント（取得・抽出・整形・送信）
- `src/backlog.mjs` … Backlog API クライアント
- `src/format.mjs` … Slack メッセージ整形
- `src/config.mjs` … 設定値（環境変数で上書き）
