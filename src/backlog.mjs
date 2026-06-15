// Backlog REST API クライアント（apiKey 認証）。
import { SPACE, API_KEY } from './config.mjs';

const BASE = `https://${SPACE}/api/v2`;

// 配列パラメータ（projectId[] など）に対応したクエリ文字列を生成する。
function buildQuery(params) {
  const parts = [`apiKey=${encodeURIComponent(API_KEY)}`];
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const v of value) parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
    } else if (value !== undefined && value !== null) {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
    }
  }
  return parts.join('&');
}

async function get(path, params = {}) {
  const res = await fetch(`${BASE}${path}?${buildQuery(params)}`);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Backlog API ${path} -> ${res.status}: ${body}`);
  }
  return res.json();
}

// プロジェクトキー（例: 100_REQUESTS）から数値 ID を取得する。
export async function getProjectId(key) {
  const project = await get(`/projects/${encodeURIComponent(key)}`);
  return project.id;
}

// 指定日が期限日の課題を取得する（dueDateSince/Until を同日で指定）。
export async function getIssuesDueOn(projectIds, dateStr) {
  return get('/issues', {
    'projectId[]': projectIds,
    dueDateSince: dateStr,
    dueDateUntil: dateStr,
    count: 100,
    sort: 'dueDate',
  });
}
