// React Bits · Ripple Distortion (David Haz), adapted for the resume's shared pointer.
// https://github.com/DavidHDev/react-bits/blob/6d8aba2fb120c47160fa415418daff032386372a/src/ts-default/Animations/RippleDistortion/RippleDistortion.tsx
// MIT + Commons Clause v1.0, see public/licenses/react-bits.md.
export const water = {
  brushSize:118, strength:.092, spread:1.85, spacing:9, swirl:1.22,
  life:.92, clickLife:.55, glint:.35, quality:.65,
}
const capacity=144
const radius=water.brushSize*.75

// 按走过的距离采样，保留不足一个间距的尾段。快划和慢划使用相同的笔触密度。
export function createWaves(){
  const waves=Array.from({length:capacity},()=>({x:0,y:0,born:0,click:false}))
  const centers=new Float32Array(capacity*2)
  const shapes=new Float32Array(capacity*3)
  let count=0, first=0
  let previousX=0, previousY=0, previousTime=-Infinity, carry=0
  function emit(x:number,y:number,click:boolean,now:number){
    const wave=waves[(first+count)%capacity]
    if(count===capacity)first=(first+1)%capacity
    else count++
    wave.x=x
    wave.y=y
    wave.click=click
    wave.born=now
  }
  function clear(){
    first=count=carry=0
    previousTime=-Infinity
  }
  return {
    centers,shapes,clear,
    get active(){return count>0},
    disturb(x:number,y:number,click:boolean,now:number) {
      const dx=x-previousX,dy=y-previousY, distance=Math.hypot(dx,dy)
      const dt=now-previousTime
      if(click || dt>110 || distance>420){
        carry=0
        emit(x,y,click,now)
      }else{
        const steps=Math.floor((carry+distance)/water.spacing)
        for(let i=1;i<=steps;i++){
          const step=i*water.spacing-carry
          const t=step/distance
          emit(previousX+dx*t,previousY+dy*t,false,previousTime+dt*t)
        }
        carry=(carry+distance)%water.spacing
      }
      previousX=x
      previousY=y
      previousTime=now
    },
    sample(now:number){
      let n=0
      for(let i=0;i<count;i++){
        const wave=waves[(first+i)%capacity]
        const age=Math.max(0,(now-wave.born)/1000)
        const t=age/(wave.click?water.clickLife:water.life)
        if(t>=1)continue
        const growth=1-Math.exp(-age*1.09)
        const size=radius*(1+(water.spread-1)*growth)
        const opacity=Math.exp(-.63*age)*(1-t*t*t)
        // 邻近样本在同一张高度图里融合。点击只在原地做一次短促的扭动。
        const weight=wave.click ? .58 : water.spacing*1.85/size
        centers[2*n]=wave.x
        centers[2*n+1]=wave.y
        shapes[3*n]=wave.click?radius:size
        shapes[3*n+1]=weight*opacity*opacity
        shapes[3*n+2]=wave.click?1+t:0
        const kept=(first+n)%capacity
        waves[(first+i)%capacity]=waves[kept]
        waves[kept]=wave
        n++
      }
      count=n
      return n
    },
  }
}
