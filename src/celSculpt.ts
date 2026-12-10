import {offset as headOffset,type Shape} from './headProportions'
import * as T from 'three'

/** Moves a dark cloth colour onto another hue (keeps its lightness), so one garment can change colour family. */
export function retint(color:string,hue:number,sat:number){
  const c=new T.Color(color),hsl={h:0,s:0,l:0};c.getHSL(hsl)
  if(hsl.l>.62)return color
  return '#'+c.setHSL(hue/360,Math.min(1,hsl.s+sat),hsl.l).getHexString()
}
/** Points around a horizontal oval, for piping that wraps a garment edge. */
export function ring(cx:number,cy:number,cz:number,rx:number,rz:number,n=16){
  return Array.from({length:n+1},(_,k)=>{const a=k/n*Math.PI*2;return [cx+rx*Math.cos(a),cy,cz+rz*Math.sin(a)]})
}

// Rigs are authored at 35 mm per design unit. Merge the sculpt onto the existing bind skeleton.
/** Fewer sides per section: clothes read as flat panels with hard creases (docs/art/style-brief.md). */
const FACET=.2
/** Drawing-buffer height in pixels, shared by every fighter outline so ink keeps a steady on-screen width. */
export const outlineView={value:720}
/** Rim light shared by every fighter: rgb from the map's sky, a its strength. Set per map in court.ts. */
export const celRim={value:new T.Vector4(1,.86,.8,.3)}
/** Ink width in pixels at gameplay distance; up close the authored width (5.5 mm) is wider and wins. */
const INK_PX=1.7
/** Garment patterns, drawn in the shader from bind-space position: 1 wind streaks, 2 ripples, 3 strata, 4 flames. */
export type Pattern=0|1|2|3|4
export function celSculpt(suit:T.SkinnedMesh,refined:boolean,hipHeight=25) {
  const positions:number[]=[], normals:number[]=[], colors:number[]=[],indices:number[]=[],joints:number[]=[],weights:number[]=[],patterns:number[]=[]
  const headRegions:Record<string,number>={}
  const markHeadRegion=(name:string)=>{headRegions[name]=positions.length/3}
  /** Reshapes the finished head with Profile Studio proportions (zero is the approved head). Head centre in design units. */
  const shapeHead=(centre:number,shape:Shape,air:boolean)=>{
    const r=headRegions
    for(let i=r.face;i<r.end;i++){
      const hairPart=air?Number(i>=r.spikes):i>=r.highBun&&i<r.highBunEnd?2:i>=r.lowBun&&i<r.lowBunEnd?3:0
      const j=i*3,d=headOffset(positions[j]/.035,positions[j+1]/.035-centre,positions[j+2]/.035,i<r.hair,i>=r.lips&&i<r.lipEnd,hairPart,shape)
      for(let a=0;a<3;a++)positions[j+a]+=d[a]*.035
    }
  }
  let pattern=[0,0,0,0]
  /** Everything added after this carries a graphic pattern in `color` (0 switches it off). */
  const setPattern=(type:Pattern,color='#000')=>{const c=new T.Color(color);pattern=[c.r,c.g,c.b,type]}
  let zone:{at:number[],scale:number[]}|null=null
  /** Scales what is added next about a pivot (design units): oversized shoes and gloves. null ends it. */
  const setZone=(z:{at:number[],scale:number[]}|null)=>{zone=z}
  let warp:((v:T.Vector3)=>void)|null=null
  /** Reshapes what is added next, in design units (flares, raked hems, huge collars). null ends it. */
  const setWarp=(w:((v:T.Vector3)=>void)|null)=>{warp=w}
  const skeleton=suit.skeleton
  /**
   * Adds a bone for secondary motion as a child of \`parent\`, at \`pivot\` (design units, bind space), with no
   * rotation of its own. Its inverse bind matrix follows from the parent's, so at rest it changes nothing.
   * The clips never animate it; src/springBones.ts does. Returns its index (an existing bone of that name is reused).
   */
  const addBone=(name:string,parent:string,pivot:number[])=>{
    const found=skeleton.bones.findIndex(b=>b.name===name)
    if(found>=0)return found
    const pi=skeleton.bones.findIndex(b=>b.name===parent);if(pi<0)throw Error(parent)
    const at=new T.Vector3(...pivot).multiplyScalar(.035).applyMatrix4(suit.bindMatrix).applyMatrix4(skeleton.boneInverses[pi])
    const b=new T.Bone();b.name=name;b.position.copy(at);skeleton.bones[pi].add(b)
    skeleton.bones.push(b)
    skeleton.boneInverses.push(new T.Matrix4().makeTranslation(-at.x,-at.y,-at.z).multiply(skeleton.boneInverses[pi]))
    skeleton.boneMatrices=new Float32Array(skeleton.bones.length*16)
    skeleton.boneTexture?.dispose();skeleton.boneTexture=null
    return skeleton.bones.length-1
  }
  let hang:{bone:number,from:number[],top:number,bottom:number}|null=null
  /**
   * What is added next keeps its shape, but below \`top\` its weight passes gradually from the \`from\` bones to a
   * new bone hung at \`pivot\`, all of it by \`bottom\` (design-unit heights): the root stays put and the end swings.
   */
  const setHang=(h:{bone:string,parent:string,from:string[],pivot:number[],top:number,bottom:number}|null)=>{
    hang=h&&{bone:addBone(h.bone,h.parent,h.pivot),from:h.from.map(n=>skeleton.bones.findIndex(b=>b.name===n)),top:h.top,bottom:h.bottom}
  }
  let bone=0
  const bind=(name:string)=>{bone=skeleton.bones.findIndex(b=>b.name===name);if(bone<0)throw Error(name)}
  const chest=skeleton.bones.findIndex(b=>b.name==='Chest'), head=skeleton.bones.findIndex(b=>b.name==='Head')
  let neckRange:number[]|undefined
  const bindNeck=(base:number,middle:number,top:number)=>{bind('Neck');neckRange=[base,middle,top]}
  function add(g:T.BufferGeometry,color:string,at=[0,0,0],scale=[1,1,1],rot=[0,0,0]) {
    const offset=positions.length/3, flat=g,p=flat.attributes.position,n=flat.attributes.normal
    const matrix=new T.Matrix4().compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(...scale)),nm=new T.Matrix3().getNormalMatrix(matrix),rgb=new T.Color(color),v=new T.Vector3()
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(matrix)
      if(zone)for(const k of [0,1,2] as const)v.setComponent(k,zone.at[k]+(v.getComponent(k)-zone.at[k])*zone.scale[k])
      if(warp)warp(v)
      v.multiplyScalar(.035);positions.push(v.x,v.y,v.z);patterns.push(...pattern)
      v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();normals.push(v.x,v.y,v.z)
      colors.push(rgb.r,rgb.g,rgb.b)
      const name=skeleton.bones[bone].name, y=positions[positions.length-2]/.035
      const leg=name.match(/^(Thigh|Shin)_(L|R)$/)
      if(name==='Neck' && neckRange){
        const [base,middle,top]=neckRange,lower=y<=middle
        const t=lower?T.MathUtils.smoothstep(y,base,middle):T.MathUtils.smoothstep(y,middle,top)
        joints.push(lower?chest:bone,lower?bone:head,0,0);weights.push(1-t,t,0,0)
      } else if (refined && leg && y>hipHeight-3) {
        const hips=skeleton.bones.findIndex(b=>b.name==='Hips')
        const t=T.MathUtils.smoothstep(y,hipHeight-3,hipHeight+1)
        joints.push(bone,hips,0,0);weights.push(1-t,t,0,0)
      } else if(leg && (refined || Math.abs(y-14.1)<2.1)){
        const thigh=skeleton.bones.findIndex(b=>b.name==='Thigh_'+leg[2]),shin=skeleton.bones.findIndex(b=>b.name==='Shin_'+leg[2])
        const t=T.MathUtils.smoothstep(y,refined?10.7:12,refined?17.5:16.2)
        joints.push(thigh,shin,0,0);weights.push(t,1-t,0,0)
      }else{joints.push(bone,0,0,0);weights.push(1,0,0,0)}
      if(hang){
        const t=1-T.MathUtils.smoothstep(y,hang.bottom,hang.top),o=joints.length-4
        let moved=0
        if(t>0)for(let k=0;k<4;k++)if(hang.from.includes(joints[o+k])&&weights[o+k]>0){const w=weights[o+k]*t;weights[o+k]-=w;moved+=w}
        if(moved>0){
          let slot=-1
          for(let k=0;k<4;k++)if(weights[o+k]===0){slot=k;break}
          if(slot<0){let k=0;for(let j=1;j<4;j++)if(weights[o+j]<weights[o+k])k=j;slot=k;moved+=weights[o+k]}
          joints[o+slot]=hang.bone;weights[o+slot]=moved
        }
      }
    }
    for(let i=0;i<(flat.index?.count??p.count);i++)indices.push(offset+(flat.index?flat.index.getX(i):i))
    g.dispose()
  }
  const ell=(at,sc,col,rot=[0,0,0])=>add(new T.SphereGeometry(1,7,5),col,at,sc,rot)
  const box=(at,sc,col,rot=[0,0,0])=>add(new T.BoxGeometry(1,1,1),col,at,sc,rot)
  function pipe(points:number[][],radius:number,col:string){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    add(new T.TubeGeometry(curve,Math.max(4,points.length*2),radius,4,false),col)
  }
  // Cross sections carry their own centers, ellipse radii and gentle angular pleats.
  function loft(rows:number[][],col:string,opt:{arm?:number,fold?:number,phase?:number,n?:number,open?:boolean}={}){
    const pos=[],ix=[],n=Math.max(6,Math.round((opt.n??32)*FACET)),arm=opt.arm
    for(const [i,[a,x,z,r,d,roll=0]] of rows.entries()){
      for(let j=0;j<n;j++){
        const th=j*2*Math.PI/n,crease=1+(opt.fold??0)*Math.cos(th*5+roll+(opt.phase??0))
        const u=r*Math.cos(th)*crease,w=d*Math.sin(th)*crease
        pos.push(...(arm?[arm*a,x+u,z+w]:[x+u,a,z+w]))
      }
      if(i)for(let j=0;j<n;j++){
        const b=i*n+j,c=i*n+(j+1)%n;ix.push(b-n,b,c-n,c-n,b,c)
      }
    }
    for(let j=1;j<n-1;j++){ix.push(0,j,j+1);if(!opt.open){let e=(rows.length-1)*n;ix.push(e,e+j+1,e+j)}}
    // The limb's cross section spans Y/Z when the loft axis follows the arm.
    if(arm===1)for(let k=0;k<ix.length;k+=3)[ix[k+1],ix[k+2]]=[ix[k+2],ix[k+1]]
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();add(g,col)
  }
  function finish(){
  let geometry=new T.BufferGeometry()
  for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['skinWeight',weights,4],['celPattern',patterns,4]] as const)geometry.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));geometry.setIndex(indices)
  // Ink follows normals averaged across hard edges, so the outline stays closed at box corners and creases.
  const sum=new Map<string,number[]>(),edge=new Float32Array(normals.length),key=(i:number)=>positions[i*3].toFixed(4)+','+positions[i*3+1].toFixed(4)+','+positions[i*3+2].toFixed(4)
  for(let i=0;i<positions.length/3;i++){const k=key(i),n=sum.get(k)??[0,0,0];n[0]+=normals[i*3];n[1]+=normals[i*3+1];n[2]+=normals[i*3+2];sum.set(k,n)}
  for(let i=0;i<positions.length/3;i++){const n=sum.get(key(i))!,l=Math.hypot(n[0],n[1],n[2])||1;edge[i*3]=n[0]/l;edge[i*3+1]=n[1]/l;edge[i*3+2]=n[2]/l}
  geometry.setAttribute('celEdge',new T.Float32BufferAttribute(edge,3))
  // Flat shading baked per triangle: every triangle gets its own three vertices and its true face normal,
  // facing the same way as the smooth normals it replaces. Screen-space derivatives (the old way) are
  // computed over 2x2 pixel blocks, so pixels along triangle edges took a neighbour's light and speckled.
  // Two triangles that make one four-sided panel share a normal, so a panel reads as one flat face
  // instead of a zig-zag of half-lit triangles.
  geometry=geometry.toNonIndexed()
  {
    const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal') as T.BufferAttribute,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),s=new T.Vector3()
    const count=p.count/3,face=new Float32Array(count*3)
    for(let t=0;t<count;t++){
      const i=t*3
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
      const f=c.sub(b).cross(a.sub(b)).normalize()
      s.set(0,0,0);for(let k=0;k<3;k++)s.add(a.fromBufferAttribute(n,i+k))
      if(f.dot(s)<0)f.negate()
      if(!f.lengthSq())f.copy(s).normalize()
      face[i]=f.x;face[i+1]=f.y;face[i+2]=f.z
    }
    // Panels: consecutive triangles that share an edge of the original mesh and are nearly coplanar.
    for(let t=0;t<count;t++){
      let pair=-1
      if(t+1<count){
        let shared=0
        for(let x=0;x<3;x++)for(let y=0;y<3;y++)if(indices[t*3+x]===indices[t*3+3+y])shared++
        const d=face[t*3]*face[t*3+3]+face[t*3+1]*face[t*3+4]+face[t*3+2]*face[t*3+5]
        if(shared===2&&d>.82)pair=t+1
      }
      for(const q of pair<0?[t]:[t,pair]){
        s.set(face[t*3],face[t*3+1],face[t*3+2])
        if(pair>=0)s.add(a.set(face[pair*3],face[pair*3+1],face[pair*3+2])).normalize()
        for(let k=0;k<3;k++)n.setXYZ(q*3+k,s.x,s.y,s.z)
      }
      if(pair>=0)t++
    }
    geometry.setIndex([...Array(p.count).keys()])
  }
  const material=new T.MeshBasicMaterial({vertexColors:true})
  /** Hit flash: rgb is the flash colour, a how far the fighter is washed toward it (0 = off). */
  const flash={value:new T.Vector4(1,1,1,0)}
  material.userData.flash=flash
  material.onBeforeCompile=shader=>{
    shader.uniforms.celFlash=flash
    shader.uniforms.celRim=celRim
    shader.vertexShader='attribute vec4 celPattern;\nvarying vec4 celPat;\nvarying vec3 celLocal;\nvarying vec3 celView;\nvarying vec3 celNormal;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncelNormal=mat3(modelMatrix)*objectNormal;celPat=celPattern;celLocal=position;')
      .replace('#include <project_vertex>','#include <project_vertex>\ncelView=mvPosition.xyz;')
    shader.fragmentShader='uniform vec4 celFlash;\nuniform vec4 celRim;\nvarying vec4 celPat;\nvarying vec3 celLocal;\nvarying vec3 celView;\nvarying vec3 celNormal;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    // Flat facets: the face normal comes from screen-space derivatives of the view position.
    vec3 facet=normalize(celNormal);
    vec3 q=celLocal;float m=0.;int pt=int(celPat.w+.5);
    if(pt==1)m=step(.43,abs(fract(q.y*4.2-q.x*1.8+.5*sin(q.x*7.+q.z*4.))-.5));
    else if(pt==2)m=step(abs(fract((sin(q.x*13.+1.8*sin(q.y*7.))+sin(q.y*11.+q.z*9.))*.85)-.5),.075);
    else if(pt==3)m=step(.8,fract(q.y*8.5+.45*sin(q.x*7.+q.z*5.)));
    else if(pt==4)m=step(q.y,.34+.17*abs(sin(q.x*15.+q.z*11.))+.06*sin(q.x*41.));
    outgoingLight=mix(outgoingLight,celPat.rgb,m);
    float l=dot(normalize(facet),normalize(vec3(.40,.80,.50)));
    vec3 shade=mix(vec3(.48,.43,.63),vec3(.83,.81,.88),smoothstep(-.14,-.10,l));
    shade=mix(shade,vec3(1.10,1.03,.95),smoothstep(.40,.44,l));
    outgoingLight*=shade;
    // Thin rim: facets turned almost edge-on to the camera pick up the sky's colour.
    vec3 viewFacet=normalize((viewMatrix*vec4(facet,0.)).xyz);
    float rim=smoothstep(.70,.76,1.-abs(dot(viewFacet,normalize(-celView))));
    outgoingLight=mix(outgoingLight,outgoingLight*.55+celRim.rgb*.6,rim*celRim.a);
    outgoingLight=mix(outgoingLight,celFlash.rgb,celFlash.a);
    #include <opaque_fragment>`)
  }
  const outline=new T.MeshBasicMaterial({color:'#1b1829',side:T.BackSide})
  outline.onBeforeCompile=shader=>{
    shader.uniforms.celViewH=outlineView
    // The width keeps its authored expression (portrait ink rewrites \`normal*.0055\` per fighter) and is scaled up
    // with distance so it never drops under INK_PX pixels; \`normal\` here reads the welded edge normal.
    shader.vertexShader='attribute vec3 celEdge;\nuniform float celViewH;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float celDepth=max(.05,-(modelViewMatrix*vec4(position,1.)).z);
    float celPixel=2.*celDepth/(projectionMatrix[1][1]*celViewH);
    float celInk=clamp(celPixel*${INK_PX.toFixed(2)}/.0055,1.,12.);
    #define normal celEdge
    transformed+=celInk*(normal*.0055);
    #undef normal`)
  }
  const shell=new T.SkinnedMesh(geometry,outline);shell.bind(skeleton,suit.bindMatrix);shell.frustumCulled=false;suit.parent!.add(shell)
  return {geometry,material,shell}
  }
  return {add,bind,bindNeck,ell,loft,box,pipe,finish,setPattern,setZone,setWarp,setHang,markHeadRegion,shapeHead}
}
