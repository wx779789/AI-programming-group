import * as T from 'three'
import { skinTone,skinRoughness } from './teamSkin'

// 坐标相对 f2516649 的 Head 绑定点。眼球只有旋转，眼睑与镜片留在头部坐标系。
const radius=.124
const tau=Math.PI*2
const {lerp}=T.MathUtils

function cornea(rotation:T.Matrix3,aperture:T.Vector3){
  const mat=new T.MeshStandardMaterial({roughness:.56,metalness:0})
  mat.onBeforeCompile=s=>{
    s.uniforms.inSocket={value:rotation}
    s.uniforms.opening={value:aperture}
    s.vertexShader='uniform mat3 inSocket;varying vec2 localEye;varying vec3 axis;varying vec3 gazeAxis;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\naxis=position;localEye=(inSocket*position).xy;gazeAxis=normalize(normalMatrix*vec3(0.,0.,1.));')
    s.fragmentShader='uniform vec3 opening;varying vec2 localEye;varying vec3 axis;varying vec3 gazeAxis;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      vec3 ray=normalize(axis);
      vec2 polar=ray.xy/.371;
      float r=length(polar);
      float aa=max(.009, fwidth(r)*.72);
      float theta=atan(polar.y,polar.x);
      float fibers=sin(71.*theta+4.*r)+.66*sin(43.*theta-5.*r)+.38*sin(117.*theta+2.*sin(9.*theta));
      fibers*=1.-smoothstep(.055,.145,aa);
      float pigment=clamp(.54+fibers*.13-.49*polar.y-.22*polar.x,.0,1.);
      vec3 iris=mix(vec3(.018,.005,.003),vec3(.201,.058,.012),pigment);
      iris=mix(iris,vec3(.024,.009,.006),smoothstep(.78,.976,r));
      iris=mix(vec3(.004,.002,.002),iris,smoothstep(.58-aa,.58+aa,r));
      // 眼白靠近睑缘渐暗。眼窝坐标与眼球旋转解耦，追视时阴影留在眼皮下面。
      float arch=sqrt(max(.0,1.-pow(abs((localEye.x-.004*opening.z)/.078),2.)));
      float top=opening.x*arch+.005*localEye.x*opening.z/.078;
      float lower=opening.y*arch;
      float light=.74+.26*smoothstep(.0,.024,top-localEye.y);
      light*=.88+.12*smoothstep(.0,.013,localEye.y-lower);
      vec3 white=vec3(.862,.845,.812)*mix(.77,1.,smoothstep(.65,.96,ray.z))*light;
      diffuseColor.rgb=mix(iris,white,smoothstep(1.-aa,1.+aa,r));
    `).replace('#include <opaque_fragment>',`
      // 半程向量在相机空间求解，灯光和观察位置变化时，反光会越过虹膜边界。
      #if NUM_DIR_LIGHTS > 0
        vec3 viewRay=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
        vec3 key=normalize(2.84*viewRay+directionalLights[0].direction);
        outgoingLight-=.84*reflectedLight.directSpecular;
        vec3 gloss=normalize(normal-.69*gazeAxis+.69*viewRay);
        float glint=length(gloss-key);
        float rim=length(gloss-normalize(viewRay+vec3(-.43,.37,.79)));
        outgoingLight+=vec3(1.,.966,.898)*(1.8*exp(-glint*glint*420.)+.14*exp(-glint*glint*92.)+.16*exp(-rim*rim*720.));
      #endif
      #include <opaque_fragment>
    `)
  }
  return mat
}

// 单眼皮的睑缘沿角膜滑动，向外连续过渡到眼窝。
function eyelids(side:number){
  const g=new T.BufferGeometry(),count=128,rows=29
  const xyz=new T.BufferAttribute(new Float32Array(count*rows*3),3)
  const normals=new T.BufferAttribute(new Float32Array(xyz.array.length),3)
  const color=new T.BufferAttribute(new Float32Array(xyz.array.length),3)
  const index:number[]=[]
  const lash=new T.Color(0x351c16),wet=new T.Color(0xb47060),flesh=new T.Color()
  for(let i=0;i<count;i++){
    for(let j=1;j<rows;j++){
      const k=j*count+i, next=j*count+(i+1)%count
      index.push(k-count,k,next,next,next-count,k-count)
    }
  }
  g.setIndex(index)
  g.setAttribute('position',xyz.setUsage(T.DynamicDrawUsage))
  g.setAttribute('normal',normals.setUsage(T.DynamicDrawUsage))
  g.setAttribute('color',color.setUsage(T.DynamicDrawUsage))
  const lid=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:skinRoughness,side:T.DoubleSide}))
  lid.frustumCulled=false
  lid.receiveShadow=true
  const s=T.MathUtils.smoothstep
  const gaussian=(x:number)=>Math.exp(-x*x)
  let lastBlink=-1,lastY=-2,lastSmile=-1
  function pose(blink:number,y:number,smile:number){
    if(lastBlink===blink && lastY===y && lastSmile===smile)return
    lastBlink=blink;lastY=y;lastSmile=smile
    for(let i=0;i<count;i++){
      const a=i*tau/count, u=Math.cos(a),v=Math.sin(a)
      const upper=v>0
      const taper=Math.abs(v)
      const line=-.005-.012*v*v
      const opening=upper?(.046-.004*smile)*v:-.036*Math.pow(taper,.86)+.003*v*v*smile
      const edge=lerp(opening+.017*y*v*v,line,blink)+.005*side*u
      for(let j=0;j<rows;j++){
        const t=(j/(rows-1))**1.35,k=j*count+i
        const x=lerp(.078,.12,t)*u,h=lerp(edge,.099*v,t)
        const dx=side*x
        const sx=x+side*.004
        const globe=Math.sqrt(Math.max(.00001,radius*radius-sx*sx-h*h))
        const plane=.420-.245*dx-3.15*dx*dx-.10*h-.296
        const contact=globe+.0018
        const skin=lerp(contact,plane+.001,s(t,0,.51))
        const depth=Math.max(contact,skin-.012*s(t,.44+.26*Math.abs(u),.91))
        xyz.setXYZ(k,x,h,depth)
        const blend=s(t,0,.42)
        const nx=lerp(sx*4.1,side*.245+x*6.3,blend)
        const ny=lerp(h*4.2,.10,blend)
        const inv=1/Math.hypot(nx,ny,1)
        normals.setXYZ(k,nx*inv,ny*inv,inv)
        flesh.copy(skinTone)
        flesh.g+=.013;flesh.b+=.008
        flesh.lerp(wet,.24*gaussian((t-.08)/.2))
        flesh.lerp(upper?lash:wet,(upper?1:.69)*(1-s(t,.05,.127))*s(taper,0,.26))
        color.setXYZ(k,flesh.r,flesh.g,flesh.b)
      }
    }
    xyz.needsUpdate=normals.needsUpdate=color.needsUpdate=true
  }
  return {lid,pose}
}

function lens(){
  // 按原框内缘分布的圆角曲面，保留模型的鼻托和下框。
  const g=new T.BufferGeometry(),v=[0,0,.008],ix:number[]=[]
  for(let i=0;i<64;i++){
    const a=tau*i/64
    const edge=(x:number)=>Math.sign(x)*Math.abs(x)**.64
    v.push(edge(Math.cos(a))*.131,edge(Math.sin(a))*.111,0)
    ix.push(0,i+1,1+(i+1)%64)
  }
  g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.computeVertexNormals()
  return new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 n;varying vec3 eye;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);eye=isOrthographic?vec3(0.,0.,1.):normalize(-p.xyz);
      n=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 n;varying vec3 eye;
      void main(){vec3 r=reflect(-normalize(eye),normalize(n));
      float strip=exp(-pow(abs(r.y-.13+.5*r.x)*13.,2.));
      gl_FragColor=vec4(.83,.91,1.,.0009+.004*strip);
      #include <colorspace_fragment>
      }`
  }))
}

