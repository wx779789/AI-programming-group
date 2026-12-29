import * as THREE from 'three';
import type { RoomData, MaterialDef } from '../state/model';
import { metres } from '../state/units';

export class Materials {
  private cache=new Map<string,THREE.MeshStandardMaterial>();
  private textures=new Map<string,{color:THREE.Texture;normal:THREE.Texture;rough:THREE.Texture}>();
  private defs: Record<string,MaterialDef>;
  private loader:THREE.TextureLoader;
  constructor(data: RoomData, manager?:THREE.LoadingManager) { this.defs=data.materials; this.loader=new THREE.TextureLoader(manager); }
  update(data:RoomData) {
    // Definitions may change when a saved plan is imported.
    this.defs=data.materials; this.cache.clear();
  }
  contact() {
    const key='contact';
    let mat=this.cache.get(key);
    if(!mat){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
      const ctx=canvas.getContext('2d')!,g=ctx.createRadialGradient(48,48,0,48,48,47);
      g.addColorStop(0,'#ffffff99');g.addColorStop(.52,'#ffffff48');g.addColorStop(1,'#ffffff00');
      ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
      mat=new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(canvas),color:0x301f17,transparent:true,depthWrite:false,roughness:1});
      this.cache.set(key,mat);
    }
    return mat;
  }
  get(color: string,roughness=.75,metalness=0) {
    const key=color+'|'+roughness+'|'+metalness;
    let mat=this.cache.get(key);
    if(!mat) { mat=new THREE.MeshStandardMaterial({color,roughness,metalness}); this.cache.set(key,mat); }
    return mat;
  }
  /** Tinted oak-veneer wood for furniture frames, cabinets and tabletops. */
  wood(color: string) {
    const key='wood|'+color;
    let mat=this.cache.get(key);
    if(!mat) {
      const maps=this.maps('oak_veneer_01');
      for(const t of [maps.color,maps.normal,maps.rough]) t.repeat.set(.34,.34);
      mat=new THREE.MeshStandardMaterial({
        color:new THREE.Color(color).multiplyScalar(1.15), map:maps.color,
        normalMap:maps.normal, normalScale:new THREE.Vector2(.3,.3),
        roughnessMap:maps.rough, roughness:1, metalness:0,
      });
      this.cache.set(key,mat);
    }
    return mat;
  }
  /** Metal hardware and faucets; slightly reflective without requiring an environment map. */
  metal(color: string) {
    const key='metal|'+color;
    let mat=this.cache.get(key);
    if(!mat) { mat=new THREE.MeshStandardMaterial({color,roughness:.34,metalness:.55}); this.cache.set(key,mat); }
    return mat;
  }
  private maps(id: string) {
    let maps=this.textures.get(id);
    if(maps) return maps;
    const base=import.meta.env.BASE_URL+'textures/'+id+'/';
    const color=this.loader.load(base+'color.jpg',tex=>{
      // Keep the photographic grain while softening its contrast for the room palette.
      if(id==='wood_floor' || id==='white_plaster_02' || id==='rough_linen' || id==='terlenka' || id==='dirty_carpet' || id==='tiled_floor_001' || id==='oak_veneer_01') {
        const image=tex.image as HTMLImageElement;
        const canvas=document.createElement('canvas'); canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d')!;
        ctx.filter=id==='wood_floor'?'saturate(.70) brightness(1.25)':
          id==='oak_veneer_01'?'grayscale(1) brightness(1.9) contrast(.75)':
          id==='tiled_floor_001'?'saturate(.25) brightness(1.32)':id==='white_plaster_02'?'grayscale(1) contrast(.10) brightness(1.85)':'grayscale(1)';
        ctx.drawImage(image,0,0);
        if(id==='rough_linen'||id==='terlenka'||id==='dirty_carpet'||id==='white_plaster_02'||id==='tiled_floor_001'||id==='wood_floor'||id==='oak_veneer_01') {
          ctx.filter='none';ctx.fillStyle=id==='wood_floor'?'rgba(255,224,181,.20)':id==='oak_veneer_01'?'rgba(255,255,255,.12)':id==='tiled_floor_001'?'rgba(245,232,206,.68)':id==='dirty_carpet'?'rgba(244,228,203,.70)':'rgba(255,255,255,.55)';ctx.fillRect(0,0,canvas.width,canvas.height);
        }
        (tex as THREE.Texture).image=canvas;tex.needsUpdate=true;
      }
    });
    color.colorSpace=THREE.SRGBColorSpace;
    const normal=this.loader.load(base+'normal.jpg'),rough=this.loader.load(base+'rough.jpg');
    for(const t of [color,normal,rough]) {t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;}
    maps={color,normal,rough};this.textures.set(id,maps);return maps;
  }
  surface(id: string,tint?: string) {
    const def=this.defs[id] ?? this.defs.plaster;
    const key='surface|'+id+'|'+(tint??'');
    let mat=this.cache.get(key);
    if(mat) return mat;
    if(!def.texture) return this.get(tint??def.color);
    const maps=this.maps(def.texture);
    const strength=def.surface==='wall'?.12:def.surface==='fabric'?.32:.29;
    mat=new THREE.MeshStandardMaterial({
      color:tint??def.color,map:maps.color,normalMap:maps.normal,normalScale:new THREE.Vector2(strength,strength),
      roughnessMap:maps.rough,roughness:1.14,side:THREE.DoubleSide
    });
    this.cache.set(key,mat);return mat;
  }
  fabric(color: string,carpet=false) { return this.surface(carpet?'rug':'linen',color); }
  /** Smooth semi-gloss upholstery leather with a soft sheen. */
  leather(color: string) {
    const key='leather|'+color;
    let mat=this.cache.get(key);
    if(!mat){
      mat=new THREE.MeshPhysicalMaterial({color,roughness:.38,metalness:.03,clearcoat:.28,clearcoatRoughness:.52});
      this.cache.set(key,mat);
    }
    return mat;
  }
  /** Matte glazed ceramic / matte acrylic for freestanding bathtubs. */
  ceramic(color: string) {
    const key='ceramic|'+color;
    let mat=this.cache.get(key);
    if(!mat){
      mat=new THREE.MeshPhysicalMaterial({color,roughness:.42,metalness:.02,clearcoat:.18,clearcoatRoughness:.55,side:THREE.DoubleSide});
      this.cache.set(key,mat);
    }
    return mat;
  }
  scale(id: string) {
    const size=this.defs[id]?.tileSize??[1000,1000];return [metres(size[0]),metres(size[1])];
  }
  dispose() {
    this.cache.get('contact')?.map?.dispose();this.cache.forEach(m=>m.dispose());
    this.textures.forEach(t=>Object.values(t).forEach(v=>v.dispose()));
  }
}
