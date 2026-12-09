import { Bone, Euler, Quaternion, MathUtils } from 'three'
import type { Fighter } from './sim'

const saturate = (x:number) => MathUtils.clamp(x,0,1)
const rotation = new Quaternion(), euler = new Euler()
function pose(bone:Bone, x:number, z:number, amount:number) {
  rotation.setFromEuler(euler.set(x,0,z,'ZXY'))
  bone.quaternion.slerp(rotation,amount)
}

export function locomotion(a:Fighter, yaw:number, bones:Bone[], hips:Bone, recover:number, firstPerson:boolean) {
  const [tr,tl,sr,sl,ur,ul,fr,fl,ch,footR,footL]=bones
  const speed=Math.hypot(a.vel.x,a.vel.z)
  const forward=(a.vel.x*Math.sin(yaw)+a.vel.z*Math.cos(yaw))/Math.max(.01,speed)
  const across=(a.vel.x*Math.cos(yaw)-a.vel.z*Math.sin(yaw))/Math.max(.01,speed)
  const weight=[.80,.96,1.20,.88][a.id]
  const settling=saturate(a.landingAge/.20)
  const absorb=Math.sin(Math.PI*settling)*(1-settling)*a.landingLoad
  const special=a.sliding>0 || a.ride>0 || a.glide>0 || a.dash>.05
  const release=saturate(a.airborneAge/.115)
  const gait=!special ? saturate(speed/2.8)*recover*(a.ground?1:1-release) : 0
  const freeArms=a.guard<=0 && a.formTime<=0 && a.gesture<=0
  const armWeight=freeArms?(firstPerson?.30:1):0
  if(gait>0 || (!special && absorb>.001)) {
    const blend=Math.max(gait,absorb*recover)
    const drive=saturate(speed/11), phase=a.stride/(Math.PI*2)
    const reach=.29+drive*.09
    const stance=Math.min(.5,reach*2/a.strideLength)
    const contactDip=.025*Math.cos(a.stride*2)
    hips.position.y=MathUtils.lerp(hips.position.y,.748+contactDip-.052*(weight-1)-absorb*.135*weight,blend)
    function leg(offset:number,thigh:Bone,shin:Bone,foot:Bone) {
      const u=(phase+offset)%1, onFloor=u<stance
      const t=onFloor ? u/stance : (u-stance)/(1-stance)
      const travel=onFloor ? 1-2*t : -Math.cos(t*Math.PI)
      const lift=onFloor ? 0 : Math.sin(Math.PI*t)**1.35*(.14+.14*drive)
      const dx=across*reach*travel, dz=forward*reach*travel
      const down=hips.position.y-.135-lift
      const vertical=Math.hypot(dx,down), distance=Math.hypot(vertical,dz)
      const l1=shin.position.length(),l2=foot.position.length()
      const d=MathUtils.clamp(distance,Math.abs(l1-l2)+.001,l1+l2-.001)
      const hipAngle=-Math.atan2(dz,vertical)-Math.acos(MathUtils.clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1))
      const knee=Math.PI-Math.acos(MathUtils.clamp((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1))
      const lateral=Math.atan2(dx,down)
      pose(thigh,hipAngle,lateral,blend)
      pose(shin,knee,0,blend)
      const toe=onFloor ? .18*Math.max(0,(t-.68)/.32) : .18*Math.cos(Math.PI*t)
      pose(foot,-hipAngle-knee+toe,-lateral,blend)
    }
    leg(0,tr,sr,footR);leg(.5,tl,sl,footL)
    const swing=Math.cos(a.stride)*(.30+.62*drive)*forward
    const arms=gait*armWeight
    rotation.setFromEuler(euler.set(.12+swing,-.14,1.19,'XYZ'));ur.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(.12-swing,.14,-1.19,'XYZ'));ul.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(0,1.12,.04,'XYZ'));fr.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(0,-1.12,-.04,'XYZ'));fl.quaternion.slerp(rotation,arms)
    ch.rotateX((.13*drive*forward+.21*absorb)*blend)
    ch.rotateZ(-across*.10*gait)
    ch.rotateY(.10*Math.cos(a.stride)*gait)
  }
  if(!a.ground && !special && recover>0) {
    const rise=saturate(a.vel.y/6)
    const depth=Math.max(0,a.p.y-a.groundY)
    const reach=a.vel.y<0 ? 1-saturate(depth/.82) : 0
    const moving=saturate(speed/5)
    const leadRight=Math.cos(a.stride)>=0
    const blend=recover*release
    const leadHip=-.30-(1-reach)*(.52+.31*rise)*moving
    const trailHip=-.18+(1-reach)*(.56+.16*rise)*moving
    const leadKnee=.39+(1-reach)*.51
    const trailKnee=.42+(1-reach)*(.63+.39*rise)*moving
    pose(tr,leadRight?leadHip:trailHip,across*.10,blend)
    pose(tl,leadRight?trailHip:leadHip,-across*.10,blend)
    pose(sr,leadRight?leadKnee:trailKnee,0,blend)
    pose(sl,leadRight?trailKnee:leadKnee,0,blend)
    pose(footR,leadRight?-.08:-.36,0,blend);pose(footL,leadRight?-.36:-.08,0,blend)
    ch.rotateX((.16*rise+.17*reach)*blend)
    const pump=(leadRight?1:-1)*(.33+.27*rise)*moving
    const arms=armWeight*blend
    rotation.setFromEuler(euler.set(.07+pump,-.25,.94,'XYZ'));ur.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(.07-pump,.25,-.94,'XYZ'));ul.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(0,1.08,0,'XYZ'));fr.quaternion.slerp(rotation,arms)
    rotation.setFromEuler(euler.set(0,-1.08,0,'XYZ'));fl.quaternion.slerp(rotation,arms)
  }
}
