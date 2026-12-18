// 离线构建，只读取组员的两个原件。裁掉重复部位，在简历坐标系中绑定关节。
import { mkdir } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import { MathUtils, Matrix4 } from 'three'

const io = new NodeIO().registerExtensions([EXTMeshoptCompression])
  .registerDependencies({'meshopt.encoder': MeshoptEncoder})
const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene('Resume')
doc.getRoot().setDefaultScene(scene)
const attribute = (type, array) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array)
const smooth = MathUtils.smoothstep
const skin = doc.createSkin('ResumeRig')
const inverse = []
function bone(name, parent, x, y, z) {
  const node = doc.createNode(name)
  const origin = parent ? parent.node.getWorldTranslation() : [0,0,0]
  node.setTranslation([x-origin[0], y-origin[1], z-origin[2]])
  ;(parent?.node ?? scene).addChild(node)
  skin.addJoint(node)
  inverse.push(...new Matrix4().makeTranslation(-x,-y,-z).elements)
  return { node, id: inverse.length / 16 - 1 }
}
const hips = bone('Hips', null, 0,0,0)
skin.setSkeleton(hips.node)
const spine = bone('Spine', hips, 0,.078,0)
const neck = bone('Neck', spine, 0,1.61,0)
const head = bone('Head', neck, 0,1.99,0)
const limbs = [-1,1].map(s => {
  const side = s < 0 ? 'Right' : 'Left'
  const upper = bone(side+'UpperArm', spine, s*.665,1.306,-.067)
  const forearm = bone(side+'LowerArm', upper, s*.751,.574,-.097)
  bone(side+'Hand', forearm, s*.773,-.086,.088)
  const thigh = bone(side+'UpperLeg', hips, s*.275,0,0)
  const shin = bone(side+'LowerLeg', thigh, s*.28,-1.09,-.034)
  const foot = bone(side+'Foot', shin, s*.303,-2.15,-.078)
  return { upper,forearm,thigh,shin,foot }
})
skin.setInverseBindMatrices(attribute('MAT4',new Float32Array(inverse)))

// 先沿网格连通性识别手臂。握拳的指尖挨着裤缝，按左右范围裁切会在裤子上留下缺口。
function armVertices(pos, indices) {
  const links = MeshoptSimplifier.generatePositionRemap(pos,3)
  function find(i) {
    while (i !== links[i]) {
      links[i] = links[links[i]]
      i = links[i]
    }
    return i
  }
  const seeds = []
  for (let i=0; i<indices.length; i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2]
    if (Math.max(pos[3*a+1],pos[3*b+1],pos[3*c+1]) > .70) continue
    links[find(a)] = find(b)
    links[find(c)] = find(b)
    if (Math.abs(pos[3*a])>.135 && pos[3*a+1]>.61) seeds.push(a)
  }
  const arms = new Set(seeds.map(find))
  return Uint8Array.from(links, i => Number(arms.has(find(i))))
}

function torso(x,y,z,arm) {
  const lateral = x-.0025
  const { upper,forearm,thigh,shin,foot } = limbs[Number(lateral>0)]
  const distance = Math.abs(lateral)
  const shoulder=smooth(y,.70,.825)
  const sleeve = y<.698 ? arm : smooth(distance,.10-.033*shoulder,.105+.055*shoulder)*(1-smooth(y,.818,.90))
  const fore = 1-smooth(y,.632,.718)
  const leg = (1-smooth(y,.45,.557))*smooth(distance,0,.019)
  const calf = 1-smooth(y,.255,.33)
  const shoe = 1-smooth(y,.056,.105)
  const chest = smooth(y,.535,.685)
  const h = (y-.531)*(y<.531 ? 2.39/.531 : 4.28)
  const collar = smooth(h,1.58,1.9)
  const wrist=sleeve*(1-smooth(y,.539,.562))
  const taper=1-.20*smooth(y,.912,.932)
  const across=lateral*5.4*taper
  const depth=(z+.006)*5*taper
  return {
    point: [across+(.773*Math.sign(lateral)-across)*.29*wrist,h-sleeve*.114*fore,depth+(.088-depth)*.32*wrist],
    weights: [
      [upper,sleeve*(1-fore)], [forearm,sleeve*fore],
      [thigh,leg*(1-calf)], [shin,leg*(calf-shoe)], [foot,leg*shoe],
      [hips,(1-leg)*(1-chest)*(1-sleeve)],
      [spine,(1-sleeve)*chest*(1-collar)], [neck,collar],
    ],
  }
}

function portrait(x,y,z) {
  const lower = (1-smooth(y,.34,.404))*(1-smooth(z,.079,.144))
  const h = 1.68+(y-.345)*2.85-lower*.066
  const skull = Math.max(smooth(h,1.73,2.07),smooth(z,.088,.15))
  const base = (1-smooth(h,1.58,1.9))*(1-skull)
  return {
    point:[(x-.004)*(2.85-1.36*lower),h,(z+.023)*(2.85-1.48*lower)+.026*lower],
    weights:[[spine,base],[neck,1-base-skull],[head,skull]],
  }
}

