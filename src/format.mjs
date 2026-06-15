// Slack 投稿メッセージの組み立て。
// 朝アラート（IIBC Backlog 期日アラート）と同じ Slack 絵文字ショートコード書式に合わせる。
import { MENTION_USER_IDS, PROJECT_KEYS } from './config.mjs';

const SEP = '━'.repeat(20);

function mentions() {
  return MENTION_USER_IDS.map((id) => `<@${id}>`).join(' ');
}

// ISO 文字列（2026-06-15T00:00:00Z）→ 2026/06/15
function formatDueDate(iso) {
  const d = (iso || '').slice(0, 10);
  return d ? d.replace(/-/g, '/') : '';
}

function issueBlock(issue, space) {
  const url = issue.url || `https://${space}/view/${issue.issueKey}`;
  const assignee = issue.assignee?.name || '（未設定）';
  const status = issue.status?.name || '';
  const type = issue.issueType?.name || '';
  return [
    SEP,
    `:pushpin: *${issue.summary}*`,
    `:link: <${url}>`,
    `:bust_in_silhouette: 担当者：${assignee}`,
    `:date: 期限日：${formatDueDate(issue.dueDate)}`,
    `:bar_chart: ステータス：${status}`,
    `:label: 種別：${type}`,
  ].join('\n');
}

// 夕方チェックのメッセージを生成する。
// issuesByProject: { [projectKey]: issue[] }
export function buildMessage({ dateStr, issuesByProject, space }) {
  const total = Object.values(issuesByProject).reduce((sum, arr) => sum + arr.length, 0);

  if (total === 0) {
    return [
      `:white_check_mark: *IIBC Backlog 夕方チェック（${dateStr}）*`,
      '本日期日の残タスクはありません。お疲れ様でした！',
      mentions(),
    ].join('\n');
  }

  const lines = [
    `:rotating_light: *IIBC Backlog 夕方チェック（${dateStr}）*`,
    `本日期日で未処理のタスクが ${total} 件 残っています。至急対応してください！`,
    mentions(),
  ];

  for (const key of PROJECT_KEYS) {
    const arr = issuesByProject[key] || [];
    if (arr.length === 0) continue;
    lines.push('', `【 ${key} 】 ${arr.length} 件`);
    for (const issue of arr) lines.push(issueBlock(issue, space));
  }

  return lines.join('\n');
}
