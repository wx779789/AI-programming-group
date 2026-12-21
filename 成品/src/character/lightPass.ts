import * as T from 'three'
import { refractionShader, type rippleField } from './ripple'

type Water=ReturnType<typeof rippleField>
type Layout={x:number;y:number;size:number;fade:number}

// 根据实际深度估算邻近表面的环境遮蔽，所有模型共用，不依赖人物的贴图和骨骼。
export function lightPass(renderer:T.WebGLRenderer){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples:Math.min(4,renderer.capabilities.maxSamples),
    colorSpace:T.SRGBColorSpace,
  })
  const uniforms={
    sceneColor:{value:target.texture}, sceneDepth:{value:target.depthTexture},
    lightRange:{value:1}, pixel:{value:1}, viewSize:{value:1},
    viewport:{value:new T.Vector2()},actor:{value:new T.Vector3()},fade:{value:0},
    wet:{value:false},wall:{value:null as T.Texture|null},displacement:{value:null as T.Texture|null},
  }
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D sceneColor,sceneDepth;
      uniform float pixel,lightRange,viewSize;
      ${refractionShader}
      float z(vec2 p){return texture2D(sceneDepth,p).r*lightRange;}
      float hash(vec2 p){
        return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
      }
      vec4 shadeActor(vec2 pos){
        if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,vec2(1.))))return vec4(0.);
        vec4 paint=texture2D(sceneColor,pos);
        if(paint.a<.001)return vec4(0.);
        float center=z(pos);
        float angle=hash(gl_FragCoord.xy)*6.283185;
        vec2 axis=vec2(cos(angle),sin(angle));
        float shade=0.;
        // 方向成对采样，倾斜的平面自身不应产生凹陷阴影。
        for(int i=0;i<10;i++){
          float d=float(i)*.10+.055;
          float radius=.012+.24*d*d;
          vec2 offset=axis*max(1.5*pixel,radius/viewSize);
          vec2 delta=center-vec2(z(pos+offset),z(pos-offset));
          vec2 slope=delta*inversesqrt(delta*delta+radius*radius);
          vec2 weighted=slope*(1.-smoothstep(vec2(.19),vec2(.62),abs(delta)));
          shade+=max(0.,weighted.x+weighted.y-.106);
          axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
        }
        vec3 shaded=paint.rgb*exp(-shade*vec3(.119,.144,.165));
        // 暗部保留冷色，向光面略偏暖，微弱颗粒与墙面相接。
        vec3 color=max(vec3(0.),(shaded-.053)*1.07+.053);
        color=color/(.96+.21*color);
        vec4 lit=linearToOutputTexel(vec4(color,paint.a));
        lit.rgb+=(hash(gl_FragCoord.yx+17.2)-.5)*.027;
        if(paint.a<.98)lit.rgb*=paint.a;
        return lit;
      }
      void main(){
        float amount=wet?field(coord):0.;
        float shine=0.;
        vec2 uv=coord;
        if(amount>0.)uv=refractAt(coord,amount,shine);
        vec2 pos=actorUV(uv);
        vec4 person=shadeActor(pos);
        if(fade>.5)person*=clamp((pos.y-.01)/.21,0.,1.);
        gl_FragColor=person;
        if(amount>0.){
          float alpha=smoothstep(0.,.04,amount);
          gl_FragColor+=vec4(paper(uv),1.)*alpha*(1.-person.a);
          gl_FragColor.rgb+=alpha*(max(shine,0.)+min(shine,0.)*gl_FragColor.rgb*2.);
        }
      }`,
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  return {
    draw(scene:T.Scene,camera:T.OrthographicCamera,size:number,frame:Layout,width:number,height:number,water?:Water){
      uniforms.viewport.value.set(width,height)
      uniforms.actor.value.set(frame.x,height-frame.y-frame.size,frame.size)
      uniforms.fade.value=frame.fade
      uniforms.wet.value=!!water
      uniforms.displacement.value=water?.texture??null
      uniforms.wall.value=water?.wall??null
      target.setSize(size,size)
      uniforms.lightRange.value=camera.far-camera.near
      uniforms.pixel.value=1/size
      uniforms.viewSize.value=camera.top-camera.bottom
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    },
    dispose(){
      quad.geometry.dispose()
      target.dispose()
      material.dispose()
    },
  }
}
