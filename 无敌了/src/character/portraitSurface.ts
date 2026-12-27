import * as T from 'three'
const {smoothstep:s,lerp}=T.MathUtils
const fall=(x:number,a:number,b:number)=>1-s(Math.abs(x),a,b)
const bell=(x:number)=>Math.exp(-x*x)
type Vertex={p:T.Vector3,n:T.Vector3,ids:number[],near:Set<Vertex>,weight:number,relax:number}

// 仅在载入时修正 f2516649。UV 岛两侧共用位置和法线，但保留不同的 UV 和原蒙皮索引。
export function refineSurface(mesh:T.SkinnedMesh){
  const g=mesh.geometry, {position:p,normal:n}=g.attributes
  const tri=g.index!, shapes=g.morphAttributes.position!
  const morph=(key:string)=>shapes[mesh.morphTargetDictionary![key]]
  const lookX=morph('lookX'),lookY=morph('lookY'),blink=morph('blink')
  const browR=morph('browR'),browL=morph('browL')
  const mouth=['smile','close','pucker','puff','round','skew'].map(morph)
  const [smile,close,pucker,puff,round,skew]=mouth
  // 放松时仅抬起下唇、略收上唇，牙齿仍处于咬合面后方。
  function corrective(name:string){
    const delta=new T.BufferAttribute(new Float32Array(p.count*3),3)
    delta.name=name
    mesh.morphTargetDictionary![name]=shapes.length
    mesh.morphTargetInfluences!.push(0)
    shapes.push(delta)
    return delta
  }
  const softSmile=corrective('softSmile'),cheekJoin=corrective('cheekJoin')
  const rest=corrective('lipRest'),contact=corrective('lipContact')
  const unique=new Map<string,Vertex>(),ref:Vertex[]=[]
  const temp=new T.Vector3()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),h=p.getY(i),y=h-1.906,z=p.getZ(i)
    if(z<.192||y<-.166||y>.76)continue
    const u=Math.abs(x+.002),side=Math.sign(x+.002)
    const front=s(z,.255,.362)
    // 原来的 eye 形态键会扯动贴图。只保留眼周皮肤极小的协同运动。
    const orbit=Math.hypot((u-.174)/.091,(y-.321)/.068)
    const socket=fall(orbit,1.,1.42)*s(z,.275,.36)*fall(z,.449,.474)
    lookX.setXYZ(i,.001*socket,0,0)
    lookY.setXYZ(i,0,.002*socket,0)
    blink.setXYZ(i,0,0,0)
    const eyebrow=fall(u-.161,.117,.166)*fall(y-.482,.027,.082)*s(z,.29,.4)*fall(z,.474,.491)
    browR.setXYZ(i,0,side<0?.018*eyebrow:0,0)
    browL.setXYZ(i,0,side>0?.018*eyebrow:0,0)
    // 原唇缘采样在中央约为 +.015 / -.031，向两侧汇合。只沿唇缘法向合拢，
    // 不压缩鼻唇沟，内侧牙列与外唇分开处理。
    const t=Math.min(1,u/.171),edge=t*t
    const mid=-.008+.024*edge+.026*edge*edge+.002*x/.17
    const line=y-mid
    const lip=fall(u,.14,.235)*fall(line,.039,.104)*s(z,.294,.412)
    const cheek=bell((u-.216)/.087)*bell((y-.078)/.106)*front
    const outer=s(z,.459-.092*edge,.506-.103*edge)
    const corner=s(u,.015,.16)
    const rim=fall(line,.032,.101)*fall(u,.167,.225)*s(z,.29,.383)
    const seal=.0246*(1-.76*edge*edge)
    const sign=s(line,-.008,.008)*2-1
    const skin=lip*outer
    smile.setXYZ(i,.006*side*lip*corner,.020*lip*corner+.006*cheek,.005*cheek)
    // 牙弓在中央深度 .484，沿两侧向后弯曲。使用非对称唇边界，避免中切牙被下唇带起。
    const enamel=s(z,.485-.104*edge,.507-.102*edge)
    const soft=rim*enamel
    rest.setXYZ(i,0,(.008-.012*sign)*soft*(1-edge),.003*soft)
    // 合唇后把开口笑的楔形嘴角放回短而缓的唇弓，嘴角外侧保留面颊体积。
    const arc=-.008+.019*edge
    const restDepth=bell(u/.103)*bell((y-.013)/.070)
    const cushion=bell((u-.140)/.071)*bell((y-.024)/.074)
    close.setXYZ(i,-side*.014*s(u,.073,.17)*lip,((arc-mid)-sign*seal*(.1+.9*enamel))*rim,
      rim*(.005-.006*sign)*outer+front*(.012*cushion-.018*restDepth))
    const settle=(line-sign*seal)*s(u,.093,.17)*fall(line,.029,.059)
    contact.setXYZ(i,0,(-sign*seal*.80*(1-enamel)-.30*settle)*rim,0)
    // 原模型的笑弧刻在基础网格上。沿整个口裂收拢并逐渐过渡到两颊，
    // 牙弓跟随同一横向位移，保留鼻底和下巴原有位置。
    const envelope=fall(y-.006,.042,.101)*fall(u,.172,.271)*s(z,.29,.378)
    const lift=bell((u-.14)/.064)*bell((y-.009)/.048)*front
    const bow=bell((u-.032)/.022)*bell((line-.031)/.018)
    softSmile.setXYZ(i,-.112*(x+.002)*envelope,
      .015*lift+.002*bow*skin+.0022*cheek-.003*sign*rim*edge,
      .005*lift+.003*soft*bell((line+.035)/.023))
    pucker.setXYZ(i,-x*lip*.061,0,.005*skin-.003*rim*corner)
    puff.setXYZ(i,side*cheek*.014,0,cheek*.018)
    round.setXYZ(i,-x*lip*.175,.012*sign*rim*outer-.004*lip*corner,.003*skin)
    skew.setXYZ(i,.003*lip,side*corner*lip*.009,0)
    const forehead=fall(u, .27,.38)*fall(y-.544,.077,.17)*front*fall(z,.455,.485)
    const face=front*fall(u,.225,.31)*fall(y-.028,.096,.162)
    const glass=s(z,.46,.49)*fall(y-.313,.096,.151)*fall(u-.185,.174,.216)
    const weight=Math.max(forehead,face,socket,glass)
    if(weight<.001)continue
    const key=x+','+h+','+z
    let item=unique.get(key)
    if(!item){
      const crease=bell((u-.16)/.056)*bell((y-.048)/.065)
      const relax=.24*forehead+.36*crease+.12*face+.15*glass
      // 逐渐把烘焙眼球退入眼窝，保持眉骨、鼻梁、镜框的原始深度。
      const dx=u-.174
      const dy=y-.321
      const plane=.420-.245*dx-3.15*dx*dx-.10*dy
      const cornerLift=.009*s(dx,.068,.1)*fall(dy,.012,.068)
      const bowl=plane+cornerLift-.049*fall(orbit,.67,1.073)
      const depth=lerp(z,bowl,socket)
        -.015*skin*bell(u/.104)*bell((y-.038)/.049)
        +.005*skin*bell((y+.041)/.028)+.009*crease*front
      item={p:new T.Vector3(x,h,depth),n:new T.Vector3(),ids:[],near:new Set(),weight,relax}
      unique.set(key,item)
    }
    item.ids.push(i)
    item.n.add(temp.fromBufferAttribute(n,i))
    ref[i]=item
  }
  for(let i=0;i<tri.count;i+=3){
    const a=ref[tri.getX(i)],b=ref[tri.getX(i+1)],c=ref[tri.getX(i+2)]
    if(!a||!b||!c||a===b||a===c||b===c)continue
    a.near.add(b).add(c);b.near.add(a).add(c);c.near.add(a).add(b)
  }
  const vertices=[...unique.values()]
  for(const a of vertices)a.n.normalize()
  // 按边长及原法线夹角加权。沿法向松弛，避开唇缘、镜框棱线等高曲率细节。
  const update=vertices.map(()=>new T.Vector3())
  for(let pass=0;pass<4;pass++){
    vertices.forEach((a,i)=>{
      let total=0
      const value=update[i].set(0,0,0)
      for(const b of a.near){
        const w=s(a.n.dot(b.n),.48,.92)/(.00004+a.p.distanceToSquared(b.p))
        total+=w
        value.addScaledVector(pass<2?b.p:b.n,w)
      }
      if(!total){value.copy(pass<2?a.p:a.n);return}
      value.multiplyScalar(1/total)
      if(pass<2){
        const d=value.sub(a.p).dot(a.n)
        value.copy(a.p).addScaledVector(a.n,d*a.relax)
      }else value.lerp(a.n,1-.56*a.weight).normalize()
    })
    vertices.forEach((a,i)=>(pass<2?a.p:a.n).copy(update[i]))
  }
  for(const a of vertices){
    for(const i of a.ids){
      p.setXYZ(i,a.p.x,a.p.y,a.p.z)
      const x=a.p.x+.002,y=a.p.y-2.227
      const dx=Math.abs(x)-.174,z=a.p.z
      const orbit=fall(Math.hypot(dx/.091,y/.068),1.09,1.48)*s(z,.275,.36)*fall(z,.449,.474)
      temp.set(Math.sign(x)*(.245+6.3*dx),.1,1).normalize().lerp(a.n,1-orbit).normalize()
      // 嘴角外侧的减面三角形横跨唇沟。仅在外表面向面颊切线过渡，保留唇缘和口腔。
      const corner=bell((Math.abs(x)-.166)/.073)*bell((y+.272)/.062)*s(z,.395,.423)
      temp.x=lerp(temp.x,Math.sign(x)*.30,.82*corner)
      temp.y=lerp(temp.y,-.035,.82*corner)
      temp.z=lerp(temp.z,.94,.83*corner)
      // 闭唇时原笑口两侧仍有一条深沟。只在唇红以外将上下两岸落到同一片颊面，
      // 内侧牙弓不参与，张口时由 lipContact 自然退出。
      const u=Math.abs(x),h=y+.321
      const join=s(u,.102,.132)*fall(u,.201,.238)*fall(h-.025,.041,.083)*s(z,.365,.407)
      if(join>0){
        const dx=u-Math.abs(close.getX(i))-Math.abs(softSmile.getX(i))-.15
        const dy=h+close.getY(i)+contact.getY(i)+softSmile.getY(i)-.02
        const surface=.445-.55*dx+.32*dy-.81*dx*dx+.84*dx*dy
        const dz=surface-z-close.getZ(i)-softSmile.getZ(i)
        contact.setZ(i,join*Math.max(-.027,Math.min(.031,dz)))
        // 小幅露齿时保留口角内侧开口，外侧随唇缘的高度移动。
        const fringe=join*s(u,.13,.157)
        const slope=.55*Math.abs(close.getX(i))+.32*(close.getY(i)+contact.getY(i))
        cheekJoin.setZ(i,fringe*Math.max(-.022,Math.min(.025,dz-slope+close.getZ(i))))
        temp.x=lerp(temp.x,Math.sign(x)*(.35+.84*(u-.16)),join)
        temp.y=lerp(temp.y,-.125,join)
        temp.z=lerp(temp.z,.926,join)
      }
      temp.normalize()
      n.setXYZ(i,temp.x,temp.y,temp.z)
    }
  }
}

