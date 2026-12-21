import { chromium } from 'playwright';
import { existsSync,mkdirSync } from 'node:fs';
const path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync(path)?path:undefined),headless:process.env.HEADED!=='1',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
const base=process.env.ROOM_URL||'http://127.0.0.1:5173';
mkdirSync('docs/screenshots',{recursive:true});
const shot=async name=>{await page.waitForTimeout(1400);await page.screenshot({path:'docs/screenshots/'+name+'.png'});};
const action=async name=>page.locator('[data-action="'+name+'"]').first().click();
try {
 await page.goto(base,{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 await shot('reference');
 await action('materials');await action('library');
 await page.locator('.catalog-card img').first().waitFor({timeout:30000});await shot('edit-panels');
 await action('close-library');await action('close-materials');
 await action('mode-first');
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:7750,z:9000,yaw:-1.3,pitch:-.04}));
 await shot('first-person');
 // Bed interaction prompt and sleep overlay.
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:4100,z:1500,yaw:-Math.PI/2,pitch:-.08}));
 await page.waitForTimeout(300);
 await shot('bed-prompt');
 await page.keyboard.press('e');await page.waitForTimeout(500);
 await shot('sleep-overlay');
 await page.keyboard.press('e');await page.waitForTimeout(300);
 await action('mode-follow');
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:5500,z:9375,yaw:-Math.PI/2,pitch:-.04}));
 await shot('third-person-follow');
 await page.keyboard.down('w');await shot('third-person-walk');await page.keyboard.up('w');
 // Seated pose in third person, captured on a dining chair.
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:8500,z:9300,yaw:0,pitch:0}));
 await page.waitForTimeout(300);
 await page.keyboard.press('e');await page.waitForTimeout(500);
 await shot('third-person-sit');
 await page.keyboard.press('e');await page.waitForTimeout(200);
 console.log('Saved screenshots to docs/screenshots');
} finally {await browser.close();}
