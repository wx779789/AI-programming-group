import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installWeatherMock, isWeatherUrl } from './weather-mocks.mjs';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.ROOM_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [], external = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => {
  if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && !isWeatherUrl(r.url())) external.push(r.url());
});
await installWeatherMock(page);

const state = id => page.evaluate(id => window.roomStudio.getFurnitureState(id), id);
const prompt = async () => (await page.locator('#interactPrompt').textContent() ?? '').replace(/\s+/g, ' ').trim();
const go = async (x, z, yaw, pitch = 0) => {
  await page.evaluate(({ x, z, yaw, pitch }) => { Object.assign(window.roomStudio.walker, { x, z, yaw, pitch }); window.roomStudio.faceWalker(yaw); }, { x, z, yaw, pitch });
  await page.waitForTimeout(450);
};
const pose = () => page.evaluate(() => window.roomStudio.avatar.info.pose);
const groupFor = (id) => page.evaluate(id => {
  let found = null;
  window.roomStudio.scene.traverse(obj => { if (obj.userData.furnitureId === id) found = obj; });
  if (!found) return null;
  return {
    doors: (found.userData.doors ?? []).map(d => d.rotation.y),
    water: !!found.getObjectByName('tap-water')?.visible,
    meal: !!found.getObjectByName('meal')?.visible,
  };
}, id);