// 这些稀疏形态键只移动原始表面。避开眼镜框，嘴角移动时牙列随唇线一起变形。
function expressions(x,y,z) {
  x -= .003
  const side = Math.sign(x), ax = Math.abs(x)
  const mask = (d,a,b) => 1-smooth(Math.abs(d),a,b)
  const eye = mask(ax-.079,.019,.042)*mask(y-.611,.011,.03)*smooth(z,.155,.174)*mask(z-.18,.011,.025)
  const lids = mask(ax-.079,.048,.063)*mask(y-.611,.027,.041)*smooth(z,.133,.164)*mask(z-.169,.023,.035)
  const brow = mask(ax-.082,.04,.078)*mask(y-.689,.009,.035)*smooth(z,.115,.16)
  const lips = mask(x,.074,.135)*mask(y-.45,.026,.069)*smooth(z,.115,.177)
  const corner = lips*smooth(ax,.018,.086)
  const cheek = mask(ax-.128,.01,.075)*mask(y-.485,.013,.077)*smooth(z,.066,.145)
  const line = .447+.019*(ax/.085)**2
  const close = lips*(line-y)*2.37
  return {
    blink:[0,lids*(.606-y)*2.78,0],
    lookX:[eye*.033,0,eye*(.079-ax)*side*.49],
    lookY:[0,eye*.013,eye*(.61-y)*.22],
    browR:[0,side<0 ? brow*.03 : 0,0],
    browL:[0,side>0 ? brow*.03 : 0,0],
    smile:[0,corner*.024,0],
    close:[0,close,0],
    pucker:[-x*lips*1.28,0,lips*.078],
    puff:[side*cheek*.039,0,cheek*.043],
    round:[-x*lips*.89,(y-.45)*lips*.60,lips*.017],
    skew:[lips*.018,side*corner*.024,0],
  }
}

async function part(name, file, target) {
  const face = name==='Portrait'
  const source = await io.read('../q版人物/建模/'+file+'.glb')
  const mesh = source.getRoot().listMeshes()[0].listPrimitives()[0]
  const pos = mesh.getAttribute('POSITION').getArray()
  const normal = mesh.getAttribute('NORMAL').getArray()
  const uv = mesh.getAttribute('TEXCOORD_0').getArray()
  const all = mesh.getIndices().getArray()
  const arms = face ? null : armVertices(pos,all)
  const keep = i => {
    const y=pos[3*i+1]
    return face ? y>.339 : y<.933 && (!arms[i] || y>.538)
  }
  const cut = new Uint32Array(all.length)
  let n = 0
  for (let j=0;j<all.length;j+=3) {
    if (!keep(all[j]) || !keep(all[j+1]) || !keep(all[j+2])) continue
    cut[n++]=all[j]
    cut[n++]=all[j+1]
    cut[n++]=all[j+2]
  }
  const [indices,error] = MeshoptSimplifier.simplifyWithAttributes(
    cut.subarray(0,n),pos,3,uv,2,[.18,.18],null,target*3,.015,['Prune'])
  const [remap,count] = MeshoptSimplifier.compactMesh(indices)
  console.log(name, n/3,'→',indices.length/3,'triangles,',count,'vertices, error',error)
  const coords=new Float32Array(count*3), normals=new Float32Array(count*3), tex=new Float32Array(count*2)
  const joints=new Uint8Array(count*4), weights=new Float32Array(count*4)
  const morphs = new Map()
  for(let i=0;i<remap.length;i++){
    const j = remap[i]
    if(j===0xffffffff)continue
    const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2]
    const data = face ? portrait(x,y,z) : torso(x,y,z,arms[i])
    coords.set(data.point,3*j)
    normals.set(normal.subarray(i*3,i*3+3),3*j)
    tex.set(uv.subarray(i*2,i*2+2),2*j)
    const influences=data.weights.filter(([,w])=>w>0)
    const sum=influences.reduce((s,[,w])=>s+w,0)
    if(!sum || influences.length>4)throw Error('Invalid skin weights')
    influences.forEach(([b,w],k)=>{
      joints[4*j+k]=b.id
      weights[4*j+k]=w/sum
    })
    if(face){
      for(const [key,delta] of Object.entries(expressions(x,y,z))){
        if(!morphs.has(key))morphs.set(key,new Float32Array(count*3))
        morphs.get(key).set(delta,3*j)
      }
    }
  }
  const image=mesh.getMaterial().getBaseColorTexture()
  const texture=doc.createTexture(name).setImage(image.getImage()).setMimeType(image.getMimeType())
  const material=doc.createMaterial(name).setBaseColorTexture(texture).setRoughnessFactor(face ? .72 : .83).setMetallicFactor(0)
  const primitive=doc.createPrimitive().setMaterial(material)
    .setIndices(attribute('SCALAR', count<65536 ? Uint16Array.from(indices) : indices))
    .setAttribute('POSITION',attribute('VEC3',coords)).setAttribute('NORMAL',attribute('VEC3',normals))
    .setAttribute('TEXCOORD_0',attribute('VEC2',tex))
    .setAttribute('JOINTS_0',attribute('VEC4',joints)).setAttribute('WEIGHTS_0',attribute('VEC4',weights))
  const output=doc.createMesh(name).addPrimitive(primitive)
  if (face) {
    for(const [key,delta] of morphs){
      primitive.addTarget(doc.createPrimitiveTarget(key).setAttribute('POSITION',attribute('VEC3',delta).setSparse(true)))
    }
    output.setWeights(Array(morphs.size).fill(0)).setExtras({targetNames:[...morphs.keys()]})
  }
  scene.addChild(doc.createNode(name).setMesh(output).setSkin(skin))
}

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready])
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER})
await part('Portrait','20261217150542_396e8627',106000)
await part('Outfit','20261217153906_f2516649',78000)
await mkdir('public/models',{recursive:true})
await io.write('public/models/f2516649.glb',doc)
