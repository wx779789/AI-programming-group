import {studioMenu} from './studio'
import type { RoomData } from '../state/model';
import type { Mode,Target } from '../scene/roomScene';
import { catalog,categories,previews } from '../editor/catalog';

const esc=(s:unknown)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const materialCategoryLabels:Record<string,string>={wood:'木地板',stone:'石材/地砖',carpet:'地毯',plaster:'灰泥',wallcover:'墙布',fabric:'布艺'};
const legacyMaterialCategory:Record<string,string>={oak:'木地板',tile:'石材/地砖',rug:'地毯',plaster:'灰泥',linen:'布艺',terlenka:'布艺','wall-linen':'墙布','wall-fine':'墙布'};
const paths:Record<string,string>={
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
  edit:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  first:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  follow:'<circle cx="12" cy="6" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/>',
  undo:'<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>',
  redo:'<path d="m15 7 5 5-5 5M20 12H10a6 6 0 0 0-6 6"/>',
  reset:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
  chair:'<path d="M6 12V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7M4 12h16v5H4zM6 17v4m12-4v4"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  file:'<path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 10v8m4-8v8"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V4H4v13h4"/>',
  pencil:'<path d="m4 20 4-1L19 8l-3-3L5 16zM14 6l4 4"/>',
  save:'<path d="M5 4h11l3 3v13H5zM8 4v6h8V4M8 20v-6h8v6"/>'
};
function icon(name:string) {return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';}
const btn=(action:string,label:string,ic:string)=>'<button data-action="'+action+'" title="'+label+'">'+icon(ic)+'<span>'+label+'</span></button>';
function planSize(data:RoomData) {
 const xs:number[]=[],zs:number[]=[];
 for(const w of data.walls) for(const p of [w.start,w.end]) {xs.push(p[0]);zs.push(p[1]);}
 return {w:(Math.max(...xs)-Math.min(...xs))/1000,d:(Math.max(...zs)-Math.min(...zs))/1000};
}
const metresText=(n:number)=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
export interface UiEvents {
 action:(action:string,id:string)=>void;
 field:(name:string,value:number)=>void;
}
export class EditorUi {
 private root:HTMLElement;
 private events:UiEvents;
 private library=false;
 private materials=false;
 private menu=false;
 private query='';
 private category='全部';
 private previews=new Map<string,string>();
 private previewStarted=false;
 private data:RoomData;
 private target:Target|null=null;
 private mode:Mode='edit';
 private toastTimer=0;
 private sleeping=false;
 private prompt='';
 private editing=true;
 constructor(root:HTMLElement,data:RoomData,events:UiEvents,private renderer:import('three').WebGLRenderer) {
  this.root=root;this.data=data;this.events=events;
  root.innerHTML=[
   '<header class="topbar"><div class="brand"><div class="brand-mark">'+icon('cube')+'</div><div><strong>温馨房间工作室</strong><span>ROOM STUDIO</span></div></div>',
   '<nav class="modes" aria-label="视角">'+btn('mode-edit','布置视角','edit')+btn('mode-first','第一人称','first')+btn('mode-follow','第三人称','follow')+'</nav>',
   '<div class="history">'+btn('edit-plan','编辑','pencil')+btn('save-plan','保存','save')+btn('plan','方案','file')+btn('undo','撤销','undo')+btn('redo','重做','redo')+'</div></header>',
   '<main id="viewport"><div class="scene-caption"><div class="eyebrow"><i></i> 场景 01</div><h1>暖木居室</h1><p><span id="roomSize"></span> <b>·</b> 参考布局</p></div>',
   '<div class="side-tools">'+btn('library','家具库','chair')+btn('materials','材质库','layers')+'</div>',
   '<aside id="library" class="drawer library" hidden><div class="drawer-head"><div><small>家具目录</small><h2>家具库</h2></div>'+btn('close-library','关闭','close')+'</div>',
   '<input id="search" type="search" placeholder="搜索家具名称" autocomplete="off"><div id="categories" class="categories"></div><div id="catalog" class="catalog"></div></aside>',
   '<aside id="inspector" class="drawer inspector" hidden></aside>',
   '<section id="materials" class="drawer material-drawer" hidden></section>',
   '<div id="planMenu" class="drawer plan-menu" hidden>'+btn('export','导出 JSON','file')+btn('import','导入 JSON','file')+'<input id="importFile" type="file" accept=".json,application/json" hidden></div>',
   '<div id="hint" class="hint"></div><div class="tools">'+btn('reset','恢复机位','reset')+'<div class="compass">'+icon('edit')+'<small>N</small></div></div>',
   '<div id="lockHint" class="lockHint" hidden>点击场景继续漫游</div><div id="interactPrompt" class="interactPrompt" hidden></div><div id="sleepOverlay" class="sleepOverlay" hidden><div class="sleep-card"><small>GOOD NIGHT</small><strong>晚安</strong><p>卧室的灯已经暗下来</p><span>按 <kbd>E</kbd> 或 <kbd>空格</kbd> 起床</span></div></div><div id="toast" role="status" hidden></div></main>',
   '<footer><span class="status"><i></i> 本地场景</span><span id="count"></span><span id="footHint" class="foot-right">选择家具或表面进行编辑</span></footer>'
  ].join('');
  studioMenu(root)
  root.addEventListener('click',e=>{
    const b=(e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if(!b)return;
    const action=b.dataset.action!,id=b.dataset.id??'';
    if(action==='library'){this.materials=false;this.library=!this.library;this.panels();return;}
    if(action==='close-library'){this.library=false;this.panels();return;}
    if(action==='materials'){this.library=false;this.materials=!this.materials;this.panels();return;}
    if(action==='close-materials'){this.materials=false;this.panels();return;}
    if(action==='plan'){this.menu=!this.menu;this.panels();return;}
    if(action==='category'){this.category=id;this.renderCatalog();return;}
    this.menu=false;this.panels();this.events.action(action,id);
  });
  root.querySelector<HTMLInputElement>('#search')!.addEventListener('input',e=>{
    this.query=(e.target as HTMLInputElement).value;this.renderCatalog();
  });
  root.addEventListener('change',e=>{
    const input=e.target as HTMLInputElement;
    if(input.dataset.field==='tint'){this.events.action('tint',input.value);return;}
    if(input.dataset.field) this.events.field(input.dataset.field,Number(input.value));
  });
  root.querySelector('#importFile')!.addEventListener('change',e=>{
    const input=e.target as HTMLInputElement;
    if(input.files?.[0]) {
      const file=input.files[0];
      if(location.pathname.endsWith('/account.html')&&file.size>262144){this.message('方案超过 256 KiB');input.value='';return;}
      file.text().then(raw=>this.events.action('import-data',raw)).catch(()=>this.message('无法读取文件'));
    }
    input.value='';
  });
  root.addEventListener('dragstart',e=>{
    const el=(e.target as HTMLElement).closest<HTMLElement>('[data-catalog]');
    if(el&&e.dataTransfer){e.dataTransfer.setData('text/plain',el.dataset.catalog!);e.dataTransfer.effectAllowed='copy';}
  });
 }
 private el<T extends HTMLElement=HTMLElement>(id:string) {return this.root.querySelector<T>('#'+id)!;}
 update(data:RoomData,target:Target|null,mode:Mode,undo:boolean,redo:boolean,editing=true) {
  this.data=data;this.target=target;this.mode=mode;this.editing=editing;
  document.body.dataset.mode=mode;document.body.dataset.editing=editing?'1':'0';
  this.root.dataset.mode=mode;this.root.dataset.editing=editing?"1":"0";
  if(mode!=='edit'||!editing){this.library=false;this.materials=false;this.menu=false;}
  for(const b of this.root.querySelectorAll<HTMLButtonElement>('[data-action^="mode-"]'))
    b.classList.toggle('active',b.dataset.action==='mode-'+mode);
  this.root.querySelector<HTMLButtonElement>('[data-action="undo"]')!.disabled=!editing||!undo;
  this.root.querySelector<HTMLButtonElement>('[data-action="redo"]')!.disabled=!editing||!redo;
  const editBtn=this.root.querySelector<HTMLButtonElement>('[data-action="edit-plan"]')!;
  editBtn.classList.toggle('active',editing&&mode==='edit');editBtn.setAttribute('aria-pressed',String(editing&&mode==='edit'));
  this.root.querySelector<HTMLButtonElement>('[data-action="save-plan"]')!.disabled=false;
  this.el('count').textContent=data.furniture.length+' 件家具与装饰';
  const size=planSize(data);
  this.el('roomSize').textContent=metresText(size.w)+' × '+metresText(size.d)+' m';
  this.el('hint').innerHTML=mode==='edit'?(editing?'<strong>布置视角</strong><span>拖动家具 · 拖动空处旋转 · 滚轮缩放</span>':'<strong>已保存 · 家具已锁定</strong><span>点击右上角“编辑”解锁 · 拖动空处旋转 · 滚轮缩放</span>'):
   mode==='first'?'<strong>第一人称漫游</strong><span>点击画面后移动鼠标环视 · W A S D 移动 · E 交互</span>':
    '<strong>第三人称跟随</strong><span>点击画面后移动鼠标环视 · W A S D 移动 · E 交互</span>';
  this.el('footHint').textContent=mode==='edit'?(editing?'选择家具或表面进行编辑':'已保存 · 家具已锁定'):mode==='first'?'第一人称漫游':'第三人称跟随';
  this.el('reset'); // reset button is controlled by CSS in view modes
  this.syncPointer();
  if(mode==='edit') {this.prompt='';this.el('interactPrompt').hidden=true;}
  this.panels();
 }
 private panels() {
  const edit=this.mode==='edit'&&this.editing;
  this.el('library').hidden=!edit||!this.library;
  this.el('materials').hidden=!edit||!this.materials;
  this.el('planMenu').hidden=!this.menu;
  this.root.querySelector<HTMLElement>('.side-tools')!.hidden=!edit;
  this.renderInspector();this.renderMaterials();
  if(this.library&&edit) {
   this.renderCatalog();
   if(!this.previewStarted) {
    this.previewStarted=true;
    previews(this.data,this.renderer).then(p=>{this.previews=p;this.renderCatalog();}).catch(()=>{this.previewStarted=false;this.message('3D 预览加载失败，请重试');});
   }
  }
 }
 private renderCatalog() {
  this.el('categories').innerHTML=categories.map(c=>'<button class="'+(c===this.category?'chosen':'')+'" data-action="category" data-id="'+esc(c)+'">'+esc(c)+'</button>').join('');
  const items=catalog.filter(i=>(this.category==='全部'||i.category===this.category)&&i.name.includes(this.query.trim()));
  this.el('catalog').innerHTML=items.map(i=>{
   const img=this.previews.get(i.type);
   return '<button class="catalog-card" draggable="true" data-catalog="'+i.type+'" data-action="add" data-id="'+i.type+'">'+
    '<div class="preview">'+(img?'<img src="'+img+'" alt="">':'<span>加载预览</span>')+'</div><strong>'+esc(i.name)+'</strong>'+
    '<small>'+i.size.w+' × '+i.size.d+' × '+i.size.h+' mm</small></button>';
  }).join('')||'<p class="empty">没有匹配的家具</p>';
 }
 private renderInspector() {
  const el=this.el('inspector'),t=this.target;
  el.hidden=this.mode!=='edit'||!this.editing||!t;
  if(!t)return;
  const tint=(label:string,color:string)=>location.pathname.endsWith('/account.html')?
   '<label class="field"><span>'+label+'</span><input type="color" data-field="tint" value="'+esc(color)+'"></label>':'';
  const head=(title:string,sub:string)=>'<div class="drawer-head"><div><small>'+esc(sub)+'</small><h2>'+esc(title)+'</h2></div>'+btn('deselect','关闭','close')+'</div>';
  const field=(name:string,label:string,v:number,min:number,max:number)=>'<label class="field"><span>'+label+'</span><input type="number" data-field="'+name+'" value="'+Math.round(v)+'" min="'+min+'" max="'+max+'"></label>';
  if(t.kind==='furniture') {
   const f=this.data.furniture.find(f=>f.id===t.id);if(!f){el.hidden=true;return;}
   const name=catalog.find(c=>c.type===f.type)?.name??f.type;
   el.innerHTML=head(name,'家具 · '+f.id)+
    '<div class="field-grid">'+field('w','宽 mm',f.size.w,20,12000)+field('d','深 mm',f.size.d,20,12000)+
    field('h','高 mm',f.size.h,20,4000)+field('rotation','旋转 °',f.rotation,0,359)+
    field('x','X mm',f.position[0],0,15000)+field('z','Z mm',f.position[1],0,12500)+
    field('elevation','离地 mm',f.elevation,0,2700)+tint('家具主色',f.color)+'</div>'+
    '<div class="panel-actions">'+btn('rotate','旋转 90°','reset')+btn('duplicate','复制','copy')+btn('delete','删除','trash')+'</div>';
  } else {
   const r=t.kind==='room'?this.data.rooms.find(r=>r.id===t.id):undefined;
   const w=t.kind==='wall'?this.data.walls.find(w=>w.id===t.id):undefined;
   if(!r&&!w){el.hidden=true;return;}
   const mat=this.data.materials[r?.floorMaterial??w!.material],size=r?.tileSize??w?.tileSize??mat.tileSize;
   el.innerHTML=head(r?.name??w!.id,r?'房间地面':'墙面')+'<p class="muted">当前材质 · '+esc(mat.name)+'</p>'+
    '<div class="field-grid">'+field('tile-x','平铺宽 mm',size[0],20,10000)+field('tile-y','平铺深 mm',size[1],20,10000)+
    field('texture-rotation','纹理旋转 °',r?.textureRotation??w?.textureRotation??0,0,359)+tint('同材质色调',mat.color)+'</div>'+btn('materials','选择材质','layers');
  }
 }
 private renderMaterials() {
  const el=this.el('materials'),t=this.target;
  const room=t?.kind==='room'?this.data.rooms.find(r=>r.id===t.id):undefined;
  const wall=t?.kind==='wall'?this.data.walls.find(w=>w.id===t.id):undefined;
  const targetSurface=room?'floor':wall?'wall':null;
  const current=room?.floorMaterial??wall?.material??null;
  const group=(surface:'floor'|'wall',title:string)=>{
   const cards=Object.entries(this.data.materials).filter(([,m])=>m.surface===surface).map(([id,m])=>{
    const selected=current===id, disabled=!!targetSurface&&targetSurface!==surface;
    const label=m.category?materialCategoryLabels[m.category]:legacyMaterialCategory[id];
    const fallback=m.surface==='wall'?'墙面':'地面';
    return '<button class="material-card'+(selected?' chosen':'')+'" data-action="apply-material" data-id="'+esc(id)+'" aria-pressed="'+selected+'"'+
      (disabled?' disabled title="请先选择对应的房间地面或墙面"':' title="应用此材质"')+'>'+
      (m.texture?'<span class="material-swatch" style="background:'+esc(m.color)+'"><img src="'+import.meta.env.BASE_URL+'textures/'+esc(m.texture)+'/thumb.jpg" alt=""></span>':'<i style="background:'+esc(m.color)+'"></i>')+
      '<span>'+esc(m.name)+'</span><small>'+esc(label??fallback)+'</small></button>';
   }).join('');
   return '<section class="material-group"><h3>'+title+'</h3><div class="material-list">'+cards+'</div></section>';
  };
  const context=room?'已选房间 · 地面材质':wall?'已选墙面 · 墙面材质':t?.kind==='furniture'?'请先选择房间地面或墙面，再选择材质':'先点击房间地面或墙面，再选择材质';
  el.innerHTML='<div class="drawer-head"><div><small>材质目录</small><h2>材质库</h2></div>'+
   btn('close-materials','关闭','close')+'</div><p class="muted">'+context+'</p><div class="material-groups">'+group('floor','地面材质')+group('wall','墙面材质')+'</div>';
 }
 setInteractPrompt(label:string|null, withKey=true) {
  const cache=(label??'')+(withKey?'':'|busy');
  if(cache===this.prompt) return;
  this.prompt=cache;
  const el=this.el('interactPrompt');
  if(!el) return;
  if(!label||this.mode==='edit'||this.sleeping) {el.hidden=true;el.innerHTML='';return;}
  el.hidden=false;el.innerHTML=(withKey?'<kbd>E</kbd>':'')+'<span>'+esc(label)+'</span>';
 }
 syncPointer(){
 const hint=this.el('lockHint')
 hint.hidden=this.mode==='edit'||this.sleeping
 hint.textContent=document.pointerLockElement?'WASD 移动　鼠标转向　Esc 释放鼠标 · P 个人履历':'点击场景继续漫游'
 }
 setSleeping(on:boolean) {
  this.sleeping=on;
  const el=this.el('sleepOverlay');
  if(el) el.hidden=!on;
  this.syncPointer();
  if(on){this.prompt='';this.el('interactPrompt').hidden=true;}
 }
 message(text:string) {
  const el=this.el('toast');el.textContent=text;el.hidden=false;
  clearTimeout(this.toastTimer);this.toastTimer=window.setTimeout(()=>el.hidden=true,3200);
 }
 openMaterials(){this.materials=true;this.panels();}
 openImport(){this.el<HTMLInputElement>('importFile').click();}
}
