// Fresh browser context. No registrations, no writes to the account database.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.url().includes('/audio/') && !r.ok()) errors.push(r.url())
  })
  await page.goto((process.env.ORIGIN || 'http://127.0.0.1:8000') + '/?guest')
  await page.waitForSelector('.actor-stage[data-mode=ready]')
  await page.keyboard.press('v')
  await page.waitForFunction(
    () => window.worldSound?.samples.size === 86 && worldSound.current?.media.currentTime > 0.1,
  )
  const read = () => page.evaluate(() => worldSound.prefs.music)
  const viewer = async (name) => {
    await page.evaluate((n) => {
      if (n) document.body.dataset.viewer = n
      else delete document.body.dataset.viewer
    }, name)
  }
  await viewer('test-a')
  await page.click('.studio-toggle')
  await page.getByRole('button', { name: '声音设置' }).click()
  await page.locator('.sound-sheet input').nth(1).fill('47')
  assert.equal(await read(), 47)
  await viewer('test-b')
  assert.equal(await read(), 25)
  await viewer('test-a')
  assert.equal(await read(), 47)
  await page.locator('.sound-sheet footer button').last().click()
  await page.locator('.sound-sheet header button').click()
  await viewer('')
  await page.keyboard.press('m')
  await page.waitForFunction(() => worldSound.master.gain.value < 0.001)
  await page.keyboard.press('m')
  await page.waitForFunction(() => worldSound.master.gain.value > 0.69)
  console.log('profiles, reset, M OK')
  const state = (s) => page.waitForFunction((s) => document.body.dataset.world === s, s)
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(480, 280)
    await state('focus')
    await page.click('[data-clip="跳跃"]')
    await page.waitForTimeout(400)
    await page.click('#backHome')
    await state('room')
    await page.waitForFunction(() => !worldSound.switching && worldSound.current.id.startsWith('home'))
    assert.deepEqual(
      await page.evaluate(() => [
        worldSound.tracks.length,
        worldSound.tracks.filter((t) => !t.media.paused).length,
        worldSound.loops.size,
      ]),
      [2, 1, 5],
    )
    console.log('round trip', i + 1)
  }
  await page.evaluate(() => {
    window.triggered = []
    const a = worldSound,
      play = a.play.bind(a)
    a.play = (...args) => {
      triggered.push(args[0])
      play(...args)
    }
    const w = roomStudio.walker
    w.x = 6500
    w.z = 10500
    w.face(0)
  })
  await page.keyboard.down('w')
  await page.waitForTimeout(650)
  await page.keyboard.up('w')
  await page.waitForTimeout(500)
  const count = () => page.evaluate(() => triggered.filter((v) => /^wood\d/.test(v)).length)
  const n = await count()
  assert.ok(n > 0)
  await page.waitForTimeout(650)
  assert.equal(await count(), n)
  console.log('wood contacts and stop OK', n)
  const weather = async (x, z) => {
    await page.evaluate(
      ([x, z]) => {
        roomStudio.walker.x = x
        roomStudio.walker.z = z
        roomStudio.weatherScene.applyWeather({ isDay: false, category: 'rain', windSpeed: 1 })
      },
      [x, z],
    )
    await page.waitForTimeout(1600)
    return page.evaluate(() => [worldSound.loops.get('rain').gain.value, worldSound.weather.frequency.value])
  }
  const inner = await weather(6500, 10600),
    windowSeat = await weather(2750, 520),
    outside = await weather(7500, 15500)
  console.log({ inner, windowSeat, outside })
  for (let i = 0; i < 2; i++) assert.ok(inner[i] < windowSeat[i] && windowSeat[i] < outside[i])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
