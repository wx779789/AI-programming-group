import type {Pic} from './world'
export function asset(file:string,_mime:string){
 return new URL('./noel/'+file,location.href).href
}
export {load,save} from './privateAlbum'
function cut(src:HTMLImageElement|HTMLVideoElement,x:number,y:number,w:number,h:number,cap=3840){
 const c=document.createElement('canvas'),scale=Math.min(1,cap/Math.max(w,h))
 c.width=Math.max(1,w*scale);c.height=Math.max(1,h*scale)
 const q=c.getContext('2d')!
 q.fillStyle='#0b2925';q.fillRect(0,0,c.width,c.height);q.imageSmoothingQuality='high'
 q.drawImage(src,x,y,w,h,0,0,c.width,c.height);return c
}
const winter=[
 '雪山小屋','冬日伙伴','圣诞市集','藏好的惊喜','广场的灯火','壁炉旁的夜晚','雪山的晨光','一杯热可可','驶向冬天'
]
const village=[
 '暮色里的桥','红果上的初雪','雪鸮的凝望','手心的烟火','冬夜唱片',
 '发光的温室','雪地里的小白兔','一片橙香','平安夜的晚餐','雪中摩天轮',
 '一起走过冬天','水晶球的秘密','童年的木马','湖边栈桥','枝头星光',
 '把圣诞树带回家','玩具工坊','覆雪的松林','十二月的琴声','',
 '雪地好朋友','','','红莓蛋糕',''
]
const journey=[
 '旋转木马','甜蜜姜饼屋','林间红谷仓','开往黄昏的电车','小猫的午睡',
 '冰上的足迹','松果和铃铛','寄给圣诞老人','夜色里的缆车','街角面包房',
 '窗边的烛光','驯鹿与日出','门前的花环','星星糖霜','小镇钟楼',
 '北极光之夜','等你上雪橇','冬日来信','橱窗里的书','雪人的围巾'
]
async function sheet(file:string,cols:number,titles:string[]){
 const im=new Image();im.src=asset('photos/'+file,'image/png')
 try{
  await im.decode()
  const w=im.naturalWidth/cols,h=im.naturalHeight/(titles.length/cols)
  const result:Pic[]=[]
  for(const [i,title] of titles.entries()){
   if(!title)continue
   const c=cut(im,i%cols*w+4,Math.floor(i/cols)*h+4,w-8,h-8)
   result.push({title,url:c.toDataURL('image/jpeg',.95)})
   c.width=c.height=1
   if(i%cols===cols-1)await new Promise<void>(resolve=>setTimeout(resolve,0))
  }
  return result
 }finally{if(im.src.startsWith('blob:'))URL.revokeObjectURL(im.src)}
}
export async function samples(){
 const result:Pic[]=[]
 for(const [name,columns,titles] of [['winter.png',3,winter],['village.png',5,village],['journey.png',5,journey]] as const){
  result.push(...await sheet(name,columns,titles).catch(()=>[]))
 }
 return result
}
async function fromVideo(file:File):Promise<Pic>{
 const video=document.createElement('video')
 const url=URL.createObjectURL(file)
 video.muted=true;video.playsInline=true;video.preload='auto'
 try{
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Video load timeout')),15000)
   video.onloadeddata=()=>{clearTimeout(timer);resolve()}
   video.onerror=()=>{clearTimeout(timer);reject(Error('Unsupported video'))}
   video.src=url
  })
  if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth)throw Error('Bad video')
  const c=cut(video,0,0,video.videoWidth,video.videoHeight,640)
  const preview=c.toDataURL('image/jpeg',.92)
  c.width=c.height=1
  const mime=file.type||(/\.mov$/i.test(file.name)?'video/quicktime':/\.webm$/i.test(file.name)?'video/webm':'video/mp4')
  return {url:preview,title:file.name.replace(/\.[^.]+$/,'').slice(0,48),clip:file.slice(0,file.size,mime)}
 }finally{
  video.onloadeddata=video.onerror=null
  video.removeAttribute('src');video.load();URL.revokeObjectURL(url)
 }
}
export async function fromFile(file:File):Promise<Pic>{
 if(file.type.startsWith('video/')||/\.(mp4|webm|mov|m4v)$/i.test(file.name))return fromVideo(file)
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('format')
 const img=new Image();img.src=URL.createObjectURL(file)
 try{
  await img.decode()
  const w=img.naturalWidth,h=img.naturalHeight
  // Keep only a preview in the rotating scene. Store the full-size copy as a Blob.
  const preview=cut(img,0,0,w,h,480)
  const url=preview.toDataURL('image/jpeg',.92)
  preview.width=preview.height=1
  const c=cut(img,0,0,w,h)
  const source=await new Promise<Blob>((resolve,reject)=>{
   c.toBlob(blob=>blob?resolve(blob):reject(Error('encode')),'image/jpeg',.94)
  })
  c.width=c.height=1
  return {url,source,title:file.name.replace(/\.[^.]+$/,'').slice(0,48)}
 }finally{URL.revokeObjectURL(img.src);img.removeAttribute('src')}
}
