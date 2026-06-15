// Backlog ログインセッション保存ヘルパー（一度だけ手動実行）。
//
// 顧客方針により API 不使用 + 2FA / Nulab アカウント（SSO）環境のため、
// フォーム自動ログインは安定しない。本スクリプトで「人が一度だけ手動ログイン」し、
// その後の Cookie（Playwright storageState）を JSON に保存して再利用する。
//
// 使い方（画面のあるローカル環境で実行）:
//   HEADLESS=false node src/save-session.mjs
//   1) 開いたブラウザで Backlog に手動ログイン（2FA も通過）
//   2) ダッシュボードまで進んだらターミナルで Enter
//   3) backlog-state.json（既定）が保存される
//
// 生成した JSON をクラウド環境へ渡し、BACKLOG_STORAGE_STATE にパスを設定する。
//
// 注意: Backlog / Nulab のセッション Cookie には有効期限があるため、
//       失効したら本スクリプトで取り直す。

import { createRequire } from 'node:module';
import readline from 'node:readline';
import { SPACE, CHROMIUM_EXECUTABLE, IGNORE_HTTPS_ERRORS } from './config.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node22/lib/node_modules/playwright'));
}

const OUT = process.env.BACKLOG_STORAGE_STATE || './backlog-state.json';
const HEADLESS = /^(1|true|yes|on)$/i.test(process.env.HEADLESS || 'false');

function waitForEnter(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(prompt, () => { rl.close(); resolve(); }));
}

(async () => {
  const browser = await chromium.launch({
    headless: HEADLESS,
    executablePath: CHROMIUM_EXECUTABLE || undefined,
    args: IGNORE_HTTPS_ERRORS ? ['--ignore-certificate-errors'] : [],
  });
  const context = await browser.newContext({
    ignoreHTTPSErrors: IGNORE_HTTPS_ERRORS,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });
  const page = await context.newPage();
  // /login は 404。未認証で /dashboard を開くと /LoginDisplay.action へ遷移する。
  await page.goto(`https://${SPACE}/dashboard`, { waitUntil: 'domcontentloaded' });

  console.log('\nブラウザで Backlog に手動ログインしてください（2FA も通過）。');
  console.log('ダッシュボードまで進んだら、このターミナルで Enter を押してください。');
  await waitForEnter('\n>> ログイン完了後 Enter: ');

  await context.storageState({ path: OUT });
  console.log(`\n保存しました: ${OUT}`);
  console.log('この値を BACKLOG_STORAGE_STATE に設定してください。');

  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
