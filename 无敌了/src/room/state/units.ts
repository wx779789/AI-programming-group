import * as THREE from 'three';
export const metres = (mm: number) => mm / 1000;
export const millimetres = (m: number) => m * 1000;
export const radians = (degrees: number) => degrees * Math.PI / 180;
export function planPoint(p: number[], y = 0) {
  return new THREE.Vector3(metres(p[0]), metres(y), metres(p[1]));
}
