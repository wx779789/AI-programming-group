import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, MeshBasicMaterial, Ray, Vector3 } from 'three'
import { createServer } from 'vite'

// 三角形的边与另一三角形相交即为穿模。先用包围盒排除不相邻的面。
function triangles(mesh) {
  const {index,attributes:{position}}=mesh.geometry
  const points=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
  const faces=[]
  for(let i=0;i<index.count;i+=3){
    const vertices=[0,1,2].map(j=>points[index.getX(i+j)])
    faces.push({vertices,box:new Box3().setFromPoints(vertices)})
  }
  return faces
}

function crosses(edges,triangle){
  const ray=new Ray(), hit=new Vector3()
  return edges.some((a,i)=>{
    const b=edges[(i+1)%3]
    ray.origin.copy(a)
    ray.direction.subVectors(b,a).normalize()
    return ray.intersectTriangle(...triangle,false,hit) && a.distanceToSquared(hit)<=a.distanceToSquared(b)
  })
}

async function createFace(t){
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {sculptFace}=await server.ssrLoadModule('/src/character/sculpt.ts')
  const {poses,mixPose}=await server.ssrLoadModule('/src/character/poses.ts')
  const head=new Group(), mat=new MeshBasicMaterial()
  const sculpt=sculptFace(head,{face:mat,enamel:mat,mouth:mat,tongue:mat})
  return {poses,mixPose,head,sculpt}
}

test('嘟嘴时双唇前伸，鼓气时两颊一起撑开，回中后恢复',async t=>{
  const {poses,head,sculpt}=await createFace(t)
  const cheeks=head.getObjectByName('cheeks-and-brow')
  const lips=head.getObjectByName('lips-and-mouth')
  function measure(pose){
    sculpt(pose.face)
    const bounds=new Box3(),point=new Vector3()
    for(let i=0;i<cheeks.geometry.attributes.position.count;i++){
      cheeks.getVertexPosition(i,point)
      if(point.y<-.3 && point.y>-.46)bounds.expandByPoint(point)
    }
    lips.geometry.computeBoundingBox()
    return {left:bounds.min.x,right:bounds.max.x,lipZ:lips.geometry.boundingBox.max.z}
  }
  const rest=measure(poses.front),pout=measure(poses.left),air=measure(poses.right)
  assert(pout.lipZ>rest.lipZ+.05)
  assert(air.left<rest.left-.05 && air.right>rest.right+.05)
  assert.deepEqual(measure(poses.front),rest)
})

test('临时人偶换边、收舌、打字和咬牙时保留上下牙，舌面不穿过牙齿',async t=>{
  const {poses,mixPose,head,sculpt}=await createFace(t)
  const tongue=head.getObjectByName('tongue')
  const teeth=['upper-teeth','lower-teeth'].map(name=>head.getObjectByName(name))
  for(const [a,b] of [['front','down'],['left','right'],['right','seated'],['left','seated'],['present','seated'],['front','seated'],['seated','float']]){
    for(let i=0;i<=12;i++){
      const {face}=mixPose(poses[a],poses[b],i/12)
      sculpt(face)
      const enamel=teeth.flatMap(mesh=>{
        assert(mesh.visible)
        return triangles(mesh)
      })
      for(const {box,vertices} of triangles(tongue)){
        if(box.max.z<.49 || box.min.z>.7)continue
        for(const other of enamel){
          if(!box.intersectsBox(other.box))continue
          assert(!crosses(vertices,other.vertices) && !crosses(other.vertices,vertices),a+' → '+b+' 第 '+i+' 帧')
        }
      }
      if(a!=='seated' && b!=='seated')assert.equal(face.tongue,0)
    }
  }
  const tip=face=>{
    sculpt(face)
    const pos=tongue.geometry.attributes.position
    return new Vector3().fromBufferAttribute(pos,pos.count-1)
  }
  const legacyTyping={...poses.seated.face,jaw:.34,tongue:1,tongueSide:1,tongueUp:1}
  const left=tip(poses.left.face), right=tip(poses.right.face), typing=tip(legacyTyping)
  assert(left.z<.60 && right.z<.60)
  assert(typing.x>.19 && typing.y>right.y+.07)
  assert.equal(legacyTyping.tongueUp,1)
  // 舌尖向上翘，但不再向后折返。只容许表面厚度超出舌尖的位置。
  tongue.geometry.computeBoundingBox()
  assert(tongue.geometry.boundingBox.max.z-typing.z<.035)
})
