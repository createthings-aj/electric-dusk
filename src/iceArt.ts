import * as T from 'three'
import type { Match } from './sim'

type Tile = Match['ice'][number]
const cross = [-1,-1,-.83,-.65,-.57,-.20,.18,.54,.65,.84,1,1]
const colors = ['#31768e','#5198ab','#a8dbe1','#d7f5ef','#78c7d2','#509cac',
  '#5daab9','#77c1cb','#c1e9e4','#94d9de','#62b2c1','#397c91'].map(hex=>new T.Color(hex))

// Sections follow the recorded feet and wall normals. A melt splits the ribbon at the missing sample.
export function iceLane(scene: T.Scene) {
  const geometry = new T.BufferGeometry()
  const maxRings = 48*3
  const xyz = new T.Float32BufferAttribute(new Float32Array((maxRings*cross.length+48*26)*3),3).setUsage(T.DynamicDrawUsage)
  const rgb = new T.Float32BufferAttribute(new Float32Array(xyz.count*3),3).setUsage(T.DynamicDrawUsage)
  const triangles = new T.Uint16BufferAttribute(new Uint16Array(maxRings*(cross.length-1)*6+48*96),1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('color',rgb)
  geometry.setIndex(triangles)
  const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.37,side:T.DoubleSide}))
  mesh.frustumCulled=false
  scene.add(mesh)
  let vertices=0,indices=0

  function connected(a:Tile|undefined,b:Tile|undefined) {
    if(!a || !b || b.life-a.life>.095 || Math.abs(a.p.y-b.p.y)>.37)return false
    return a.p.distanceToSquared(b.p)<(a.bank && b.bank ? .54**2 : .95**2)
  }
  function section(tile:Tile, angle:number, end:number) {
    const start=vertices, tangentX=Math.sin(angle), tangentZ=Math.cos(angle)
    const x=tile.p.x+end*.40*tangentX,z=tile.p.z+end*.40*tangentZ
    const phase=x*3.7+z*2.9, grain=Math.sin(x*11.3-z*8.7)
    const melt=Math.min(1,tile.life/.34), bank=tile.bank||0
    const wallSide=-((tile.nx||0)*tangentZ-(tile.nz||0)*tangentX)
    for(let j=0;j<cross.length;j++){
      const u=cross[j],rim=Math.abs(u),toward=Math.max(0,u*wallSide)
      const scallop=.059*Math.sin(phase+u*2.8)+.026*grain
      const width=(.46+scallop*u+.07*toward)*melt*(end?.58:1)
      const radial=u*width, tip=end*(1-rim*rim)*.21
      const outer=j===0 || j===cross.length-1
      const crest=.056+.039*Math.sin(phase*1.43+u*2.3)+.32*toward*bank
      const y=outer ? tile.p.y-bank+.009 : tile.p.y+.023+
        melt*(.024*Math.sin(phase*.8+u*4)+crest*rim*rim*(end?.54:1))
      xyz.setXYZ(vertices,x+radial*tangentZ+tip*tangentX,y,z-radial*tangentX+tip*tangentZ)
      const color=colors[j], value=.94+.055*Math.sin(phase*.63+u)+.035*grain
      rgb.setXYZ(vertices++,color.r*value,color.g*value,color.b*value)
    }
    return start
  }
  function triangle(a:number,b:number,c:number) {
    triangles.array[indices++]=a
    triangles.array[indices++]=b
    triangles.array[indices++]=c
  }
  function cap(row:number) {
    for(let j=1;j<cross.length-1;j++) triangle(row,row+j,row+j+1)
  }
  function connect(a:number,b:number) {
    for(let j=0;j<cross.length-1;j++){
      triangle(a+j,b+j,a+j+1)
      triangle(a+j+1,b+j,b+j+1)
    }
  }
  // Thin forks cross the cloudy blue body where the ice bends under load.
  function fracture(row:number, angle:number, side:number, grain:number) {
    const x=Math.sin(angle),z=Math.cos(angle)
    function mark(col:number, offset:number, width:number) {
      const n=row+col,at=vertices
      for(const sign of [-1,1]){
        xyz.setXYZ(vertices,xyz.getX(n)+x*(offset+sign*width),xyz.getY(n)+.006,xyz.getZ(n)+z*(offset+sign*width))
        const frost=colors[8]
        rgb.setXYZ(vertices++,frost.r,frost.g,frost.b)
      }
      return at
    }
    const outer=mark(side>0?9:2,-.05,.010)
    const joint=mark(side>0?7:4,.045*grain,.007)
    const inner=mark(side>0?5:6,.10+.04*grain,.002)
    connectLine(outer,joint)
    connectLine(joint,inner)
    if(grain>.8)connectLine(joint,mark(side>0?6:5,-.09,.002))
  }
  function connectLine(a:number,b:number) {
    triangle(a,b,a+1)
    triangle(a+1,b,b+1)
  }
  function frostFin(tile:Tile, angle:number, side:number, scale:number, offset:number) {
    const bank=tile.bank||0,fade=Math.min(1,tile.life/.34)
    const tx=Math.sin(angle),tz=Math.cos(angle)
    const x=tile.p.x+side*.37*tz+offset*tx,z=tile.p.z-side*.37*tx+offset*tz
    const y=tile.p.y+.032
    const h=(.10+bank*.30)*scale*fade,w=.11*scale*fade
    const start=vertices
    for(let j=0;j<6;j++){
      const tip=j===5,theta=2*Math.PI*j/5
      const across=tip?side*h*.42:Math.cos(theta)*w
      const along=tip?-h*.66:Math.sin(theta)*w*1.52
      xyz.setXYZ(vertices,x+across*tz+along*tx,y+(tip?h:0),z-across*tx+along*tz)
      const c=colors[tip?8:[1,4,9,5,2][j]]
      rgb.setXYZ(vertices++,c.r,c.g,c.b)
    }
    for(let j=0;j<5;j++)triangle(start+j,start+(j+1)%5,start+5)
  }
  return (tiles:Tile[])=>{
    vertices=indices=0
    let previous=0
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i],before=connected(tiles[i-1],tile),after=connected(tile,tiles[i+1])
      const left=before?tiles[i-1]:tile,right=after?tiles[i+1]:tile
      const angle=before||after?Math.atan2(right.p.x-left.p.x,right.p.z-left.p.z):tile.yaw
      if(!before){previous=section(tile,angle,-1);cap(previous)}
      const middle=section(tile,angle,0)
      connect(previous,middle)
      if(!after){
        const end=section(tile,angle,1)
        connect(middle,end)
        cap(end)
      }
      const grain=Math.sin(tile.p.x*8.3+tile.p.z*6.1)
      if(grain>.52 && tile.life>.28)fracture(middle,angle,Math.sin(tile.p.z*2.9)>0?1:-1,grain)
      if(grain>.08 && tile.bank){
        const side=Math.sign(-(tile.nx||0)*Math.cos(angle)+(tile.nz||0)*Math.sin(angle))||1
        frostFin(tile,angle,side,.55+.72*grain,0)
        if(grain>.72)frostFin(tile,angle,side,.55,-.15)
      }
      previous=middle
    }
    geometry.setDrawRange(0,indices)
    mesh.visible=indices>0
    if(mesh.visible){
      for(const attribute of [xyz,rgb,triangles]){
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0,attribute===triangles?indices:vertices*3)
        attribute.needsUpdate=true
      }
    }
  }
}
