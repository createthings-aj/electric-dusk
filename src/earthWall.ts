import type { Ramp } from './surfaces'
import * as T from 'three'

// Sample a leaning outcrop on the same fine grid as the fighter sculptures.
// Only exposed faces are emitted. Cached geometry is shared across casts.
const cell = .078
const columns = 59, rows = 34, depth = 15
const baseColors = ['#795946','#89674f','#8e7059','#765d4d','#967258','#826651']
const faces = [
  {n:[1,0,0], c:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},
  {n:[-1,0,0],c:[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]},
  {n:[0,1,0], c:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]},
  {n:[0,-1,0],c:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},
  {n:[0,0,1], c:[[1,0,1],[1,1,1],[0,1,1],[0,0,1]]},
  {n:[0,0,-1],c:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]},
]
function quarry(seed:number) {
  const cells = new Uint8Array(columns*rows*depth)
  const index=(x:number,y:number,z:number)=>(y*columns+x)*depth+z
  function noise(x:number,y:number,z:number) {
    const n=Math.sin(x*12.9898+y*78.233+z*31.719+seed*5.41)*43758.5453
    return n-Math.floor(n)
  }
  const seams=[-2.35,-1.70,-.94,-.45,.24,1.04,1.51,2.38]
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++){
    const x=(i+.5-columns/2)*cell,y=(j+.5)*cell
    const cut=x-.19*(y-1)+.09*Math.sin(y*3.2+seed)
    const slab=seams.findIndex(s=>s>cut)-1
    if(slab<0)continue
    const crack=Math.min(cut-seams[slab],seams[slab+1]-cut)
    const bed=y+.25*x+.115*Math.sin(2.75*x+seed)+.016*Math.sin(x*15)
    const strata=Math.floor(bed/.35)
    const flake=bed/.35-strata
    const crest=2.20+.17*Math.sin(slab*6.7+seed)+.13*Math.cos(6*x+seed)+Math.min(.16,crack)*.78
    const edge=2.18-.19*(y/2.45)+.085*Math.sin(4*y+seed)
    if(Math.abs(x)>edge || y>crest-Math.max(0,.11-crack)*1.85)continue
    const axis=.045*Math.sin(2.6*x+1.5*y)+.035*Math.sin(slab*4+seed)
    const shoulder=.28+.17*Math.exp(-y*2)+.045*Math.cos(4*x-y*2)
    for(let k=0;k<depth;k++){
      const z=(k+.5-depth/2)*cell-axis
      const split=Math.max(0,1-crack/.11)*.18
      const layer=.038*Math.sin(strata*2.8+slab+Math.sign(z))+(flake<.20?-.051:.015)
      const radius=shoulder+layer-split - Math.max(0,y-crest+.22)*.38
      if(Math.abs(z)>radius+.017*noise(i,j,k))continue
      cells[index(i,j,k)] = (slab*2+Math.abs(strata+12))%baseColors.length+1
    }
  }
  // Fallen wedges gather at the toes of the principal fractures.
  for(let fragment=0;fragment<19;fragment++){
    const cx=(noise(fragment,1,4)-.5)*4.32
    const cz=(fragment%2?1:-1)*(.28+.20*noise(fragment,7,3))
    const radius=.12+.23*noise(fragment,5,2)
    for(let j=0;j<5;j++)for(let i=0;i<columns;i++)for(let k=0;k<depth;k++){
      const dx=((i+.5-columns/2)*cell-cx)/radius, dz=((k+.5-depth/2)*cell-cz)/radius
      const h=(j+.5)*cell
      if(dx*dx+1.6*dz*dz<1 && h<radius*(.78-.39*dx-.24*Math.abs(dz)))
        cells[index(i,j,k)] = fragment%baseColors.length+1
    }
  }
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[]
  const tint=new T.Color()
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)for(let k=0;k<depth;k++){
    const stone=cells[index(i,j,k)]
    if(!stone)continue
    for(const {n,c} of faces) {
      const x=i+n[0],y=j+n[1],z=k+n[2]
      if(x>=0 && x<columns && y>=0 && y<rows && z>=0 && z<depth && cells[index(x,y,z)])continue
      const start=positions.length/3
      tint.set(baseColors[stone-1]).multiplyScalar((.91+.12*noise(i,j,k))*(n[1]>.5?1.19:n[1]<0?.71:1))
      for(const [u,v,w] of c){
        positions.push((i+u-columns/2)*cell,(j+v)*cell,(k+w-depth/2)*cell)
        normals.push(...n);colors.push(tint.r,tint.g,tint.b)
      }
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  return g
}
export function rockWallPool(scene:T.Scene) {
  const pool=[quarry(1),quarry(2),quarry(3)]
  const rise={value:1}
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.99})
  material.onBeforeCompile=shader=>{
    shader.uniforms.wallRise=rise
    shader.vertexShader='uniform float wallRise;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.y=max(0.,position.y-(1.-wallRise)*(2.55+.12*sin(position.x*4.)));')
  }
  const wall=new T.Mesh(pool[0],material)
  const slab=new T.Mesh(pool[1],material)
  scene.add(slab)
  slab.visible=false
  wall.visible=false
  scene.add(wall)
  return (w?:{x:number;z:number;w:number;d:number;top:number;base:number;ramp?:Ramp})=>{
    wall.visible=!!w
    slab.visible=!!w?.ramp
    if(!w)return
    rise.value=Math.min(1,(w.top-w.base)/2.45)
    wall.geometry=pool[Math.abs(Math.floor(7*w.x+13*w.z))%pool.length]
    wall.position.set(w.x,w.base,w.z)
    wall.rotation.y=w.w<w.d?Math.PI/2:0
    wall.scale.x=Math.max(w.w,w.d)/4.2
    if(w.ramp){
      const r=w.ramp,t=r.fold
      const run=.62+(3.45-.62)*t,height=2.45+(1.86-2.45)*t,start=-.31+(-1.55+.31)*t
      slab.position.set(r.x+r.dx*start,w.base,r.z+r.dz*start)
      slab.rotation.set(Math.atan2(run,height),Math.atan2(r.dx,r.dz),0,'YXZ')
      slab.scale.set(2.85/4.2,Math.hypot(run,height)/2.45,.85)
    }
  }
}
