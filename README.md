# IIBC Backlog 夕方残タスクチェック（平日 16:00 JST）

「今日締め切りの仕事が 16 時時点でまだ終わっていないものがあれば、退勤前に警告する」仕組みです。
これまで Genspark で動かしていた通知処理を、Claude（Claude Code on the web）のクラウド環境へ移設したものです。

> **重要**: 顧客方針により Backlog の **API 利用は禁止**です。本ツールは **画面操作（ブラウザ自動操作 / Playwright + Chromium）** で課題を取得します。

## 動作の流れ

```
① ブラウザ（Chromium）で Backlog にログインし、画面から課題を取得
   （HUBS_CMS_TASK・100_REQUESTS）
       ↓
② 「本日が期限日」かつ「100inc メンバー担当」かつ「処理済み・完了以外」を抽出
       ↓
③ Slack（#sol-prj-iibc-op）へ結果を送信
```

## 朝アラートとの違い

| | 朝アラート（9:30） | 夕方チェック（16:00 / 本リポジトリ） |
| --- | --- | --- |
| 対象期日 | 当日 ＋ 翌営業日 | 当日のみ |
| 翌営業日分 | あり（全担当者） | なし |
| 担当者フィルター | 当日分のみ 100inc | 100inc メンバーのみ |
| 目的 | 事前の予告・確認 | 退勤前の残タスク確認 |

## 通知パターン

**残タスクあり**

```
:rotating_light: *IIBC Backlog 夕方チェック（2026-06-15）*
本日期日で未処理のタスクが X 件 残っています。至急対応してください！
@mentions

【 100_REQUESTS 】 X 件
━━━━━━━━━━━━━━━━━━━━
:pushpin: *課題名*
:link: <https://iibc.backlog.jp/view/100_REQUESTS-XX>
:bust_in_silhouette: 担当者：桑野 彩花
:date: 期限日：2026/06/15
:bar_chart: ステータス：処理中
:label: 種別：運用代行（ページ作成・修正）
```

**残タスクなし**

```
:white_check_mark: *IIBC Backlog 夕方チェック（2026-06-15）*
本日期日の残タスクはありません。お疲れ様でした！
@mentions
```

## 前提（この環境で動かすための必須設定）

1. **ネットワーク egress 許可リスト**に以下を追加（Claude Code on the web の環境設定）。
   未追加だと `403 host_not_allowed` で到達できません。
   - `iibc.backlog.jp`（Backlog 画面取得）
   - `hooks.slack.com`（Slack Incoming Webhook 送信を使う場合）
2. **Backlog ログインセッション**を設定。IIBC Backlog は **2段階認証 / Nulab アカウント（SSO）** のため、
   メール＋パスワードのフォーム自動入力は使わず、**保存済みセッション（`BACKLOG_STORAGE_STATE`）** を利用する。
   - 取得方法（画面のあるローカル環境で一度だけ実行）:
     ```bash
     HEADLESS=false npm run save-session   # ブラウザで手動ログイン → Enter で保存
     ```
   - 生成された `backlog-state.json` をクラウド環境へ渡し、`BACKLOG_STORAGE_STATE` にパスを設定。
   - セッション Cookie には有効期限があるため、失効したら取り直す（`save-session` を再実行）。
3. **Slack Webhook URL**（`SLACK_WEBHOOK_URL`）を設定（Webhook 方式の場合）。
4. ブラウザ（Chromium）はこの環境にプリインストール済み（`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`）。

環境変数の一覧は `.env.example` を参照。

## 実行

```bash
npm run demo      # サンプルデータで書式確認（ブラウザ・ネットワーク不要）
npm run dry-run   # 画面操作で取得し、送信せず標準出力に表示
npm run check     # 実行（SLACK_WEBHOOK_URL 設定時は Slack 送信）
```

## スケジュール実行

平日 16:00 JST（= 07:00 UTC）に実行します。cron 式: `0 7 * * 1-5`。

## 既知のTODO（実画面到達後に確定）

- `src/backlog.mjs` の `SELECTORS` と課題一覧 URL（`issueListUrl`）は Backlog の実 DOM に合わせて確定が必要です。
  egress 許可後に `npm run dry-run` を実行し、`/tmp/backlog-*.png|.html`（失敗時ダンプ）を見ながら調整します。
- 担当者の 100inc 判定は担当者名ベースです。表示名のゆれに応じて `BACKLOG_MEMBER_NAMES` を調整してください。
