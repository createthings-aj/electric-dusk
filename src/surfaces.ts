import { Vector3 } from 'three'
import type { Solid } from './level'

export type Face = { box: Solid; x:number; z:number; nx:number; nz:number; distance:number }
export type Rail = { box:Solid; direction:number; base:number; speed:number; radius:number }
export type Ramp = { steps:Solid[]; x:number; z:number; dx:number; dz:number; fold:number; age:number }

// Project onto the closest point of a box. Beyond an end the normal turns
// continuously around the corner, so the rider can follow its offset curve.
export function faceAt(box:Solid,x:number,z:number):Face | undefined {
  const px=Math.max(box.x-box.w/2,Math.min(box.x+box.w/2,x))
  const pz=Math.max(box.z-box.d/2,Math.min(box.z+box.d/2,z))
  const dx=x-px,dz=z-pz,distance=Math.hypot(dx,dz)
  if(distance<.00001)return
  return {box,x:px,z:pz,nx:dx/distance,nz:dz/distance,distance}
}

export function nearbyFace(boxes:Solid[],p:Vector3,range:number) {
  let best:Face|undefined
  for(const box of boxes){
    if(box.top<p.y+.62 || box.base>p.y+.42 ||
       Math.abs(p.x-box.x)>box.w/2+range || Math.abs(p.z-box.z)>box.d/2+range)continue
    const face=faceAt(box,p.x,p.z)
    if(face && face.distance<=range && (!best || face.distance<best.distance))best=face
  }
  return best
}

export function tipWall(w:Solid,from:Vector3):Ramp {
  const acrossX=w.w>w.d
  const dx=acrossX?0:Math.sign(w.x-from.x)||1
  const dz=acrossX?Math.sign(w.z-from.z)||1:0
  const x=w.x,z=w.z,width=2.85,shoulder=4.2-width
  // Leave the shoulder farther from the approach. The low end begins at the caster.
  const side=acrossX ? (from.x<=x?1:-1) : (from.z<=z?1:-1)
  const cx=x-(acrossX?1:0)*side*shoulder/2,cz=z-(acrossX?0:1)*side*shoulder/2
  if(acrossX){w.w=shoulder;w.x=x+side*width/2}
  else {w.d=shoulder;w.z=z+side*width/2}
  const length=3.45, count=24, tread=length/count
  const steps=Array.from({length:count},(_,i)=>{
    const offset=-1.55+(i+.5)*tread
    return {x:cx+dx*offset,z:cz+dz*offset,w:acrossX?width:tread,d:acrossX?tread:width,base:w.base,top:w.base+(i+1)*1.86/count}
  })
  const ramp={steps,x:cx,z:cz,dx,dz,fold:0,age:0}
  foldRamp(ramp,0)
  return ramp
}

// Each block follows the same hinge as the visible stone, from upright to a walkable grade.
export function foldRamp(r:Ramp, progress:number) {
  const t=1-(1-Math.min(1,progress))**2
  const run=.62+(3.45-.62)*t, height=2.45+(1.86-2.45)*t
  const start=-.31+(-1.55+.31)*t
  for(const [i,s] of r.steps.entries()){
    const u=(i+.5)/r.steps.length
    s.x=r.x+r.dx*(start+run*u);s.z=r.z+r.dz*(start+run*u)
    if(r.dx)s.w=run/r.steps.length
    else s.d=run/r.steps.length
    s.top=s.base+height*(i+1)/r.steps.length
  }
  r.fold=t
}
