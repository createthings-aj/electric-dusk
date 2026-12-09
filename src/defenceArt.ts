import * as T from 'three'
import { iceLane } from './iceArt'
import type { Match } from './sim'
import { styles, rules } from './tuning'

// Fixed instance budgets cover an ice lane, a kick pillar and simultaneous guard contacts.
export function defenceArt(scene: T.Scene) {
  const drawIce = iceLane(scene)
  const geometry = new T.BoxGeometry()
  const material = new T.MeshStandardMaterial({roughness:.56, flatShading:true})
  const blocks = new T.InstancedMesh(geometry,material,384)
  blocks.frustumCulled=false
  scene.add(blocks)
  const pose=new T.Object3D(), tint=new T.Color()
  let count=0
  function block(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,roll:number,color:string) {
    pose.position.set(x,y,z)
    pose.rotation.set(0,yaw,roll,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    blocks.setMatrixAt(count,pose.matrix)
    blocks.setColorAt(count++,tint.set(color))
  }
  return (match?:Match) => {
    count=0
    drawIce(match?.ice || [])
    for (const w of match?.walls || []) {
      if(w.ramp){
        // Rubble under the tilted slab fills the solid wedge left by its hinge.
        const r=w.ramp
        for(let i=1;i<r.steps.length;i+=3){
          const step=r.steps[i],h=(step.top-step.base)*.86
          for(const side of [-1,1]){
            const shift=side*(.62+.08*Math.sin(i*2.1+side)), thick=h*(.90+.07*Math.cos(i+side))
            block(step.x-r.dz*shift,step.base+thick/2,step.z+r.dx*shift,
              r.dx?step.w*3.1:1.36,thick,r.dz?step.d*3.1:1.36,
              .045*Math.sin(i+side),.028*side,i%2?'#885f48':'#70503e')
          }
        }
      }
      const t=rules.wallLife-w.life
      if(t<0 || t>.42)continue
      const acrossX=w.w>w.d
      for(let j=0;j<13;j++){
        const along=1.98*Math.sin(j*4.71+.2), away=(j%2?1:-1)*(.23+t*(.65+(j%3)*.22))
        const h=t*(2.6+j%4*.45)-8*t*t
        if(h<0)continue
        const size=(.045+j%3*.025)*Math.min(1,(.42-t)*12)
        block(w.x+(acrossX?along:away),w.base+.04+h,w.z+(acrossX?away:along),
          size*1.4,size,size*.85,j+t*5,j-t*6,j%2?'#976f52':'#785a48')
      }
    }
    for (const a of match?.fighters || []) {
      if(a.hp<=0)continue
      if(a.rail && a.id===0){
        const n=a.surfaceNormal, p=a.p, tangent=a.rail.direction
        for(let j=0;j<7;j++){
          const trail=(j+.5)*.21, lift=.16+Math.sin(j*.8+match!.time*11)*.08
          block(p.x-n.x*.25-n.z*tangent*trail,p.y+lift,p.z-n.z*.25+n.x*tangent*trail,
            .042,.045,.26,Math.atan2(n.z,-n.x),0,j%2?'#f1fff9':'#99dacc')
        }
      }
      if(a.kickFX>0){
        const t=1-a.kickFX/.36,p=a.kickPoint
        for(let j=0;j<15;j++){
          const angle=j*2.4,size=(1-t)*(.07+j%4*.032),radius=t*(.58+j%3*.16)
          block(p.x+Math.cos(angle)*radius,p.y+Math.sin(j*3)*radius+t*.38,p.z+Math.sin(angle)*radius,
            size,size*1.6,size,j,t*3,j%3?'#ff893e':'#ffe38e')
        }
      }
      if(a.vaultFX>0) {
        const t=.65-a.vaultFX,p=a.vaultStart
        for(let j=0;j<5;j++) {
          const ang=j*2.4, r=j*.085, h=Math.max(.03,(1.32-j*.17)*Math.min(1,t*12,a.vaultFX*5))
          block(p.x+Math.cos(ang)*r,p.y+h/2,p.z+Math.sin(ang)*r,.52,h,.5,ang,0,j%2?'#81594b':'#ae8261')
        }
      }
      if(a.counterFX>0) {
        const t=1-a.counterFX/.42, p=a.counterPoint
        for(let j=0;j<12;j++){
          const angle=j*2.4+a.yaw, r=(.18+t*.72)*(j%3*.22+.55)
          const rise=a.id===1?t*.85:t*(.4+(j%3)*.1)-t*t*.38
          const size=(1-t)*(.045+(j%4)*.022)
          block(p.x+Math.sin(angle)*r,p.y+rise+Math.sin(j*3.2)*.22,p.z+Math.cos(angle)*r,size*(a.id===0?2.5:1),size*(a.id===1?1.8:1),size,angle,t*2,
            a.id===1?'#d9faf7':a.id===2?'#c6a583':a.id===3?(j%2?'#ffc55b':'#ff6542'):'#d7ffe7')
        }
      }
      if(a.cast?.surge && a.cast.age < styles[a.id].release+.45){
        const t=a.cast.age,p=a.p
        for(let j=0;j<7;j++){
          const angle=t*6+j*.9
          block(p.x+.62*Math.sin(angle),p.y+.16+(t*1.6+j*.23)%1.68,p.z+.62*Math.cos(angle),.075,.16,.075,angle,angle,styles[a.id].color)
        }
      }
    }
    blocks.count=count
    blocks.instanceMatrix.needsUpdate=true
    if(blocks.instanceColor)blocks.instanceColor.needsUpdate=true
  }
}
