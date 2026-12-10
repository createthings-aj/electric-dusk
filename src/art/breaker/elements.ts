import * as T from 'three'
import { makeFX as previous } from '../refine/elements'
import crestUrl from './crest.bin'
import waveUrl from './wave.bin'
import { decodeWave, inflate } from './waveData'
import foamFrames from './foam.json'
import contacts from './contact.json'
import { fireball } from '../flow/fireball'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const offsets = []
// The baked surface loads alongside the fighters instead of blocking the first script.
export const waveReady = Promise.all([inflate(waveUrl), inflate(crestUrl)]).then(([fluid, crestBuffer]) => {
  const crests = new Uint8Array(crestBuffer)
  let startVertex = 0
  for (const { pos, idx } of decodeWave(fluid)) {
    const nv = pos.length / 3
    offsets.push({ crest: crests.subarray(startVertex, startVertex + nv), pos, idx })
    startVertex += nv
  }
})
import { renderer } from '../strike/court'
const backdrop = new T.WebGLRenderTarget(4, 4, { depthBuffer: true, colorSpace: T.SRGBColorSpace })
// Encode the backdrop like the screen (sampling decodes it back to linear), so every material keeps the
// shader it uses on screen: otherwise three.js swaps each visible material's shader twice a frame while
// the wave is up. The flag only makes three.js use the target's colour space; it has no XR effect here.
;(backdrop as any).isXRRenderTarget = true
const screen = new T.Vector2()
export const effectsQuality = { low: false }
/** Decodes the next baked wave frame ahead of time; false once all are ready. Lets the menu do it while idle. */
export const wavePrep = { next: () => false }
let surfaceMesh
export function renderRefraction(scene, camera) {
  if (!surfaceMesh) return
  let visible = true
  for (let o = surfaceMesh; o; o = o.parent) visible = visible && o.visible
  if (!visible) return
  renderer.getDrawingBufferSize(screen)
  const scale = effectsQuality.low ? 0.33 : 0.65
  const w = Math.max(1, Math.round(screen.x * scale)),
    h = Math.max(1, Math.round(screen.y * scale))
  if (backdrop.width !== w || backdrop.height !== h) backdrop.setSize(w, h)
  surfaceMesh.visible = false
  renderer.setRenderTarget(backdrop)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  surfaceMesh.visible = true
}
function surge() {
  const root = new T.Group(),
    geometry = new T.BufferGeometry()
  const material = new T.ShaderMaterial({
    transparent: true,
    side: T.FrontSide,
    uniforms: {
      breakTime: { value: 0 },
      fade: { value: 1 },
      background: { value: backdrop.texture },
      screen: { value: screen },
    },
    vertexShader: `attribute float crest;varying float ridge;varying vec3 p,n,eye;void main(){ridge=crest;vec4 w=modelMatrix*vec4(position,1.);p=position;n=normalize(mat3(modelMatrix)*normal);eye=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying float ridge;varying vec3 p,n,eye;uniform float fade,breakTime;uniform sampler2D background;uniform vec2 screen;
 void main(){vec3 N=normalize(n),V=normalize(eye),R=reflect(-V,N);float f=pow(1.-abs(dot(N,V)),2.8);float h=smoothstep(-.34,.85,R.y);
 vec3 c=mix(vec3(.006,.077,.145),vec3(.012,.44,.62),h);float reflected=sin(R.x*9.+R.y*2.)*.30+R.y;
 c=mix(c,vec3(.48,.92,.89),smoothstep(.52,.69,reflected)*.70);
 float light=pow(max(0.,dot(reflect(-normalize(vec3(-.38,.86,.36)),N),V)),34.);
 c+=vec3(.9,.91,.74)*light;c=mix(c,vec3(.32,.89,.98),f*.65);
 float edge=smoothstep(.70,.96,f);c+=vec3(.20,.28,.29)*edge;
 vec3 Nv=mat3(viewMatrix)*N;vec2 uv=gl_FragCoord.xy/screen;
 vec3 transmitted=texture2D(background,clamp(uv+Nv.xy*.033,vec2(.002),vec2(.998))).rgb;
 transmitted=transmitted*vec3(.27,.78,.87)+vec3(.004,.08,.10);
 c=mix(transmitted,c,.24+f*.49)+vec3(.53,.64,.65)*light;
 float swirl=sin(p.y*19.+p.z*14.-breakTime*12.+2.2*sin(p.x*15.+p.y*7.));
 float foam=smoothstep(.11,.87,ridge+.27*swirl)*smoothstep(.21,.42,breakTime)*(1.-smoothstep(.96,1.28,breakTime));
 c=mix(c,vec3(.79,.98,.95),foam*.94);
 gl_FragColor=vec4(c,fade*(.91+.085*f));
 #include <colorspace_fragment>
 }`,
  })
  const sheet = new T.Mesh(geometry, material)
  surfaceMesh = sheet
  sheet.frustumCulled = false
  root.add(sheet)
  let frame = -1
  // The baked sequence has 65 frames. Repeated casts reuse decoded surfaces.
  const cache = new Map()
  function geometryFor(f) {
    if (cache.has(f)) return cache.get(f)
    const { pos, idx } = offsets[f],
      g = new T.BufferGeometry(),
      values = Float32Array.from(pos, (k) => k / 4096)
    g.setAttribute('crest', new T.BufferAttribute(offsets[f].crest, 1, true))
    g.setAttribute('position', new T.BufferAttribute(values, 3))
    g.setIndex(new T.BufferAttribute(idx, 1))
    g.computeVertexNormals()
    cache.set(f, g)
    return g
  }
  let ahead = 0
  wavePrep.next = () => {
    if (ahead > 64) return false
    geometryFor(ahead++)
    return true
  }
  const spray = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: '#83dcea',
      roughness: 0.1,
      metalness: 0.22,
      transparent: true,
      opacity: 0.84,
    }),
    contacts.length,
  )
  spray.frustumCulled = false
  root.add(spray)
  const drop = new T.Object3D()
  const foam = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: '#cbfff3', transparent: true, opacity: 0.83, depthWrite: false }),
    foamFrames[0].length,
  )
  foam.frustumCulled = false
  foam.renderOrder = 2
  root.add(foam)
  const tangent = V(),
    right = V(1, 0, 0)
  return {
    root,
    update(t) {
      const absolute = t + 0.3
      root.visible = absolute > 0.055 && absolute < 1.55
      if (!root.visible) return
      const f = Math.min(64, Math.round(absolute * 40))
      if (f !== frame) {
        sheet.geometry = geometryFor(f)
        frame = f
      }
      material.uniforms.breakTime.value = absolute
      material.uniforms.fade.value = smooth((absolute - 0.055) / 0.11) * (1 - smooth((absolute - 1.22) / 0.3))
      let count = 0
      for (let i = 0; i < contacts.length; i += effectsQuality.low ? 3 : 1) {
        const [hit, x, y, z, vx, vy, vz, r] = contacts[i]
        const age = absolute - hit,
          alt = y + vy * age - 4.905 * age * age
        if (age <= 0 || alt < 0.027) continue
        drop.position.set(x + vx * age, alt, z + vz * age)
        drop.scale.set(r * 0.7, r * (1.12 + 0.42 * Math.abs(vy - 9.81 * age)), r * 0.73)
        drop.rotation.set(0.18 * vz, 0, -0.2 * vx)
        drop.updateMatrix()
        spray.setMatrixAt(count++, drop.matrix)
      }
      spray.count = count
      spray.instanceMatrix.needsUpdate = true
      const whitewater = smooth((absolute - 0.22) / 0.16) * (1 - smooth((absolute - 1.13) / 0.23))
      foam.visible = !effectsQuality.low && whitewater > 0.002
      if (foam.visible) {
        foamFrames[f].forEach(([x, y, z, dx, dy, dz, length, r], i) => {
          drop.position.set(x, y, z)
          drop.quaternion.setFromUnitVectors(right, tangent.set(dx, dy, dz).normalize())
          drop.scale.set(length, r * 0.73, r).multiplyScalar(whitewater)
          drop.updateMatrix()
          foam.setMatrixAt(i, drop.matrix)
        })
        foam.instanceMatrix.needsUpdate = true
      }
    },
  }
}
export function makeFX(i, anchor, path, beat) {
  if (i === 1) return surge()
  if (i === 3) return fireball(path, beat)
  return previous(i, anchor, path, beat)
}
