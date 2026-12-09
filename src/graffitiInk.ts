import * as T from 'three'

// Print coordinates follow the bind pose, so the marks move with the animated cloth.
export function graffitiInk() {
  const material=new T.MeshBasicMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    const vary='varying vec3 inkPoint; varying vec3 inkRestNormal; varying vec3 inkLitNormal;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      inkPoint=position; inkRestNormal=normal; inkLitNormal=normalize(mat3(modelMatrix)*objectNormal);`)
    shader.fragmentShader=vary+`
      float hashInk(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
      float noiseInk(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hashInk(i),hashInk(i+vec2(1,0)),f.x),mix(hashInk(i+vec2(0,1)),hashInk(i+1.),f.x),f.y);
      }
      float strokeInk(vec2 p,vec2 a,vec2 b,float w){
        vec2 ab=b-a;float d=length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
        float aa=max(.0001,fwidth(d));return 1.-smoothstep(w-aa,w+aa,d);
      }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 p=inkPoint,n=normalize(inkLitNormal),rest=normalize(inkRestNormal);
      vec2 uv=vec2(p.x+.42*p.z,p.y+.23*p.z);
      vec2 uvSide=vec2(p.z-.28*p.x,p.y+.17*p.x);
      // A single oblique projection keeps the dot spacing steady across moving joints.
      float light=dot(n,normalize(vec3(.4,.8,.5)));
      float pulp=noiseInk(uv*68.);
      float band=light+.08*(pulp-.5);
      vec3 pigment=diffuseColor.rgb;
      bool visor=p.y>1.64 && p.y<1.77 && p.z>.055 && abs(p.x)<.12;
      bool teal=pigment.g>1.5*pigment.r && pigment.g>.13 && pigment.r<.43;
      bool paper=pigment.r>.72 && pigment.g>.60;
      bool skin=pigment.r>1.85*pigment.g && pigment.r>.13;
      bool dark=max(pigment.r,max(pigment.g,pigment.b))<.22;
      vec3 blackInk=vec3(.018,.009,.027);
      vec3 base=teal?vec3(.008,.53,.52):paper?vec3(.99,.86,.69):skin?pigment*1.04:dark?pigment*1.25+vec3(.020,.011,.029):pigment;
      vec3 shadow=teal?vec3(.006,.19,.21):skin?base*vec3(.62,.48,.57):paper?vec3(.45,.39,.48):blackInk;
      vec3 paint=mix(shadow,base,smoothstep(-.05,.005,band));
      float lit=smoothstep(.54,.60,band);
      paint=mix(paint,base*(dark?1.78:1.13)+vec3(.018,.012,.012),lit);
      // Coarse printed dots and directional dry-brush scratches. Drop the fine layer
      // when a stamp projects to less than two pixels.
      vec2 grid=mat2(.91,.414,-.414,.91)*uv*106.;
      float gridWidth=max(fwidth(grid.x),fwidth(grid.y));
      float detail=1.-smoothstep(.30,.75,gridWidth);
      float d=length(fract(grid)-.5);
      float radius=mix(.38,.17,smoothstep(-.30,.50,band));
      float aa=max(.035,.45*gridWidth);
      float dots=(1.-smoothstep(radius-aa,radius+aa,d))*detail;
      paint=mix(paint,blackInk,dots*(visor?.06:skin?.18:paper?.30:.59));
      vec2 brush=vec2(uv.x*.82+uv.y*.57,-uv.x*.57+uv.y*.82);
      float dry=noiseInk(brush*vec2(38.,366.)),chunks=noiseInk(uv*35.);
      float strokes=smoothstep(.58,.86,dry)*smoothstep(.35,.72,chunks)*detail;
      vec3 skim=teal?vec3(.44,.91,.77):paper?vec3(1.,.97,.85):vec3(.33,.24,.37);
      paint=mix(paint,skim,strokes*(visor?.05:skin?.06:.65));
      // Screenprinted broken wave marks on the outside of the wide cuff.
      vec2 sleeve=vec2((abs(p.x)-.56)/.13,(p.y-1.36)/.14);
      float slash=strokeInk(sleeve,vec2(-.86,-.05),vec2(-.05,.64),.071);
      slash=max(slash,strokeInk(sleeve,vec2(-.05,.64),vec2(-.24,.08),.069));
      slash=max(slash,strokeInk(sleeve,vec2(-.24,.08),vec2(.51,.41),.064));
      if(teal && p.z>.012 && abs(p.x)>.43)paint=mix(paint,blackInk,slash*(.80+.20*pulp));
      // A cropped, two-colour lightning tag across the lower trouser panel.
      if(dark && p.y>.22 && p.y<.82 && p.z>.057 && abs(p.x)>.080){
        vec2 tag=vec2((abs(p.x)-.19)/.10,(p.y-.49)/.21);
        vec2 a=vec2(-.73,-.55),b=vec2(.47,.51),c=vec2(.02,-.10),e=vec2(.87,.39);
        float stroke=max(strokeInk(tag,a,b,.073),max(strokeInk(tag,b,c,.071),strokeInk(tag,c,e,.055)));
        float echo=strokeInk(tag+vec2(.10,.026),a,b,.057);
        paint=mix(paint,vec3(.92,.26,.17),echo*.92);
        paint=mix(paint,vec3(.08,.70,.65),stroke*(.78+.22*pulp));
      }
      // Turquoise ink catches one edge of each ponytail puff and splits off in short marks.
      if(dark && p.y>1.48 && p.z<-.105){
        float edge=dot(n,normalize(vec3(-.64,.48,-.44)));
        float stripe=dot(n,normalize(vec3(-.27,.88,.37)));
        float sliver=smoothstep(.46,.51,stripe)*(1.-smoothstep(.68,.74,stripe))*smoothstep(.12,.31,edge);
        paint=mix(paint,vec3(.018,.61,.65),sliver*(.56+.4*pulp));
      }
      outgoingLight=paint;
      #include <opaque_fragment>`)
  }
  const outline=new T.MeshBasicMaterial({color:'#201322',side:T.BackSide})
  outline.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float brush=.5+.5*sin(dot(position,vec3(36.,58.,45.)));
    transformed+=normal*(.0045+.0023*brush);`)}
  return {material,outline}
}
