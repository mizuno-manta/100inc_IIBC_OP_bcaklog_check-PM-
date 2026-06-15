// Nulab アカウント（apps.nulab.com SSO）経由でログインし、storageState を保存する駆動スクリプト。
//
// 画面のないクラウド環境向け。ヘッドレスで Nulab ログインを進め、各段階で
// スクリーンショット / HTML ダンプを /tmp に保存する。2FA が有効な場合のみ
// /tmp/2fa-code.txt をポーリングしてコードを受け取る（無効なら素通り）。
//
// 必要な環境変数:
//   NULAB_EMAIL (or BACKLOG_EMAIL) … Nulab ログイン用メールアドレス
//   BACKLOG_PASSWORD               … Nulab アカウントのパスワード
//
// フロー（apps.nulab.com の React SPA）:
//   #email 入力 → #next → #password 入力 → #signin → Backlog へ戻る
//
// 出力:
//   /tmp/nulab-step-*.png|.html … 各段階のダンプ
//   /tmp/nulab-status.txt        … "WAIT_2FA" / "DONE" / "ERROR:..."
//   backlog-state.json (BACKLOG_STORAGE_STATE) … 成功時の Cookie

import { createRequire } from 'node:module';
import { writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { SPACE, CHROMIUM_EXECUTABLE, IGNORE_HTTPS_ERRORS } from '../src/config.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node22/lib/node_modules/playwright'));
}

const EMAIL = process.env.NULAB_EMAIL || process.env.BACKLOG_EMAIL || '';
const PASSWORD = process.env.BACKLOG_PASSWORD || '';
const OUT = process.env.BACKLOG_STORAGE_STATE || './backlog-state.json';
const AUTH_URL = `https://${SPACE}/NulabAccountAuthentication.action?url=%2Fdashboard`;
const CODE_FILE = '/tmp/2fa-code.txt';
const STATUS = '/tmp/nulab-status.txt';

function setStatus(s) {
  writeFileSync(STATUS, s + '\n');
  console.log('[status]', s);
}

async function dump(page, name) {
  try {
    await page.screenshot({ path: `/tmp/nulab-${name}.png` });
    writeFileSync(`/tmp/nulab-${name}.html`, await page.content());
    console.log(`[dump] /tmp/nulab-${name}.{png,html}  url=${page.url()}`);
  } catch (e) {
    console.log('[dump] failed', name, e.message);
  }
}

async function waitForCode(timeoutMs = 240000) {
  if (existsSync(CODE_FILE)) rmSync(CODE_FILE);
  setStatus('WAIT_2FA');
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(CODE_FILE)) {
      const code = readFileSync(CODE_FILE, 'utf8').trim();
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('2FA コード待ちがタイムアウトしました');
}

(async () => {
  if (!EMAIL || !PASSWORD) {
    setStatus('ERROR: NULAB_EMAIL / BACKLOG_PASSWORD が未設定です');
    process.exit(1);
  }
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROMIUM_EXECUTABLE || undefined,
    args: IGNORE_HTTPS_ERRORS ? ['--ignore-certificate-errors'] : [],
  });
  const context = await browser.newContext({
    ignoreHTTPSErrors: IGNORE_HTTPS_ERRORS,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  });
  const page = await context.newPage();
  try {
    // 1) Backlog → Nulab Account サインインへ直接遷移
    await page.goto(AUTH_URL, { waitUntil: 'networkidle', timeout: 60000 });
    await dump(page, 'step1-signin');

    // 2) メールアドレス入力 → 次へ
    await page.locator('#email').waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('#email').fill(EMAIL);
    await page.locator('#next').click();

    // 3) パスワード入力 → ログイン
    await page.locator('#password').waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('#password').fill(PASSWORD);
    await dump(page, 'step2-password-filled');
    await page.locator('#signin').click();
    await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await dump(page, 'step3-after-signin');

    // 4) 2FA コード画面か判定（無効なら素通り）
    const has2fa =
      (await page.locator(
        'input[autocomplete="one-time-code"], input[name="code"], input[name="otp"], input[name="authCode"], input[inputmode="numeric"]',
      ).count()) > 0;
    if (has2fa) {
      console.log('[info] 2FA 画面を検出。/tmp/2fa-code.txt にコードを書き込んでください。');
      const code = await waitForCode();
      const f = page.locator(
        'input[autocomplete="one-time-code"], input[name="code"], input[name="otp"], input[name="authCode"], input[inputmode="numeric"]',
      ).first();
      await f.fill(code);
      await page.locator('button[type="submit"], #signin, button:has-text("認証"), button:has-text("続行")').first().click();
      await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(3000);
      await dump(page, 'step4-after-2fa');
    } else {
      console.log('[info] 2FA 画面は検出せず。');
    }

    // 5) ダッシュボード到達を確認
    await page.goto(`https://${SPACE}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000);
    await dump(page, 'step5-dashboard');
    const onLogin = /\/login|nulab\.com|apps\.nulab|LoginDisplay/i.test(page.url());
    const hasForm = (await page.locator('input[type="password"]').count()) > 0;
    if (onLogin || hasForm) {
      setStatus('ERROR: 認証未完了（ダッシュボード到達せず）');
      await browser.close();
      process.exit(2);
    }

    await context.storageState({ path: OUT });
    setStatus('DONE');
    console.log(`\n保存しました: ${OUT}`);
    await browser.close();
  } catch (err) {
    await dump(page, 'error');
    setStatus('ERROR: ' + err.message);
    console.error(err);
    await browser.close();
    process.exit(1);
  }
})();
