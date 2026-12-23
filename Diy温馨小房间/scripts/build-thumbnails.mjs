import { chromium } from 'playwright';
import { existsSync,writeFileSync } from 'node:fs';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:existsSync(chrome)?chrome:undefined,headless:true});
const page=await browser.newPage();
const base=process.env.ROOM_URL||'http://127.0.0.1:5173';
try {
 await page.goto(base);
 for(const id of ['wood_floor','white_plaster_02','rough_linen','terlenka','dirty_carpet','tiled_floor_001','oak_veneer_01']) {
  const url=await page.evaluate(async id=>{
   const img=new Image();img.src='/textures/'+id+'/color.jpg';await img.decode();
   const c=document.createElement('canvas');c.width=c.height=180;const ctx=c.getContext('2d');
   ctx.filter=id==='wood_floor'?'saturate(.70) brightness(1.25)':id==='oak_veneer_01'?'grayscale(1) brightness(1.9) contrast(.75)':id==='tiled_floor_001'?'saturate(.25) brightness(1.32)':
    id==='white_plaster_02'?'grayscale(1) contrast(.10) brightness(1.85)':'grayscale(1)';
   ctx.drawImage(img,0,0,180,180);ctx.filter='none';
   ctx.fillStyle=id==='wood_floor'?'rgba(255,224,181,.20)':id==='oak_veneer_01'?'rgba(255,255,255,.12)':id==='tiled_floor_001'?'rgba(245,232,206,.68)':
    id==='dirty_carpet'?'rgba(244,228,203,.70)':'rgba(255,255,255,.55)';
   ctx.fillRect(0,0,180,180);return c.toDataURL('image/jpeg',.92).split(',')[1];
  },id);
  writeFileSync('public/textures/'+id+'/thumb.jpg',Buffer.from(url,'base64'));
 }
} finally {await browser.close();}
