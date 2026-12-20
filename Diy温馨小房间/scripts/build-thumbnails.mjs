import { chromium } from 'playwright';
import { existsSync,writeFileSync } from 'node:fs';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:existsSync(chrome)?chrome:undefined,headless:true});
const page=await browser.newPage();
const base=process.env.ROOM_URL||'http://127.0.0.1:5173';
try {
 await page.goto(base);
 for(const id of ['wood_floor','white_plaster_02','rough_linen','terlenka','dirty_carpet','tiled_floor_001']) {
  const url=await page.evaluate(async id=>{
   const img=new Image();img.src='/textures/'+id+'/color.jpg';await img.decode();
   const c=document.createElement('canvas');c.width=c.height=180;const ctx=c.getContext('2d');
   ctx.filter=id==='wood_floor'?'saturate(.55) brightness(1.32)':id==='tiled_floor_001'?'saturate(.35) brightness(1.35)':
    id==='white_plaster_02'?'grayscale(1) contrast(.10) brightness(1.85)':'grayscale(1)';
   ctx.drawImage(img,0,0,180,180);ctx.filter='none';
   ctx.fillStyle=id==='wood_floor'?'rgba(243,222,190,.18)':id==='tiled_floor_001'?'rgba(238,229,212,.68)':
    id==='dirty_carpet'?'rgba(237,228,209,.70)':'rgba(255,255,255,.55)';
   ctx.fillRect(0,0,180,180);return c.toDataURL('image/jpeg',.92).split(',')[1];
  },id);
  writeFileSync('public/textures/'+id+'/thumb.jpg',Buffer.from(url,'base64'));
 }
} finally {await browser.close();}
