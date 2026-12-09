import * as T from 'three'

// Rigs are authored at 35 mm per design unit. Merge the sculpt onto the existing bind skeleton.
export function celSculpt(suit:T.SkinnedMesh,refined:boolean,hipHeight=25) {
  const positions:number[]=[], normals:number[]=[], colors:number[]=[],indices:number[]=[],joints:number[]=[],weights:number[]=[]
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
      v.fromBufferAttribute(p,i).applyMatrix4(matrix).multiplyScalar(.035);positions.push(v.x,v.y,v.z)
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
  const ell=(at,sc,col,rot=[0,0,0])=>add(new T.SphereGeometry(1,24,16),col,at,sc,rot)
  const box=(at,sc,col,rot=[0,0,0])=>add(new T.BoxGeometry(1,1,1),col,at,sc,rot)
  function pipe(points:number[][],radius:number,col:string){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    add(new T.TubeGeometry(curve,Math.max(5,points.length*4),radius,7,false),col)
  }
  // Cross sections carry their own centers, ellipse radii and gentle angular pleats.
  function loft(rows:number[][],col:string,opt:{arm?:number,fold?:number,phase?:number,n?:number,open?:boolean}={}){
    const pos=[],ix=[],n=opt.n??32,arm=opt.arm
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
  for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['skinWeight',weights,4]] as const)geometry.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 celNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncelNormal=mat3(modelMatrix)*objectNormal;')
    shader.fragmentShader='varying vec3 celNormal;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`float l=dot(normalize(celNormal),normalize(vec3(.40,.80,.50)));
    vec3 shade=mix(vec3(.48,.43,.63),vec3(.83,.81,.88),smoothstep(-.14,-.10,l));
    shade=mix(shade,vec3(1.10,1.03,.95),smoothstep(.40,.44,l));
    outgoingLight*=shade;
    #include <opaque_fragment>`)
  }
  const outline=new T.MeshBasicMaterial({color:'#1b1829',side:T.BackSide})
  outline.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=normal*.0026;')}
  const shell=new T.SkinnedMesh(geometry,outline);shell.bind(skeleton,suit.bindMatrix);shell.frustumCulled=false;suit.parent!.add(shell)
  return {geometry,material,shell}
  }
  return {add,bind,bindNeck,ell,loft,box,pipe,finish}
}
