import * as THREE from 'three';
import type { AvatarAdapter, AvatarPose } from './adapter';
import { metres as m } from '../state/units';

export class Placeholder implements AvatarAdapter {
  readonly root=new THREE.Group();
  private arms: THREE.Group[]=[];
  private legs: THREE.Group[]=[];
  private phase=0;
  constructor() {
    const mat=(color: string)=>new THREE.MeshStandardMaterial({color,roughness:.8});
    const skin=mat('#c79270'), coat=mat('#4b4936'), pants=mat('#2b2722'), hair=mat('#261a10'), shoe=mat('#e8dcc5');
    const add=(parent: THREE.Group,geo: THREE.BufferGeometry,material: THREE.Material,x: number,y: number,z: number) => {
      const mesh=new THREE.Mesh(geo,material); mesh.position.set(m(x),m(y),m(z));
      mesh.castShadow=true; parent.add(mesh); return mesh;
    };
    add(this.root,new THREE.CapsuleGeometry(m(170),m(340),6,16),coat,0,1110,0);
    add(this.root,new THREE.SphereGeometry(m(125),20,16),skin,0,1540,0);
    const cap=add(this.root,new THREE.SphereGeometry(m(130),20,12,0,Math.PI*2,0,Math.PI*.58),hair,0,1560,-8);
    cap.scale.z=1.03;
    add(this.root,new THREE.CylinderGeometry(m(150),m(150),m(150),16),pants,0,840,0);
    for(const side of [-1,1]) {
      const leg=new THREE.Group(); leg.position.set(m(side*85),m(830),0); this.root.add(leg); this.legs.push(leg);
      add(leg,new THREE.CapsuleGeometry(m(65),m(610),5,12),pants,0,-360,0);
      add(leg,new THREE.BoxGeometry(m(125),m(90),m(265)),shoe,0,-785,45);
      const arm=new THREE.Group(); arm.position.set(m(side*190),m(1300),0); this.root.add(arm); this.arms.push(arm);
      add(arm,new THREE.CapsuleGeometry(m(58),m(350),5,12),coat,side*20,-220,0);
      add(arm,new THREE.SphereGeometry(m(58),12,10),skin,side*20,-440,0);
    }
  }
  update(dt: number,walking: boolean,pose:AvatarPose='stand') {
    if(pose==='sit') {
      this.legs[0].rotation.x=-1.32; this.legs[1].rotation.x=-1.32;
      this.arms[0].rotation.x=-.55; this.arms[1].rotation.x=-.55;
      return;
    }
    if(pose==='sleep') {
      this.legs[0].rotation.x=0; this.legs[1].rotation.x=0;
      this.arms[0].rotation.x=0; this.arms[1].rotation.x=0;
      return;
    }
    if(walking) this.phase+=dt*8;
    const swing=walking?Math.sin(this.phase)*.55:0;
    this.legs[0].rotation.x=swing; this.legs[1].rotation.x=-swing;
    this.arms[0].rotation.x=-swing; this.arms[1].rotation.x=swing;
  }
}
