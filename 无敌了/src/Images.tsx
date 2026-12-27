import {useRef,useState} from 'react'

async function load(file:File){
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>20*1024*1024)throw Error('请选择 20 MB 内的 JPG、PNG 或 WebP')
  const src=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=src
    await img.decode()
    return paint(img)
  }finally{URL.revokeObjectURL(src)}
}
function paint(img:HTMLImageElement,w=img.naturalWidth,h=img.naturalHeight,x=0,y=0){
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,2048/Math.max(w,h))
  canvas.width=Math.max(1,Math.round(w*scale))
  canvas.height=Math.max(1,Math.round(h*scale))
  canvas.getContext('2d')!.drawImage(img,x,y,w,h,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/webp',.89)
}

export function Images({label,images,change,multiple=false,square=false}:{
  label:string;images:string[];change:(next:string[])=>void;multiple?:boolean;square?:boolean
}){
  const [error,report]=useState('')
  const [busy,setBusy]=useState(false)
  const [crop,setCrop]=useState(-1)
  const [zoom,scale]=useState(1)
  const [x,moveX]=useState(50),[y,moveY]=useState(50)
  const [ratio,measure]=useState(1)
  const img=useRef<HTMLImageElement>(null)
  const target=square?1:16/9
  const width=Math.min(1,target/ratio)/zoom,height=Math.min(1,ratio/target)/zoom
  function apply(){
    const el=img.current!,w=el.naturalWidth,h=el.naturalHeight
    const result=paint(el,w*width,h*height,w*(1-width)*x/100,h*(1-height)*y/100)
    change(images.map((src,i)=>i===crop?result:src))
    setCrop(-1)
  }
  function swap(i:number,j:number){
    const next=images.slice()
    next.splice(j,0,...next.splice(i,1))
    change(next)
  }
  const drag=useRef(-1)
  function upload(title:string,i?:number){
    return <label className="file-btn">{busy?'处理中…':title}<input aria-label={title} type="file" disabled={busy}
      multiple={multiple&&i===undefined} accept="image/jpeg,image/png,image/webp" onChange={async e=>{
        const files=Array.from(e.currentTarget.files||[])
        e.currentTarget.value=''
        if(!files.length)return
        if(files.length+images.length>40&&i===undefined){report('最多 40 张');return}
        report('');setBusy(true)
        try{
          const next=images.slice()
          for(const f of files)next[i??next.length]=await load(f)
          change(next)
        }catch(err){report((err as Error).message)}finally{setBusy(false)}
      }}/></label>
  }
  return <div className="media-field" aria-busy={busy} onDragOver={e=>e.preventDefault()} onDrop={async e=>{
      e.preventDefault()
      if(busy||!e.dataTransfer.files.length)return
      const files=Array.from(e.dataTransfer.files)
      if(multiple&&images.length+files.length>40){report('最多 40 张');return}
      setBusy(true);report('')
      try{
        const next=multiple?images.slice():[]
        for(const file of multiple?files:files.slice(0,1))next.push(await load(file))
        change(next)
      }catch(error){report((error as Error).message)}finally{setBusy(false)}
    }}>
    <b>{label}</b>
    {images.map((src,i)=><div className="thumb" key={i} draggable={multiple} onDragStart={e=>{drag.current=i;e.dataTransfer.setData('text/plain',String(i))}} onDragEnd={()=>drag.current=-1} onDrop={()=>{if(drag.current>=0){swap(drag.current,i);setCrop(-1)}}}>
      <img draggable={false} src={src} alt={label+(i+1)}/>
      {upload('替换',i)}
      <button onClick={()=>{setCrop(i);scale(1);moveX(50);moveY(50)}}>裁剪</button>
      {multiple&&<><button disabled={!i} onClick={()=>swap(i,i-1)}>↑</button><button disabled={i===images.length-1} onClick={()=>swap(i,i+1)}>↓</button></>}
      <button onClick={()=>{change(images.filter((_,j)=>i!==j));setCrop(-1)}}>删除</button>
    </div>)}
    {(multiple||!images.length)&&upload('上传'+label)}
    {error&&<p role="alert">{error}</p>}
    {images[crop]&&<div className="cropper">
      <div style={{aspectRatio:String(target),overflow:'hidden',position:'relative'}}>
        <img ref={img} src={images[crop]} alt="裁剪预览" onLoad={e=>measure(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
          style={{position:'absolute',width:100/width+'%',height:100/height+'%',left:-x*(1/width-1)+'%',top:-y*(1/height-1)+'%'}}/>
      </div>
      <label>缩放<input type="range" min="1" max="4" step=".01" value={zoom} onChange={e=>scale(+e.target.value)}/></label>
      <label>水平<input type="range" value={x} onChange={e=>moveX(+e.target.value)}/></label>
      <label>垂直<input type="range" value={y} onChange={e=>moveY(+e.target.value)}/></label>
      <button onClick={apply}>应用裁剪</button><button onClick={()=>setCrop(-1)}>放弃裁剪</button>
    </div>}
  </div>
}
