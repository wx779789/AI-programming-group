import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installWeatherMock, isWeatherUrl } from './weather-mocks.mjs';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.ROOM_URL || 'http://127.0.0.1:5173';
const seed = JSON.parse(readFileSync('src/data/room.json', 'utf8'));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-swiftshader'],
});

function withAvatar(modelUrl) {
  return {
    ...seed,
    avatar: {
      ...seed.avatar,
      mode: 'gltf',
      modelUrl,
      scale: 1,
      yawOffset: 0,
      height: 1700,
      clips: { idle: 'Idle', walk: 'Walking' },
      shadow: true,
      firstPersonVisibility: false,
    },
  };
}

async function openPage(plan, collectErrors) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  if (collectErrors) {
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => {
      if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && !isWeatherUrl(r.url())) external.push(r.url());
    });
  }
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), ['cozy-room-v1', JSON.stringify(plan)]);
  await installWeatherMock(page);
  await page.goto(base, { waitUntil: 'networkidle' });
  return { context, page, errors, external };
}

let success=false;
try {
  const valid = await openPage(withAvatar('./avatars/test/robot-expressive/RobotExpressive.glb'), true);
  const { context, page, errors, external } = valid;
  await page.waitForFunction(() => window.roomStudio?.avatar?.info?.state === 'gltf', {}, { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.roomStudio.avatar.info.state), 'gltf');
  const bounds = await page.evaluate(() => window.roomStudio.avatar.bounds);
  assert.ok(Math.abs(bounds.height - 1.7) < 0.06, `expected ~1.7m avatar, got ${JSON.stringify(bounds)}`);

  await page.locator('[data-action="mode-follow"]').click();
  await page.waitForFunction(() => window.roomStudio?.avatar?.root.visible === true, {}, { timeout: 5000 });

  // Walk through the foyer doorway while holding W. The avatar must switch to walk
  // and use code-driven translation; the room's collision also has to stay active.
  await page.evaluate(() => Object.assign(window.roomStudio.walker, { x: 12750, z: 10250, yaw: -Math.PI / 2, pitch: 0 }));
  const before = await page.evaluate(() => window.roomStudio.walker.x);
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.roomStudio.avatar.info.walking === true, {}, { timeout: 5000 });
  await page.waitForFunction(x => window.roomStudio.walker.x < x - 100, before, { timeout: 5000 });
  const during = await page.evaluate(() => ({ x: window.roomStudio.walker.x, info: window.roomStudio.avatar.info }));
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.roomStudio.avatar.info.walking === false, {}, { timeout: 5000 });
  assert.ok(during.x < before - 100, 'walker should advance while the avatar walks');

  await page.evaluate(() => Object.assign(window.roomStudio.walker, { x: 5500, z: 9375, yaw: -Math.PI / 2, pitch: -0.04 }));
  await page.waitForTimeout(1200);
  mkdirSync('docs/screenshots', { recursive: true });
  await page.screenshot({ path: 'docs/screenshots/avatar-test.png' });

  await page.locator('[data-action="mode-first"]').click();
  assert.equal(await page.evaluate(() => window.roomStudio.avatar.root.visible), false, 'first person must hide the avatar');
  await page.locator('[data-action="mode-follow"]').click();
  assert.equal(await page.evaluate(() => window.roomStudio.avatar.root.visible), true, 'follow mode must show the avatar');
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.equal(external.length, 0, external.join('\n'));
  await context.close();

  // A missing file must not break the scene: it falls back to the placeholder
  // and informs the user.
  const fallback = await openPage(withAvatar('./avatars/missing-avatar.glb'), false);
  await fallback.page.waitForFunction(() => window.roomStudio?.avatar?.info?.state === 'error', {}, { timeout: 20000 });
  assert.equal(await fallback.page.evaluate(() => window.roomStudio.avatar.info.state), 'error');
  await fallback.page.locator('[data-action="mode-follow"]').click();
  assert.equal(await fallback.page.evaluate(() => window.roomStudio.avatar.root.visible), true);
  assert.ok(await fallback.page.evaluate(() => window.roomStudio.avatar.root.children.length > 0));
  await fallback.page.waitForSelector('#toast:not([hidden])', { timeout: 3000 });
  const toast = await fallback.page.locator('#toast').textContent();
  assert.ok(toast?.includes('人物模型加载失败'), `fallback toast was: ${toast}`);
  await fallback.context.close();

  console.log(JSON.stringify({
    loaded: true,
    normalized: true,
    idleWalkSwitch: true,
    firstPersonHidden: true,
    followShown: true,
    fallback: true,
    testAsset: 'public/avatars/test/robot-expressive/RobotExpressive.glb',
    consoleErrors: errors.length,
    externalRequests: external.length,
    screenshot: 'docs/screenshots/avatar-test.png',
  }, null, 2));
  success=true;
} finally {
  await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
  if(success)process.exit(0);
}
