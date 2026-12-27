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
  // 漫游镜头在穿越肩线之前淡出角色。返回履历时只对房间做散焦，人物保留独立深度。
  const room=new T.WebGLRenderTarget(1,1,{colorSpace:T.SRGBColorSpace})
  const uniforms={
    edge:{value:0},
    behind:{value:null as T.Texture|null}, lens:{value:new T.Vector3()},
    dissolve:{value:new T.Vector3()},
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
      uniform sampler2D sceneColor,sceneDepth,behind;
      uniform vec3 lens,dissolve;
      uniform float edge,pixel,lightRange,viewSize;
      ${refractionShader}
      float z(vec2 p){
        float depth=texture2D(sceneDepth,p).r;
        if(lens.x==0.)return depth*lightRange;
        return lens.x*lens.y/(lens.y-depth*lightRange)/lens.z;
      }
      vec4 interior(){
        if(dissolve.y<=0.)return vec4(0.);
        float blur=dissolve.z;
        vec2 uv=(coord-.5)*(1.-.055*blur)+.5;
        vec3 color=texture2D(behind,uv).rgb;
        if(blur>0.){
          vec2 axis=vec2(1.,0.);
          for(int i=0;i<24;i++){
            axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
            vec2 offset=axis*sqrt((float(i)+1.)/24.)*.024*blur*viewport.y/viewport;
            color+=texture2D(behind,uv+offset).rgb;
          }
          color/=25.;
        }
        return linearToOutputTexel(vec4(color,1.))*dissolve.y;
      }
      float hash(vec2 p){
        return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
      }
      vec4 shadeActor(vec2 pos){
        if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,vec2(1.))))return vec4(0.);
        vec4 paint=texture2D(sceneColor,pos);
        if(paint.a<.001)return vec4(0.);
        if(lens.x>0. && dissolve.z==0.)return linearToOutputTexel(paint);
        float center=z(pos);
        float angle=hash(gl_FragCoord.xy)*6.283185;
        vec2 axis=vec2(cos(angle),sin(angle));
        float shade=0.;
        // 方向成对采样，倾斜的平面自身不应产生凹陷阴影。
        for(int i=0;i<10;i++){
          float d=float(i)*.10+.055;
          float radius=.012+.24*d*d;
          vec2 offset=axis*max(1.5*pixel,radius/viewSize);
          if(lens.x>0.)offset.x*=viewport.y/viewport.x;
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
        if(lens.x>0.)lit=mix(linearToOutputTexel(paint),lit,dissolve.z);
        if(paint.a<.98)lit.rgb*=paint.a;
        return lit;
      }
      void main(){
        if(lens.x>0.){
          vec4 subject=shadeActor(coord)*dissolve.x;
          if(edge>0.01){
            vec2 d=vec2(2./viewport.x,0.);
            vec2 f=vec2(0.,2./viewport.y);
            float mask=min(min(texture2D(sceneColor,coord+d).a,texture2D(sceneColor,coord-d).a),
                           min(texture2D(sceneColor,coord+f).a,texture2D(sceneColor,coord-f).a));
            subject.rgb+=vec3(.36,.24,.09)*edge*subject.a*(1.-mask);
          }
          gl_FragColor=subject+interior()*(1.-subject.a);
          return;
        }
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
      uniforms.lens.value.setScalar(0)
      uniforms.behind.value=null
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
    prepare(scene:T.Scene,camera:T.PerspectiveCamera){
      // 在交互开始前编译离屏颜色空间和合成着色器，避免第一次变焦或切换人称时停顿。
      const initial=renderer.getRenderTarget()
      room.setSize(8,8)
      renderer.setRenderTarget(room)
      renderer.render(scene,camera)
      renderer.setRenderTarget(initial)
      renderer.compile(quad,camera)
    },
    captureRoom(scene:T.Scene,camera:T.PerspectiveCamera){
      const {width,height}=renderer.domElement
      room.setSize(width,height)
      renderer.setRenderTarget(room)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
    },
    portrait(scene:T.Scene,camera:T.PerspectiveCamera,scale:number,distance:number,opacity:number,background:number,blur:number,edge=0){
      uniforms.edge.value=edge
      const {width,height}=renderer.domElement
      target.setSize(width,height)
      uniforms.viewport.value.set(width,height)
      uniforms.behind.value=room.texture
      uniforms.dissolve.value.set(opacity,background,blur)
      uniforms.lens.value.set(camera.near,camera.far,scale)
      uniforms.lightRange.value=camera.far-camera.near
      uniforms.viewSize.value=2*distance/scale*Math.tan(camera.fov*Math.PI/360)
      uniforms.pixel.value=1/height
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    },
    dispose(){
      room.dispose()
      quad.geometry.dispose()
      target.dispose()
      material.dispose()
    },
  }
}
