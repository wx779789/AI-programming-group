import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { installWeatherMock } from './weather-mocks.mjs';
const path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:existsSync(path)?path:undefined,headless:process.env.HEADED!=='1',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
const state=await installWeatherMock(page);
let success=false;
try {
 await page.goto(process.env.ROOM_URL||'http://127.0.0.1:5173',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 await page.waitForFunction(()=>window.roomStudio.weather.current.phase==='ready',{timeout:15000});
 if(process.env.WEATHER==='rain'){
  state.weather={...state.weather,weather_code:61,temperature_2m:12.1,is_day:1,wind_speed_10m:14,precipitation:1.4,cloud_cover:95};
  await page.locator('.weather-retry').click();
  await page.waitForFunction(()=>window.roomStudio.weatherScene.debug.category==='rain'&&window.roomStudio.weatherScene.debug.rain>.05,{timeout:8000});
 }
 await page.waitForTimeout(1500);
 mkdirSync('docs/screenshots',{recursive:true});
 await page.screenshot({path:'docs/screenshots/'+(process.env.SHOT||'reference.png')});
 const fps=await page.evaluate(()=>new Promise(resolve=>{
   let n=0,start=performance.now(),frame=window.roomStudio.renderer.info.render.frame;
   function tick(t){n++;if(t-start>=5000)resolve({fps:Math.round(n*1000/(t-start)*10)/10,renderedFrames:window.roomStudio.renderer.info.render.frame-frame,frames:n,ms:Math.round(t-start),drawCalls:window.roomStudio.renderer.info.render.calls,triangles:window.roomStudio.renderer.info.render.triangles});else requestAnimationFrame(tick);}
   requestAnimationFrame(tick);
 }));
 console.log(JSON.stringify({viewport:'1440x900',headed:process.env.HEADED==='1',weather:process.env.WEATHER||'partly',...fps}));
 success=true;
} finally {
 await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 if(success)process.exit(0);
}
