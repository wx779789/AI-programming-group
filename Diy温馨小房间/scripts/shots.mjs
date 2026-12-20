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
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:6200,z:7200,yaw:-1.3,pitch:-.04}));
 await shot('first-person');
 await action('mode-follow');
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:4400,z:7500,yaw:-Math.PI/2,pitch:-.04}));
 await shot('third-person-follow');
 await page.keyboard.down('w');await shot('third-person-walk');await page.keyboard.up('w');
 console.log('Saved screenshots to docs/screenshots');
} finally {await browser.close();}
