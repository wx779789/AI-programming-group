import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
const path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:existsSync(path)?path:undefined,headless:process.env.HEADED!=='1',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
try {
 await page.goto(process.env.ROOM_URL||'http://127.0.0.1:5173',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 await page.waitForTimeout(1500);
 mkdirSync('docs/screenshots',{recursive:true});
 await page.screenshot({path:'docs/screenshots/'+(process.env.SHOT||'reference.png')});
 const fps=await page.evaluate(()=>new Promise(resolve=>{
   let n=0,start=performance.now(),frame=window.roomStudio.renderer.info.render.frame;
   function tick(t){n++;if(t-start>=5000)resolve({fps:Math.round(n*1000/(t-start)*10)/10,renderedFrames:window.roomStudio.renderer.info.render.frame-frame,frames:n,ms:Math.round(t-start),drawCalls:window.roomStudio.renderer.info.render.calls,triangles:window.roomStudio.renderer.info.render.triangles});else requestAnimationFrame(tick);}
   requestAnimationFrame(tick);
 }));
 console.log(JSON.stringify({viewport:'1440x900',headed:process.env.HEADED==='1',...fps}));
} finally {await browser.close();}