let success=false;
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.roomStudio?.renderer.info.render.calls > 0);
  const materials = await page.evaluate(() => {
    let group = null;
    window.roomStudio.scene.traverse(obj => { if (obj.userData.furnitureId === 'F08') group = obj; });
    let woodMap = false, metal = false;
    group?.traverse(obj => {
      if (!obj.isMesh || !obj.material || Array.isArray(obj.material)) return;
      const m = obj.material;
      if (m.map && m.normalMap) woodMap = true;
      if ((m.metalness ?? 0) > .4) metal = true;
    });
    return { woodMap, metal };
  });
  assert.ok(materials.woodMap, 'wardrobe wood should use a texture and normal map');
  assert.ok(materials.metal, 'wardrobe handles should use a metal material');
  await page.locator('[data-action="mode-first"]').click();

  // Wardrobe opens/closes with a visible door swing and dynamic prompt.
  await go(10400, 1875, -Math.PI / 2, -0.04);
  assert.ok((await prompt()).includes('打开衣柜'), 'wardrobe prompt should show when close');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'reach', {}, { timeout: 2000 });
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F08').doorOpen === true);
  await page.waitForFunction(() => {
    let found = null;
    window.roomStudio.scene.traverse(obj => { if (obj.userData.furnitureId === 'F08') found = obj; });
    const doors = found?.userData?.doors ?? [];
    return doors.length === 2 && doors.every(d => Math.abs(Math.abs(d.rotation.y) - 1.72) < .08);
  }, {}, { timeout: 5000 });
  assert.ok((await prompt()).includes('关闭衣柜'), 'open wardrobe prompt should toggle');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F08').doorOpen === false);
  await page.waitForFunction(() => {
    let found = null;
    window.roomStudio.scene.traverse(obj => { if (obj.userData.furnitureId === 'F08') found = obj; });
    const doors = found?.userData?.doors ?? [];
    return doors.length === 2 && doors.every(d => Math.abs(d.rotation.y) < .08);
  }, {}, { timeout: 5000 });

  // Fridge opens/closes; its single door swings.
  await go(13600, 7125, Math.PI / 2, -0.12);
  assert.ok((await prompt()).includes('打开冰箱'), 'fridge prompt should show when close');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F16').doorOpen === true);
  await page.waitForTimeout(800);
  assert.ok((await groupFor('F16')).doors[0] > 1.4, 'fridge door should swing open');
  assert.ok((await prompt()).includes('关闭冰箱'), 'open fridge prompt should toggle');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F16').doorOpen === false);

  // Kitchen tap toggles running water on and off.
  await go(12350, 6800, Math.PI, -0.2);
  assert.ok((await prompt()).includes('打开水龙头'), 'kitchen tap prompt should show when close');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F15').faucetOn === true);
  await page.waitForTimeout(350);
  assert.ok((await groupFor('F15')).water, 'opened tap should show a visible water stream');
  assert.ok((await prompt()).includes('关闭水龙头'), 'open tap prompt should toggle');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F15').faucetOn === false);

  // Third-person view: walking turns the avatar toward its actual movement direction.
  await page.locator('[data-action="mode-follow"]').click();
  await go(13500, 15500, 0, 0);
  await page.keyboard.down('d'); await page.waitForTimeout(450); await page.keyboard.up('d');
  await page.waitForFunction(() => {
    const a = window.roomStudio.avatar.root.rotation.y;
    const d = Math.atan2(Math.sin(-Math.PI / 2 - a), Math.cos(-Math.PI / 2 - a));
    return Math.abs(d) < .12;
  }, {}, { timeout: 3000 });
  const turned = await page.evaluate(() => ({ yaw: window.roomStudio.walker.facingYaw, avatarYaw: window.roomStudio.avatar.root.rotation.y, x: window.roomStudio.walker.x }));
  assert.ok(turned.x < 13500, 'D at yaw 0 should move west');
  assert.ok(Math.abs(turned.yaw + Math.PI / 2) < .05, `walker should face west, got ${turned.yaw}`);

  // Third-person view for character poses: washing hands at the vanity.
  await go(7050, 2625, -Math.PI / 2, -0.18);
  assert.ok((await prompt()).includes('洗手'), 'vanity prompt should show when close');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F11').busy === 'wash');
  assert.ok((await prompt()).includes('正在洗手'), 'busy prompt should be visible without an E key');
  assert.equal(await page.locator('#interactPrompt kbd').count(), 0, 'busy prompt must not show a key');
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'wash');
  assert.ok((await groupFor('F11')).water, 'washing should show water in the basin');
  const beforeWash = await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z }));
  await page.keyboard.down('w');
  await page.waitForTimeout(500);
  await page.keyboard.up('w');
  const duringWash = await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z }));
  assert.deepEqual(duringWash, beforeWash, 'movement must be blocked while washing');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F11').busy === null, {}, { timeout: 7000 });
  assert.equal((await state('F11')).faucetOn, false, 'washing should turn the tap off automatically');
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'stand', {}, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('#interactPrompt')?.textContent?.includes('洗手'), {}, { timeout: 3000 });

  // Eating at the dining table with a meal prop and character pose.
  await go(8000, 10500, Math.PI / 2, -0.35);
  assert.ok((await prompt()).includes('吃饭'), 'dining-table prompt should show when close');
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F23').busy === 'eat');
  assert.ok((await prompt()).includes('正在吃饭'));
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'eat');
  assert.ok((await groupFor('F23')).meal, 'eating should put a meal on the table');
  const beforeEat = await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z }));
  await page.keyboard.down('w');
  await page.waitForTimeout(500);
  await page.keyboard.up('w');
  assert.deepEqual(await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z })), beforeEat, 'movement must be blocked while eating');
  await page.waitForFunction(() => window.roomStudio.getFurnitureState('F23').busy === null, {}, { timeout: 9000 });
  await page.waitForFunction(() => window.roomStudio.avatar.info.pose === 'stand', {}, { timeout: 3000 });
  assert.ok((await prompt()).includes('吃饭'), 'dining prompt should return after eating');
  assert.equal((await groupFor('F23')).meal, false, 'the meal should disappear after eating');

  // First-person walk out of the entry door, across the lawn, to the fenced boundary.
  await page.locator('[data-action="mode-first"]').click();
  await page.evaluate(() => Object.assign(window.roomStudio.walker, { x: 13500, z: 11800, yaw: 0, pitch: 0 }));
  await page.keyboard.down('w'); await page.waitForTimeout(1000); await page.keyboard.up('w');
  const justOutside = await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z, bounds: window.roomStudio.garden.bounds }));
  assert.ok(justOutside.z > 12800, `entry should lead to the garden, got z=${justOutside.z}`);
  await page.keyboard.down('w'); await page.waitForTimeout(3500); await page.keyboard.up('w');
  const farYard = await page.evaluate(() => ({ x: window.roomStudio.walker.x, z: window.roomStudio.walker.z, bounds: window.roomStudio.garden.bounds }));
  assert.ok(farYard.z > 16000, 'walker should be able to cross the lawn');
  assert.ok(farYard.z <= farYard.bounds.maxZ - 250, `walker should stop at the garden fence, got z=${farYard.z}`);
  assert.equal(await page.locator('#interactPrompt').isVisible(), false, 'there should be no indoor prompt outside');

  // An indoor object on the other side of the exterior wall must not be usable from outside.
  await page.evaluate(() => Object.assign(window.roomStudio.walker, { x: 15400, z: 7125, yaw: Math.PI / 2, pitch: 0 }));
  await page.waitForTimeout(450);
  assert.equal(await page.locator('#interactPrompt').isVisible(), false, 'furniture should not be prompted through the exterior wall');
  await page.keyboard.press('e');
  assert.equal((await state('F16')).doorOpen, false, 'fridge should not open from the garden');

  assert.deepEqual(errors, [], 'console errors');
  assert.deepEqual(external, [], 'unexpected external requests');
  console.log(JSON.stringify({
    wardrobe: true, fridge: true, kitchenTap: true, washHands: true, eat: true,
    woodTexture: true, metalMaterial: true, reachGesture: true, walkingTurn: true,
    washPose: true, eatPose: true, movementLock: true, autoEnd: true,
    entryToGarden: true, lawnWalk: true, gardenBoundary: true, indoorOnlyPrompt: true,
    consoleErrors: errors.length, externalRequests: external.length,
  }, null, 2));
  success=true;
} finally {
  await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
  if(success)process.exit(0);
}
