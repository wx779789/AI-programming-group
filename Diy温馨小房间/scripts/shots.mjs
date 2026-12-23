import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { installWeatherMock } from './weather-mocks.mjs';

const path = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(path) ? path : undefined),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const base = process.env.ROOM_URL || 'http://127.0.0.1:5173';
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const state = await installWeatherMock(page, {
  weather: { weather_code: 2, temperature_2m: 18.4, is_day: 1, wind_speed_10m: 8.2, cloud_cover: 35 },
  reverseCity: '上海',
});
mkdirSync('docs/screenshots', { recursive: true });
const shot = async name => { await page.waitForTimeout(1400); await page.screenshot({ path: 'docs/screenshots/' + name + '.png' }); };
const action = async name => page.locator('[data-action="' + name + '"]').first().click();
const go = async (x, z, yaw, pitch) => {
  await page.evaluate(({ x, z, yaw, pitch }) => { Object.assign(window.roomStudio.walker, { x, z, yaw, pitch }); window.roomStudio.faceWalker(yaw); }, { x, z, yaw, pitch });
  await page.waitForTimeout(350);
};

let success=false;
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.roomStudio?.renderer.info.render.calls > 0);
  await page.waitForFunction(() => window.roomStudio.weather.current.phase === 'ready', {}, { timeout: 15000 });
  await page.waitForTimeout(900);

  await shot('reference');
  await action('materials'); await action('library');
  await page.locator('.catalog-card img').first().waitFor({ timeout: 30000 });
  await shot('edit-panels');
  await action('close-library'); await action('close-materials');

  await action('mode-first');
  await go(7750, 9000, -1.3, -.04);
  await shot('first-person');

  // Close view of the new walnut wood grain, fabric and brass handles.
  await go(8000, 10500, Math.PI / 2, -.35);
  await shot('furniture-texture');

  // Bed interaction prompt and sleep overlay.
  await go(4100, 1500, -Math.PI / 2, -.08);
  await shot('bed-prompt');
  await page.keyboard.press('e'); await page.waitForTimeout(500);
  await shot('sleep-overlay');
  await page.keyboard.press('e'); await page.waitForTimeout(300);

  // Wardrobe: open it and capture the open doors, then close them again.
  await go(10400, 1875, -Math.PI / 2, -.04);
  await page.keyboard.press('e'); await page.waitForTimeout(3200);
  await shot('wardrobe-open');
  await page.keyboard.press('e'); await page.waitForTimeout(300);

  // Washing hands at the bathroom vanity.
  await go(7050, 2625, -Math.PI / 2, -.55);
  await page.keyboard.press('e'); await page.waitForTimeout(600);
  await shot('wash-hands');
  await page.waitForTimeout(3600);

  // A close view of the meal on the dining table.
  await go(8000, 10500, Math.PI / 2, -.32);
  await page.keyboard.press('e'); await page.waitForTimeout(800);
  await shot('dining-meal');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F23').busy === null, {}, { timeout: 9000 });

  // Third-person follow/walk/sit with the avatar and the meal interaction.
  await action('mode-follow');
  await go(8000, 10500, Math.PI / 2, -.10);
  await page.keyboard.press('e'); await page.waitForTimeout(800);
  await shot('third-person-eat');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F23').busy === null, {}, { timeout: 9000 });
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'stand', {}, { timeout: 3000 });
  await page.waitForTimeout(2200);

  await go(5500, 9375, -Math.PI / 2, -.04);
  await shot('third-person-follow');
  await page.keyboard.down('w'); await shot('third-person-walk'); await page.keyboard.up('w');
  await go(8500, 9300, 0, 0);
  await page.keyboard.press('e'); await page.waitForTimeout(500);
  await shot('third-person-sit');
  await page.keyboard.press('e'); await page.waitForTimeout(200);

  // Overview of the fenced lawn from the gate, with the avatar beside the house.
  await go(13500, 17100, Math.PI, -.03);
  await shot('garden-outdoor');

  // Showcase the avatar turning to face its movement direction while strafing.
  await go(13500, 16000, 0, 0);
  await page.keyboard.down('d'); await page.waitForTimeout(500);
  await page.screenshot({ path: 'docs/screenshots/avatar-turn.png' });
  await page.keyboard.up('d');

  // Switch the mocked live weather to rain through the same API the widget uses.
  state.weather = { ...state.weather, weather_code: 61, temperature_2m: 12.1, is_day: 1, wind_speed_10m: 14, precipitation: 1.4, cloud_cover: 95 };
  await page.locator('.weather-retry').click();
  await page.waitForFunction(() => window.roomStudio.weatherScene.debug.category === 'rain' && window.roomStudio.weatherScene.debug.rain > .05, {}, { timeout: 8000 });
  await action('mode-first');
  await go(9600, 16000, 0, .02);
  await shot('weather-rain');

  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Saved screenshots to docs/screenshots (' + errors.length + ' console errors)');
  success=true;
} finally {
 await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 if(success)process.exit(0);
}
