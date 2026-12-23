// Three.js adaptation of React Bits Ripple Distortion, Copyright (c) 2026 David Haz.
// https://reactbits.dev/animations/ripple-distortion · MIT + Commons Clause, public/licenses/react-bits.md
import * as T from 'three'
import { createWaves, water } from './waves'
import textureUrl from '../assets/textures.png'

export function canUseWater(){
  const device=navigator as Navigator & {deviceMemory?:number;connection?:{saveData?:boolean}}
  return !device.connection?.saveData && (device.deviceMemory??4)>2 && (device.hardwareConcurrency||4)>2
}

// 位移缓冲区只供着色器采样。与场景共用 WebGL 上下文和帧循环。
export function rippleField(renderer:T.WebGLRenderer){
  const waves=createWaves()
  const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  const field=new T.WebGLRenderTarget(1,1,{depthBuffer:false,format:T.RedFormat,type})
  const wall=new T.TextureLoader().load(textureUrl)
  wall.minFilter=T.LinearFilter
  const viewport=new T.Vector2()
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3])
  const centers=new T.InstancedBufferAttribute(waves.centers,2).setUsage(T.DynamicDrawUsage)
  const shapes=new T.InstancedBufferAttribute(waves.shapes,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('centerPx',centers)
  geometry.setAttribute('wave',shapes)
  const brush=new T.ShaderMaterial({
    uniforms:{viewport:{value:viewport},powerScale:{value:1}},
    transparent:true,depthTest:false,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor,
    vertexShader:`
      attribute vec2 centerPx;
      attribute vec3 wave;
      uniform vec2 viewport;
      uniform float powerScale;
      varying vec2 local;
      varying vec3 power;
      void main(){
        local=position.xy;
        power=wave; power.y*=powerScale;
        vec2 origin=vec2(centerPx.x,viewport.y-centerPx.y);
        gl_Position=vec4((origin+local*wave.x)*2./viewport-1.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      varying vec3 power;
      void main(){
        vec2 p=local;
        if(power.z>0.){
          float t=power.z-1.;
          p.y=(p.y+.26*sin(4.*p.x-1.7*t)) * 1.65;
        }
        float r=dot(p,p);
        if(r>1.)discard;
        const float edge=.006737947;
        float brush=(exp(-5.*r)-edge)/(1.-edge);
        gl_FragColor=vec4(brush*power.y,0.,0.,1.);
      }`,
  })
  const quad=new T.Mesh(geometry,brush)
  quad.frustumCulled=false
  return {
    waves,wall,texture:field.texture,
    draw(camera:T.Camera,now:number,width:number,height:number){
      brush.uniforms.powerScale.value=Number(document.documentElement.dataset.ripple??1)
      geometry.instanceCount=waves.sample(now)
      if(!geometry.instanceCount || !wall.image)return false
      viewport.set(width,height)
      field.setSize(Math.max(2,Math.round(width*water.quality)),Math.max(2,Math.round(height*water.quality)))
      centers.needsUpdate=shapes.needsUpdate=true
      renderer.setRenderTarget(field)
      renderer.render(quad,camera)
      return true
    },
    dispose(){
      waves.clear()
      wall.dispose()
      field.dispose()
      geometry.dispose()
      brush.dispose()
    },
  }
}

// 与 CSS 的 body::before 共用纹理左上角（201% 201%），暗角由画布上方的 body::after 绘制一次。
export const refractionShader=`
  uniform sampler2D wall, displacement;
  uniform bool wet;
  uniform vec2 viewport;
  uniform vec3 actor;
  uniform float fade;
  vec2 actorUV(vec2 uv){return (uv*viewport-actor.xy)/actor.z;}
  vec3 paper(vec2 p){return texture2D(wall,vec2(p.x,p.y-1.)/2.01+vec2(0.,1.)).rgb;}
  float field(vec2 p){return texture2D(displacement,p).r;}
  vec2 refractAt(vec2 uv,float amount,out float shine){
    // 高度图先合并，再沿整条轨迹计算折射方向。让五官保持清楚。
    vec2 local=actorUV(uv);
    float face=length((local-vec2(.5,.52))/vec2(.29,.235));
    float gain=mix(.035,1.,smoothstep(.8,1.24,face));
    // 头发、颈部和肩部逐渐减弱，避免跨过轮廓时把五官拉到墙面上。
    float halfWidth=.22+.14*(1.-smoothstep(.19,.37,local.y));
    float edge=smoothstep(halfWidth-.08,halfWidth+.064,abs(local.x-.5));
    gain*=mix(.46,1.,edge);
    vec2 d=vec2(2.)/viewport;
    vec2 slope=vec2(field(uv+vec2(d.x,0.))-field(uv-vec2(d.x,0.)),
                    field(uv+vec2(0.,d.y))-field(uv-vec2(0.,d.y)));
    // 用墙面本身的明暗细节打散折射边缘，随着轨迹一同流动。
    vec2 grainUV=uv+90.*slope/viewport;
    vec2 tex=vec2(grainUV.x,grainUV.y-1.)/2.01+vec2(0.,1.);
    float grain=textureLod(wall,tex,1.4).g-textureLod(wall,tex+vec2(.008,-.011),1.4).g;
    float theta=amount*${water.swirl.toFixed(3)}*6.2831853;
    float curl=theta+grain*3.1*amount+dot(slope,vec2(3.,-4.));
    vec2 dir=vec2(sin(curl),cos(curl));
    vec3 normal=normalize(vec3(-slope*13.,1.));
    vec3 light=normalize(vec3(-.35,.55,1.));
    float spec=pow(max(dot(normal,light),0.),12.);
    // 折回的部分映出窄亮边，阴影保留原来的底色。
    float fold=dir.y+dot(normal.xy,vec2(.6,.55));
    float soft=exp(-13.*(fold-.25)*(fold-.25));
    float line=exp(-98.*(fold+.23)*(fold+.23));
    float glint=soft*(.57+.43*normal.y)+line*(.56-.45*normal.x);
    float rim=smoothstep(.04,.38,length(normal.xy))*smoothstep(.08,.48,amount);
    shine=((spec-pow(light.z,12.))*.68+rim*(glint-.12+.29*dir.x))*${water.glint.toFixed(3)}*pow(gain,.7);
    float strength=${water.strength.toFixed(4)}*min(820.,min(viewport.x,viewport.y));
    vec2 push=(dir+.28*normal.xy)*amount;
    return clamp(uv+push*strength*gain/viewport,0.,1.);
  }
`