export function buildEyes(head:T.Bone){
  const globe=new T.SphereGeometry(radius,96,72)
  const target=new T.Vector3(),axis=new T.Vector3(0,0,1)
  const pair=[-1,1].map(side=>{
    const rotation=new T.Matrix3(),aperture=new T.Vector3(0,0,side)
    const eye=new T.Mesh(globe,cornea(rotation,aperture))
    eye.name=side<0?'RightEye':'LeftEye'
    eye.position.set(side*.170-.002,.321,.296)
    eye.receiveShadow=true
    const {lid,pose}=eyelids(side)
    lid.position.set(side*.174-.002,.321,.296)
    lid.name=eye.name+'Lids'
    const glass=lens()
    glass.name=eye.name+'Lens'
    glass.position.set(side*.194-.002,.304,.487)
    glass.rotation.y=side*.114
    head.add(eye,lid,glass)
    return {eye,pose,rotation,aperture}
  })
  return (x:number,y:number,blink:number,smile:number)=>{
    for(const {eye,pose,rotation,aperture} of pair){
      target.set(x*1.09,.321+y*.97,4.8).sub(eye.position).normalize()
      eye.quaternion.setFromUnitVectors(axis,target)
      eye.updateMatrix()
      rotation.setFromMatrix4(eye.matrix)
      aperture.x=lerp(.046-.004*smile+.017*y,-.017,blink)
      aperture.y=lerp(-.036+.003*smile+.017*y,-.017,blink)
      pose(blink,y,smile)
    }
  }
}
