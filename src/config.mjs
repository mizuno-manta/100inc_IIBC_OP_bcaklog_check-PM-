// IIBC Backlog 夕方残タスクチェックの設定値。
// すべて環境変数で上書き可能（既定値は現行運用に合わせている）。
//
// ※ 顧客方針により Backlog の API 利用は禁止。本ツールは画面操作（ブラウザ
//   自動操作）で課題を取得する。認証は Backlog のログイン画面経由で行う。

function list(value, fallback) {
  return (value || fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(value);
}

// ── Backlog（画面操作）──
export const SPACE = process.env.BACKLOG_SPACE || 'iibc.backlog.jp';
export const PROJECT_KEYS = list(process.env.BACKLOG_PROJECT_KEYS, 'HUBS_CMS_TASK,100_REQUESTS');

// ログイン情報（画面操作）。STORAGE_STATE がある場合はそちらを優先しログインを省略。
export const BACKLOG_EMAIL = process.env.BACKLOG_EMAIL || '';
export const BACKLOG_PASSWORD = process.env.BACKLOG_PASSWORD || '';
// 事前にログイン済みの Cookie を保存した Playwright storageState JSON のパス（任意）。
export const BACKLOG_STORAGE_STATE = process.env.BACKLOG_STORAGE_STATE || '';

// ログイン方式: 'nulab'（Nulab アカウント/SSO・apps.nulab.com で入力）/ 'form'
// （Backlog ネイティブフォーム・LoginDisplay.action で入力）/ 'auto'（既定: nulab を試す）。
// IIBC は Nulab アカウント認証のため既定を 'nulab' とする。
export const BACKLOG_LOGIN_METHOD = (process.env.BACKLOG_LOGIN_METHOD || 'nulab').toLowerCase();

// ── ブラウザ ──
// プリインストール済み Chromium（Playwright）。未指定なら Playwright の既定を使用。
export const CHROMIUM_EXECUTABLE = process.env.CHROMIUM_EXECUTABLE || '';
export const HEADLESS = bool(process.env.HEADLESS, true);
// TLS 傍受プロキシ環境では証明書検証を無効化する必要がある（既定: 有効）。
export const IGNORE_HTTPS_ERRORS = bool(process.env.IGNORE_HTTPS_ERRORS, true);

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
