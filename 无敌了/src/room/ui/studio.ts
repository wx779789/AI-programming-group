import './studio.css'

// 将原有操作移到浮层，复用编辑器的事件委托、禁用状态和快捷键。
export function studioMenu(root:HTMLElement){
 const find=(selector:string)=>root.querySelector<HTMLElement>(selector)!
 const bar=find('.topbar')
 const toggle=document.createElement('button')
 toggle.className='studio-toggle'
 toggle.setAttribute('aria-label','房间菜单')
 toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-width="1.75"><path d="M4 6h16M4 12h16M4 18h11"/></svg>'
 root.prepend(toggle)
 // 每个视角都有可见文字，移除会遮住菜单的重复原生提示。
 bar.querySelectorAll('.modes button').forEach(b=>b.removeAttribute('title'))
 const tools=find('.side-tools')
 const title=find('.brand')
 title.insertAdjacentHTML('beforeend','<button aria-label="收起菜单">×</button>')
 const list=find('.history')
 list.prepend(tools)
 const actions=document.createElement('button')
 actions.textContent='✦　人物动作　 Q'
 actions.onclick=()=>{open(false);window.dispatchEvent(new Event('avatar-actions'))}
 list.prepend(actions)
 const rename=(key:string,text:string)=>find('[data-action="'+key+'"] span').textContent=text
 rename('edit-plan','编辑房间');rename('save-plan','保存场景');rename('plan','导入与导出')
 list.prepend(find('[data-action="edit-plan"]'))
 list.append(find('[data-action="reset"]'))
 bar.append(find('#planMenu'))
 find('.modes').insertAdjacentHTML('beforebegin','<small>视角</small>')
 list.insertAdjacentHTML('beforebegin','<small>空间管理</small>')
 bar.insertAdjacentHTML('beforeend','<small>场景信息</small><div class="room-meta"></div>')
 find('.room-meta').append(find('#count'),find('#roomSize'))
 const archive=document.createElement('button')
 archive.className='open-archive'
 bar.append(archive)
 const welcome=document.createElement('div')
 welcome.className='walk-help'
 welcome.textContent=matchMedia('(pointer:coarse)').matches?'拖动观察 · 点击人物互动':'WASD 移动　·　鼠标观察　·　ESC 释放鼠标'
 root.append(welcome)
 const status=new MutationObserver(()=>{
   archive.textContent='小屋存档与偏好　'+(document.querySelector('.room-dock small')?.textContent||'')
 })
 function open(value:boolean){
  status.disconnect()
  bar.toggleAttribute('data-open',value)
  toggle.setAttribute('aria-expanded',String(value))
  if(value){
   const dock=document.querySelector<HTMLElement>('.room-dock')
   archive.hidden=!dock
   if(dock)status.observe(dock,{childList:true,subtree:true,characterData:true})
   archive.textContent='小屋存档与偏好　'+(dock?.querySelector('small')?.textContent||'')
   const weather=root.querySelector('.weather-chip')
   if(weather)bar.append(weather)
  }
 }
 open(false)
 toggle.onclick=()=>open(!bar.hasAttribute('data-open'))
 title.querySelector('button')!.onclick=()=>open(false)
 archive.onclick=()=>{open(false);document.querySelector<HTMLButtonElement>('.room-dock')?.click()}
 bar.addEventListener('click',e=>{
  const key=(e.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action
  if(!key||key==='plan')return
  if(key==='library'||key==='materials'||key==='import'||key==='mode-edit'){
   if(root.dataset.mode!=='edit'||root.dataset.editing==='0')find('[data-action="edit-plan"]').click()
  }
  open(false)
 })
 window.addEventListener('pointerdown',e=>{
  if(!bar.contains(e.target as Node)&&!toggle.contains(e.target as Node))open(false)
 },true)
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&bar.hasAttribute('data-open')){e.stopImmediatePropagation();open(false)}},true)
 document.addEventListener('pointerlockchange',()=>document.body.toggleAttribute('data-locked',!!document.pointerLockElement))
 const show=()=>{welcome.classList.add('shown');setTimeout(()=>welcome.remove(),3300)}
 if(document.body.hasAttribute('data-gate'))window.addEventListener('room-entered',show,{once:true})
 else show()
}
