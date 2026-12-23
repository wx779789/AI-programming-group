import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installWeatherMock } from './weather-mocks.mjs';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.ROOM_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-swiftshader'],
});

async function open(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const state = await installWeatherMock(page, options);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.roomStudio?.renderer.info.render.calls > 0);
  return { page, state, errors };
}

async function waitChip(page, text) {
  await page.waitForFunction(t => (document.querySelector('.weather-chip')?.textContent ?? '').includes(t), text, { timeout: 15000 });
}

async function waitWeather(page, phase) {
  await page.waitForFunction(p => window.roomStudio.weather.current.phase === p, phase, { timeout: 15000 });
}

let success=false;
try {
  // 1. GPS position, reverse geocoding, live chip, and weather-driven scene changes.
  const { page: main, state: mainState, errors: mainErrors } = await open();
  await waitWeather(main, 'ready');
  await waitChip(main, '测试市');
  assert.ok((await main.locator('.weather-chip').innerText()).includes('18'), 'weather card should show the mocked temperature');
  assert.ok((await main.locator('.weather-chip').innerText()).includes('多云'), 'weather card should show the mapped condition');
  let debug = await main.evaluate(() => window.roomStudio.weatherScene.debug);
  assert.equal(debug.category, 'partly');
  assert.equal(debug.isDay, true);
  assert.equal(debug.weather.location.source, 'gps');
  assert.equal(debug.weather.location.name, '测试市');
  mainState.weather = { ...mainState.weather, weather_code: 61, temperature_2m: 12.1, is_day: 1, wind_speed_10m: 14, precipitation: 1.4, cloud_cover: 95 };
  await main.locator('.weather-retry').click();
  await waitChip(main, '小雨');
  await main.waitForFunction(() => window.roomStudio.weatherScene.debug.category === 'rain' && window.roomStudio.weatherScene.debug.rain > 0.05, {}, { timeout: 8000 });
  mainState.weather = { ...mainState.weather, weather_code: 71, temperature_2m: -3.2, is_day: 1 };
  await main.locator('.weather-retry').click();
  await waitChip(main, '小雪');
  await main.waitForFunction(() => window.roomStudio.weatherScene.debug.category === 'snow' && window.roomStudio.weatherScene.debug.snow > 0.05, {}, { timeout: 8000 });
  mainState.weather = { ...mainState.weather, weather_code: 0, temperature_2m: 6.0, is_day: 0, precipitation: 0, cloud_cover: 10 };
  await main.locator('.weather-retry').click();
  await waitChip(main, '晴朗');
  await main.waitForFunction(() => window.roomStudio.weatherScene.debug.isDay === false && window.roomStudio.weatherScene.debug.stars > 0.05, {}, { timeout: 8000 });
  assert.equal(await main.evaluate(() => window.roomStudio.weatherScene.debug.weather.isDay), false);
  assert.deepEqual(mainErrors, []);
  await main.close();

  // 2. Denied geolocation must fall back to IP location (ipinfo.io is first).
  const { page: ipPage, errors: ipErrors } = await open({ geo: 'denied' });
  await waitWeather(ipPage, 'ready');
  await waitChip(ipPage, 'IPinfo测试市');
  const ipInfo = await ipPage.evaluate(() => window.roomStudio.weather.current.data.location);
  assert.equal(ipInfo.source, 'ip');
  assert.equal(ipInfo.provider, 'ipinfo.io');
  assert.equal(ipInfo.name, 'IPinfo测试市');
  assert.deepEqual(ipErrors, []);
  await ipPage.close();

  // 2b. If the first IP provider is rate-limited, try GeoJS.
  const { page: geoPage, errors: geoErrors } = await open({ geo: 'denied', ipinfoFail: true });
  await waitWeather(geoPage, 'ready');
  await waitChip(geoPage, 'GeoJS测试市');
  const geoInfo = await geoPage.evaluate(() => window.roomStudio.weather.current.data.location);
  assert.equal(geoInfo.source, 'ip');
  assert.equal(geoInfo.provider, 'geojs.io');
  assert.equal(geoInfo.name, 'GeoJS测试市');
  assert.deepEqual(geoErrors.filter(m => !m.includes('429')), [], 'only the intentional ipinfo 429 may be logged');
  await geoPage.close();

  // 2c. If both newer providers fail, the old ipwho.is fallback still works.
  const { page: whoPage, errors: whoErrors } = await open({ geo: 'denied', ipinfoFail: true, geojsFail: true });
  await waitWeather(whoPage, 'ready');
  await waitChip(whoPage, 'IP测试市');
  const whoInfo = await whoPage.evaluate(() => window.roomStudio.weather.current.data.location);
  assert.equal(whoInfo.provider, 'ipwho.is');
  assert.deepEqual(whoErrors.filter(m => !m.includes('429') && !m.includes('503')), [], 'only intentional provider failures may be logged');
  await whoPage.close();

  // 3. A failed weather request must leave the room usable and offer a retry.
  const { page: offline, state: offlineState, errors: offlineErrors } = await open({ weatherFail: true });
  await waitWeather(offline, 'error');
  assert.ok((await offline.locator('.weather-chip').innerText()).includes('暂时不可用'));
  assert.ok(await offline.evaluate(() => window.roomStudio.renderer.info.render.calls > 0), 'the room must keep rendering while weather is unavailable');
  assert.deepEqual(offlineErrors.filter(m => !m.includes('503')), [], 'only the intentional 503 may be logged');
  offlineState.weatherFail = false;
  await offline.locator('.weather-retry').click();
  await waitWeather(offline, 'ready');
  await waitChip(offline, '测试市');
  await offline.close();

  console.log(JSON.stringify({
    gps: true, reverseGeocode: true, weatherChip: true,
    rainEffect: true, snowEffect: true, nightSky: true, refresh: true,
    ipFallback: true, ipinfo: true, geojs: true, ipwho: true, failureFallback: true, retry: true,
    consoleErrors: 0,
  }, null, 2));
  success=true;
} finally {
  await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
  if(success)process.exit(0);
}

