import { chromium } from 'playwright';
import { existsSync,readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined),headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true});
const errors=[],external=[],base=process.env.ROOM_URL||'http://127.0.0.1:5173';
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url());});
const act=async(a,id)=>page.locator('[data-action="'+a+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
const data=()=>page.evaluate(()=>window.roomStudio.getData());
const target=()=>page.evaluate(()=>window.roomStudio.getTarget());
async function project(x,y,z) {
 return page.evaluate(({x,y,z})=>{
  const s=window.roomStudio,p=s.camera.position.clone().set(x/1000,y/1000,z/1000).project(s.camera);
  const r=document.querySelector('canvas').getBoundingClientRect();
  return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
 },{x,y,z});
}
async function clickAt(x,y,z) {const p=await project(x,y,z);await page.mouse.click(p.x,p.y);}
async function selectSurface(kind,points) {
 for(const [x,y,z] of points) {
  await clickAt(x,y,z);
  if((await target())?.kind===kind)return await target();
 }
 throw new Error('Could not select '+kind);
}
async function field(name,value) {
 const input=page.locator('[data-field="'+name+'"]');
 await input.fill(String(value));await input.press('Tab');
}
try {
 await page.goto(base,{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 await page.waitForTimeout(900);
 const start=await data();assert.equal(start.furniture.length,44);
 await act('library');
 await page.locator('#search').fill('橙色餐椅');
 await page.locator('.catalog-card img').first().waitFor({timeout:30000});
 // Editing keys must remain native while the search field has focus.
 await page.locator('#search').press('w');
 await page.locator('#search').press('ArrowLeft');
 await page.locator('#search').press('Backspace');
 await page.locator('#search').press('ControlOrMeta+z');
 assert.deepEqual(await data(),start);
 await page.locator('#search').fill('橙色餐椅');
 await act('add','chair');
 let d=await data();assert.equal(d.furniture.length,45);
 const added=d.furniture.at(-1).id;assert.equal((await target()).id,added);
 await page.locator('#search').focus();
 await page.locator('#search').press('Delete');
 await page.locator('#search').press('ControlOrMeta+z');
 assert.equal((await data()).furniture.length,45);
 await act('close-library');
 const original=d.furniture.find(f=>f.id===added);
 await act('rotate');
 d=await data();assert.equal(d.furniture.find(f=>f.id===added).rotation,(original.rotation+90)%360);
 await field('h',900);
 assert.equal((await data()).furniture.find(f=>f.id===added).size.h,900);
 // Drag the selected object using a projected 3D point.
 let f=(await data()).furniture.find(f=>f.id===added);
 let p=await project(f.position[0],f.elevation+f.size.h*.55,f.position[1]);
 const end=await project(4100,0,7400);
 await page.mouse.move(p.x,p.y);await page.mouse.down();
 await page.mouse.move(end.x,end.y,{steps:12});await page.mouse.up();
 let moved=(await data()).furniture.find(f=>f.id===added);
 assert.notDeepEqual(moved.position,f.position,'Ray drag should move the chair');
 await act('duplicate');d=await data();assert.equal(d.furniture.length,46);
 await act('delete');assert.equal((await data()).furniture.length,45);
 await act('undo');assert.equal((await data()).furniture.length,46);
 await act('redo');assert.equal((await data()).furniture.length,45);
 if(await target())await act('deselect');
 const room=await selectSurface('room',[[4400,0,7200],[4000,0,7100],[4700,0,9000],[5800,0,9400]]);
 const before=await data(),other=before.rooms.find(r=>r.id!==room.id);
 await act('materials');
 assert.equal(await page.locator('.material-group').count(),2,'floor and wall material categories should both be visible');
 assert.equal(await page.locator('.material-card.chosen').count(),1);
 const current=before.rooms.find(r=>r.id===room.id).floorMaterial;
 assert.equal(await page.locator('.material-card.chosen').getAttribute('data-id'),current);
 const material=current==='tile'?'oak':'tile';
 await act('apply-material',material);
 d=await data();assert.equal(d.rooms.find(r=>r.id===room.id).floorMaterial,material);
 assert.equal(d.rooms.find(r=>r.id===other.id).floorMaterial,other.floorMaterial);
 assert.equal(await page.locator('.material-card.chosen[data-id="'+material+'"]').count(),1);
 await act('close-materials');await act('deselect');
 const wall=await selectSurface('wall',[[2500,800,3560],[9600,1000,6460],[8000,700,4560],[5000,800,6400]]);
 const oldWall=(await data()).walls.find(w=>w.id===wall.id).material;
 await act('materials');
 assert.equal(await page.locator('.material-group').count(),2);
 assert.equal(await page.locator('.material-card.chosen').count(),1);
 assert.equal(await page.locator('.material-card.chosen').getAttribute('data-id'),oldWall);
 await act('apply-material','wall-linen');
 assert.equal((await data()).walls.find(w=>w.id===wall.id).material,'wall-linen');
 assert.equal(await page.locator('.material-card.chosen[data-id="wall-linen"]').count(),1);
 await act('undo');assert.equal((await data()).walls.find(w=>w.id===wall.id).material,oldWall);
 await act('redo');await act('close-materials');
 await field('tile-x',800);
 assert.equal((await data()).walls.find(w=>w.id===wall.id).tileSize[0],800);
 const saved=await data();
 await page.reload({waitUntil:'networkidle'});assert.deepEqual(await data(),saved);
 await act('plan');
 const downloadPromise=page.waitForEvent('download');await act('export');const download=await downloadPromise;
 const exported=JSON.parse(readFileSync(await download.path(),'utf8'));assert.deepEqual(exported,saved);
 // Invalid imports must leave the current document untouched.
 await page.locator('#importFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"schemaVersion":2,"rooms":[]}')});
 await page.waitForTimeout(400);assert.deepEqual(await data(),saved);
 const legacy=structuredClone(start);legacy.schemaVersion=1;delete legacy.furniture;delete legacy.materials;
 await page.locator('#importFile').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
 await page.waitForFunction(()=>window.roomStudio.getData().schemaVersion===2 && window.roomStudio.getData().furniture.length===0);
 await page.locator('#importFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 await page.waitForFunction(()=>window.roomStudio.getData().furniture.length===45);
 assert.deepEqual(await data(),saved);
 await act('mode-first');
 const walkerBefore=await page.evaluate(()=>({x:window.roomStudio.walker.x,z:window.roomStudio.walker.z}));
 await page.keyboard.down('w');await page.waitForTimeout(400);await page.keyboard.up('w');
 await act('mode-follow');await act('mode-edit');
 // Drag a catalog card onto the canvas; this path is separate from click-to-add.
 const beforeDrag=(await data()).furniture.length;
 await act('library');
 await page.locator('#search').fill('圆边几');
 await page.locator('.catalog-card img').first().waitFor({timeout:30000});
 const drop=await page.evaluate(()=>{
  const s=window.roomStudio,p=s.camera.position.clone().set(4.5,0,7.8).project(s.camera);
  const r=document.querySelector('canvas').getBoundingClientRect();
  return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};
 });
 await page.locator('.catalog-card').first().dragTo(page.locator('canvas'),{targetPosition:drop});
 await page.waitForFunction(n=>window.roomStudio.getData().furniture.length===n+1,beforeDrag);
 assert.equal((await data()).furniture.length,beforeDrag+1);
 await act('close-library');
 assert.equal(errors.length,0,errors.join('\n'));assert.equal(external.length,0,external.join('\n'));
 console.log(JSON.stringify({add:true,drag:true,dragAdd:true,rotate:true,resize:true,duplicate:true,delete:true,undoRedo:true,
  floor:true,wall:true,persistence:true,exportImport:true,legacy:true,invalidImport:true,focusGuard:true,consoleErrors:errors.length,externalRequests:external.length},null,2));
} finally {await browser.close();}
