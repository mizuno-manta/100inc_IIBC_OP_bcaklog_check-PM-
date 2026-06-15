// Backlog 課題取得（画面操作 / Playwright + Chromium）。
//
// 顧客方針により API 利用は禁止のため、ブラウザでログイン画面を操作して
// 課題一覧ページから情報を取得する。
//
// ※ 注意: この環境のネットワーク egress 許可リストに `iibc.backlog.jp` を
//   追加しないと到達できない（追加前は 403 host_not_allowed）。
//   到達可能になった後、実画面の DOM に合わせて下記 SELECTORS / URL を確定する。

import { createRequire } from 'node:module';
import {
  SPACE,
  BACKLOG_EMAIL,
  BACKLOG_PASSWORD,
  BACKLOG_STORAGE_STATE,
  CHROMIUM_EXECUTABLE,
  HEADLESS,
  IGNORE_HTTPS_ERRORS,
} from './config.mjs';

// グローバル導入された Playwright を解決する（環境にプリインストール済み）。
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node22/lib/node_modules/playwright'));
}

// ── 画面操作で参照するセレクタ / URL（実画面で要確定）────────────────────
const SELECTORS = {
  loginUserId: '#userId, input[name="userId"], input[type="email"], input[name="mailAddress"]',
  loginPassword: 'input[type="password"], #password, input[name="password"]',
  loginSubmit: '#login, button[type="submit"], input[type="submit"]',
  // 課題一覧ページの 1 課題行と各項目（Backlog の一覧 DOM に合わせて確定する）
  issueRow: '.issue-list__item, tr.issuesList__row, [data-issue-key]',
};
// 課題一覧ページ URL（プロジェクトキーごと）。期日での絞り込みは画面側フィルタに依存。
function issueListUrl(projectKey) {
  if (process.env.BACKLOG_ISSUE_LIST_URL_TEMPLATE) {
    return process.env.BACKLOG_ISSUE_LIST_URL_TEMPLATE
      .replace('{space}', SPACE)
      .replace('{key}', projectKey);
  }
  return `https://${SPACE}/find/${projectKey}`;
}
// ───────────────────────────────────────────────────────────────────────

async function launchBrowser() {
  return chromium.launch({
    headless: HEADLESS,
    executablePath: CHROMIUM_EXECUTABLE || undefined,
    args: IGNORE_HTTPS_ERRORS ? ['--ignore-certificate-errors'] : [],
  });
}

async function newContext(browser) {
  const opts = {
    ignoreHTTPSErrors: IGNORE_HTTPS_ERRORS,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  };
  if (BACKLOG_STORAGE_STATE) opts.storageState = BACKLOG_STORAGE_STATE;
  return browser.newContext(opts);
}

// ログイン画面を操作して認証する（storageState 指定時は不要）。
async function login(page) {
  await page.goto(`https://${SPACE}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // すでにログイン済み（storageState 利用時）はフォームが出ない場合がある。
  const hasForm = await page.locator(SELECTORS.loginPassword).count();
  if (!hasForm) return;

  if (!BACKLOG_EMAIL || !BACKLOG_PASSWORD) {
    throw new Error('BACKLOG_EMAIL / BACKLOG_PASSWORD が未設定です（画面ログインに必要）。');
  }
  await page.locator(SELECTORS.loginUserId).first().fill(BACKLOG_EMAIL);
  await page.locator(SELECTORS.loginPassword).first().fill(BACKLOG_PASSWORD);
  await Promise.all([
    page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}),
    page.locator(SELECTORS.loginSubmit).first().click(),
  ]);
  // ログイン後のページに到達したことを軽く確認。
  if (/\/login/.test(page.url())) {
    throw new Error('ログインに失敗した可能性があります（/login のまま）。認証情報や 2FA をご確認ください。');
  }
}

// 1 プロジェクトの課題一覧を取得する。返り値は生の課題オブジェクト配列。
// （DOM 抽出は実画面で確定。現状は要素が見つからない場合に空配列を返す。）
async function scrapeProject(page, projectKey) {
  await page.goto(issueListUrl(projectKey), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500); // 一覧の遅延描画を待つ

  // ページ内で課題行を走査し、各項目を抽出する。
  // ここは Backlog の実 DOM に合わせて確定が必要（要検証）。
  const issues = await page.evaluate(
    ({ rowSel, space }) => {
      const text = (el) => (el ? el.textContent.trim() : '');
      const rows = Array.from(document.querySelectorAll(rowSel));
      return rows.map((row) => {
        const link = row.querySelector('a[href*="/view/"]');
        const href = link ? link.getAttribute('href') : '';
        const issueKey = href ? href.split('/view/')[1] : (row.getAttribute('data-issue-key') || '');
        return {
          issueKey,
          url: href ? new URL(href, `https://${space}`).href : '',
          summary: text(link) || text(row.querySelector('[class*="summary"]')),
          assignee: { name: text(row.querySelector('[class*="assigner"], [class*="assignee"]')) },
          dueDate: text(row.querySelector('[class*="dueDate"], [class*="limit"]')),
          status: { name: text(row.querySelector('[class*="status"]')) },
          issueType: { name: text(row.querySelector('[class*="issueType"], [class*="type"]')) },
        };
      });
    },
    { rowSel: SELECTORS.issueRow, space: SPACE },
  );

  return issues.map((it) => ({ ...it, projectKey }));
}

// デバッグ用: 失敗時に HTML とスクリーンショットを保存する。
async function dumpForDebug(page, label) {
  try {
    const dir = process.env.DEBUG_DUMP_DIR || '/tmp';
    await page.screenshot({ path: `${dir}/backlog-${label}.png`, fullPage: true }).catch(() => {});
    const html = await page.content().catch(() => '');
    const { writeFile } = await import('node:fs/promises');
    await writeFile(`${dir}/backlog-${label}.html`, html).catch(() => {});
    console.warn(`[debug] ${dir}/backlog-${label}.{png,html} を保存しました`);
  } catch {
    /* noop */
  }
}

// 全プロジェクトの課題を画面操作で取得する。
export async function fetchIssues(projectKeys) {
  const browser = await launchBrowser();
  try {
    const context = await newContext(browser);
    const page = await context.newPage();
    try {
      await login(page);
    } catch (e) {
      await dumpForDebug(page, 'login');
      throw e;
    }

    const all = [];
    for (const key of projectKeys) {
      try {
        const issues = await scrapeProject(page, key);
        all.push(...issues);
      } catch (e) {
        await dumpForDebug(page, `list-${key}`);
        console.warn(`[warn] プロジェクト "${key}" の取得に失敗: ${e.message}`);
      }
    }
    return all;
  } finally {
    await browser.close();
  }
}
