import { maskedHead, maskPalette } from './celHeads'
import * as T from 'three'
import { celSculpt } from './celSculpt'

type Kit = 0 | 2 | 3
type Point = [number, number, number]
const night='#282436', graphite='#40394b', seam='#62576b', chalk='#f8eee5'
const steel='#b6b0bd', amber='#f3aa22', rust='#bc691c', red='#db3941'

/** Flat cloth and tapered hair clumps. Sections follow a centerline with a changing oval profile. */
function sweep(points:Point[], widths:number[], thickness:number[], transverse:Point) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const pos:number[]=[],index:number[]=[],steps=4*(points.length-1),ring=10
  const fixed=new T.Vector3(...transverse)
  for(let j=0;j<=steps;j++){
    const u=j/steps, center=path.getPoint(u), tangent=path.getTangent(u)
    const side=fixed.clone().addScaledVector(tangent,-fixed.dot(tangent)).normalize()
    const normal=tangent.clone().cross(side)
    const k=Math.min(points.length-2,Math.floor(j/4)),mix=j/4-k
    const width=T.MathUtils.lerp(widths[k],widths[k+1],mix),depth=T.MathUtils.lerp(thickness[k],thickness[k+1],mix)
    for(let i=0;i<ring;i++){
      const a=i/ring*Math.PI*2
      pos.push(...center.clone().addScaledVector(side,width*Math.cos(a)).addScaledVector(normal,depth*Math.sin(a)).toArray())
      if(j){const b=j*ring+i,c=j*ring+(i+1)%ring;index.push(b-ring,c-ring,b,c-ring,c,b)}
    }
  }
  for(let i=1;i<ring-1;i++){index.push(0,i+1,i,steps*ring,steps*ring+i,steps*ring+i+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
  return g
}
export function rosterIllustration(suit:T.SkinnedMesh, id:Kit) {
  const earth=id===2,air=id===0,fire=id===3
  const hip=air?26:earth?25:25.5
  const h=air?42.6:earth?41.6:40.1
  const elbow=air?13.8:earth?16.75:12.9, wrist=air?21.05:earth?24.1:20
  const leg=air?4.13:earth?6.73:4.38
  const skin=air?'#985d40':earth?'#a76b45':'#da936c'
  const accent=air?chalk:earth?amber:red
  const sculpt=celSculpt(suit,true,hip),{bind,add,pipe,ell,loft,box,finish}=sculpt
  const ribbon=(pts:Point[],w:number[],d:number[],axis:Point,col:string)=>add(sweep(pts,w,d,axis),col)
  bind('Hips')
  const waist=earth?8.4:5.36
  loft([[hip-3.5,0,0,waist*.8,2.95],[hip-1,0,0,waist,earth?4.2:3.35],[hip+1.75,0,0,waist*.94,earth?4.1:3.2]],graphite)
  loft([[hip+.36,0,0,waist+.04,earth?4.23:3.42],[hip+1.83,0,0,waist*.95,earth?4.20:3.3]],night)
  box([0,hip+1.15,earth?4.14:3.30],[earth?2.1:1.3,1.08,.35],earth?amber:steel)
  bind('Spine')
  loft([[hip+.78,0,0,waist*.79,earth?3.9:2.95],[hip+4,0,0,waist*.68,earth?4.1:2.72],[h-4.2,0,0,earth?7.1:4.65,earth?4.84:3.32]],earth?night:skin)
  bind('Chest')
  if(earth){
    // Open, padded utility vest over a dark core, two flapped cargo pockets.
    loft([[28.1,0,0,7.05,4.65],[32.0,0,0,8.05,4.94],[38.3,0,0,9.0,5.23],[41.6,0,0,8.1,4.66],[43,0,0,5.2,3.52]],night)
    for(const s of [-1,1]){
      loft([[27.5,s*4.3,.75,3.58,4.25],[30.1,s*4.5,.85,3.95,4.54],[37.4,s*4.71,.55,4.17,4.56],[41.15,s*4.34,.01,3.85,4.31],[42.75,s*3.62,-.36,2.75,3.54]],amber)
      pipe([[s*1.25,27.65,4.39],[s*1.0,33.16,4.36],[s*1.24,38.9,4.09],[s*2.7,42.4,2.1]],.22,rust)
      box([s*4.4,31.1,5.05],[4.35,4.15,.85],rust,[0,s*.11,0])
      box([s*4.43,31.28,5.48],[4.06,3.70,.38],amber,[0,s*.11,0])
      box([s*4.41,32.60,5.78],[4.18,.99,.30], '#f5c561',[0,s*.11,0])
      box([s*4.32,32.16,5.99],[.51,.56,.13],night)
      ribbon([[s*4.3,42.4,-2.70],[s*4.2,43.15,-.45],[s*4.54,42.15,2.72],[s*5.01,38.91,4.89]],[1.23,1.22,1.05,1.0],[.19,.22,.22,.16],[1,0,0],'#554750')
      box([s*5.01,39.28,5.03],[1.64,.50,.23],steel)
      pipe([[s*2.05,36.10,4.62],[s*4.25,36.05,5.32],[s*6.7,36.29,4.76]],.32,'#ffe3a1')
    }
  }else if(air){
    // Cropped flight shell, asymmetric zipper, dark side gussets and high storm collar.
    loft([[34.32,0,0,4.46,3.10],[35.09,0,0,5.03,3.40],[38.15,0,.05,5.53,3.77],[41.67,0,-.12,5.48,3.62],[43.17,0,-.14,4.18,2.98]],chalk)
    loft([[33.99,0,0,4.41,3.12],[34.79,0,0,4.73,3.31]],'#787381')
    pipe([[-.75,34.61,3.23],[-1.03,37.12,3.60],[.40,39.92,3.76],[2.31,42.72,2.73]],.135,night)
    for(const s of [-1,1]){
      pipe([[s*4.28,35.7,1.76],[s*3.89,36.3,2.47],[s*2.75,36.71,3.28]],.15,'#97909a')
      pipe([[s*3.60,42.62,-1.78],[s*4.17,42.80,.40],[s*3.58,41.93,2.57]],.23,'#b4adb4')
    }
    loft([[42.27,0,-.25,3.16,2.68],[43.86,0,-.22,3.25,2.88],[45.25,0,-.37,2.91,2.47]],chalk)
  }else{
    // A cropped racing jacket, offset closure and an angled ivory chevron.
    loft([[33.65,0,0,4.29,3.05],[34.37,0,-.06,4.76,3.25],[37.28,0,.05,5.24,3.52],[39.9,0,0,5.14,3.24],[41.28,0,-.25,3.72,2.71]],red)
    loft([[33.40,0,0,4.29,3.08],[34.05,0,0,4.64,3.24]],night)
    ribbon([[-4.15,37.6,2.15],[-2.76,37.04,3.09],[0,36.35,3.60],[2.7,37.57,3.14],[4.12,38.22,2.18]],[.39,.51,.62,.50,.26],[.08,.10,.10,.09,.07],[0,1,0],chalk)
    pipe([[1.76,33.85,2.99],[1.92,36.50,3.46],[1.67,38.85,3.27],[1.24,41.17,2.49]],.17,night)
    loft([[40.6,0,-.13,2.86,2.43],[41.8,0,-.29,3.05,2.59],[42.82,0,-.48,2.74,2.37]],'#9e2837')
  }
  if(air){
    // Wind flap and short zipper pull sit above the diagonal storm closure.
    ribbon([[-3.72,40.99,2.72],[-1.95,40.65,3.49],[.08,40.45,3.73],[2.72,41.04,3.01]],
      [.22,.30,.28,.18],[.09,.10,.10,.07],[0,1,0],'#ccc5cc')
    box([.82,39.97,3.83],[.35,.77,.20],'#777080',[0,0,-.20])
    bind('Hips')
    ribbon([[-4.65,27.32,1.35],[-5.53,24.33,2.17],[-5.95,21.10,2.38],[-6.56,17.6,2.2]],
      [.56,.68,.52,.40],[.12,.14,.12,.08],[1,0,0],'#575261')
  }else if(earth){
    for(const s of [-1,1]){
      ribbon([[s*2.63,43.14,-1.54],[s*2.95,43.04,1.33],[s*2.10,41.34,3.11],[s*1.40,39.18,4.13]],
        [.82,.94,.76,.19],[.22,.24,.20,.10],[1,0,0],'#d48b23')
    }
    box([-4.78,37.24,5.11],[2.22,1.26,.33],night,[0,-.14,-.06])
    box([-4.77,37.39,5.32],[1.52,.23,.10],'#f5ce79',[0,-.14,-.06])
  }else{
    for(let j=0;j<3;j++)box([-2.48+j*.43,38.79+j*.14,3.15+j*.12],[.30,.80,.16],chalk,[0,-.25,-.52])
    bind('Hips')
    ribbon([[-3.64,27.11,2.02],[-4.78,25.35,2.76],[-5.30,22.51,2.68],[-6.56,20.88,2.05]],
      [.41,.65,.50,.27],[.13,.14,.11,.07],[1,0,0],'#b32b37')
  }
  maskedHead(sculpt,id)
  if(air){
      bind('Scarf')
      const tail:Point[]=[[0,45.0,-1.65],[-2.5,45.0,-2.86],[-5.7,45.79,-3.42],[-8.9,47.25,-4.53],[-12.5,47.09,-6.38],[-15.1,45.9,-6.83]]
      ribbon(tail,[.86,1.12,1.03,.94,.84,.53],[.21,.24,.20,.17,.13,.08],[0,1,0],chalk)
      ribbon([[-2.07,44.6,-2.62],[-5.8,44.39,-2.94],[-9.0,44.71,-3.25],[-11.4,45.38,-3.92]],[.70,.89,.72,.38],[.18,.16,.12,.07],[0,1,0],'#cabdc6')
  }else if(fire){
      bind('Sash')
      ribbon([[-4.0,27.5,.0],[-6.67,26.79,0],[-9.5,24.17,-1.02],[-13.23,23.9,-2.35]], [.70,.92,.72,.4],[.20,.19,.16,.08],[0,1,0],red)
  }
  for(const s of [-1,1]){
    const side=s>0?'L':'R', x=s*leg
    bind('Thigh_'+side)
    const w=earth?5.40:air?3.86:3.53
    const pant=earth?'#443d48':air?'#373548':'#322f41'
    loft([[4.42,x,0,1.66,1.7,-.6],[5.90,x,-.12,2.03,2.12,-.5],[7.60,x+s*.22,-.12,w*.83,w*.82,-.7],[9.30,x+s*.23,.09,w*.98,w*.90,-1.15],[12.76,x+s*.28,.17,w*1.04,w*.96,-.65],[15.73,x+s*.33,.16,w*1.06,w,0],[19.50,x+s*.22,0,w*1.05,w,.62],[22.87,x-s*.14,-.06,w*.95,w*.91,.92],[hip+.32,x-s*.57,0,w*.76,w*.78,1.1]],pant,{fold:earth?.078:.09,n:40})
    if(earth){
      ell([x,14.1,3.94],[2.88,2.92,.74],'#625866')
      ell([x,14.45,4.45],[2.21,1.96,.36],'#80727a')
      for(const y of [13.86,14.43])pipe([[x-1.52,y,4.7],[x,y-.09,4.86],[x+1.52,y,4.70]],.13,night)
      box([x+s*4.36,20.8,1.45],[1.13,4.30,2.95],night,[0,0,-s*.08])
    }else{
      const stripe=s*(air?.53:.65)
      ribbon([[x+stripe,24.28,w*.82],[x+stripe*1.9,21.02,w*.95],[x+stripe,17.39,w*1.04],[x-stripe*.1,14.55,w*1.02],[x-stripe*1.0,11.31,w*.94]],
        [.25,.49,.41,.31,.07],[.10,.13,.11,.09,.06],[1,0,0],air?'#c1bbc7':'#cfcccc')
      if(fire)pipe([[x+s*3.22,21.17,1.36],[x+s*3.70,17.15,1.45],[x+s*3.61,14.76,1.29]],.23,red)
      else box([x+s*3.31,20.46,1.15],[.75,4.03,2.19],graphite,[0,0,-s*.12])
    }
    bind('Foot_'+side)
    const bw=earth?3.10:2.03, bl=earth?4.75:3.94
    loft([[.16,x,1.25,bw+.15,bl+.25],[.67,x,1.36,bw+.29,bl+.33],[1.19,x,1.40,bw+.20,bl+.26]],night)
    loft([[.75,x,1.41,bw+.26,bl+.32],[1.48,x,1.46,bw+.17,bl+.23]],earth?'#b68e58':chalk)
    loft([[1.43,x,1.34,bw+.13,bl+.19],[2.23,x,1.36,bw+.02,bl],[2.98,x,.74,bw-.08,bl-.35],[4.55,x,-.26,bw-.30,bl*.60],[earth?6.14:5.05,x,-.48,bw-.38,bl*.54]],earth?'#9a683c':accent)
    ell([x,2.24,1.48+bl*.51],[bw*.88,.79,bl*.44],earth?'#e4a531':air?'#eee9df':'#f2dacf')
    ell([x,3.65,.93],[bw*.63,1.60,1.83],earth?graphite:air?'#827e8c':'#92303f',[-.28,0,0])
    for(let j=0;j<3;j++)pipe([[x-bw*.56,4.58-j*.41,1.13+j*.69],[x,4.66-j*.41,1.27+j*.69],[x+bw*.56,4.54-j*.41,1.48+j*.69]],earth?.21:.16,earth?'#cab295':chalk)
    bind('UpperArm_'+side)
    const arm=(rows:number[][],color:string)=>loft(rows.map(([d,y,z,a,b])=>[d,h+y,z,a,b]),color,{arm:s,fold:.035})
    if(earth){
      arm([[6.52,0,0,3.44,3.40],[8.90,-.15,0,4.04,3.93],[11.15,-.18,0,3.62,3.51],[13.57,-.14,0,3.22,3.07],[16.94,0,0,2.65,2.60]],skin)
      arm([[6.78,.04,0,3.60,3.58],[8.22,.03,0,4.08,3.98],[9.11,.08,0,4.00,3.89]],'#d28b1c')
    }else if(air){
      arm([[4.30,.03,0,2.72,2.65],[6.43,-.10,0,2.87,2.83],[9.30,-.31,0,2.58,2.54],[11.12,-.52,0,2.79,2.67],[elbow+.30,-.23,0,2.42,2.37]],chalk)
      arm([[8.24,-.21,0,2.80,2.74],[9.06,-.27,0,2.71,2.65]],graphite)
    }else{
      arm([[4.05,0,0,2.72,2.64],[5.96,-.20,0,2.93,2.74],[8.74,-.29,0,2.65,2.54],[11.23,-.24,0,2.67,2.53],[elbow+.29,0,0,2.45,2.29]],red)
      for(const d of [6.7,9.34])arm([[d,-.25,0,2.93,2.72],[d+.92,-.25,0,2.81,2.68]],chalk)
    }
    bind('Forearm_'+side)
    if(earth){
      arm([[elbow-.78,0,0,2.88,2.81],[elbow+.62,0,0,3.34,3.15],[wrist-1.89,-.08,0,3.09,2.92],[wrist-.07,0,0,2.37,2.31]],graphite)
      for(const d of [elbow+1.07,wrist-3.12])arm([[d,-.02,0,3.32,3.18],[d+1.02,-.02,0,3.28,3.11]],steel)
    }else if(air){
      arm([[elbow-.47,0,0,2.35,2.38],[elbow+.81,-.20,0,2.52,2.41],[wrist-2.61,-.11,0,2.03,2.08],[wrist-.48,0,0,1.44,1.48]],chalk)
      arm([[wrist-1.74,0,0,1.78,1.75],[wrist-.22,0,0,1.43,1.47]],'#7a7280')
    }else{
      arm([[elbow-.53,0,0,2.14,2.03],[elbow+1.10,-.03,0,1.98,1.95],[wrist-2.13,0,0,1.49,1.41],[wrist+.09,0,0,1.18,1.25]],skin)
      arm([[elbow-.48,0,0,2.49,2.38],[elbow+1.31,0,0,2.30,2.18]],'#a42e38')
      arm([[wrist-1.63,0,0,1.61,1.56],[wrist-.03,0,0,1.41,1.39]],night)
    }
    bind('Hand_'+side)
    const palm=earth?1.19:1, palmColor=fire?night:skin
    ell([s*(wrist+1.44*palm),h,0],[1.93*palm,.75*palm,1.54*palm],palmColor)
    for(const [j,name] of ['Index','Middle','Ring','Little','Thumb'].entries()){
      bind(name+'_'+side)
      const thumb=j===4, base=wrist+(thumb?.78:2.52)*palm,z=(thumb?1.48:1.42-j*.94)*palm
      const end:Point=[s*(base+[2.65,2.91,2.5,1.97,1.95][j]*palm),h-.28*palm,z+(thumb?1.5:(1.3-j)*.23)*palm]
      pipe([[s*base,h,z],[s*(base+.95*palm),h-.05,z+(thumb?.74:0)],end],(thumb?.39:.34)*palm,skin)
      ell(end,[.32*palm,.30*palm,.31*palm],skin)
    }
  }
  return maskPalette(finish(),id)
}
