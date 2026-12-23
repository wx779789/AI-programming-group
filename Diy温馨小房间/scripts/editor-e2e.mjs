import { chromium } from 'playwright';
import { existsSync,readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installWeatherMock, isWeatherUrl } from './weather-mocks.mjs';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined),headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true});
const errors=[],external=[],base=process.env.ROOM_URL||'http://127.0.0.1:5173';
const legacyV2=JSON.parse(readFileSync('scripts/fixtures/room-v2.json','utf8'));
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:')&&!isWeatherUrl(r.url()))external.push(r.url());});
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
let success=false;
try {
 await installWeatherMock(page);
 await page.goto(base,{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 await page.waitForTimeout(900);
 const start=await data();assert.equal(start.furniture.length,44);
 assert.equal(start.schemaVersion,3);
 assert.equal(Math.max(...start.walls.flatMap(w=>[w.start[0],w.end[0]])),15000);
 assert.equal(Math.max(...start.walls.flatMap(w=>[w.start[1],w.end[1]])),12500);
 assert.equal(start.materials.plaster.color,'#f2e4cb');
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
 const end=await project(5125,0,9250);
 await page.mouse.move(p.x,p.y);await page.mouse.down();
 await page.mouse.move(end.x,end.y,{steps:12});await page.mouse.up();
 let moved=(await data()).furniture.find(f=>f.id===added);
 assert.notDeepEqual(moved.position,f.position,'Ray drag should move the chair');
 await act('duplicate');d=await data();assert.equal(d.furniture.length,46);
 await act('delete');assert.equal((await data()).furniture.length,45);
 await act('undo');assert.equal((await data()).furniture.length,46);
 await act('redo');assert.equal((await data()).furniture.length,45);
 if(await target())await act('deselect');
 const room=await selectSurface('room',[[5500,0,9000],[5000,0,8875],[5875,0,11250],[7250,0,11750]]);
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
 const wall=await selectSurface('wall',[[3125,800,4450],[12000,1000,8075],[10000,700,5700],[6250,800,8000]]);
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
 const legacyV1=structuredClone(legacyV2);legacyV1.schemaVersion=1;delete legacyV1.furniture;delete legacyV1.materials;
 await page.locator('#importFile').setInputFiles({name:'legacy-v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacyV1))});
 await page.waitForFunction(()=>window.roomStudio.getData().schemaVersion===3 && window.roomStudio.getData().furniture.length===0);
 await page.locator('#importFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 await page.waitForFunction(()=>window.roomStudio.getData().furniture.length===45);
 assert.deepEqual(await data(),saved);
 // A v2 plan (12×10m and old palette) must migrate to the enlarged plan and resume palette.
 await page.locator('#importFile').setInputFiles({name:'legacy-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacyV2))});
 await page.waitForFunction(()=>{const d=window.roomStudio.getData();return d.schemaVersion===3&&d.furniture.length===44;});
 const migrated=await data();
 assert.equal(Math.max(...migrated.walls.flatMap(w=>[w.start[0],w.end[0]])),15000);
 assert.equal(migrated.materials.plaster.color,'#f2e4cb');
 assert.equal(migrated.furniture.find(f=>f.id==='F18').color,'#4d4934');
 await page.locator('#importFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 await page.waitForFunction(()=>window.roomStudio.getData().furniture.length===45);
 assert.deepEqual(await data(),saved);
 await act('mode-first');
 const walkerBefore=await page.evaluate(()=>({x:window.roomStudio.walker.x,z:window.roomStudio.walker.z}));
 await page.keyboard.down('w');await page.waitForTimeout(400);await page.keyboard.up('w');
 // First-person sleep prompt.
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:4100,z:1500,yaw:0,pitch:0}));
 await page.waitForFunction(()=>document.querySelector('#interactPrompt')?.textContent?.includes('睡觉'));
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.roomStudio.getInteraction()?.type==='sleep');
 assert.equal(await page.locator('#sleepOverlay').isVisible(),true,'sleep overlay should be visible');
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.roomStudio.getInteraction()===null);
 assert.equal(await page.locator('#sleepOverlay').isVisible(),false,'sleep overlay should be hidden after waking');
 await act('mode-follow');
 // Third-person sit prompt and seated camera/avatar.
 await page.evaluate(()=>Object.assign(window.roomStudio.walker,{x:8500,z:9300,yaw:0,pitch:0}));
 await page.waitForFunction(()=>document.querySelector('#interactPrompt')?.textContent?.includes('坐下'));
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.roomStudio.getInteraction()?.type==='sit');
 await page.waitForTimeout(250);
 const seated=await page.evaluate(()=>({cameraY:window.roomStudio.camera.position.y,avatarY:window.roomStudio.avatar.root.position.y,prompt:document.querySelector('#interactPrompt')?.textContent??''}));
 assert.ok(seated.cameraY<1.85, `seated camera should be lower, got ${seated.cameraY}`);
 assert.ok(seated.avatarY<-.1, `avatar should lower to the seat, got ${seated.avatarY}`);
 assert.ok(seated.prompt.includes('起身'),'seated prompt should say stand up');
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.roomStudio.getInteraction()===null);
 // Mouse-look pointer lock must drive third-person yaw and hide the hint.
 assert.equal(await page.locator('#lockHint').isVisible(),true,'lock hint should be visible before clicking');
 await page.locator('canvas').click({position:{x:700,y:340}});
 await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('canvas'));
 const yawBefore=await page.evaluate(()=>window.roomStudio.walker.yaw);
 await page.mouse.move(820,340);
 await page.waitForTimeout(150);
 const yawAfter=await page.evaluate(()=>window.roomStudio.walker.yaw);
 assert.notEqual(yawAfter,yawBefore,'mouse movement should turn the follow camera');
 assert.equal(await page.locator('#lockHint').isVisible(),false,'lock hint should hide while locked');
 await page.evaluate(()=>document.exitPointerLock());
 await page.waitForFunction(()=>!document.pointerLockElement);
 await act('mode-edit');
 // Drag a catalog card onto the canvas; this path is separate from click-to-add.
 const beforeDrag=(await data()).furniture.length;
 await act('library');
 await page.locator('#search').fill('圆边几');
 await page.locator('.catalog-card img').first().waitFor({timeout:30000});
 const drop=await page.evaluate(()=>{
  const s=window.roomStudio,p=s.camera.position.clone().set(5.625,0,9.75).project(s.camera);
  const r=document.querySelector('canvas').getBoundingClientRect();
  return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};
 });
 await page.locator('.catalog-card').first().dragTo(page.locator('canvas'),{targetPosition:drop});
 await page.waitForFunction(n=>window.roomStudio.getData().furniture.length===n+1,beforeDrag);
 assert.equal((await data()).furniture.length,beforeDrag+1);
 await act('close-library');
 // Explicit edit/save lock: Save persists and freezes the layout until Edit.
 assert.equal(await page.evaluate(()=>window.roomStudio.isEditing()),true,'layout starts editable');
 const beforeSave=await data();
 const lockedItem=beforeSave.furniture.at(-1);
 assert.ok(lockedItem,'expected a last-added furniture item');
 const lockedPoint=await project(lockedItem.position[0],lockedItem.elevation+lockedItem.size.h*.55,lockedItem.position[1]);
 await act('save-plan');
 await page.waitForFunction(()=>window.roomStudio.isEditing()===false);
 assert.equal(await page.locator('[data-action="save-plan"]').isDisabled(),true,'Save must disable after locking');
 assert.equal(await page.locator('[data-action="edit-plan"]').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('.side-tools').isVisible(),false,'editing tools must hide when locked');
 assert.ok((await page.locator('#hint').innerText()).includes('家具已锁定'),'locked hint should say the furniture is locked');
 assert.equal(await page.evaluate(()=>window.roomStudio.getTarget()),null,'Save should clear the selected target');
 await page.keyboard.press('Delete');
 const afterLockedDelete=await data();
 assert.deepEqual(afterLockedDelete.furniture.map(f=>f.position),beforeSave.furniture.map(f=>f.position),'locked Delete must not remove furniture');
 await page.mouse.move(lockedPoint.x,lockedPoint.y);await page.mouse.down();
 await page.mouse.move(lockedPoint.x+90,lockedPoint.y+60,{steps:6});await page.mouse.up();
 assert.deepEqual((await data()).furniture.map(f=>({id:f.id,position:f.position,size:f.size,rotation:f.rotation})),
  beforeSave.furniture.map(f=>({id:f.id,position:f.position,size:f.size,rotation:f.rotation})),'locked drag must not move furniture');
 assert.equal(await page.evaluate(()=>localStorage.getItem('cozy-room-edit-lock')),'1');
 await page.reload({waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.roomStudio?.renderer.info.render.calls>0);
 assert.equal(await page.evaluate(()=>window.roomStudio.isEditing()),false,'saved lock should survive reload');
 assert.deepEqual((await data()).furniture.map(f=>({id:f.id,position:f.position,size:f.size,rotation:f.rotation})),
  beforeSave.furniture.map(f=>({id:f.id,position:f.position,size:f.size,rotation:f.rotation})),'saved furniture must survive reload');
 await act('edit-plan');
 await page.waitForFunction(()=>window.roomStudio.isEditing()===true);
 assert.equal(await page.locator('[data-action="save-plan"]').isDisabled(),false,'Save must re-enable after Edit');
 assert.equal(await page.locator('.side-tools').isVisible(),true,'editing tools must return after Edit');
 assert.equal(errors.length,0,errors.join('\n'));assert.equal(external.length,0,external.join('\n'));
 console.log(JSON.stringify({add:true,drag:true,dragAdd:true,rotate:true,resize:true,duplicate:true,delete:true,undoRedo:true,
  floor:true,wall:true,persistence:true,exportImport:true,legacy:true,v2Migration:true,invalidImport:true,focusGuard:true,
  sleep:true,sit:true,mouseLook:true,editSave:true,saveLock:true,consoleErrors:errors.length,externalRequests:external.length},null,2));
 success=true;
} finally {
 await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 if(success)process.exit(0);
}
