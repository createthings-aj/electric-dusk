import * as T from 'three'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x) => Math.max(0, Math.min(1, x))
function s(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
function wrist(path, t) {
  const f = Math.min(127.999, Math.max(0, 40 * t)),
    i = Math.floor(f)
  return path[i][0].clone().lerp(path[i + 1][0], f - i)
}
const noise = `
float hash(vec3 p){p=fract(p*.3183099+vec3(.11,.23,.37));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=vec2(0.,1.);
return mix(mix(mix(hash(i+a.xxx),hash(i+a.yxx),f.x),mix(hash(i+a.xyx),hash(i+a.yyx),f.x),f.y),
mix(mix(hash(i+a.xxy),hash(i+a.yxy),f.x),mix(hash(i+a.xyy),hash(i+a.yyy),f.x),f.y),f.z);}
float fb(vec3 p){return noise3(p)*.60+noise3(2.14*p+3.21)*.28+noise3(4.35*p-2.54)*.12;}
`
export function flameParticleBatch(root, count, smoke) {
  const plane = new T.PlaneGeometry(2, 2),
    g = new T.InstancedBufferGeometry()
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  const centers = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4),
    state = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  g.setAttribute('centerRadius', centers)
  g.setAttribute('state', state)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 centerRadius,state;varying vec2 uv2;varying vec4 prop;void main(){uv2=position.xy;prop=state;vec3 forward=mat3(modelViewMatrix)*vec3(.09,.085,1.);float a=state.z+${smoke ? '0.0' : 'atan(forward.y,forward.x)+1.5708'},c=cos(a),s=sin(a);vec2 p=mat2(c,s,-s,c)*vec2(position.x,position.y*state.w);vec4 mv=modelViewMatrix*vec4(centerRadius.xyz,1.);mv.xy+=p*centerRadius.w;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:
      noise +
      `varying vec2 uv2;varying vec4 prop;void main(){float age=prop.x;vec3 coord=vec3(uv2*1.92+prop.y,age*1.8+prop.y);float n=fb(coord);vec2 k=uv2;
 ${smoke ? '' : 'k.x=(k.x+.25*sin(k.y*3.+age*6.+prop.y)*smoothstep(-.5,.95,k.y))/(.83-.38*k.y);'}
 float r=length(k),density=1.-r+.93*(n-.51);if(density<.015)discard;
 ` +
      (smoke
        ? `float a=smoothstep(.015,.55,density)*smoothstep(.03,.21,age)*(1.-smoothstep(.52,1.,age))*.37;vec3 col=mix(vec3(.085,.071,.084),vec3(.32,.29,.32),clamp(n*1.05+age*.15-uv2.y*.12,0.,1.));`
        : `float a=smoothstep(.015,.23,density)*(1.-smoothstep(.54,1.,age))*.9;float heat=clamp(.40+density*.72+n*.27-age*.91,0.,1.);vec3 col=mix(vec3(.77,.035,.008),vec3(1.,.31,.018),smoothstep(.05,.53,heat));col=mix(col,vec3(1.,.90,.36),smoothstep(.51,.86,heat));`) +
      `gl_FragColor=vec4(col,a);
 #include <colorspace_fragment>
 }`,
  })
  const m = new T.Mesh(g, mat)
  m.frustumCulled = false
  m.renderOrder = smoke ? 2 : 3
  root.add(m)
  return { g, centers, state }
}
export function fireball(path, beat) {
  const root = new T.Group()
  let seed = 9
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const emit = wrist(path, beat),
    origin = emit.clone().add(V(0.015, 0.015, 0.11))
  function center(t) {
    if (t < 0) return wrist(path, beat + t).add(V(0.015, 0.015, 0.08))
    // A detached projectile carries the impulse of the straight punch along the court.
    const z = 3.9 * t - 0.9 * t * t
    return origin.clone().add(V(0.09 * z, 0.085 * z - 0.13 * t * t, z))
  }
  const uniforms = { phase: { value: 0 } }
  const core = new T.Mesh(
    new T.IcosahedronGeometry(1, 3),
    new T.ShaderMaterial({
      uniforms,
      vertexShader:
        noise +
        `varying vec3 vP,vN,vEye;uniform float phase;void main(){vP=position;float n=fb(position*2.2+vec3(0.,-phase*3.,phase*5.));vec3 p=position*(.89+.24*n);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(p,1.);vEye=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:
        noise +
        `varying vec3 vP,vN,vEye;uniform float phase;void main(){float bands=fb(vP*3.2+vec3(phase,-phase*4.,phase*2.));float front=abs(dot(normalize(vN),normalize(vEye)));float heat=smoothstep(.35,.74,bands*.77+.27*front);vec3 col=mix(vec3(1.,.095,.007),vec3(1.,.67,.08),heat);col=mix(col,vec3(1.,.97,.56),smoothstep(.61,.99,heat));gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
  root.add(core)
  const glow = new T.PointLight(0xff8c28, 0, 3, 1.8)
  root.add(glow)
  const parts = [],
    flame = flameParticleBatch(root, 135, false),
    smog = flameParticleBatch(root, 68, true)
  function emitParticles(smoke, count) {
    for (let j = 0; j < count; j++) {
      const born = -0.15 + rng() * 0.88,
        a = rng() * 6.283,
        offset = 0.05 + rng() * 0.145,
        p = center(born).add(V(Math.cos(a) * offset, Math.sin(a) * offset, (rng() - 0.65) * 0.18)),
        v = V((rng() - 0.5) * 0.65, 0.32 + rng() * 0.6, smoke ? 0.32 + rng() * 0.45 : 0.48 + rng() * 0.95)
      const life = smoke ? 0.56 + rng() * 0.61 : 0.18 + rng() * 0.32,
        positions = [p.clone()],
        key = rng() * 18
      for (let k = 1; k <= Math.ceil(life * 90); k++) {
        const dt = 1 / 90,
          t = k * dt,
          d = smoke ? 1.85 : 0.86
        v.x += dt * (0.21 + 0.64 * Math.sin(key + t * 6) - d * v.x)
        v.y += dt * ((smoke ? 2.62 : 1.6) - d * v.y)
        v.z += dt * (0.21 + 0.38 * Math.cos(key + t * 5) - d * v.z)
        p.addScaledVector(v, dt)
        positions.push(p.clone())
      }
      parts.push({
        smoke,
        born,
        life,
        positions,
        seed: key,
        r: (smoke ? 0.11 : 0.07) + rng() * (smoke ? 0.09 : 0.08),
        angle: a,
      })
    }
  }
  emitParticles(false, 135)
  emitParticles(true, 68)
  const sparks = [],
    sparkGeo = new T.OctahedronGeometry(0.013)
  for (let j = 0; j < 26; j++) {
    const born = 0.08 + rng() * 0.69,
      m = new T.Mesh(sparkGeo, new T.MeshBasicMaterial({ color: j % 3 ? '#ffb340' : '#ffe7a0' }))
    root.add(m)
    sparks.push({
      m,
      born,
      p: center(born),
      v: V((rng() - 0.5) * 1.6, (rng() - 0.24) * 1.55, 0.5 + rng() * 1.3),
      life: 0.27 + rng() * 0.45,
    })
  }
  const temp = V()
  return {
    root,
    update(t) {
      root.visible = t > -0.18 && t < 1.92
      if (!root.visible) return
      const size = s((t + 0.17) / 0.18) * (1 - s((t - 0.52) / 0.24)),
        p = center(Math.min(0.76, t))
      core.visible = size > 0.002
      core.position.copy(p)
      core.scale.set(0.238 * size, 0.238 * size, 0.28 * size)
      core.rotation.z = t * 3.5
      uniforms.phase.value = t
      glow.position.copy(p)
      glow.intensity = 1.9 * size
      let a = 0,
        b = 0
      for (const e of parts) {
        const age = t - e.born
        if (age < 0 || age >= e.life) continue
        const u = age / e.life,
          f = age * 90,
          j = Math.floor(f)
        temp.copy(e.positions[j]).lerp(e.positions[j + 1], f - j)
        const batch = e.smoke ? smog : flame,
          idx = e.smoke ? b++ : a++,
          r =
            e.r *
            (e.born < 0 ? 0.28 + 0.72 * s((e.born + 0.15) / 0.15) : 1) *
            (e.smoke ? 0.51 + u * 1.5 : 0.54 + 0.61 * Math.sin(u * Math.PI))
        batch.centers.setXYZW(idx, temp.x, temp.y, temp.z, r)
        batch.state.setXYZW(
          idx,
          u,
          e.seed,
          e.smoke ? e.angle + u * 0.68 : 0.14 * Math.sin(e.seed + u * 5),
          e.smoke ? 1 : 1.82,
        )
      }
      for (const [set, count] of [
        [flame, a],
        [smog, b],
      ]) {
        set.g.instanceCount = count
        set.centers.needsUpdate = true
        set.state.needsUpdate = true
      }
      for (const e of sparks) {
        const age = t - e.born
        e.m.visible = age >= 0 && age < e.life
        if (!e.m.visible) continue
        e.m.position.copy(e.p).addScaledVector(e.v, age)
        e.m.position.y -= 2.3 * age * age
        e.m.scale.set(0.65, 1, 2.1).multiplyScalar(1 - age / e.life)
        e.m.rotation.set(age * 4, 0, e.born * 6)
      }
    },
  }
}
