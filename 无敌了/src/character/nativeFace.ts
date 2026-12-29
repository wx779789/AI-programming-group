import * as T from 'three'
import type {Face} from './poses'

// Keep V11 lips continuous even when legacy clips send jaw or tongue values.
export function nativeFace(material:T.MeshStandardMaterial,original:boolean){
 const eye=new T.Vector4(),mouth=new T.Vector4(),emotion=new T.Vector4()
 if(material.map&&!original){
  material.map.anisotropy=8
  material.map.needsUpdate=true
 }
 material.customProgramCacheKey=()=>original?'qban-source':'qban-sculpted-expression'
 if(!original)material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   facialEye:{value:eye},facialMouth:{value:mouth},facialEmotion:{value:emotion},
  })
  const uniforms='uniform vec4 facialEye,facialEmotion; uniform vec4 facialMouth; varying vec3 sculpt;\n'
  const shape=`
   float faceFront(vec3 p){return smoothstep(.226,.250,p.z);}
   // The baked atlas is offset from the skull axis by 8 mm.
   vec2 lipUV(vec3 p){
    float u=(p.x+.008)/mix(.053,.036,facialMouth.x);
    float arc=min(1.,u*u)*.013*facialMouth.z;
    return vec2(u,p.y-1.228-arc);
   }
   float orbitMask(vec3 p){
    return smoothstep(.182,.205,p.z)*(1.-smoothstep(.248,.252,p.z));
   }
   float cheekMask(vec3 p){return exp(-pow(abs(abs(p.x)-.105)/.045,2.)-pow(abs(p.y-1.247)/.044,2.))*smoothstep(.139,.198,p.z);}
  `
  shader.vertexShader='attribute vec3 sculptRest;\n'+uniforms+shape+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   sculpt=sculptRest;
   vec2 socket=vec2(abs(sculpt.x)-.077,sculpt.y-1.333);
   float eyeball=(1.-smoothstep(.022,.046,length(socket)))*smoothstep(.186,.21,sculpt.z)*(1.-smoothstep(.249,.266,sculpt.z));
   transformed.y+=socket.y*eyeball*facialEmotion.z*.035;
   float brow=(1.-smoothstep(.01,.026,abs(sculpt.y-1.411)))*(1.-smoothstep(.032,.068,abs(socket.x)))*smoothstep(.20,.227,sculpt.z);
   transformed.y+=mix(facialEmotion.x,facialEmotion.y,step(0.,sculpt.x))*brow;
   vec2 uvLip=lipUV(sculpt);
   float plane=faceFront(sculpt)*(1.-smoothstep(.05,.079,abs(sculpt.x+.008)));
   float falloff=exp(-uvLip.y*uvLip.y/.00054)*plane;
   float soften=(1.-smoothstep(.012,.029,abs(sculpt.y-1.231)))*plane;
   float centerX=sculpt.x+.008;
   float contour=.286+.34*(sculpt.y-1.224)-.055*centerX-4.65*centerX*centerX;
   transformed.z+=clamp(contour-sculpt.z,-.012,.012)*soften*.99;
   transformed.z+=.002*facialMouth.x*falloff+.005*facialMouth.y*cheekMask(sculpt);
  `)
  shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   float lipNormalWeight=faceFront(sculptRest)*(1.-smoothstep(.012,.031,abs(sculptRest.y-1.230)))*(1.-smoothstep(.056,.084,abs(sculptRest.x+.008)));
   objectNormal=normalize(mix(objectNormal,normalize(vec3(8.*(sculptRest.x+.008)+.055,-.255,1.)),lipNormalWeight*.99));
   vec2 orbital=vec2(abs(sculptRest.x+.008)-.084,sculptRest.y-1.333)/vec2(.039,.033);
   // Blend the sculpted upper crease into the brow plane, below the eyebrows.
   float upper=smoothstep(.25,.72,orbital.y);
   float lidBand=orbitMask(sculptRest)*(1.-smoothstep(1.08+.13*upper,1.48+.12*upper,length(orbital)));
   vec3 softNormal=normalize(vec3(sculptRest.x*3.,-.035+.105*orbital.y,1.));
   objectNormal=normalize(mix(objectNormal,softNormal,(.86+.14*upper)*lidBand));
  `)
  shader.fragmentShader=uniforms+shape+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   #ifdef USE_MAP
   vec3 color=diffuseColor.rgb;
   // Reject small isolated highlights on dark baked hair texels.
   if(sculpt.y>1.43){
    vec3 neighbor=(texture2D(map,vMapUv+vec2(.00062,0.)).rgb+texture2D(map,vMapUv-vec2(.00062,0.)).rgb+
      texture2D(map,vMapUv+vec2(0.,.00062)).rgb+texture2D(map,vMapUv-vec2(0.,.00062)).rgb)*.25;
    float fleck=smoothstep(.03,.18,color.r-neighbor.r)*(1.-smoothstep(.035,.14,neighbor.r));
    color=mix(color,neighbor,.87*fleck);
   }
   float skin=smoothstep(.09,.24,color.r)*smoothstep(.035,.10,color.g)*(1.-smoothstep(1.44,1.51,sculpt.y))*smoothstep(1.12,1.18,sculpt.y);
   color.r-=max(0.,color.r-2.15*color.g)*.23*skin;
   color.g+=max(0.,color.r-2.15*color.g)*.055*skin;
   color=mix(color,color*vec3(1.08,.89,.86),max(0.,facialEmotion.w)*cheekMask(sculpt)*skin*.42);
   vec2 lip=lipUV(sculpt);
   float plane=faceFront(sculpt)*(1.-smoothstep(.060,.079,abs(sculpt.x+.008)));
   float baked=sculpt.y-1.223-.015*min(1.,pow(abs(sculpt.x+.008)/.052,2.));
   float erase=plane*(1.-smoothstep(.009,.021,abs(baked)));
   // V11 bakes a red smile into the atlas. Replace only those discoloured
   // texels with the adjacent skin tone in linear RGB, preserving the cheeks.
   float stain=1.-smoothstep(.31,.49,color.g);
   color=mix(color,vec3(.85,.472,.354),erase*stain);
   // One warm, tapered lip seam. A small central aperture is reserved for portal travel.
   float taper=1.-smoothstep(.71,1.025,abs(lip.x));
   float width=.00145*(1.-.49*min(1.,lip.x*lip.x));
   width+=.029*facialMouth.w*pow(max(0.,1.-2.6*lip.x*lip.x),1.4);
   float aaLip=clamp(fwidth(lip.y)*.48,.00045,.002);
   float seamWeight=1.-smoothstep(width-aaLip,width+aaLip,abs(lip.y));
   float flush=exp(-pow(abs(lip.y+.001)/.005,2.));
   color=mix(color,vec3(.65,.238,.16),plane*taper*flush*.62);
   color=mix(color,vec3(.29,.083,.052),plane*taper*seamWeight*.92);
   // Reproject both irises on the existing convex eye surfaces. The frame
   // sits farther forward than the eye so never enters this depth interval.
   float side=sign(sculpt.x);
   vec2 q=vec2(sculpt.x+.008-side*.084,sculpt.y-1.333);
   vec2 st=q/vec2(.039,.033);
   float edge=length(st);
   float mask=orbitMask(sculpt);
   // Curved lid margins meet on the same arc. Only the iris moves inside
   // the opening, so tracking never pulls the eye corners or the glasses.
   float blink=mix(facialEye.z,facialEye.w,step(0.,sculpt.x));
   float curve=sqrt(max(0.,1.-st.x*st.x));
   float tilt=st.x*side*.036;
   float seam=.075-.17*st.x*st.x+tilt;
   float lift=facialEye.y*10.;
   float top=mix((.78+.06*facialEmotion.z+lift)*curve+tilt,seam,blink);
   float bottom=mix((-.754+.08*facialMouth.z+lift)*curve+tilt,seam,blink);
   float gap=min(top-st.y,st.y-bottom);
   float aa=clamp(fwidth(st.y)*.65,.034,.14);
   float opening=smoothstep(-aa,aa,gap)*(1.-smoothstep(.965,1.,abs(st.x)))*(1.-smoothstep(.90,1.,blink));
   vec2 pupil=(q-vec2(facialEye.x-side*.003,facialEye.y+.001))/vec2(.027,.028);
   float iris=length(pupil);
   vec3 hazel=mix(vec3(.046,.019,.011),vec3(.32,.139,.052),smoothstep(-.28,.95,-pupil.y));
   hazel=mix(hazel,vec3(.033,.014,.009),smoothstep(.76,.98,iris));
   vec3 irisColor=mix(vec3(.015,.008,.007),hazel,smoothstep(.625,.72,iris));
   vec3 sclera=vec3(.92,.86,.77)*(1.-.15*smoothstep(.55,1.,edge)-.14*exp(-max(0.,top-st.y)*5.));
   vec3 gaze=mix(irisColor,sclera,smoothstep(.94,1.035,iris));
   vec2 spec=pupil+facialEye.xy*14.;
   vec2 key=spec+vec2(.32,-.32),fill=spec-vec2(.27,-.12);
   gaze+=vec3(1.,.96,.87)*(1.35*exp(-dot(key,key)/.029)+.46*exp(-dot(fill,fill)/.008));
   // No upper fold or dark rim at rest. Draw a single seam only as the lids meet.
   float closing=smoothstep(.72,.99,blink)*curve*exp(-abs(seam-st.y)*18.);
   vec3 lidColor=vec3(.78,.395,.275)*(1.-.52*closing);
   float upper=smoothstep(.25,.72,st.y);
   float socketFade=mask*(1.-smoothstep(1.07+.14*upper,1.44+.16*upper,edge));
   color=mix(color,mix(lidColor,gaze,opening),socketFade);
   diffuseColor.rgb=max(vec3(0.),color);
   #endif
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,max(.9,roughnessFactor),smoothstep(1.42,1.51,sculpt.y));
  `)
 }
 function blink(value:number){eye.z=Math.max(eye.z,value);eye.w=Math.max(eye.w,value)}
 return {
  blink,
  update(face:Face,k:number,t:number,opening=0){
   if(original)return
   const cycle=(t+Math.sin(t*.73)*.24)%4.79
   const blinkValue=k*Math.max(0,1-Math.abs(cycle-3.71)/.105)
   eye.set(.012*k*face.gaze[0]+.00035*Math.sin(3*t),.008*k*face.gaze[1]+.00025*Math.sin(4*t),Math.max(blinkValue,face.wink??0),blinkValue)
   const pucker=T.MathUtils.clamp(k*face.pucker,0,1)
   const sleepy=Math.max(0,-(face.wide??0))
   eye.z=Math.max(eye.z,sleepy*.14);eye.w=Math.max(eye.w,sleepy*.14)
   const smile=T.MathUtils.clamp(face.smile,-.12,1)*(1-.85*pucker)
   mouth.set(pucker,k*face.puff,smile,opening)
   // Cap downward travel after all expression blends to keep brows above V11 frames.
   const browOffset=(value:number)=>k*T.MathUtils.clamp(.021*value,-.006,.014)
   emotion.set(browOffset(face.brow[0]-.48),browOffset(face.brow[1]-.53),
    k*(face.wide??face.round*.8),k*(face.blush??0))
  }
 }
}
