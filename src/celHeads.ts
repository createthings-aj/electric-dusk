import * as T from 'three'
import { celSculpt } from './celSculpt'
import { surface } from './waterTailoring'

const tones=['#a76e51','#c48361','#ae7657','#dd9e7a']
const iris=['#594339','#443538','#573e2f','#704334']
const shirts=['#e5dcdc','#342d40','#35303b','#ad343e']
const hairColors=['#2c252e','#292333','#29262f','#30232f']
const gauss=(x:number,r:number)=>Math.exp(-x*x/(r*r))
const mix=T.MathUtils.lerp
type P=[number,number,number]

// Measurements below are in the original T-pose head coordinates, 35 mm per unit.
export function maskedHead(sculpt:ReturnType<typeof celSculpt>,i:number){
  const {bind,bindNeck,add,ell,pipe,loft,box}=sculpt
  const air=i===0,water=i===1,earth=i===2,fire=i===3
  const h=[50.25,48.25,49.25,47.75][i]-(earth?1.17:air?.52:.36)
  const sx=[.95,.98,1.01,.95][i],sy=earth?.98:1.04
  const skin=tones[i],hair=hairColors[i],ink='#332b38'
  // The same continuous skin spans chest, cervical joint, and jaw throughout a strike.
  const width=earth?2.24:1.59, underJaw=earth?2.00:width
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
  // Continuous cranial volume. The lower face comes forward at the chin and
  // recedes under the cheekbone; the brow and nose are part of the same surface.
  const jaw=fire?.91:water?.94:1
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
  function relief(x:number,y:number){
    return .31*gauss(x,.48)*gauss(y+.14,1.00)+.48*gauss(x,.64)*gauss(y+.66,.51)
      +.085*gauss(Math.abs(x)-.42,.34)*gauss(y+.78,.28)+.12*gauss(Math.abs(x)-1.55,.81)*gauss(y+.56,.64)
      -.12*gauss(Math.abs(x)-1.30,.96)*gauss(y-.46,.43)+.14*gauss(x,1.12)*gauss(y+1.58,.43)
      +.17*gauss(x,1.12)*gauss(y+2.54,.59)
  }
  function point(a:number,y:number,gap=0):P {
    const r=shell(y),co=Math.cos(a),sn=Math.sin(a)
    const x=r.x*sn,z=r.z+r.y*co+Math.max(0,co)**4*relief(x,y)
    return [sx*(x+gap*sn),h+sy*y,z+gap*co]
  }
  function face(x:number,y:number,gap=.04):P {
    const a=Math.asin(T.MathUtils.clamp(x/shell(y).x,-.99,.99))
    return point(a,y,gap)
  }
  add(surface(84,62,(u,v)=>point((u-.5)*Math.PI*2,mix(-3.55,4.01,v)),true),skin)
  for(const s of [-1,1]){
    ell([s*2.96*sx,h-.12,-.06],[.48,.71,.47],skin,[.08,0,-s*.13])
    if(water){const x=s*3.06*sx;pipe([[x,h-.64,.27],[x+s*.10,h-1.72,.32],[x,h-1.84,-.52],[x,h-.67,-.53]],.125,'#eee6dd')}
  }
    for(const s of [-1,1]){
      const inner=earth?.35:.40,len=earth?1.67:1.73
      const mid=(u:number)=>.45+.13*u+(fire?.10:water?.07:earth?-.035:0)*u
      const height=(u:number)=>Math.sin(Math.PI*u)**.76
      const top=(u:number)=>mid(u)+(earth?.16:air?.19:.23)*height(u)
      const bottom=(u:number)=>mid(u)-(earth?.13:.16)*height(u)
      // Iris and pupil are clipped in the same curved almond, avoiding protruding eyeballs.
      const eye=(u:number,v:number,gap:number)=>face(s*(inner+len*u),mix(bottom(u),top(u),v),gap)
      add(surface(30,7,(u,v)=>eye(u,v,.063),s>0),'#ece1d3')
      const eyePatch=(center:number,half:number,col:string,gap:number)=>{
        add(surface(20,6,(u,v)=>{
          const a=(u-.5)*2, at=center+half*a
          const rad=Math.sqrt(Math.max(0,1-a*a))
          return eye(at,.50+(v-.5)*rad*.96,gap)
        },s>0),col)
      }
      eyePatch(.45,.149,iris[i],.088);eyePatch(.45,.070,'#302a34',.104)
      const strip=(fn:(u:number)=>number,w:number,col:string,gap:number)=>{
        add(surface(32,3,(u,v)=>face(s*(inner+len*u),fn(u)+(v-.5)*w*height(u),gap),s>0),col)
      }
      strip(top,.084+.023*Number(fire),ink,.124)
      strip(u=>top(u)+(earth?.31:air?.36:.31)+.07*Math.sin(Math.PI*u)+(fire?.16:.04)*u,earth?.235:.165,hair,.084)
    }
    {
      // Different cuts preserve identity at gameplay distance: soft gaiter, folded
      // scarf, rigid shop mask, and a narrow racing half-mask.
      function cloth(u:number,v:number,gap=0):P{
        const a=(u-.5)*2.92,side=Math.abs(Math.sin(a)),high= -.42+.50*side+.11*Math.cos(2*a)
        const low=-3.30+.98*side, y=mix(low,high,v)
        return point(a,y,.18+.37*gauss(a,.65)*gauss(y+1.23,1.4)+gap)
      }
      const fabric=['#dbd9dc','#216f78','#494552','#482d3d'][i]
      add(surface(48,16,(u,v)=>cloth(u,v),true),fabric)
      // Roll the edges back into the face and wrap the retaining strap behind the ears.
      for(const v of [0,1]){
        add(surface(40,3,(u,k)=>cloth(u,v,-.25*k),v===0),fabric)
        pipe(Array.from({length:19},(_,j)=>cloth(j/18,v,.025)),.065,shirts[i])
      }
      for(const s of [-1,1]){
        add(surface(28,3,(u,v)=>point(s*(1.45+1.52*u),-.77-.33*Math.sin(Math.PI*u)+.41*v,.125),s>0),fabric)
        // Each shaped panel follows the changing radius of the cheek.
        const panel=(start:number,end:number,base:(u:number)=>number,w:(u:number)=>number,gap:number,col:string)=>{
          add(surface(26,4,(u,v)=>cloth(.5+s*mix(start,end,u),base(u)+v*w(u),gap),s>0),col)
        }
        if(air){
          panel(.065,.47,u=>.28+.39*u,u=>.24*Math.sin(Math.PI*u)**.65,.097,'#f7f1e7')
          for(let j=0;j<2;j++)panel(.11+.04*j,.425,u=>.33+.19*j+.27*u,u=>.106*Math.sin(Math.PI*u)**.65,.13,'#586370')
        }else if(water){
          for(let j=0;j<2;j++){
            const arc=(u:number)=>.17+.27*j+.27*u+.09*Math.sin(Math.PI*u)
            const w=(u:number)=>.23*Math.sin(Math.PI*u)**.66
            panel(.018+j*.044,.480,arc,w,.098+j*.035,j?'#39969e':'#33878e')
            panel(.018+j*.044,.480,u=>arc(u)+w(u)*.78,u=>w(u)*.22,.14+j*.035,j?'#a9e1d9':'#76cec9')
          }
        }else if(earth){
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
          panel(.070,.48,u=>.23+.30*u,u=>.37*Math.sin(Math.PI*u)**.75,.088,'#682f43')
          for(let k=0;k<3;k++){
            const line=(u:number)=>.18+.18*k+.33*u+.05*u*u
            panel(.075+k*.047,.325+k*.055,line,u=>.112*Math.sin(Math.PI*u)**.72,.12,'#f06157')
            panel(.080+k*.047,.25+k*.055,u=>line(u*.72)+.02,u=>.037*Math.sin(Math.PI*u),.135,'#ffab72')
          }
        }
      }
    }
  // Close-fitting, continuous cap with a shaped hairline instead of a separate ball on the forehead.
  function cap(u:number,v:number,gap=0):P{
    const a=(u-.5)*Math.PI*2,front=Math.max(0,Math.cos(a)),side=Math.abs(Math.sin(a))
    const part=air?-.16*Math.cos(5*a+.4):water?-.28*Math.sin(2*a+.48):fire?-.34*Math.sin(2*a-.3):.02
    const hairline=-.59+2.47*front**.64+.16*side-.24*gauss(side-.77,.14)*front+part*front
    const y=mix(hairline,4.0,v)
    return point(a,y,.14+.14*Math.sin(Math.PI*v)+gap)
  }
  add(surface(72,22,cap,true),earth?'#54434a':hair)
  // Broader ink shapes follow the swept hairline, catching the upper band of light.
  for(const side of [-1,1]){
    for(let j=0;j<(earth?0:3);j++){
      const start=.5+side*(.092+.062*j)
      add(surface(4,25,(u,v)=>{
        const a=start+side*(.16*v+.012*Math.sin(Math.PI*v)*(u-.5))
        return cap(a,.085+.75*v,.052)
      },true),j===1?'#50404b':'#403542')
    }
    if(!earth){
      const x=sx*side*2.69
      ell([x,h+.29,-.54],[.56,.98,.81],hair,[.23,0,-side*.28])
    }
  }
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
    // Group the twists into broad, swept-back locks with tapered tips.
    for(let j=0;j<10;j++){
      const a=(j/10)*Math.PI*2+.43, x=Math.sin(a),z=Math.cos(a),k=j%3
      const root:P=[x*1.49,h+2.86+.24*z,z*1.36-.32]
      const mid:P=[x*2.07+.20,h+3.93+.23*k,z*1.83-.79]
      const end:P=[x*(2.66+.13*k)+.54,h+4.10+.33*k+.27*z,z*2.05-1.52]
      ell(mid,[.67,.96,.71],j%4?hair:'#41333c',[.11,-.26,-.32*x])
      pipe([root,mid,end],.51,hair);ell(end,[.51,.48,.51],hair)
    }
  }else if(water){
    bind('Hair');ell([0,h+2.48,-3.23],[1.56,1.27,1.45],'#e9dfd4')
    for(let j=0;j<3;j++){
      bind(['Hair','Puff1','Puff2'][j]);const x=-j*.92,y=h+3.37-j*4.17,z=-5.92-j*2.22,r=3.19+j*.13
      ell([x,y,z],[r,r*1.04,r*.97],hair,[.08,.14,.20])
      for(const a of [.15,1.9,3.65]){
        const pts:P[]=Array.from({length:7},(_,k)=>{const t=.42+k*.18,phi=a+.1*k;return [x+r*Math.sin(t)*Math.cos(phi),y+r*1.045*Math.cos(t),z+r*.97*Math.sin(t)*Math.sin(phi)]})
        pipe(pts,.09,'#4b4054')
      }
    }
  }else{
    bind('Hair')
    ell([0,h+2.6,-2.92],[1.51,1.28,1.22],'#efe2d6')
    for(let j=0;j<7;j++){
      const a=j*2.399,x=Math.sin(a),y=Math.cos(a)
      const curve=new T.CatmullRomCurve3([new T.Vector3(x*.52,h+2.74+y*.46,-3.34),new T.Vector3(x*1.9,h+3.94+y*1.13,-5.84),new T.Vector3(x*2.92,h+4.14+y*2.17,-8.83),new T.Vector3(x*4.18,h+3.34+y*3.05,-10.80-j%3)])
      const strand=(u:number,v:number,gap=0):P=>{
        const c=curve.getPoint(v),r=.05+(1-v)**.63*(.62+.61*Math.sin(Math.PI*v))
        const th=u*Math.PI*2
        return [c.x+(r+gap)*Math.cos(th),c.y+(r*.73+gap)*Math.sin(th),c.z]
      }
      add(surface(12,16,strand),hair)
      if(j%2===0)add(surface(5,14,(u,v)=>strand(.12+.14*u,.32+.66*v,.035)), '#c83a48')
    }
  }
}

export function maskPalette(model:ReturnType<ReturnType<typeof celSculpt>['finish']>,i:number){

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
