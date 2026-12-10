import {approvedShapes} from './headProportions'
import * as T from 'three'
import { celSculpt } from './celSculpt'
import { surface } from './waterTailoring'

const tones=['#e1a071','#d69a6e','#ae7657','#e8a47f']
const shirts=['#e5dcdc','#342d40','#35303b','#ad343e']
const hairColors=['#44332f','#192c39','#29262f','#241e25']
const gauss=(x:number,r:number)=>Math.exp(-x*x/(r*r))
const mix=T.MathUtils.lerp
type EyeStyle={name:string,open:number,low:number,tilt:number,iris:number,irisV:number,pupil:number,glow?:boolean,shine?:boolean,liner:number,under:number,wing:number,lift:number,brow:number,browA:number,accent?:boolean,wide?:number,round?:number}
const base:EyeStyle={name:'Current',open:1,low:1,tilt:0,iris:.18,irisV:.96,pupil:.085,liner:.2,under:0,wing:.2,lift:.3,brow:1,browA:0}
/** Eye styles tried in review (docs/art/eye-options.png). The game uses Element glow. */
export const EYES:EyeStyle[]=[
  base,
  {...base,name:'Cat-eye',open:.85,low:.7,tilt:.22,iris:.17,pupil:.07,liner:.26,wing:.42,lift:.5},
  {...base,name:'Big and bright',open:1.45,low:1.4,iris:.24,pupil:.11,shine:true,wing:.12,brow:.9},
  {...base,name:'Narrow and focused',open:.55,low:.6,tilt:.06,iris:.2,pupil:.09,liner:.3,under:.08,wing:.25,brow:1.3,browA:.18},
  {...base,name:'Element glow',open:1.5,low:1.45,iris:.27,pupil:0,glow:true,shine:true,liner:.24,wing:.28},
  {...base,name:'Heavy-lidded',open:.6,low:1.1,tilt:-.04,iris:.2,pupil:.09,liner:.34,wing:.15,brow:1.1,browA:-.05},
  {...base,name:'Graphic ringed',open:1.1,low:1.1,iris:.19,pupil:.09,liner:.26,under:.12,wing:.3},
  {...base,name:'Pinpoint intense',open:1.25,low:1.3,iris:.11,pupil:.045,brow:1.2,browA:.22},
  {...base,name:'Fierce slant',open:.8,low:.8,tilt:.3,liner:.28,wing:.38,lift:.55,brow:1.4,browA:.3},
  {...base,name:'Graffiti accent',liner:.24,under:.07,accent:true,wing:.4,lift:.4},
]
const EYE=4
type P=[number,number,number]

