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
/** Ink width in pixels at gameplay distance; up close the authored width (5.5 mm) is wider and wins. */
const INK_PX=1.7
/** Garment patterns, drawn in the shader from bind-space position: 1 wind streaks, 2 ripples, 3 strata, 4 flames. */
export type Pattern=0|1|2|3|4
export function celSculpt(suit:T.SkinnedMesh,refined:boolean,hipHeight=25) {
  const positions:number[]=[], normals:number[]=[], colors:number[]=[],indices:number[]=[],joints:number[]=[],weights:number[]=[],patterns:number[]=[]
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
  const geometry=new T.BufferGeometry()
  for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['skinWeight',weights,4],['celPattern',patterns,4]] as const)geometry.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));geometry.setIndex(indices)
  // Ink follows normals averaged across hard edges, so the outline stays closed at box corners and creases.
  const sum=new Map<string,number[]>(),edge=new Float32Array(normals.length),key=(i:number)=>positions[i*3].toFixed(4)+','+positions[i*3+1].toFixed(4)+','+positions[i*3+2].toFixed(4)
  for(let i=0;i<positions.length/3;i++){const k=key(i),n=sum.get(k)??[0,0,0];n[0]+=normals[i*3];n[1]+=normals[i*3+1];n[2]+=normals[i*3+2];sum.set(k,n)}
  for(let i=0;i<positions.length/3;i++){const n=sum.get(key(i))!,l=Math.hypot(n[0],n[1],n[2])||1;edge[i*3]=n[0]/l;edge[i*3+1]=n[1]/l;edge[i*3+2]=n[2]/l}
  geometry.setAttribute('celEdge',new T.Float32BufferAttribute(edge,3))
  const material=new T.MeshBasicMaterial({vertexColors:true})
  /** Hit flash: rgb is the flash colour, a how far the fighter is washed toward it (0 = off). */
  const flash={value:new T.Vector4(1,1,1,0)}
  material.userData.flash=flash
  material.onBeforeCompile=shader=>{
    shader.uniforms.celFlash=flash
    shader.vertexShader='attribute vec4 celPattern;\nvarying vec4 celPat;\nvarying vec3 celLocal;\nvarying vec3 celView;\nvarying vec3 celNormal;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncelNormal=mat3(modelMatrix)*objectNormal;celPat=celPattern;celLocal=position;')
      .replace('#include <project_vertex>','#include <project_vertex>\ncelView=mvPosition.xyz;')
    shader.fragmentShader='uniform vec4 celFlash;\nvarying vec4 celPat;\nvarying vec3 celLocal;\nvarying vec3 celView;\nvarying vec3 celNormal;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    // Flat facets: the face normal comes from screen-space derivatives of the view position.
    vec3 facet=(vec4(normalize(cross(dFdx(celView),dFdy(celView))),0.)*viewMatrix).xyz;
    if(dot(facet,normalize(celNormal))<0.)facet=-facet;
    vec3 q=celLocal;float m=0.;int pt=int(celPat.w+.5);
    if(pt==1)m=step(.36,abs(fract(q.y*6.5-q.x*2.6+.7*sin(q.x*9.+q.z*5.))-.5));
    else if(pt==2)m=step(abs(fract((sin(q.x*13.+1.8*sin(q.y*7.))+sin(q.y*11.+q.z*9.))*.85)-.5),.075);
    else if(pt==3)m=step(.8,fract(q.y*8.5+.45*sin(q.x*7.+q.z*5.)));
    else if(pt==4)m=step(q.y,.34+.17*abs(sin(q.x*15.+q.z*11.))+.06*sin(q.x*41.));
    outgoingLight=mix(outgoingLight,celPat.rgb,m);
    float l=dot(normalize(facet),normalize(vec3(.40,.80,.50)));
    vec3 shade=mix(vec3(.48,.43,.63),vec3(.83,.81,.88),smoothstep(-.14,-.10,l));
    shade=mix(shade,vec3(1.10,1.03,.95),smoothstep(.40,.44,l));
    outgoingLight*=shade;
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
  return {add,bind,bindNeck,ell,loft,box,pipe,finish,setPattern,setZone,setWarp}
}
