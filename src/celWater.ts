import { maskedHead, maskPalette } from './celHeads'
import * as T from 'three'
import { celSculpt, retint, ring } from './celSculpt'
import { waterFace, waterTrousers, waterVisor } from './waterTailoring'

// Measurements are in the design rig's bind-space units, 35 mm per unit.
export function waterIllustration(suit:T.SkinnedMesh,refined:boolean,masked=false) {
  const sculpt=celSculpt(suit,refined),{add,bind,ell,box,pipe,loft,finish,setPattern,setZone,setWarp}=sculpt
  const ink='#211e32', cloth='#373246', fold='#554a60', light='#827385', sole='#fff1db', white='#ffefdc'
  const aqua='#0bb9bf', bright='#45e9df', deep='#08727e', skin='#bf8055', lip='#894843', hair='#282331'
  const head=48.25
  // Deep-sea trousers set Water apart from the others' dark purple-greys.
  const sea=(c:string)=>retint(c,203,.3)
  bind('Hips')
  loft([[22.9,0,0,4.6,3.3],[24,0,0,5.8,3.75],[26.5,0,0,5.65,3.65],[27.5,0,0,4.9,3.1]],sea(cloth))
  pipe(ring(0,26.2,0,5.78,3.78,22),.16,aqua)
  loft([[26,0,0,5.73,3.72],[27.5,0,0,5.25,3.47]],ink)
  box([0,26.75,3.66],[1.38,1.02,.25],light);box([0,26.75,3.82],[.72,.5,.12],ink)
  for(const x of [-3.7,3.7]){box([x,26.64,2.91],[.70,1.70,.28],fold,[0,x*.09,0]);ell([x,27.12,3.11],[.20,.20,.12],sole)}
  bind('Spine')
  loft([[26.9,0,0,4.45,2.85],[28.9,0,0,3.3,2.5],[30.8,0,0,3.15,2.55],[34.8,0,0,3.9,2.95],[36,0,0,4.3,2.95]],skin)
  pipe([[.28,30,.0+2.85],[.1,29.65,2.82],[.23,29.4,2.84]],.09,lip)
  bind('Chest')
  loft([[34.25,0,0,4.12,3.19],[34.8,0,0,4.38,3.31],[36.6,0,.1,5.23,3.67],[39.4,0,.07,5.63,3.66],[41.2,0,0,5.15,3.05],[42.1,0,0,3.48,2.75]],cloth)
  loft([[34.15,0,0,4.16,3.22],[34.8,0,0,4.42,3.38]],ink)
  for(const s of [-1,1]){
    pipe([[s*3.9,41.3,-1.95],[s*3.8,41.8,.8],[s*3.7,40.8,2.5],[s*2,39.1,3.55],[-s*.9,37.4,3.68],[-s*3.65,35.35,2.38]],.58,white)
    pipe([[s*4.5,40.9,-1.43],[s*3.9,41.05,1.5],[s*2.1,38.7,3.71]],.13,light)
  }
  loft([[40.9,0,-.15,3.1,2.7],[42,0,-.15,3.33,2.68],[43.95,0,-.28,2.85,2.4]],ink)
  pipe([[-2.84,43.82,-.34],[-2.33,43.73,1.36],[0,43.78,2.19],[2.33,43.73,1.36],[2.84,43.82,-.34]],.13,light)
  if(masked)maskedHead(sculpt,1)
  else {
  bind('Neck');ell([0,44.25,0],[1.76,2.72,1.7],skin)
  bind('Head')
  if (refined) waterFace(head,add)
  else {
  loft([[head-3.32,0,.74,.65,.88],[head-2.93,0,.52,1.44,1.7],[head-2.10,0,.26,2.17,2.38],[head-.7,0,.06,2.81,2.83],[head+.63,0,-.02,2.98,2.99],[head+2.1,0,-.12,2.82,2.87],[head+3.14,0,-.2,1.91,2.06],[head+3.5,0,-.3,.46,.65]],skin)
  ell([0,head-.59,2.77],[.47,.78,.53],skin);ell([0,head-.96,3.03],[.59,.32,.49],skin)
  pipe([[-.89,head-1.76,2.58],[-.38,head-1.68,2.82],[-.08,head-1.73,2.91],[.18,head-1.69,2.90],[.57,head-1.73,2.76],[.88,head-1.67,2.60]],.12,lip)
  pipe([[-.73,head-1.81,2.64],[-.29,head-1.85,2.84],[.17,head-1.85,2.86],[.73,head-1.76,2.66]],.055,'#58353c')
  ell([0,head-2.00,2.70],[.54,.12,.16],'#d59974')
  for (const h of [-1,1]) ell([h*.31,head-1.075,3.34],[.115,.072,.075],'#825443')
  }
  ell([0,head+1.85,-.46],[3.03,2.09,2.98],hair)
  for(const s of [-1,1]){
    ell([s*2.94,head-.31,-.02],[.55,.83,.49],skin)
    ell([s*2.72,head+.55,-.36],[.59,1.23,1.48],hair,[.14,0,-s*.26]);
    pipe([[s*2.78,head+1.45,1.13],[s*2.95,head+.93,.71],[s*2.97,head+.41,.64]],.17,'#473849');
    const q=s*3.03;pipe([[q,head-1,.17],[q,head-2.34,.17],[q,head-2.38,-.96],[q,head-1.01,-.96],[q,head-1,.17]],.14,white)
    if(!refined)pipe([[s*2.9,head+.38,1.07],[s*2.77,head+.95,1.8],[s*2.33,head+1.15,2.2],[s*1.16,head+1.1,2.78]],.16,hair)
    // A wraparound visor built as a bent shell, including a bright reflection stripe.
    const panel=(xs,ys,zs,heights,col)=>{
      const p=[],ix=[];for(let j=0;j<xs.length;j++){p.push(s*xs[j],head+ys[j]-heights[j],zs[j],s*xs[j],head+ys[j]+heights[j],zs[j]);if(j){const k=2*j;ix.push(k-2,k,k-1,k-1,k,k+1)}}
      if(s<0)ix.reverse();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();add(g,col)
    }
    if (!refined) {
    panel([.12,.85,2.15,3.13,3.14],[.42,.4,.52,.65,.65],[3.22,3.26,2.88,1.78,-.62],[.60,.87,.86,.62,.34],ink)
    panel([.25,.86,2.14,2.99],[.41,.42,.52,.64],[3.29,3.34,2.96,2.02],[.47,.66,.64,.43],aqua)
    panel([1.70,2.12,2.96],[.51,.53,.64],[3.125,2.985,2.07],[.58,.57,.37],'#06909d')
    panel([1.01,1.27],[.47,.48],[3.35,3.28],[.62,.6],'#bbffff')
    pipe([[s*.18,head+.94,3.24],[s*1.4,head+1.2,3.13],[s*2.47,head+1.2,2.66]],.083,white)
    }
    for(let k=0;k<3;k++)pipe([[s*(.45+k*.58),head+3.58-k*.13,-.5],[s*(1.25+k*.49),head+3.05-k*.24,-1.68],[s*(1.57+k*.43),head+2.4-k*.25,-2.67]],.11,'#524558')
  }
  if (refined) waterVisor(head,add,pipe)
  else box([0,head+.53,3.23],[.65,.36,.27],ink)
  bind('Hair');ell([0,50.6,-3.65],[1.72,1.6,1.6],white)
  for(let k=0;k<3;k++){
    bind(['Hair','Puff1','Puff2'][k]);const x=-.95*k,y=51.65-k*4.15,z=-6.12-k*2.18,r=3.32+k*.10
    ell([x,y,z],[r,r*1.04,r*.94],hair,[.13,.14,.22])
    for(const a of [.63,1.68,2.48]){
      const ps=[];for(let q=0;q<9;q++){const th=.40+q*.13,az=a+q*.10
        ps.push([x+r*1.012*Math.sin(th)*Math.cos(az),y+r*1.046*Math.cos(th),z+r*.953*Math.sin(th)*Math.sin(az)])}
      pipe(ps,.105,a===1.68?'#716176':'#48394f')
    }
    for(let j=0;j<3;j++){const a=j*2.11+.64;ell([x+r*.46*Math.cos(a),y+.54,z+r*.45*Math.sin(a)],[r*.60,r*.76,r*.60],j===0?'#342b3c':hair,[.1,a,.3])}
    for(const side of [-1,1]){
      pipe([[x+side*r*.94,y+.14,z+.5],[x+side*r*.80,y+r*.45,z+r*.47],[x+side*r*.45,y+r*.72,z+r*.55],[x+side*r*.12,y+r*.92,z+r*.31]],.12,'#53465d')
    }
    pipe([[x-r*.74,y+r*.37,z+r*.39],[x-r*.34,y+r*.78,z+r*.52],[x+r*.12,y+r*.91,z+r*.30]],.12,'#625269')
  }
  }
  for(const s of [-1,1]){
    const side=s===1?'L':'R',x=s*5.23,armY=40.6
    setPattern(2,'#35d6cf')
    setWarp(v=>{if(v.y<18){const t=(18-v.y)/18,k=1+.62*t*t;v.x=x+(v.x-x)*k;v.z*=k}if(v.y<6)v.y=Math.max(.45,v.y-.32*v.z*(6-v.y)/6)})
    if (refined) waterTrousers(s,(g:T.BufferGeometry,c:string,...r:unknown[])=>add(g,sea(c),...r),(p:number[][],r:number,c:string)=>pipe(p,r,sea(c)),bind)
    else {
    bind('Thigh_'+side)
    loft([[13.9,x,.16,4.39,4.10,1],[15.9,x+s*.19,.15,4.78,4.28,.6],[20,x+s*.32,0,4.61,4.11,.1],[23.8,x-s*.27,0,4.34,3.98,-.4],[25.55,x-s*.7,0,3.66,3.53,-.7]],cloth,{fold:.085})
    pipe([[x+s*1.3,24.4,3.53],[x+s*.85,21.1,4.11],[x+s*.18,17.7,4.35],[x-s*.56,14.2,4.14]],.47,white)
    box([x+s*3.92,20.8,.5],[1.25,6.3,3.85],ink,[0,0,-s*.09]);box([x+s*4.46,21.0,.55],[.75,5.7,3.55],cloth,[0,0,-s*.09]);box([x+s*4.87,22.5,.53],[.23,.75,3.6],white,[0,0,-s*.09])
    pipe([[x+s*2.6,23.4,2.96],[x+s*3.61,22.2,2.55],[x+s*3.86,21.75,2.22]],.115,light)
    bind('Shin_'+side)
    loft([[5.55,x,-.14,2.1,2.12,-1.8],[6.7,x,-.23,3.30,3.48,-1.5],[8.2,x-s*.24,0,4.03,3.82,-.8],[10.5,x-s*.4,.11,4.35,4.01,-.3],[14.4,x,.15,4.44,4.1,.95]],cloth,{fold:.105})
    pipe([[x-s*.57,14.05,4.12],[x-s*1.07,11.7,3.96],[x-s*.78,9.55,3.91],[x-s*1.35,7.56,3.17]],.44,white)
    loft([[4.05,x,0,1.68,1.62],[5.78,x,0,2.1,2.05],[6.22,x,0,2.03,2.16]],ink)
    pipe([[x+s*3.43,10.6,2.14],[x+s*2.75,9.2,2.81],[x+s*1.51,8.37,3.39]],.14,fold)
    }
    setPattern(0)
    setWarp(null)
    bind('Foot_'+side)
    setZone({at:[x,0,1.2],scale:[1.5,1.65,1.42]})
    loft([[.12,x,1.05,2.19,4.19],[.56,x,1.26,2.47,4.55],[1.05,x,1.32,2.46,4.58]],ink)
    loft([[.64,x,1.35,2.49,4.53],[1.4,x,1.39,2.43,4.55],[1.69,x,1.40,2.32,4.39]],sole)
    loft([[1.47,x,1.28,2.31,4.37],[2.25,x,1.32,2.21,4.13],[2.84,x,.75,2.08,3.7],[3.78,x,-.42,1.95,2.67],[4.82,x,-.66,1.86,2.05]],aqua)
    ell([x,2.05,3.94],[1.75,.57,1.55],white);ell([x,3.46,1.32],[1.33,1.31,1.89],ink,[-.32,0,0])
    for(let j=0;j<3;j++)pipe([[x-1.16,4.42-j*.43,1.1+j*.63],[x,4.55-j*.43,1.28+j*.63],[x+1.16,4.42-j*.43,1.45+j*.63]],.16,white)
    for(const h of [-1,1])pipe([[x+h*1.98,2.05,3.10],[x+h*2.09,2.71,1.5],[x+h*1.88,3.87,-.29]],.20,white)
    setZone(null)
    bind('UpperArm_'+side)
    loft([[4.22,armY,0,2.4,2.66],[5.54,armY-.11,0,2.81,2.75],[7.39,armY-.2,0,2.67,2.61],[10.1,armY-.44,0,2.60,2.62],[12.92,armY-.42,0,2.68,2.62]],aqua,{arm:s,fold:.052})
    loft([[4.35,armY,0,2.51,2.69],[5.46,armY-.1,0,2.89,2.85],[6.06,armY-.09,0,2.82,2.85]],cloth,{arm:s})
    loft([[6.05,armY-.09,0,2.86,2.88],[7.10,armY-.15,0,2.82,2.79]],white,{arm:s})
    bind('Forearm_'+side)
    const sleeve=(a)=>{let t=(a-12.7)/6.95;return [a,armY-.48-2.13*t,0,2.73+t*2.16,2.68+t*.91,t*.55]}
    // Bell sleeves opened right up.
    setWarp(v=>{const t=Math.min(1,Math.max(0,(Math.abs(v.x)-13)/6.8));v.y=armY+(v.y-armY)*(1+.6*t);v.z*=1+.6*t})
    loft([12.45,13.5,15.35,17.4,19.59,19.78].map(sleeve),aqua,{arm:s,fold:.067,open:true})
    for(const [a,b] of [[15.91,16.58],[17.4,18.15]])loft([a,b].map(v=>{let row=sleeve(v);row[3]+=.065;row[4]+=.065;return row}),white,{arm:s,fold:.067})
    const cuff=sleeve(19.78)
    const inner=[...cuff];inner[0]=19.65;inner[3]*=.94;inner[4]*=.94
    const cone=[...inner];cone[0]=15.2;cone[1]=armY-.6;cone[3]=1.78;cone[4]=1.7
    loft([cuff,inner,cone],deep,{arm:s,fold:.067,open:true})
    setWarp(null)
    ell([s*18.1,armY,0],[2.4,.83,1.06],skin)
    for(const u of [-1,1])pipe([[s*13.1,armY-.15,2.56*u],[s*14.6,armY-.78,2.75*u],[s*15.45,armY-1.63,2.86*u]],.12,deep)
    bind('Hand_'+side)
    setZone({at:[s*19.6,armY,0],scale:[1.45,1.45,1.45]})
    ell([s*21.0,armY,0],[1.78,.65,1.46],skin)
    for(let j=0;j<5;j++){const thumb=j===4,z=thumb?1.48:1.42-j*.94,x0=thumb?20.43:22.17,L=[2.65,2.91,2.50,1.97,1.95][j]
      bind(['Index','Middle','Ring','Little','Thumb'][j]+'_'+side)
      const end=[s*(x0+L),armY-.29,z+(thumb?1.55:(1.3-j)*.29)]
      pipe([[s*x0,armY,z],[s*(x0+L*.55),armY-.06,z+(thumb?1.0:0)],end],thumb?.38:.34,skin);ell(end,[.34,.32,.33],skin)
    }
    setZone(null)
  }
  return masked?maskPalette(finish(),1):finish()
}
