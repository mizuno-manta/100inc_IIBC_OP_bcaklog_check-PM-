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
  // IIBC ログイン画面（iibc.backlog.jp）の実 DOM で確定。
  // 同一ページに「ヌーラボアカウントでログイン」ボタン（#NulabAccountAuthentication_submit）が
  // 併存するため、Backlog フォーム（#Login）にスコープを限定して SSO 側の誤クリックを防ぐ。
  loginUserId: '#Login #userId, #userId, input[name="userId"], input[type="email"], input[name="mailAddress"]',
  loginPassword: '#Login #password, #password, input[name="password"], input[type="password"]',
  loginSubmit: '#Login #submit, #Login input[type="submit"], #submit',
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
// 認証を確認する。Backlog は 2FA / Nulab アカウント（SSO）を使うため、
// 通常は事前に保存した storageState（ログイン後 Cookie）を再利用する。
async function ensureLoggedIn(page) {
  await page.goto(`https://${SPACE}/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  const onLogin = /\/login|nulab\.com|apps\.nulab/i.test(page.url());
  const hasForm = (await page.locator(SELECTORS.loginPassword).count()) > 0;

  // 認証済み（ログイン画面でもフォームでもない）ならそのまま続行。
  if (!onLogin && !hasForm) return;

  // storageState 利用時に未認証 = セッション失効。再取得を促す。
  if (BACKLOG_STORAGE_STATE) {
    throw new Error(
      '保存セッション（storageState）が失効しています。`node src/save-session.mjs` で再取得してください。',
    );
  }

  // 2FA / SSO 環境ではフォーム自動ログインは不可。storageState 方式を案内。
  if (!BACKLOG_EMAIL || !BACKLOG_PASSWORD) {
    throw new Error(
      'Backlog が未認証です。2FA / Nulab アカウント環境では BACKLOG_STORAGE_STATE（保存 Cookie）を設定してください。',
    );
  }

  // 2FA が無効な場合のみ通る、ベストエフォートのフォームログイン。
  // /dashboard へのアクセスで既にログインフォームへ着地済みなら再遷移しない
  // （/login が別レイアウトへ飛ぶ事故を避ける）。フォームが無い時のみ /login を開く。
  if (!hasForm) {
    await page.goto(`https://${SPACE}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.locator(SELECTORS.loginUserId).first().fill(BACKLOG_EMAIL);
  await page.locator(SELECTORS.loginPassword).first().fill(BACKLOG_PASSWORD);
  await Promise.all([
    page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}),
    page.locator(SELECTORS.loginSubmit).first().click(),
  ]);
  if (/\/login|nulab/i.test(page.url())) {
    throw new Error(
      'フォームログインに失敗しました。2FA / SSO の可能性が高いため BACKLOG_STORAGE_STATE を利用してください。',
    );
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
      await ensureLoggedIn(page);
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
