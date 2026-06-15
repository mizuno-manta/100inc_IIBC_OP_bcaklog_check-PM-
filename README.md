# IIBC Backlog 夕方残タスクチェック（平日 16:00 JST）

「今日締め切りの仕事が 16 時時点でまだ終わっていないものがあれば、退勤前に警告する」仕組みです。
これまで Genspark で動かしていた通知処理を、Claude（Claude Code on the web）のクラウド環境へ移設したものです。

## 動作の流れ

```
① Backlog API で HUBS_CMS_TASK・100_REQUESTS の課題を取得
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

## セットアップ

1. 依存パッケージは不要です（Node.js 18 以上の標準 `fetch` のみ使用）。
2. `.env.example` を参考に環境変数を設定します。最低限 `BACKLOG_API_KEY` が必要です。

| 環境変数 | 必須 | 説明 |
| --- | --- | --- |
| `BACKLOG_API_KEY` | ✅ | Backlog の API キー（個人設定 > API から発行） |
| `BACKLOG_SPACE` | | スペース（既定: `iibc.backlog.jp`） |
| `BACKLOG_PROJECT_KEYS` | | 対象プロジェクトキー（既定: `HUBS_CMS_TASK,100_REQUESTS`） |
| `BACKLOG_MEMBER_NAMES` | | 100inc メンバー判定の担当者名 |
| `BACKLOG_EXCLUDE_STATUSES` | | 除外するステータス（既定: `処理済み,完了`） |
| `SLACK_WEBHOOK_URL` | | 設定時は自動送信。未設定時は標準出力のみ |
| `SLACK_CHANNEL_ID` | | 投稿先（既定: `C09CYQLNQNR` = #sol-prj-iibc-op） |
| `SLACK_MENTION_USER_IDS` | | メンション対象の Slack ユーザー ID |

## 実行

```bash
npm run demo      # サンプルデータで書式確認（API 不要）
npm run dry-run   # 実データを取得し、送信せず標準出力に表示
npm run check     # 実行（SLACK_WEBHOOK_URL 設定時は Slack 送信）
```

## スケジュール実行

平日 16:00 JST（= 07:00 UTC）に実行します。cron 式: `0 7 * * 1-5`。

- **Slack Webhook を使う場合**: スケジューラから `npm run check` を実行すれば自動送信されます。
- **Slack MCP（朝アラートと同じ Manta 名義）で送る場合**: `npm run dry-run` の出力を Claude が `#sol-prj-iibc-op` へ投稿します。

> 注意: 担当者の 100inc 判定は担当者名ベースです。確実を期す場合は Backlog ユーザー ID 方式への切り替えを検討してください（`BACKLOG_MEMBER_NAMES` を実際の表示名に合わせる）。