// 线性空间内只校正皮肤。复用颈部和手的基准色，保留原贴图明暗及少量局部血色。
export const portraitColor=`
  vec3 q=restPoint-vec3(-.002,1.906,0.);
  float ax=abs(q.x);
  vec3 albedo=diffuseColor.rgb;
  float red=albedo.r-albedo.g;
  float skin=smoothstep(.10,.28,red)*smoothstep(.22,.52,albedo.r);
  float nose=1.-smoothstep(.065,.15,length(q.xy-vec2(0.,.164)));
  float cheek=1.-smoothstep(.07,.20,length(vec2(ax-.228,q.y-.179)));
  float ear=smoothstep(.331,.422,ax);
  float mouth=(1.-smoothstep(.15,.19,ax))*(1.-smoothstep(.043,.080,abs(q.y+.012-.9*ax*ax)));
  float warmth=max(max(cheek,nose),ear)*(1.-mouth);
  vec3 base=skinTone*(.86+.14*albedo.r/skinTone.r);
  vec3 tone=mix(albedo,base,.18+.365*warmth);
  tone=mix(tone,mix(albedo,skinTone,.32),mouth);
  tone.g+=.013;
  tone.b+=.012;
  diffuseColor.rgb=mix(albedo,tone,skin);
  // 抿嘴时以实际唇弓为中心保留外侧唇红，避免旧贴图在闭合后只剩中间一块。
  vec3 lipPoint=facialPoint-vec3(-.002,1.906,0.);
  float span=abs(lipPoint.x)/.131;
  float arch=lipPoint.y+.007-.021*span*span;
  float taper=1.-smoothstep(.4,1.,span);
  float distanceFromLip=abs(arch)/mix(.026,.021,smoothstep(-.003,.003,arch));
  float tint=(1.-smoothstep(.38,1.12,distanceFromLip/(.12+.88*taper)))*(1.-smoothstep(.83,1.,span))*smoothstep(.40,.445,lipPoint.z);
  float contact=(1.-smoothstep(.0,.006,abs(arch)))*(1.-smoothstep(.67,1.,span));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.243,.196)*(1.-.32*contact),relaxLips*tint*.66);
  // 合唇后旧 UV 岛上少量唇红会越过新的唇峰，改用与两颊相同的皮肤底色。
  // 只补外侧唇红的边界，保留中央唇缝、张嘴时的口腔和皮肤的细纹。
  float edgeSkin=smoothstep(.097,.115,abs(lipPoint.x))*(1.-smoothstep(.167,.215,abs(lipPoint.x)))
    *(1.-smoothstep(.025,.065,abs(lipPoint.y-.022)))*smoothstep(.363,.417,lipPoint.z);
  float outerLip=smoothstep(.119,.14,ax)*(1.-smoothstep(.205,.25,ax));
  diffuseColor.rgb=mix(diffuseColor.rgb,skinTone*vec3(.913,.924,.89),
    smoothstep(.0,.2,relaxLips)*edgeSkin*outerLip);
  // 眉上几根烘焙的深色细线仅存在于底色图。以局部肤色补回，保留真实发束和眉毛。
  float temple=smoothstep(.501,.526,q.y)*(1.-smoothstep(.64,.69,q.y))
             *(1.-smoothstep(.26,.343,ax))*smoothstep(.32,.4,q.z)*(1.-smoothstep(.449,.474,q.z));
  float stain=(1.-smoothstep(.57,.695,albedo.r))*smoothstep(.025,.15,albedo.r);
  diffuseColor.rgb=mix(diffuseColor.rgb,skinTone,temple*stain);
  float eyeZone=length(vec2((ax-.174)/.096,(q.y-.321)/.072));
  float socketSkin=(1.-smoothstep(1.06,1.25,eyeZone))*smoothstep(.27,.33,q.z)*(1.-smoothstep(.445,.47,q.z));
  diffuseColor.rgb=mix(diffuseColor.rgb,skinTone*vec3(1.,1.033,1.024),socketSkin);
`
