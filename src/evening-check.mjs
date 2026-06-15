// IIBC Backlog 夕方残タスクチェック（平日 16:00 JST）。
//
// 流れ:
//   ① Backlog API で HUBS_CMS_TASK・100_REQUESTS の当日期日課題を取得
//   ② 「本日が期限日」かつ「100inc メンバー担当」かつ「処理済み・完了以外」を抽出
//   ③ Slack（#sol-prj-iibc-op）へ結果を送信（Webhook 未設定時は標準出力のみ）
//
// 実行:
//   node src/evening-check.mjs            … 通常実行（Webhook があれば送信）
//   node src/evening-check.mjs --dry-run  … 送信せず標準出力に表示
//   node src/evening-check.mjs --demo     … サンプルデータで書式を確認（API 不要）

import {
  SPACE,
  API_KEY,
  PROJECT_KEYS,
  MEMBER_NAMES,
  EXCLUDE_STATUSES,
  SLACK_WEBHOOK_URL,
} from './config.mjs';
import { getProjectId, getIssuesDueOn } from './backlog.mjs';
import { buildMessage } from './format.mjs';

// Asia/Tokyo の本日（YYYY-MM-DD）。
function todayJST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
}

// Asia/Tokyo の曜日（Sun/Mon/...）。
function weekdayJST() {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', weekday: 'short' }).format(
    new Date(),
  );
}

// 100inc メンバー担当かどうか。"100inc" を含む or メンバー名に部分一致。
function isMember(name) {
  if (!name) return false;
  const normalized = name.replace(/\s+/g, '');
  if (normalized.includes('100inc')) return true;
  return MEMBER_NAMES.some((m) => normalized.includes(m));
}

// 「処理済み・完了」とみなすステータスか。
function isExcludedStatus(name) {
  return EXCLUDE_STATUSES.includes(name);
}

async function sendToSlack(message) {
  const res = await fetch(SLACK_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message }),
  });
  if (!res.ok) {
    throw new Error(`Slack webhook -> ${res.status}: ${await res.text()}`);
  }
}

async function main() {
  const dateStr = todayJST();

  // --demo: API を叩かずサンプルデータで書式確認
  if (process.argv.includes('--demo')) {
    const sample = {
      '100_REQUESTS': [
        {
          summary: '【運用代行】2026年8月5日開催TOEICセミナー（企業）に関するページ制作依頼',
          issueKey: '100_REQUESTS-98',
          assignee: { name: '100inc 阿部' },
          dueDate: `${dateStr}T00:00:00Z`,
          status: { name: '処理中' },
          issueType: { name: '運用代行（ページ作成・修正）' },
        },
        {
          summary: '5/24　[TSW]平均スコア・スコア分布の掲載（6/19公開）',
          issueKey: '100_REQUESTS-58',
          assignee: { name: '桑野 彩花' },
          dueDate: `${dateStr}T00:00:00Z`,
          status: { name: '処理中' },
          issueType: { name: '運用代行（平均スコア・スコア分布）' },
        },
      ],
    };
    console.log(buildMessage({ dateStr, issuesByProject: sample, space: SPACE }));
    return;
  }

  // 平日のみ実行（スケジューラ側でも平日指定するが二重防御）。
  const weekday = weekdayJST();
  if (weekday === 'Sat' || weekday === 'Sun') {
    console.log(`[skip] ${dateStr}（${weekday}）は土日のためスキップします。`);
    return;
  }

  if (!API_KEY) {
    throw new Error('BACKLOG_API_KEY が未設定です。環境変数を設定してください。');
  }

  // プロジェクトキー → 数値 ID（解決できないキーは警告して除外）。
  const idByKey = {};
  for (const key of PROJECT_KEYS) {
    try {
      idByKey[key] = await getProjectId(key);
    } catch (e) {
      console.warn(`[warn] プロジェクト "${key}" を解決できませんでした: ${e.message}`);
    }
  }
  const projectIds = Object.values(idByKey);
  if (projectIds.length === 0) {
    throw new Error('有効なプロジェクトが 1 つもありません。BACKLOG_PROJECT_KEYS を確認してください。');
  }

  // 当日期日の課題を取得。
  const issues = await getIssuesDueOn(projectIds, dateStr);

  // フィルタ: 当日期日 & 100inc メンバー担当 & 処理済み/完了以外。
  const keyById = Object.fromEntries(Object.entries(idByKey).map(([k, v]) => [v, k]));
  const issuesByProject = Object.fromEntries(Object.keys(idByKey).map((k) => [k, []]));
  for (const issue of issues) {
    const due = (issue.dueDate || '').slice(0, 10);
    if (due !== dateStr) continue;
    if (!isMember(issue.assignee?.name)) continue;
    if (isExcludedStatus(issue.status?.name)) continue;
    const key = keyById[issue.projectId];
    if (key && issuesByProject[key]) issuesByProject[key].push(issue);
  }

  const message = buildMessage({ dateStr, issuesByProject, space: SPACE });
  const total = Object.values(issuesByProject).reduce((sum, arr) => sum + arr.length, 0);

  const dryRun = process.argv.includes('--dry-run') || !SLACK_WEBHOOK_URL;
  if (dryRun) {
    console.log('----- DRY RUN（Slack 未送信）-----');
    console.log(message);
    return;
  }

  await sendToSlack(message);
  console.log(`[sent] ${dateStr} 夕方チェックを送信しました（残タスク ${total} 件）。`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