// Measurements below are in the original T-pose head coordinates, 35 mm per unit.
export function maskedHead(sculpt:ReturnType<typeof celSculpt>,i:number){
  const {bind,bindNeck,add,ell,pipe,loft,box,setWarp,setHang}=sculpt
  const air=i===0,water=i===1,earth=i===2,fire=i===3
  const h=[50.25,48.25,49.25,47.75][i]-(earth?1.17:air?.52:.36)
  const sx=[.95,.98,1.01,.88][i],sy=earth?.98:1.04
  // Heads sit about 10% smaller than life so the oversized clothes dominate the silhouette.
  // The neck blends from full size into the smaller head, so nothing opens up at the collar.
  const pivot=h-4.5
  setWarp(v=>{if(v.y<=pivot)return;const t=Math.min(1,(v.y-pivot)/2),k=1-.1*t*t*(3-2*t);v.x*=k;v.z*=k;v.y=pivot+(v.y-pivot)*k})
  const skin=tones[i],hair=hairColors[i],ink='#332b38'
  // A lock is a closed folded ribbon. Its two edges follow independent 3D paths
  // from root to cut end, so it can turn from the scalp down around the cheek.
  type LockRow=[number,number,number,number,number,number,number]
  function lock(rows:LockRow[],color:string,depth=.25,facetColor?:string){
    const positions:number[]=[],indices:number[]=[],facet:number[]=[]
    for(const [l,y,z,r,ry,rz,rise] of rows){
      positions.push(l,h+y,z,(l+r)*.5,h+(y+ry)*.5,(z+rz)*.5+rise,r,h+ry,rz,
        r,h+ry,rz-depth,(l+r)*.5,h+(y+ry)*.5,(z+rz)*.5-depth,l,h+y,z-depth)
    }
    for(let row=1;row<rows.length;row++){
      for(let k=0;k<6;k++){
        const a=(row-1)*6+k,b=(row-1)*6+(k+1)%6
        const faces=facetColor&&k===1?facet:indices
        faces.push(a,a+6,b,b,a+6,b+6)
      }
    }
    for(let k=1;k<5;k++){
      const e=(rows.length-1)*6
      indices.push(0,k,k+1,e,e+k+1,e+k)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setIndex([...indices,...facet]);g.computeVertexNormals()
    if(facetColor){
      const lit=g.clone();lit.setIndex(facet);add(lit,facetColor)
    }
    g.setIndex(indices);add(g,color)
  }
  // The same continuous skin spans chest, cervical joint, and jaw throughout a strike.
  sculpt.markHeadRegion('neck')
  const width=earth?2.24:1.59
  bindNeck(h-8.7,h-5.0,h-1.95)
  loft([[h-9.1,0,-.32,width*2.57,width*1.94],[h-7.65,0,-.27,width*2.36,width*1.67],
    [h-6.4,0,-.25,width*1.72,width*1.32],[h-5.5,0,-.22,width*1.25,width*1.09],
    [h-4.57,0,-.19,width,width*.93],[h-3.68,0,-.12,width*.93,width*.92],
    [h-2.72,0,-.04,width*.89,width*.86],[h-1.65,0,.04,width*.85,width*.8]],skin)
  if(earth){
    bind('Chest')
    loft([[h-8.4,0,-.26,5.9,4.52],[h-7.1,0,-.26,5.25,3.82],[h-6.24,0,-.25,4.13,3.06]],'#443c46',{open:true})
  }
  bind('Head')
  sculpt.markHeadRegion('face')
  // Continuous cranial volume. The lower face comes forward at the chin and
  // recedes under the cheekbone; the brow and nose are part of the same surface.
  const jaw=earth?1.07:fire?.87:water?.85:1.02
  const profile=[
    [-3.55,.08,.14,.67],[-3.41,1.0*jaw,1.22,.57],[-3.04,1.62*jaw,1.84,.42],[-2.52,2.13*jaw,2.31,.27],
    [-1.70,2.59*jaw,2.64,.11],[-.70,2.91,2.86,.03],[.30,3.04,2.96,-.06],[1.22,3.08,3.02,-.13],
    [2.14,2.98,2.92,-.19],[2.91,2.58,2.51,-.26],[3.57,1.81,1.85,-.29],[3.94,.66,.65,-.29],[4.01,.03,.05,-.29]]
  const profiles=profile.slice(1).map((_,k)=>new T.Vector3(profile[k][1],profile[k][2],profile[k][3]))
  profiles.push(new T.Vector3(...profile.at(-1)!.slice(1)))
  const curve=new T.CatmullRomCurve3(profiles,false,'catmullrom',.38)
  function shell(y:number){
    let k=0;while(k<profile.length-2&&profile[k+1][0]<y)k++
    const u=Math.max(0,Math.min(1,(y-profile[k][0])/(profile[k+1][0]-profile[k][0])))
    return curve.getPoint((k+u)/(profile.length-1))
  }
  const bridgeDepth=air?.35:water?.29:earth?.31:.57
  const tipDepth=air?.39:water?.33:earth?.48:.73
  function relief(x:number,y:number){
    return bridgeDepth*gauss(x,earth?.48:.44)*gauss(y+.14,1.00)+tipDepth*gauss(x,earth?.64:.55)*gauss(y+.66,air||water?.62:.51)
      +.085*gauss(Math.abs(x)-.42,.34)*gauss(y+.78,.28)+.12*gauss(Math.abs(x)-1.55,.81)*gauss(y+.56,.64)
      -.12*gauss(Math.abs(x)-1.30,.96)*gauss(y-.46,.43)+.14*gauss(x,1.12)*gauss(y+1.58,.43)
      +.17*gauss(x,1.12)*gauss(y+2.54,.59)
      +(air?.61:water?.49:0)*gauss(x,air?1.54:1.28)*gauss(y+2.85,.59)
  }
  function point(a:number,y:number,gap=0):P {
    const r=shell(y),co=Math.cos(a),sn=Math.sin(a)
    const x=r.x*sn,z=r.z+r.y*co+Math.max(0,co)**4*relief(x,y)
    const chinDrop=(air?.22:water?.19:0)*Math.max(0,co)**2*gauss(y+3.06,.54)
    return [sx*(x+gap*sn),h+sy*(y-chinDrop),z+gap*co]
  }
  function face(x:number,y:number,gap=.04):P {
    const a=Math.asin(T.MathUtils.clamp(x/shell(y).x,-.99,.99))
    return point(a,y,gap)
  }
  add(surface(air||water?64:36,air||water?38:22,(u,v)=>point((u-.5)*Math.PI*2,mix(-3.55,4.01,v)),true),skin)
  if(earth){
    for(const s of [-1,1])add(surface(2,2,(u,v)=>face(s*(1.42+.84*u),-.48-.90*v+.10*u,.115),s>0),'#946344')
  }
  for(const s of [-1,1]){
    if(earth){
      ell([s*2.96*sx,h-.12,-.06],[.48,.71,.47],skin,[.08,0,-s*.13])
    }else{
      // The ear tips out at the helix and folds back into a dark concha.
      ell([s*2.87*sx,h-.20,.02],[.60,.82,.49],skin,[.08,0,-s*.18])
      ell([s*3.22*sx,h-.13,.26],[.21,.46,.22],air?'#a56746':'#8f583f',[.12,0,-s*.20])
      pipe([[s*3.32*sx,h+.06,.28],[s*3.27*sx,h+.13,.37],[s*3.17*sx,h-.04,.49],
        [s*3.22*sx,h-.31,.41]],.09,skin)
    }
  }
    for(const s of [-1,1]){
      const E=earth?EYES[EYE]:{...EYES[1],iris:water?.235:.18,irisV:1,pupil:water?.15:.08,open:air?.55:water?.70:.83,shine:true,wing:.17,lift:water?.24:.15,liner:water?.27:air?.19:.14},full=earth?1.67:1.73,len=full*(E.wide??1),inner=(earth?.35:.40)+(full-len)/2
      const glow=['#8fd2ff','#2fe0d4','#ffb21c','#ff6a2a'][i]
      const naturalIris=air?'#4a93bf':water?'#392a28':'#61352d'
      const mid=(u:number)=>earth?.45+.095*u:.40+(air?.17:water?.23:.27)*u
      const height=(u:number)=>Math.sin(Math.PI*u)**(E.round??.76)
      const top=(u:number)=>mid(u)+E.open*(earth?.27:air?.33:.36)*height(u)
      const bottom=(u:number)=>mid(u)-E.low*(earth?.15:.18)*height(u)
      // Iris and pupil are clipped in the same curved almond, avoiding protruding eyeballs.
      const eye=(u:number,v:number,gap:number)=>face(s*(inner+len*u),mix(bottom(u),top(u),v),gap)
      add(surface(30,7,(u,v)=>eye(u,v,.063),s>0),'#ece1d3')
      const eyePatch=(center:number,half:number,col:string,gap:number,vc=.5,vs=.96)=>{
        add(surface(20,6,(u,v)=>{
          const a=(u-.5)*2, at=center+half*a
          const rad=Math.sqrt(Math.max(0,1-a*a))
          return eye(at,vc+(v-.5)*rad*vs,gap)
        },s>0),col)
      }
      eyePatch(.45,E.iris,E.glow?glow:naturalIris,.088,.5,E.irisV)
      if(E.pupil)eyePatch(.45,E.pupil,'#241f2a',.104,.5,E.irisV*.9)
      if(E.shine)eyePatch(.40,.04,'#ffffff',.116,.7,.28)
      const strip=(fn:(u:number)=>number,w:number,col:string,gap:number)=>{
        add(surface(32,3,(u,v)=>face(s*(inner+len*u),fn(u)+(v-.5)*w*height(u),gap),s>0),col)
      }
      strip(top,E.liner+.04*Number(fire),ink,.124)
      if(E.under)strip(bottom,E.under,E.accent?glow:ink,.124)
      // A flicked liner wing past the outer corner: graphic, readable at distance.
      const wing=(dy:number,col:string)=>add(surface(8,3,(u,v)=>face(s*(inner+len*(1+E.wing*u)),mid(1)+.06+dy+E.lift*u+(v-.5)*.2*(1-u),.124),s>0),col)
      if(E.wing)wing(0,ink)
      if(E.accent)wing(-.24,glow)
      if(earth){
        strip(u=>top(u)+.31+.07*Math.sin(Math.PI*u)+.04*u+E.browA*(u-.5),.235*E.brow,hair,.084)
      }else{
        // A blunt inner brow and peaked outer third give each face its expression.
        add(surface(9,2,(u,v)=>{
          const brow=air ? .59+.61*u+.12*Math.sin(Math.PI*u) : water ? .79+.42*u+.16*Math.sin(Math.PI*u) : .82+.25*u+.31*Math.sin(Math.PI*u)
          return face(s*(.36+1.88*u),brow+v*(.31+.11*Math.sin(Math.PI*u))*(1-.75*u),.16)
        },s>0),air?'#3d2928':'#30232a')
      }
    }
    if(earth||fire){
      // Earth has a rigid respirator; Fire wears a low racing mask.
      function cloth(u:number,v:number,gap=0):P{
        const a=(u-.5)*2.92,side=Math.abs(Math.sin(a)),high=earth?-.42+.50*side+.11*Math.cos(2*a):-.23-.82*side
        const low=earth?-3.30+.98*side:-2.95+.61*side, y=mix(low,high,v)
        return point(a,y,.18+.37*gauss(a,.65)*gauss(y+1.23,1.4)+gap)
      }
      const fabric=earth?'#494552':'#29252e'
      add(surface(earth?24:14,earth?8:4,(u,v)=>cloth(u,v),true),fabric)
      // Roll the edges back into the face and wrap the retaining strap behind the ears.
      for(const v of [0,1]){
        add(surface(40,3,(u,k)=>cloth(u,v,-.25*k),v===0),fabric)
        pipe(Array.from({length:19},(_,j)=>cloth(j/18,v,.025)),earth?.065:.038,earth?shirts[i]:'#39313b')
      }
      for(const s of [-1,1]){
        add(surface(28,3,(u,v)=>point(s*(1.45+1.52*u),-.77-.33*Math.sin(Math.PI*u)+.41*v,.125),s>0),fabric)
        // Each shaped panel follows the changing radius of the cheek.
        const panel=(start:number,end:number,base:(u:number)=>number,w:(u:number)=>number,gap:number,col:string)=>{
          add(surface(26,4,(u,v)=>cloth(.5+s*mix(start,end,u),base(u)+v*w(u),gap),s>0),col)
        }
        if(earth){
          const p=cloth(.50+s*.277,.53,.07),angle=s*.84
          const outward=(d:number):P=>[p[0]+Math.sin(angle)*d,p[1],p[2]+Math.cos(angle)*d]
          const housing=(r:number,d:number,depth:number,col:string)=>{
            const g=new T.CylinderGeometry(r,r*.94,depth,8).rotateX(Math.PI/2).rotateY(angle)
            add(g,col,outward(d))
          }
          housing(.76,.09,.31,'#302d37');housing(.68,.27,.23,'#be8a46');housing(.50,.41,.09,'#322e39')
          for(const k of [-1,0,1]){const q=outward(.47);q[1]+=k*.20;box(q,[k===0?.82:.67,.09,.07],'#d5a45a',[0,angle,0])}
          panel(.016,.11,u=>.19+.42*u,u=>.09*Math.sin(Math.PI*u),.11,'#ae895e')
        }else{
          panel(.10,.46,u=>.21+.28*u,u=>.08*Math.sin(Math.PI*u),.055,'#332d36')
        }
      }
    }
  if(air||water){
    // A tapered shadow follows the side of the nose into the nostril.
    add(surface(10,3,(u,v)=>{
      const x=.10+.44*u
      const lower=-.89+.06*u
      const upper=lower+(.31+.17*u)*Math.sin(Math.PI*u)
      return face(x,mix(lower,upper,v),.041)
    },true),air?'#ac714e':'#aa704e')
    const lipWidth=water?.77:.83
    const lipLine=(t:number)=>-1.79+(water?.12:.035)*(1-Math.abs(t))-(water?.08:.025)*t
    const lips=(lower:boolean,col:string)=>{
      add(surface(12,3,(u,v)=>{
        const t=2*u-1, w=(1-t*t)
        const lift=lower?-(water?.23:.12)*w:(water?.18:.09)*w*(.75+.50*Math.abs(Math.sin(t*Math.PI)))
        return face(t*lipWidth,lipLine(t)+lift*v,.11+.10*w*Math.sin(Math.PI*v))
      },!lower),col)
    }
    sculpt.markHeadRegion('lips')
    lips(false,water?'#864e3e':'#b77c56')
    lips(true,water?'#c37b57':'#d09465')
    add(surface(14,2,(u,v)=>{const t=2*u-1;return face(t*lipWidth,lipLine(t)+(v-.5)*.082*(1-t*t),.15)},true),'#50332d')
    sculpt.markHeadRegion('lipEnd')
    for(const s of [-1,1]){
      add(surface(7,2,(u,v)=>face(s*(.15+.34*u),-.91+.085*u+(v-.5)*.11*Math.sin(u*Math.PI),.045),s>0),'#664334')
    }
    if(air){
      // Bandage flattens against the cheeks and folds up over the nose bridge.
      const bandage=(u:number,v:number,gap:number):P=>{
        const end=Math.max(0,(Math.abs(u-.5)-.42)/.08)
        const x=(u-.5)*2.42
        return face(x,-.32+.18*x-.095*Math.abs(x)+(v-.5)*(.54-.14*end),gap)
      }
      add(surface(24,4,(u,v)=>bandage(u,v,.043),true),'#e8e3d8')
      add(surface(12,4,(u,v)=>bandage(.33+.34*u,.07+.86*v,.053),true),'#f7f3e6')
    }else{
      // Two painted strokes follow the cheeks around the face.
      for(const side of [-1,1]){
        add(surface(16,3,(u,v)=>{
          const center=-1.06+.78*u+.13*Math.sin(Math.PI*u)
          return face(side*(2.86-2.02*u),center+(v-.5)*(.24+.24*Math.sin(Math.PI*u)+.10*u),.115)
        },side<0),side<0?'#37bfae':'#278dce')
      }
    }
  }
  sculpt.markHeadRegion('hair')
  // Close-fitting, continuous cap with a shaped hairline instead of a separate ball on the forehead.
  function cap(u:number,v:number,gap=0):P{
    const a=(u-.5)*Math.PI*2,front=Math.max(0,Math.cos(a)),side=Math.abs(Math.sin(a))
    const part=air?-.16*Math.cos(5*a+.4):water?-.28*Math.sin(2*a+.48):fire?-.34*Math.sin(2*a-.3):.02
    const hairline=-.59+2.47*front**.64+.16*side-.24*gauss(side-.77,.14)*front+part*front
    const y=mix(hairline,4.0,v)
    return point(a,y,.14+.14*Math.sin(Math.PI*v)+gap)
  }
  if(earth)add(surface(30,10,cap,true),'#54434a')
  if(earth){
    // Six cornrows follow the actual scalp and gather at a single cuff below the crown.
    const crown=new T.Vector3(0,h,-.27)
    for(const lane of [-.75,-.46,-.16,.16,.46,.75]){
      const points:T.Vector3[]=[]
      for(let j=0;j<=28;j++){
        const t=j/28, tilt=mix(1.04,-1.01,t)
        const x=lane*(1-.67*T.MathUtils.smoothstep(t,.54,1)), arc=Math.sqrt(1-x*x)
        const a=Math.atan2(x,Math.sin(tilt)*arc),y=3.98*Math.cos(tilt)*arc
        const p=new T.Vector3(...point(a,y,.16))
        const normal=p.clone().sub(crown).normalize()
        p.addScaledVector(normal,.10+.21*Math.sin(Math.PI*t))
        points.push(p)
      }
      points.push(new T.Vector3(lane*.77,h+2.07,-3.48))
      const curve=new T.CatmullRomCurve3(points,false,'centripetal')
      const at=(u:number,v:number,lift=0):P=>{
        const center=curve.getPoint(v),along=curve.getTangent(v)
        const side=new T.Vector3().crossVectors(along,center.clone().sub(crown)).normalize()
        const up=new T.Vector3().crossVectors(side,along).normalize()
        const angle=u*Math.PI*2, twist=5*v*Math.PI*2+lane
        const scallop=1+.125*Math.cos(3*angle-twist*2)
        const taper=.14+.86*Math.min(T.MathUtils.smoothstep(v,0,.075),1-.62*T.MathUtils.smoothstep(v,.84,1))
        center.addScaledVector(side,(.57*scallop+lift)*taper*Math.cos(angle))
        center.addScaledVector(up,(.45*scallop+lift)*taper*Math.sin(angle))
        return [center.x,center.y,center.z]
      }
      add(surface(18,58,(u,v)=>at(u,v)),Math.abs(lane)>.6?'#392d34':'#3f3036')
      // Short strokes describe the over-under turnover of each plait in cel light.
      for(let stitch=0;stitch<8;stitch++){
        const start=.075+stitch*.099
        add(surface(3,7,(u,v)=>at(.16+.27*v+.045*(u-.5)*Math.sin(Math.PI*v),start+.072*v,.033)),'#59454a')
      }
    }
    for(const side of [-1,1]){
      add(surface(24,3,(u,v)=>cap(.5+side*(.222+.125*u),.19+.17*u+v*.025*Math.sin(Math.PI*u),.045),side>0),'#99715e')
    }
    // The cuff sits between the gathered roots and a squat wrapped knot.
    ell([0,h+2.05,-3.51],[1.18,.94,.60],'#b0854d',[.19,0,0])
    ell([0,h+2.27,-4.36],[1.46,1.23,1.02],'#362a31',[.19,0,.13])
    for(let k=0;k<4;k++){
      const pts:P[]=[]
      for(let j=0;j<=16;j++){
        const t=j/16, phi=.18+t*(Math.PI-.36), theta=k*Math.PI/2+1.65*t
        pts.push([1.43*Math.sin(phi)*Math.cos(theta),h+2.28+1.18*Math.sin(phi)*Math.sin(theta),-4.37+Math.cos(phi)*.98])
      }
      pipe(pts,.18,k%2?'#4e3a40':'#43333c')
    }
  }else if(air){
    // Short hair is visible between the ear and the tilted cuff.
    const fade=(u:number,v:number,gap=0):P=>{
      const a=(u-.5)*2*Math.PI,c=Math.cos(a)
      const y=mix(-.85+2.54*Math.max(0,c)**1.48,.72+.87*c+.18*Math.sin(a),v)
      return point(a,y,.055+gap)
    }
    add(surface(28,7,fade,true),'#8b7971')
    for(const side of [-1,1]){
      for(let row=0;row<3;row++)for(let j=0;j<7;j++){
        const a=.5+side*(.125+.013*j+.005*(row%2))
        const level=.037+.061*row+.012*Math.sin(j*7)
        add(surface(2,1,(u,v)=>fade(a+.0022*u+.0008*v,level+.018*v,.025),true),'#685953')
      }
    }
    // Seat the crown inside the angled cuff. Its elliptical sections close
    // concentrically so the profile stays round from every viewing angle.
    add(surface(40,12,(u,v)=>{
      const azimuth=2*Math.PI*u, elevation=v*Math.PI/2
      const radius=Math.cos(elevation), rise=Math.sin(elevation)
      const brimTilt=.85*Math.cos(azimuth)+.36*Math.sin(azimuth)
      return [3.16*radius*Math.sin(azimuth),
        h+2.43+3.00*rise+brimTilt*radius,
        -.20+3.11*radius*Math.cos(azimuth)]
    },true),'#303254')
    // Two nested banks of knit. Each rib turns with the cuff; none face the
    // camera directly except when the fighter looks straight ahead.
    function knit(tier:number){
      const cuff=(u:number,v:number,gap=0):P=>{
        const a=u*2*Math.PI,c=Math.cos(a)
        const bottom=(tier?1.87:.37)+.85*c+.36*Math.sin(a)
        const roll=Math.sin(Math.PI*v)
        const r=(tier?3.25:3.35)+.095*roll-.035*v
        const d=(tier?3.19:3.32)+.075*roll-.035*v
        return [(r+gap)*Math.sin(a),h+bottom+(tier?1.06:1.56)*v,-.20+(d+gap)*c]
      }
      add(surface(40,4,(u,v)=>cuff(u,v),true),tier?'#393959':'#3c3c63')
      const ribCount=tier?26:28
      for(let j=0;j<ribCount;j++){
        add(surface(2,4,(u,v)=>cuff((j+.14*u+.12*v)/ribCount,v,.021),true),'#25273f')
      }
      for(const v of [0,1]){
        add(surface(40,1,(u,k)=>cuff(u,v,-.46*k),v===1),'#232238')
      }
    }
    knit(1);knit(0)

    // Each tuft starts under the cuff and opens into a folded blade.
    // Leave a gap at the ears between the temple locks and the nape.
    sculpt.markHeadRegion('spikes')
    const tufts=[
      // Angle, root half-width, middle drop, outward flare, sweep, tip lift.
      [.82,.37,1.34,.38,-.13,.08], [1.10,.58,1.47,1.17,-.16,.36],
      [1.40,.61,.87,2.42,.06,1.50], [1.65,.65,1.25,2.26,-.13,.44],
      [1.90,.66,1.86,2.02,.12,-.18], [2.18,.73,2.19,2.24,.24,.38],
      [2.48,.77,1.82,2.28,.28,1.44], [2.78,.76,2.54,1.88,.18,.32],
      [3.10,.79,2.30,1.68,.14,-.13]
    ]
    for(const side of [-1,1]){
      for(const [angle,width,length,flare,sweep,lift] of tufts){
        // Offset the rear parting so the two centre tips do not coincide.
        if(side===1 && angle>3)continue
        const a=side*angle, rim=.37+.85*Math.cos(a)+.36*Math.sin(a)
        const rows=[[0,.15,1,.02],[.48,-.48,.85,flare*.45],[1,-1,.018,flare]]
        const tipLift=lift+side*.22*Math.sin(4*angle)
        const g=surface(4,2,(u,v)=>{
          const [progress,drop,taper,extension]=rows[Math.round(v*2)]
          const th=a+side*sweep*progress
          const tangent=width*taper*Math.sin(2*Math.PI*u)
          const fold=Math.cos(2*Math.PI*u)
          const ridge=taper*.40*fold
          const thickness=taper*(.16+.54*Math.sin(Math.PI*progress))*fold
          const radius=3.02+extension+ridge
          return [radius*Math.sin(th)+tangent*Math.cos(th),
            h+rim+length*drop+tipLift*progress**2+thickness,
            -.20+radius*Math.cos(th)-tangent*Math.sin(th)]
        })
        add(g,angle<1.5?'#4a4051':angle<2.5?'#393342':'#413948')
      }
    }
  }else if(water){
    bind('Head')
    // The hairline, fringe and tendrils meet on the same cranial shell.
    const skull=(u:number,v:number):P=>{
      const a=(u-.5)*Math.PI*2,c=Math.cos(a),start=-1.73+3.26*Math.max(0,c)**.75
      const y=mix(start,4.0,v),r=point(a,y,.18+.20*Math.sin(Math.PI*v))
      r[1]+=.28*v;return r
    }
    add(surface(24,10,skull,true),'#1c3141')
    for(const side of [-1,1]){
      sculpt.markHeadRegion(side<0?'highBun':'lowBun')
      const high=side<0
      const cx=side*(high?4.54:4.18),cy=high?4.32:-.32,cz=high?-1.20:-1.07
      const ry=high?2.91:2.23
      // A flared tie intersects the hair at both ends. Its axis runs from the
      // parietal ridge to the bun so the bun also stays attached in profile.
      const root=new T.Vector3(side*2.05,h+(high?2.64:.86),-.65)
      const target=new T.Vector3(cx,h+cy,cz),axis=target.clone().sub(root).normalize()
      const cross=new T.Vector3(0,0,1).cross(axis).normalize(),up=axis.clone().cross(cross)
      const section=(length:number,radius:number,angle:number,depth=1):P=>{
        const center=root.clone().addScaledVector(axis,length)
        center.addScaledVector(cross,radius*Math.cos(angle)).addScaledVector(up,radius*depth*Math.sin(angle))
        return [center.x,center.y,center.z]
      }
      const tie=(u:number,v:number):P=>section(.07+1.12*v,1.01+.17*Math.sin(v*Math.PI),2*Math.PI*u)
      add(surface(12,3,tie,true),'#223b41')
      add(surface(12,3,(u,v)=>section(.19+.73*v,1.26+.065*Math.sin(Math.PI*v),2*Math.PI*u),true),'#75dbb6')
      // The coiled volume grows outward from a pinched root. The first ring
      // ends inside the tie rather than intersecting and concealing its sides.
      const extent=high?5.24:4.45
      const rings=[[.17,.80],[.29,1.54],[.47,ry*.94],[.70,ry],[.88,ry*.75],[1,.35]]
      const bun=(u:number,v:number,gap=0):P=>{
        const t=v*(rings.length-1),j=Math.min(rings.length-2,Math.floor(t))
        const length=mix(rings[j][0],rings[j+1][0],t-j)*extent
        const radius=mix(rings[j][1],rings[j+1][1],t-j)
        const a=u*2*Math.PI+1.32*v+.24*side
        const f=1+.112*Math.cos(4*a-2.90*v)+.05*Math.sin(3*a+.78*v)
        return section(length,radius*f+gap,a,high?.86:.89)
      }
      add(surface(14,10,bun,true),'#274154')
      add(surface(10,1,(u,v)=>section(extent,.35*(1-v),u*2*Math.PI+1.32+.24*side),true),'#294659')
      // Broad facets travel around the roll and taper into the elastic.
      for(let k=0;k<3;k++){
        const start=k/3+(high?.03:.12)
        add(surface(3,8,(u,v)=>{
          const crest=Math.sin(Math.PI*v)
          return bun(start+.22*v+.042*crest+.095*u*crest,.03+.94*v,.055)
        },true),k===1?'#172c3b':'#203543')
      }
      sculpt.markHeadRegion(side<0?'highBunEnd':'lowBunEnd')
      // A narrow tail sits behind the exposed ear and tapers toward the neck.
      if(high)lock([[-2.97,1.30,-.56,-2.38,1.51,-.83,.07],[-3.01,-1.33,-1.17,-2.36,-1.23,-1.23,.12],
        [-3.37,-3.49,-1.45,-2.70,-3.28,-1.50,.04]],'#1d3544')
    }
    // Each front section widens from the part and bends forward with the skull.
    for(const [j,[l,r,low]] of [[-2.40,-1.67,1.15],[-1.64,-.72,1.48],[-.68,.22,1.61],[.27,1.10,1.42],[1.15,2.10,1.05]].entries()){
      const z=(x:number)=>3.29-.19*x*x
      lock([[l*.27,4.26,-.30,r*.26,4.26,-.25,.05],
        [l*.75,3.60,1.69-.08*l*l,r*.75,3.58,1.68-.08*r*r,.12],
        [l*.96,2.51,z(l)-.20,r*.96,2.44,z(r)-.18,.12],
        [l,low,z(l),r,low-.12,z(r),.06]],j%2?'#243c4e':'#203747',.26)
    }
    for(const side of [-1,1]){
      // The long face-framing locks swing from the temple on their own spring bones (shape unchanged at rest).
      setHang({bone:side<0?'Lock_R':'Lock_L',parent:'Head',from:['Head'],pivot:[side*2.3,h+1.2,1.9],top:h+1.6,bottom:h-4.4})
      const makeRow=(inner:number,outer:number,y:number,zi:number,zo:number,end=0):LockRow=>
        side<0?[-outer,y+end,zo,-inner,y,zi,.13]:[inner,y,zi,outer,y+end,zo,.13]
      lock([makeRow(.80,1.26,4.02,.64,.32),makeRow(1.67,2.44,2.69,2.32,1.58),
        makeRow(2.03,2.81,1.08,2.81,1.96),makeRow(2.04,2.69,-2.55,2.68,1.92),
        makeRow(2.36,2.43,side<0?-4.65:-5.23,2.35,2.20,.15)],'#203847',.34)
      setHang(null)
    }
  }else{
    bind('Head')
    // The back and sides of the bob hold their width below the cheeks. Each
    // cut panel has a distinct hem and turns under the next at the crown.
    const bob=(a:number,v:number,hem:number,gap=0):P=>{
      const levels=[[.28,4.60,-.39,.13,.17],[.18,4.09,-.36,1.68,1.84],
        [.10,3.02,-.27,2.92,2.83],[.04,1.30,-.21,3.39,3.10],
        [0,-.65,-.13,3.60,3.10],[-.04,hem,-.10,3.80,2.99]]
      const t=v*(levels.length-1),j=Math.min(levels.length-2,Math.floor(t))
      const [x,y,z,r,d]=levels[j].map((p,k)=>mix(p,levels[j+1][k],t-j))
      return [x+(r+gap)*Math.sin(a),h+y,z+(d+gap)*Math.cos(a)]
    }
    const hem=(a:number)=>-3.12+.23*Math.cos(4*a+.18)
    // The lower bob swings on a spring bone hung behind the crown; the crown stays put.
    setHang({bone:'Bob',parent:'Head',from:['Head'],pivot:[0,h+1.2,-.6],top:h+.9,bottom:h-2.9})
    add(surface(28,5,(u,v)=>{const a=.65+u*(2*Math.PI-1.50);return bob(a,v,hem(a))}),'#29232b')
    // Scalp underneath the asymmetric front part, as seen from above and behind.
    add(surface(24,5,(u,v)=>{
      const a=u*2*Math.PI,front=Math.max(0,Math.cos(a)),p=bob(a,.53*(1-v),1.40)
      p[2]-=.72*front;p[1]-=.26*front;return p
    },true),'#2e252d')
    for(let j=0;j<12;j++){
      const a=.68+j*.39,w=.41,low=-3.31+(j%3)*.23
      add(surface(3,5,(u,v)=>bob(a+w*u,v,low+.21*(u-.5),.13+.09*Math.sin(Math.PI*u))),'#302830')
    }
    // Near temple: two blunt locks frame the visible eye and clear the glasses.
    lock([[-.83,4.38,.40,.09,4.51,.67,.15],[-2.12,2.98,1.60,-1.01,3.33,2.29,.24],
      [-2.75,.73,1.99,-1.97,1.44,2.59,.18],[-3.00,-2.86,2.09,-2.27,-3.18,2.68,.06]],'#342b33',.35)
    lock([[-1.10,4.14,-.08,-.61,4.39,.51,.10],[-2.89,2.31,.89,-2.12,2.86,1.61,.20],
      [-3.45,.15,1.09,-2.76,.55,1.80,.17],[-3.67,-2.69,.98,-2.99,-2.79,1.91,.10]],'#2a232b',.36)
    setHang(null)
    lock([[-.72,4.38,.54,-.13,4.62,.40,.08],[-1.73,3.44,2.02,-.15,3.75,2.25,.15],
      [-2.18,1.43,2.44,-.28,2.98,2.94,.10]],'#2c252c',.28,'#30282f')
    // Orange section starts at the crown seam. Its inner edge crosses the far
    // brow; its outer edge turns away around the temple and flares at the hem.
    lock([[-.24,4.70,.29,.46,4.67,-.30,.06],[-.03,4.01,2.20,2.06,3.83,1.18,.29],
      [.26,2.52,3.26,3.18,2.42,1.86,.34],[.60,.48,3.63,3.50,.35,2.02,.37],
      [1.20,-3.00,3.48,3.92,-2.48,1.98,.25]],'#fa7628',.42,'#e95d20')
    lock([[.44,4.64,-.31,.63,4.40,-.55,.04],[2.03,3.81,1.15,2.43,3.25,.22,.09],
      [3.13,2.37,1.74,3.43,1.62,.73,.09],[3.47,.32,1.98,3.91,-.40,.73,.11],
      [3.88,-2.48,1.93,4.23,-2.01,.68,.05]],'#d7511e',.28)
    for(let k=0;k<2;k++){
      const y=h+2.71-k*.44
      pipe([[-2.50,y,1.96],[-2.03,y-.09,2.34],[-1.54,y-.19,2.63]],.112,'#49333c')
      pipe([[-2.49,y+.045,2.02],[-2.04,y-.045,2.41],[-1.56,y-.15,2.69]],.09,'#ed374b')
    }
  }
  sculpt.markHeadRegion('end')
  // Owner-tuned proportions for Air and Water from the Profile Studio.
  if(air||water)sculpt.shapeHead(h-.45,approvedShapes[air?'Air':'Water'],air)
  headgear(sculpt,i,h)
  setWarp(null)
}

/** Each fighter's headgear, read from across the arena (docs/art/style-brief.md). Angular, oversized. */
function headgear(sculpt:ReturnType<typeof celSculpt>,i:number,h:number){
  const {bind,pipe,box}=sculpt
  bind('Head')
  if(i===2){
    // Earth: tall industrial slabs, a wider arch, and front-facing vent blocks.
    pipe([[-3.7,h+.4,0],[-3.45,h+3.4,-.1],[-1.8,h+5.0,-.2],[0,h+5.3,-.2],[1.8,h+5.0,-.2],[3.45,h+3.4,-.1],[3.7,h+.4,0]],.55,'#282436')
    for(const s of [-1,1]){
      box([s*3.55,h+.72,-.04],[1.72,4.10,3.38],'#f3aa22',[0,0,s*.06])
      box([s*4.43,h+.72,-.04],[.38,2.76,2.36],'#282436',[0,0,s*.06])
      box([s*4.65,h+.72,-.04],[.13,1.55,1.18],'#ffe3a1',[0,0,s*.06])
    }
    // A raised brow rail frames the existing amber glow eyes without covering them.
    box([0,h+1.59,3.01],[5.46,.24,.46],'#292735',[0,0,-.03])
    box([0,h+1.78,3.24],[4.78,.10,.10],'#f3aa22',[0,0,-.03])
    pipe([[-3.6,h-.6,1.0],[-3.0,h-2.0,2.6],[-1.4,h-2.6,3.6]],.16,'#282436')
    box([-1.15,h-2.65,3.75],[.7,.45,.45],'#f3aa22')
  }else if(i===3){
    // Shallow curved lenses, set low enough to see the near eye above the rim.
    for(const side of [-1,1]){
      const lens=(size:number,gap:number,col:string)=>{
        sculpt.add(surface(4,2,(u,v)=>{
          const x=side*(1.18+(u-.5)*1.52*size)
          return [x,h+.20+(v-.5)*.43*size-.065*x,3.38-.15*x*x+gap]
        },side>0),col)
      }
      lens(1.0,.05,'#e5d7d4');lens(.78,.089,'#91333a')
      pipe([[side*1.95,h+.20-side*.12,2.89],[side*2.46,h+.26,2.50],[side*2.96,h+.35,1.10]],.072,'#b9adb4')
    }
    pipe([[-.49,h+.28,3.40],[0,h+.36,3.52],[.49,h+.24,3.40]],.067,'#d3c6c6')
  }else if(i===1){
    // The scarf crosses itself under the chin in broad diagonal folds.
    const scarf=(u:number,v:number):P=>{
      const a=2*Math.PI*u,r=mix(3.38,3.10,v)+.28*Math.sin(Math.PI*v)
      return [Math.sin(a)*r,h-5.91+1.95*v+.62*Math.sin(a+.18)-.25*Math.cos(2*a),
        -.23+Math.cos(a)*(r*.89)]
    }
    sculpt.add(surface(20,5,scarf,true),'#292943')
    // Overlapping diagonal fold across the front of the indigo neckerchief.
    sculpt.add(surface(14,3,(u,v)=>{
      const a=(u-.5)*.64, t=.12+.65*u+v*.18*Math.sin(Math.PI*u)
      const [x,y,z]=scarf(a,t)
      return [x*1.075,y-.08*Math.sin(Math.PI*u),z*1.075]
    },true),'#3c3c59')
    sculpt.add(surface(14,1,(u,v)=>{const [x,y,z]=scarf(u,1);return [x*(1-.36*v),y-.51*v,z*(1-.36*v)]},true),'#202233')
    sculpt.add(surface(10,2,(u,v)=>{const a=(u-.5)*.68,t=.22+.28*u+v*.18*Math.sin(Math.PI*u)
      const [x,y,z]=scarf(a,t);return [x*1.022,y,z*1.022]},true),'#42425e')
  }
}

export function maskPalette(model:ReturnType<ReturnType<typeof celSculpt>['finish']>,i:number){

  if(i!==2){
    // The garment ink is several nose-tape thicknesses wide at this scale.
    // Keep it around the clothes and taper to a pen line on the facial features.
    const outline=model.shell.material
    const previous=outline.onBeforeCompile.bind(outline)
    const lower=([50.25,48.25,49.25,47.75][i]-5)*.035
    outline.customProgramCacheKey=()=>'portrait-ink-'+i
    outline.onBeforeCompile=(shader,renderer)=>{
      previous(shader,renderer)
      shader.vertexShader=shader.vertexShader.replace('normal*.0055',
        'normal*mix(.0055,.0017,smoothstep('+lower.toFixed(4)+','+(lower+.028).toFixed(4)+',position.y))')
    }
  }
  const base=model.material.onBeforeCompile.bind(model.material)
  const color=new T.Color(tones[i])
  model.material.customProgramCacheKey=()=> 'face-palette-'+i
  model.material.onBeforeCompile=(shader,renderer)=>{
    base(shader,renderer)
    shader.uniforms.skinTint={value:color}
    shader.fragmentShader='uniform vec3 skinTint;\n'+shader.fragmentShader.replace('outgoingLight*=shade;',`
      if(length(diffuseColor.rgb-skinTint)<.025){
        vec3 warmShadow=vec3(.78,.70,.76),mid=vec3(.95,.88,.88);
        shade=mix(warmShadow,mid,smoothstep(-.24,.12,l));
        shade=mix(shade,vec3(1.065,1.01,.96),smoothstep(.39,.55,l));
      }
      outgoingLight*=shade;`)
  }
  return model
}
