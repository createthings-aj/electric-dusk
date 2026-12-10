import * as T from 'three'

type Row = readonly number[]
function interpolate(rows:Row[], y:number) {
  const top=rows.findIndex(row=>row[0]>=y)
  if(top<=0)return top<0?rows[rows.length-1]:rows[0]
  const a=rows[top-1], b=rows[top], t=(y-a[0])/(b[0]-a[0])
  return a.map((value,i)=>T.MathUtils.lerp(value,b[i],t))
}
let detail=1
/** Scales the density of the larger curved surfaces (8 or more steps) for a far-distance build; 1 is the full model. */
export function setDetail(k:number){detail=k}
const steps=(n:number)=>n<8?n:Math.max(8,Math.round(n*detail))
export function surface(uCount:number,vCount:number,point:(u:number,v:number)=>number[],flip=false) {
  uCount=steps(uCount);vCount=steps(vCount)
  const pos:number[]=[], index:number[]=[]
  for(let j=0;j<=vCount;j++)for(let i=0;i<=uCount;i++){
    pos.push(...point(i/uCount,j/vCount))
    if(i && j){
      const k=j*(uCount+1)+i, a=k-uCount-2,b=a+1,c=k-1
      index.push(...(flip?[a,b,c,b,k,c]:[a,c,b,b,c,k]))
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setIndex(index);geometry.computeVertexNormals()
  return geometry
}
const bump=(x:number,y:number,rx:number,ry:number)=>Math.exp(-(x*x/(rx*rx)+y*y/(ry*ry)))

export function waterFace(head:number,add:any) {
  // The forehead, cheekbones, nose, philtrum and chin share one continuous skin.
  const rows=[
    [-3.3,.25,.44,1.08],[-3.12,.91,1.24,.68],[-2.8,1.48,1.85,.43],[-2.32,1.96,2.28,.28],
    [-1.73,2.43,2.57,.17],[-1.1,2.73,2.77,.08],[-.44,2.93,2.91,.02],[.55,2.99,2.98,-.02],
    [1.57,2.94,2.88,-.08],[2.48,2.71,2.64,-.15],[3.12,2.08,2.02,-.18],[3.56,.38,.51,-.22],
  ]
  function front(x:number,y:number) {
    const [,width,depth,center]=interpolate(rows,y)
    const base=center+depth*Math.sqrt(Math.max(0,1-(x/width)**2))
    return base+.43*bump(x,y+.30,.53,1.12)+.66*bump(x,y+.91,.65,.47)
      +.17*bump(Math.abs(x)-.46,y+1.00,.29,.25)+.12*bump(Math.abs(x)-1.60,y+.61,1.0,.62)
      -.10*bump(Math.abs(x)-1.27,y-.40,1.0,.54)+.13*bump(x,y+1.69,1.15,.42)
      +.12*bump(x,y+2.72,1.13,.40)
  }
  add(surface(80,62,(u,v)=>{
    const y=-3.30+6.86*v,a=u*2*Math.PI, [,width,depth,center]=interpolate(rows,y),x=width*Math.cos(a)
    return [x,head+y,Math.sin(a)>0?front(x,y):center+depth*Math.sin(a)]
  }),'#bd805c')
  add(surface(24,2,(u,v)=>{
    const x=(u*2-1)*.85
    const y=-1.77+.055*x+.035*x*x+(v-.5)*.073*Math.sin(Math.PI*u)
    return [x,head+y,front(x,y)+.052]
  },true),'#88574e')

}

export function waterTrousers(s:number,add:any,pipe:any,bind:any) {
  const side=s>0?'L':'R'
  const rows=[
    [4.68,5.16,-.05,1.62,1.68],[5.26,5.17,-.04,1.72,1.78],[5.84,5.18,-.07,1.94,1.97],[6.56,5.26,-.10,2.79,2.85],
    [7.53,5.48,-.23,3.94,3.81],[8.69,5.72,-.28,4.48,4.13],[10.24,5.78,-.23,4.69,4.23],
    [12.52,5.77,-.09,4.90,4.29],[14.5,5.68,.10,5.10,4.55],[17.7,5.56,.22,5.23,4.67],
    [20.3,5.37,.13,5.03,4.61],[22.62,4.98,-.01,4.55,4.28],[24.46,4.29,-.03,3.86,3.84],[25.76,3.46,-.10,3.02,3.42],[26.5,2.62,-.10,2.84,3.21],
  ]
  // Opposed diagonal folds gather at the cuff. A long outer pleat starts at the waistband.
  function point(y:number,a:number,offset=0){
    const [,x,z,w,d]=interpolate(rows,y),theta=a*s, gather=Math.exp(-((y-8.5)**2)/18)
    const spiral=theta*3.0+y*.165
    const pleat=.28*Math.cos(spiral)-.40*Math.exp(-5.7*(1-Math.cos(spiral-.36)))
    const cross=theta*1.8+y*(.90+.17*Math.sin(theta))
    const radius=pleat+gather*(.48*Math.cos(cross)-.37*Math.exp(-4.2*(1-Math.cos(cross-.42))))+offset
    return [s*x+(w+radius)*Math.cos(a),y,z+(d+radius)*Math.sin(a)]
  }
  bind('Thigh_'+side)
  add(surface(48,44,(u,v)=>point(4.68+21.82*v,2*Math.PI*u)),'#403849')
  // Tapered shadow planes follow the fabric around the knee. Their widths grow
  // where the material bunches and vanish at the tension point.
  function drape(y0:number,y1:number,a0:number,a1:number,width:number,shade:string,bend:number) {
    add(surface(3,24,(u,v)=>{
      const y=T.MathUtils.lerp(y0,y1,v),taper=Math.sin(Math.PI*v)**.68
      const a=T.MathUtils.lerp(a0,a1,v)+bend*Math.sin(Math.PI*v)+(u-.5)*width*taper
      return point(y,a,.086)
    }),shade)
  }
  const mirror=(a:number)=>s>0?a:Math.PI-a
  drape(7.3,12.3,mirror(1.83),mirror(1.03),.27,'#302a3a',s*.26)
  drape(8.1,13.9,mirror(.77),mirror(1.32),.20,'#594c5c',-s*.15)
  drape(11.5,19.2,mirror(2.18),mirror(1.44),.18,'#534758',-s*.24)
  drape(15.4,24.4,mirror(2.20),mirror(1.75),.19,'#312c3a',s*.19)
  drape(6.2,8.8,mirror(1.27),mirror(1.95),.22,'#635568',s*.14)
  for(const a of [-1.90,-.90])drape(7.1,13.8,mirror(a),mirror(a-.57),.21,'#302a39',s*.13)
  function trim(y:number,offset:number){
    const t=(y-6)/20
    // Bias the stripe around the outer calf and broaden it above the knee.
    const a=1.58-s*(.28+.31*Math.sin(t*3.35)-.39*Math.cos(t*4.2))
    return point(y,a+offset,.067)
  }
  add(surface(4,49,(u,v)=>{
    const y=7.06+17.92*v,width=.125+.085*Math.sin(Math.PI*v)
    return trim(y,(u-.5)*2*width)
  }),'#f4e7d8')
  // Front pocket panels drape over the curved thigh with a visible flap and snap.
  function pocket(u:number,v:number,lift:number) {
    const a=(s>0?.72:Math.PI-.72)-s*(u-.5)*.91
    const y=18.20+5.72*v+.56*(u-.5)-.34*Math.sin(Math.PI*u)*(1-v)**4
    return point(y,a,lift)
  }
  add(surface(14,15,(u,v)=>pocket(u,v,.19),s>0),'#2d293a')
  add(surface(14,12,(u,v)=>pocket(.045+u*.91,.04+v*.88,.26),s>0),'#4e4557')
  add(surface(14,5,(u,v)=>pocket(u,.69+.31*v,.38),s>0),'#574c5e')
  add(surface(10,3,(u,v)=>pocket(.14+.67*u,.70+.06*v,.41),s>0),'#e8dccc')
  for(const u of [.12,.89]){const q=pocket(u,.84,.42);add(new T.SphereGeometry(1,10,7),'#d5d0c3',q,[.14,.15,.14])}
  // A short woven tab breaks up the pocket flap and moves with the thigh.
  const tab=(u:number,v:number)=>pocket(.13+.12*u,.18+.53*v,.36)
  add(surface(4,8,tab,s>0),'#d0c5bc')
  add(surface(4,5,(u,v)=>pocket(.132+.117*u,.27+.055*v,.38),s>0),'#574957')
  // A narrow running stitch gives the pocket an edge without outlining every fold.
  for(const u of [.075,.94])add(surface(2,10,(t,v)=>pocket(u+t*.012,.14+.48*v,.30),s>0),'#807383')
  for(const y0 of [6.02,6.3]) {
    const points=Array.from({length:29},(_,j)=>point(y0,2*Math.PI*j/28,.043))
    pipe(points,.068,'#6d5f70')
  }
}

export function waterVisor(head:number,add:any,pipe:any) {
  // A single wraparound lens with a low bridge and an inked brow line.
  const lens=(u:number,v:number)=>{
    const a=(u*2-1)*1.42, edge=Math.abs(Math.sin(a)),bridge=Math.exp(-a*a/.036)
    const top=head+1.03+.18*edge, bottom=head-.34+.42*edge+.26*bridge
    return [3.15*Math.sin(a),T.MathUtils.lerp(bottom,top,v),3.38*Math.cos(a)+.08]
  }
  add(surface(54,6,lens,true),'#0bb8bd')
  add(surface(54,2,(u,v)=>{const p=lens(u,.02+.20*v);p[2]+=.022;return p},true),'#129ba5')
  for (const edge of [0,1])pipe(Array.from({length:23},(_,i)=>lens(i/22,edge)),edge ? .075 : .046,'#2b2a38')
  const glint=(u:number,v:number)=>{const p=lens(.60+.040*u+.039*v,.15+.69*v);p[2]+=.047;return p}
  add(surface(3,12,glint,true),'#a5f2e9')
  for(const s of [-1,1]){
    const end=lens(s<0?0:1,.68)
    pipe([end,[s*3.06,head+.72,-.10],[s*3.1,head+.56,-.91]],.115,'#332737')
  }
}
