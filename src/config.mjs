// IIBC Backlog 夕方残タスクチェックの設定値。
// すべて環境変数で上書き可能（既定値は現行運用に合わせている）。

function list(value, fallback) {
  return (value || fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// ── Backlog ──
export const SPACE = process.env.BACKLOG_SPACE || 'iibc.backlog.jp';
export const API_KEY = process.env.BACKLOG_API_KEY || '';
export const PROJECT_KEYS = list(process.env.BACKLOG_PROJECT_KEYS, 'HUBS_CMS_TASK,100_REQUESTS');

// ── フィルター ──
// 100inc メンバー判定用の担当者名（スペースは無視して部分一致）
export const MEMBER_NAMES = list(
  process.env.BACKLOG_MEMBER_NAMES,
  '桑野彩花,阿部悠一,羽鳥歩波,田嶋知世,水野信太郎',
).map((s) => s.replace(/\s+/g, ''));

// 「処理済み・完了」として除外するステータス名
export const EXCLUDE_STATUSES = list(process.env.BACKLOG_EXCLUDE_STATUSES, '処理済み,完了');

// ── Slack ──
export const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL || '';
export const SLACK_CHANNEL_ID = process.env.SLACK_CHANNEL_ID || 'C09CYQLNQNR'; // #sol-prj-iibc-op
export const MENTION_USER_IDS = list(
  process.env.SLACK_MENTION_USER_IDS,
  'U02QC7GGY8P,U04SS1P1YBY,U07SW0XH63Z,U02TTUEAXL6,U04RMLC4XS6',
);
