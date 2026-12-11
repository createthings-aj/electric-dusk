import { elbowHinges } from './elbows'
import { wristLimits } from './wrists'
import { setDetail } from './waterTailoring'
import { cullHidden } from './fighterCull'
import { rosterIllustration } from './celRoster'
import { graffitiInk } from './graffitiInk'
import { waterIllustration } from './celWater'
import { locomotion } from './locomotion'
import { outlineView } from './celSculpt'
import { shardBurst, particleField } from './vfx'
import { springBones, springSpecs } from './springBones'
import { rockWallPool } from './earthWall'
import { defenceArt } from './defenceArt'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { scene, camera, renderer, updateTurbine } from './art/strike/court'
import { showArena, updateArena } from './art/strike/arenas'
import { effectsQuality, waveReady } from './art/breaker/elements'
import { makeFX, renderRefraction } from './art/reach/elements'
import { wavePrep } from './art/breaker/elements'
import fighter0 from './art/breaker/fighter-0.bin'
import fighter1 from './art/breaker/fighter-1.bin'
import fighter2 from './art/breaker/fighter-2.bin'
import fighter3 from './art/breaker/fighter-3.bin'
import { inflate } from './art/breaker/waveData'
const ZERO = new T.Vector3()
/** Distance (m) past which fighters use their far version. */
const FAR = 18
const files = [fighter0, fighter1, fighter2, fighter3]
import { styles as S, rules, kits } from './tuning'
import { createTechniqueArt } from './techniqueArt'
import { Match, Fighter, facing } from './sim'
import { supplies, map, signalWorks } from './level'
import type { MapDef } from './maps/types'
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const mat = (color: string | number, opacity = 1) =>
  new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })
function mesh(g: T.BufferGeometry, m: T.Material, parent: T.Object3D = scene) {
  const o = new T.Mesh(g, m)
  parent.add(o)
  return o
}
const vis = (o: T.Object3D, value: boolean) => {
  o.visible = value
  return value
}
renderer.outputColorSpace = T.SRGBColorSpace
scene.add(new T.HemisphereLight(0xfff3f0, 0xcdabd2, 1.53))
for (const [x, y, z, intensity, color] of [
  [4, 8, 5, 2.3, 0xffe4d0],
  [-5, 3, -4, 2.0, 0x9badff],
]) {
  const l = new T.DirectionalLight(color, intensity)
  l.position.set(x, y, z)
  scene.add(l)
}
const loader = new GLTFLoader()
/** First-person arm placement per fighter: size, offsets (m) forward along the aim and down, and tilt (radians):
 * the arms swing up about the eye so the forearm, sleeve pattern and glove read instead of the upper sleeve.
 * Air tilts further because its puffy sleeves otherwise hide the hands. Same clips, same effects. */
const FIRST_PERSON = [0.48, 0.35, 0.35, 0.35].map((tilt) => ({ scale: 0.66, forward: 0.23, down: 0.13, tilt }))
function armsGeometry(mesh: T.SkinnedMesh) {
  const g = mesh.geometry,
    weights = g.getAttribute('skinWeight'),
    joints = g.getAttribute('skinIndex'),
    index = g.index!
  const isArm = mesh.skeleton.bones.map((b) =>
    /^(UpperArm|Forearm|Hand|Thumb|Index|Middle|Ring|Little|Pinky)/.test(b.name),
  )
  const keep = new Uint8Array(weights.count)
  for (let i = 0; i < keep.length; i++) {
    for (let k = 0; k < 4; k++)
      if (weights.getComponent(i, k) > 0.45 && isArm[joints.getComponent(i, k)]) {
        keep[i] = 1
        break
      }
  }
  const triangles = []
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k),
      b = index.getX(k + 1),
      c = index.getX(k + 2)
    if (keep[a] && keep[b] && keep[c]) triangles.push(a, b, c)
  }
  const first = new T.BufferGeometry()
  for (const [n, a] of Object.entries(g.attributes)) first.setAttribute(n, a)
  first.setIndex(triangles)
  return first
}
export async function loadFighter(file: string, i: number) {
  const data = await inflate(file)
  const gltf = await loader.parseAsync(data, ''),
    root = new T.Group()
  root.add(gltf.scene)
  scene.add(root)
  const mix = new T.AnimationMixer(gltf.scene)
  mix.clipAction(gltf.animations.at(-1)!).play()
  const joint = (n: string) => gltf.scene.getObjectByName(n)!
  const pos = (n: string) => joint(n).getWorldPosition(vec())
  mix.setTime(S[i].release)
  root.updateMatrixWorld(true)
  let anchor = pos(i === 2 ? 'Foot_R' : 'Hand_R')
  if (i === 2) anchor.y = 0.022
  const path = []
  for (let k = 0; k <= 128; k++) {
    mix.setTime(k / 40)
    root.updateMatrixWorld(true)
    path.push([pos('Hand_R'), pos('Hand_L')])
  }
  if (i === 3) anchor = path[Math.round(S[i].release * 40)][0].clone().add(vec(0.015, 0.015, 0.11))
  const fx = makeFX(i, anchor, path, S[i].release)
  scene.add(fx.root)
  fx.root.visible = false
  const suit = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh
  suit.frustumCulled = false
  const full = suit.geometry,
    arms = armsGeometry(suit)
  const shadow = mesh(new T.CircleGeometry(1, 28), mat(0x231e37, 0.38))
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.43, 0.3, 1)
  const shield = new T.Group()
  scene.add(shield)
  if (i === 1) {
    const ice = new T.IcosahedronGeometry(1, 0)
    for (let k = -2; k <= 2; k++) {
      const plate = mesh(ice, mat(k % 2 ? 0x86e3ff : 0xbff7f6, 0.58), shield)
      plate.position.set(k * 0.23, 0.04 - Math.abs(k) * 0.08, 0.65 - k * k * 0.045)
      plate.scale.set(0.19, 0.57 - Math.abs(k) * 0.06, 0.11)
      plate.rotation.z = -k * 0.12
    }
  } else if (i !== 2) {
    const wind = i === 0
    const arc = new T.TorusGeometry(wind ? 0.53 : 0.43, wind ? 0.025 : 0.065, 4, 13, wind ? 2.9 : 1.9)
    for (let k = 0; k < 3; k++) {
      const ribbon = mesh(arc, mat(wind ? 0xc4ffe8 : k % 2 ? 0xffdc66 : 0xff7340, 0.88), shield)
      ribbon.position.set(0, 0.04, 0.63 + k * 0.07)
      ribbon.rotation.set(0.26 * (k - 1), 0.1, k * 2.09)
    }
  }
  shield.visible = false
  const ride = mesh(new T.TorusGeometry(0.38, 0.035, 5, 22), mat(S[i].color, 0.84))
  ride.rotation.x = Math.PI / 2
  ride.visible = false
  const label = document.createElement('span')
  label.className = 'nameplate'
  label.textContent = S[i].name.toUpperCase()
  label.style.setProperty('--swatch', S[i].color)
  document.querySelector('#hud')!.append(label)
  label.hidden = true
  const bracket = document.createElement('i')
  bracket.className = 'foe-outline'
  bracket.hidden = true
  bracket.style.color = S[i].color
  document.querySelector('#hud')!.append(bracket)
  const bones = [
    'Thigh_R',
    'Thigh_L',
    'Shin_R',
    'Shin_L',
    'UpperArm_R',
    'UpperArm_L',
    'Forearm_R',
    'Forearm_L',
    'Chest',
    'Foot_R',
    'Foot_L',
    'Head',
  ].map(n => joint(n) as T.Bone)
  mix.setTime(0)
  const pose = [...new Set(gltf.animations.at(-1)!.tracks.map(track => track.name.split('.')[0]))].map(name => {
    const bone = joint(name)
    return { bone, rest: bone.quaternion.clone(), sampled: bone.quaternion.clone() }
  })
  const hips = joint('Hips'), restHips = hips.position.clone(), sampledHips = restHips.clone()
  const hands = [joint('Hand_L'), joint('Hand_R')]
  const tracked = new Set<T.Object3D>(pose.map((p) => p.bone))
  const springs = springBones(suit, springSpecs[i], tracked)
  const wrists = wristLimits(suit), elbows = elbowHinges(suit)
  // Hit-stop (trial): the finished pose saved when a heavy hit lands (sized on first use: artwork swaps skeletons).
  const held: T.Quaternion[] = [], heldHips = hips.position.clone()
  return { springs, wrists, elbows, tracked, root, hands, mix, pose, hips, restHips, sampledHips, suit, full, arms, far: full, isFar: false, anchor, fx, shadow, shield, ride, label, bracket, bones, held, heldHips }
}
type Artist = Awaited<ReturnType<typeof loadFighter>>
const drawTechniques = createTechniqueArt(scene)
// Pickups read at a glance: a shape that says what it does, its colour, a floating name tag and a glowing pad.
// Overdrive, the true power-up, also throws a beam of light that can be seen across the map.
export const pickupInfo = {
  health: { name: 'HEALTH', color: '#ff5d61', effect: '+35 health' },
  energy: { name: 'ENERGY', color: '#39d5c3', effect: '+45 energy' },
  charge: { name: 'OVERDRIVE', color: '#ffd23f', effect: 'Rapid attacks for 7 s and a quarter of your Surge meter' },
} as const
function tag(text: string, color: string) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#202636e8'
  g.beginPath()
  g.roundRect(12, 18, 488, 92, 46)
  g.fill()
  g.lineWidth = 8
  g.strokeStyle = color
  g.stroke()
  g.fillStyle = color
  g.font = 'italic 900 64px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 256, 66, 440)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false }))
  sprite.scale.set(1.3, 0.325, 1)
  return sprite
}
const bolt = new T.Shape()
bolt.moveTo(0.06, 0.42); bolt.lineTo(-0.2, -0.02); bolt.lineTo(-0.02, -0.02); bolt.lineTo(-0.1, -0.42)
bolt.lineTo(0.2, 0.06); bolt.lineTo(0.02, 0.06); bolt.closePath()
const boltGeometry = new T.ExtrudeGeometry(bolt, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05)
function buildPickups() { return supplies.map((s) => {
  const info = pickupInfo[s.kind]
  const group = new T.Group()
  scene.add(group)
  group.position.set(s.x, s.y + 0.6, s.z)
  const shell = mat(info.color),
    plate = mesh(new T.CylinderGeometry(0.5, 0.56, 0.08, 16), mat('#2a2d3e'))
  plate.position.set(s.x, s.y + 0.045, s.z)
  const glow = mesh(new T.RingGeometry(0.36, 0.5, 24), mat(info.color, 0.85), plate)
  glow.rotation.x = -Math.PI / 2
  glow.position.y = 0.045
  const spin = new T.Group()
  group.add(spin)
  if (s.kind === 'health') {
    // A white medkit with red crosses on both faces.
    mesh(new T.BoxGeometry(0.62, 0.46, 0.26), mat('#f3f1e8'), spin)
    for (const z of [-0.14, 0.14])
      for (const [w, h] of [[0.34, 0.11], [0.11, 0.34]]) mesh(new T.BoxGeometry(w, h, 0.02), shell, spin).position.z = z
    mesh(new T.BoxGeometry(0.22, 0.07, 0.12), mat('#202636'), spin).position.y = 0.27
  } else if (s.kind === 'energy') {
    // A battery: mint cell, dark bands and a terminal cap.
    mesh(new T.CylinderGeometry(0.19, 0.19, 0.52, 14), shell, spin)
    for (const y of [-0.14, 0.04]) mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 14), mat('#202636'), spin).position.y = y
    mesh(new T.CylinderGeometry(0.08, 0.08, 0.08, 10), mat('#f3f1e8'), spin).position.y = 0.3
  } else {
    // Overdrive: a gold bolt inside two counter-turning rings, and a beam of light.
    const b = mesh(boltGeometry, shell, spin)
    b.scale.setScalar(1.15)
    for (const [r, tilt] of [[0.42, 0.5], [0.5, -0.5]]) {
      const ring = mesh(new T.TorusGeometry(r, 0.025, 6, 32), mat('#fff3b0'), spin)
      ring.rotation.set(Math.PI / 2 + tilt, 0, 0)
    }
    const beam = mesh(new T.CylinderGeometry(0.12, 0.42, 7, 16, 1, true), new T.MeshBasicMaterial({
      color: info.color, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide,
      // One pass: three.js otherwise re-resolves the shader twice a frame for a two-sided transparent material.
      forceSinglePass: true }), group)
    beam.position.y = 2.9
  }
  const label = tag(info.name, info.color)
  label.position.y = 0.72
  group.add(label)
  return { group, plate, spin, label, kind: s.kind }
}) }
let pickupModels = buildPickups(),
  pickupMap: MapDef = map
/** Swaps the pickup models for the current map's. */
function syncPickups() {
  if (pickupMap === map) return
  for (const p of pickupModels) {
    p.group.removeFromParent()
    p.plate.removeFromParent()
  }
  pickupModels = buildPickups()
  pickupMap = map
}
const drawDefence = defenceArt(scene)
const shards = shardBurst(scene)
/** Shard colours per element, for impacts (the attacker's element) and knockouts (the victim's). */
const elementShards = [
  ['#f2fff7', '#9fe7d6', '#cdf3d8'],
  ['#37c8e5', '#abf3ee', '#178ebe'],
  ['#cba263', '#e9bd68', '#886849'],
  ['#ff663d', '#ffc049', '#fff1a5'],
]
/** Ground dust (slides, landings), element streaks (dashes, rides) and pickup sparkle. */
const dust = particleField(scene, new T.IcosahedronGeometry(1, 0), 260, { gravity: 0.7, drag: 5.5, align: false })
const streaks = particleField(scene, new T.BoxGeometry(0.5, 1, 0.5), 160, { gravity: 0, drag: 2.5, align: true })
const sparkle = particleField(scene, new T.OctahedronGeometry(1, 0), 120, { gravity: 0.5, drag: 1.2, align: false })
const dustTone = [new T.Color('#e3dbd0'), new T.Color('#bfb6ad'), new T.Color('#d0c6bb')]
const streakTone = elementShards.map((c) => c.map((x) => new T.Color(x)))
const sparkleTone = Object.fromEntries(Object.entries(pickupInfo).map(([k, v]) => [k, [new T.Color(v.color), new T.Color('#ffffff')]])) as Record<string, T.Color[]>
const flashTint = elementShards.map((c) => new T.Color(c[1]).lerp(new T.Color('#ffffff'), 0.55))
/** How long a knocked-out fighter stays on screen: a white pop, then it shrinks into its shards. */
const KO_TIME = 0.36
const still = new T.Vector3()
/** Smooth noise for camera shake: a few incommensurate sines, in -1..1. */
const wobble = (t: number, k: number) => (Math.sin(t * 37.1 + k * 11) * 0.5 + Math.sin(t * 23.3 + k * 5) * 0.3 + Math.sin(t * 61.7 + k * 2) * 0.2)
const drawWall = rockWallPool(scene)
const emberPools = Array.from({ length: 4 }, () => {
  const m = mesh(new T.CircleGeometry(0.83, 12), mat('#f89538', 0.46))
  m.rotation.x = -Math.PI / 2
  m.visible = false
  return m
})
export class ArenaView {
  rigs: Artist[] = []
  /** Online only: where each fighter was drawn minus where a server correction put it. Drawing adds it and it
   * eases out over 150 ms or more, so corrections glide instead of jumping. The sim never sees it. */
  drawOffsets = [vec(), vec(), vec(), vec()]
  /** Adaptive resolution (src/adaptiveQuality.ts): multiplies the pixel ratio. */
  renderScale = 1
  private glideFrom = [vec(), vec(), vec(), vec()]
  private glideAge = [1, 1, 1, 1]
  private glideTime = [0.15, 0.15, 0.15, 0.15]
  /** A snapshot moved fighter i by -(dx, dy, dz): keep drawing it where it was, then glide over. */
  correct(i: number, dx: number, dy: number, dz: number) {
    const o = this.glideFrom[i].copy(this.drawOffsets[i])
    o.x += dx; o.y += dy; o.z += dz
    this.glideAge[i] = 0
    // At least 150 ms, longer for big corrections, so no frame moves more than about 10 cm (smoothstep peaks at 1.5x).
    this.glideTime[i] = Math.max(0.15, o.length() * 0.26)
    // Respawns and long teleports are shown as they are.
    if (o.lengthSq() > 2.5 * 2.5) this.clearCorrection(i)
    else this.drawOffsets[i].copy(o)
  }
  clearCorrection(i: number) {
    this.glideFrom[i].set(0, 0, 0); this.drawOffsets[i].set(0, 0, 0); this.glideAge[i] = 1
  }
  low = false
  reduced = false
  selected = 0
  private artStyle: 'voxel'|'cel'|'ink'|'roster' = 'voxel'
  private originalLooks: Pick<Artist,'full'|'arms'>[] = []
  private originalMaterials: (T.Material|T.Material[])[] = []
  private illustrations = new Map<string, ReturnType<typeof waterIllustration> & {arms:T.BufferGeometry, far?:T.BufferGeometry}>()
  private activeShells: (T.SkinnedMesh|undefined)[] = []

  // Existing Water-only studies and preferences keep their original meaning.
  setWaterLook(style:'voxel'|'cel'|'ink') { this.setArtwork(style) }

  setArtwork(style:'voxel'|'cel'|'ink'|'roster') {
    this.artStyle=style
    for (const [i,rig] of this.rigs.entries()) {
      const original=this.originalLooks[i] ??= {full:rig.full, arms:rig.arms}
      this.originalMaterials[i] ??= rig.suit.material
      const medium=style==='roster' ? 'cel' : i===1 ? style : 'voxel'
      const key=i+'-'+(style==='roster'?'masked':medium)
      let look=this.illustrations.get(key)
      if (!look && medium!=='voxel') {
        const model=i===1 ? waterIllustration(rig.suit,medium==='cel',style==='roster') : rosterIllustration(rig.suit,i as 0|2|3)
        if (medium==='ink') {
          const ink=graffitiInk()
          model.material.dispose()
          model.shell.material.dispose()
          model.material=ink.material
          model.shell.material=ink.outline
        }
        // The far version (past FAR metres): the same sculpt at half density on the big curved surfaces.
        let far:T.BufferGeometry|undefined
        if(style==='roster'){
          setDetail(.5)
          try{
            const lo=i===1 ? waterIllustration(rig.suit,true,true) : rosterIllustration(rig.suit,i as 0|2|3)
            lo.shell.removeFromParent();lo.shell.material.dispose();lo.material.dispose()
            far=lo.geometry
            cullHidden(far,i+4)
          }finally{setDetail(1)}
        }
        rig.suit.geometry=model.geometry
        look={...model,arms:armsGeometry(rig.suit),far}
        // After the arms are cut out: drop triangles that never show (src/fighterCull.ts).
        if(style==='roster')cullHidden(model.geometry,i)
        this.illustrations.set(key,look)
      }
      const oldShell=this.activeShells[i]
      if(oldShell) oldShell.visible=false
      this.activeShells[i]=look?.shell
      rig.full=look?.geometry ?? original.full
      rig.arms=look?.arms ?? original.arms
      rig.far=look?.far ?? rig.full
      rig.suit.material=look?.material ?? this.originalMaterials[i]
      rig.suit.geometry=rig.full
      if(look){look.shell.visible=true;look.shell.geometry=rig.full}
      // Spring pieces are measured on the model that is actually drawn (the cel models add hem bones).
      rig.springs=springBones(rig.suit,springSpecs[i],rig.tracked)
    }
  }
  private updateOutline(i:number,geometry:T.BufferGeometry) {
    const shell=this.activeShells[i]
    if(shell) shell.geometry=geometry
  }
  async load() {
    const [rigs] = await Promise.all([Promise.all(files.map(loadFighter)), waveReady])
    this.rigs = rigs
    this.setArtwork(this.artStyle)
    this.resize()
    // Decode Water's baked wave a couple of frames at a time while the menu is idle,
    // so the first Tidal Sweep in a match doesn't stall while it decodes.
    const prep = () => { if (wavePrep.next() && wavePrep.next()) setTimeout(prep, 30) }
    setTimeout(prep, 500)
  }
  resize() {
    effectsQuality.low = this.low
    renderer.setPixelRatio(Math.min(devicePixelRatio, this.low ? 0.83 : 1.35) * this.renderScale)
    renderer.setSize(innerWidth, innerHeight, false)
    outlineView.value = renderer.domElement.height
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  preview(style: number, t: number) {
    showArena(signalWorks)
    updateTurbine(this.reduced ? 0 : t)
    this.selected = style
    for (const [i, r] of this.rigs.entries()) {
      r.bracket.hidden = r.label.hidden = true
      r.fx.root.visible = r.ride.visible = r.shield.visible = false
      r.root.visible = r.shadow.visible = i === style
      if (i !== style) continue
      r.root.position.set(0, 0.017, 7.2)
      r.root.rotation.set(0, -0.28 + (!this.reduced ? Math.sin(t * 0.3) * 0.12 : 0), 0)
      r.root.scale.setScalar(1)
      r.suit.geometry = r.full
      this.updateOutline(i,r.full)
      ;(r.suit.material as T.MeshStandardMaterial).emissive?.setScalar(0)
      // Clear the hit flash and knockout fade, or a fighter who left the match mid-flash or knocked out
      // stays white in the lobby.
      ;((r.suit.material as T.Material).userData.flash as { value: T.Vector4 } | undefined)?.value.set(1, 1, 1, 0)
      r.mix.setTime(0)
      for (const joint of r.pose) {
        joint.bone.quaternion.copy(joint.rest)
        joint.sampled.copy(joint.rest)
      }
      r.hips.position.copy(r.restHips)
      r.sampledHips.copy(r.restHips)
      if (!this.reduced) breathe(r, i, t, 1)
      r.springs.update(0, still, true)
      r.shadow.position.set(0, 0.012, 7.2)
    }
    for (const p of pickupModels) p.group.visible = p.plate.visible = false
    drawDefence()
    drawTechniques([])
    drawWall()
    for (const m of emberPools) m.visible = false
    camera.fov = 34
    const distance = Math.max(3.72, 3.5 / camera.aspect)
    camera.position.set(-0.2, 1.15, 7.2 + distance)
    const target = vec(-distance * 0.14 * camera.aspect, 0.96, 7.2)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  /** A fixed overview of the active map with no fighters: used to capture the map-select pictures. */
  shot(from: [number, number, number], to: [number, number, number], fov = 50) {
    showArena(map)
    syncPickups()
    updateTurbine(0)
    updateArena(undefined, 0)
    for (const r of this.rigs) {
      r.root.visible = r.shadow.visible = false
      r.bracket.hidden = r.label.hidden = true
    }
    for (const p of pickupModels) p.group.visible = p.plate.visible = true
    drawDefence()
    drawTechniques([])
    drawWall()
    for (const m of emberPools) m.visible = false
    camera.fov = fov
    camera.position.set(...from)
    camera.lookAt(vec(...to))
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  private cameraMatch?: Match
  private stanceEye = rules.eye
  // What the renderer saw last frame, to notice hits, knockouts, landings and releases (render only).
  private seenHp: number[] = []
  private seenFlash: number[] = []
  private seenCast: number[] = []
  private seenLanding = 1
  private seenLand = [1, 1, 1, 1]
  private seenDash = [0, 0, 0, 0]
  /** Fractional particles carried between frames: slide dust and ride streaks per fighter. */
  private emitAcc = [0, 0, 0, 0, 0, 0, 0, 0]
  private koAt: number[] = []
  /** Hit-stop (on in the game, off in the audit harness so baselines stay comparable; ?hitstop=0 turns it off): heavy hits hold attacker and victim in their pose for 50-80 ms, the
   * victim shakes, then the pose blends back to live over 70 ms. Display only: the sim, positions and effects run on. */
  hitStop = false
  private holdAt = [-9, -9, -9, -9]
  private holdLen = [0, 0, 0, 0]
  private shakeAt = [-9, -9, -9, -9]
  private idle: number[] = [0, 0, 0, 0]
  /** Camera shake: trauma rises on impacts and decays; the shake is trauma squared (Eiserloh, GDC 2016). */
  private trauma = 0
  private shardTime = 0
  /** Game time since the last frame, clamped; drives render-only motion. */
  private frameStep = 0
  /** Follow-through per fighter: smoothed velocity and turn rate, and the current lean and roll. */
  private follow = [0, 1, 2, 3].map(() => ({ vel: new T.Vector3(), yaw: 0, turn: 0, lean: 0, roll: 0 }))
  private frameTime = 0
  /** Past FAR metres from `eye` each rival is drawn with its half-density version (with a little hysteresis so
   * it never flickers at the line). Called at the end of render; the audit harness calls it again after it
   * moves the camera. */
  pickDetail(match: Match, eye: T.Vector3) {
    for (const [i, r] of this.rigs.entries()) {
      if (i === match.player) continue
      r.isFar = eye.distanceTo(r.root.position) > (r.isFar ? FAR - 1 : FAR + 1)
      r.suit.geometry = r.isFar ? r.far : r.full
      this.updateOutline(i, r.suit.geometry)
    }
  }
  private heldPending = [false, false, false, false]
  /** Hit-stop: save the pose on the first frame of a hold, show it while holding, then blend back to live. */
  private applyHold(r: Artist, i: number, own: boolean, gameTime: number) {
    const bones = r.suit.skeleton.bones, t = gameTime - this.holdAt[i], len = this.holdLen[i]
    while (r.held.length < bones.length) r.held.push(new T.Quaternion())
    if (this.heldPending[i]) {
      this.heldPending[i] = false
      for (let k = 0; k < bones.length; k++) r.held[k].copy(bones[k].quaternion)
      r.heldHips.copy(r.hips.position)
    }
    if (t >= 0 && t < len + 0.07) {
      const w = t < len ? 1 : 1 - T.MathUtils.smoothstep(t - len, 0, 0.07)
      for (let k = 0; k < bones.length; k++) bones[k].quaternion.slerp(r.held[k], w)
      r.hips.position.lerp(r.heldHips, w)
    }
    const s = gameTime - this.shakeAt[i]
    if (!own && !this.reduced && s >= 0 && s < 0.12) {
      const amp = 0.035 * (1 - s / 0.12)
      r.root.position.x += amp * Math.sin(s * 310)
      r.root.position.z += amp * Math.cos(s * 270)
    }
    if (t >= 0 && t < len + 0.07 || s >= 0 && s < 0.12) r.root.updateMatrixWorld(true)
  }
  /** Camera position (test hook). */
  eye() { return camera.position.toArray() }
  render(match: Match, gameTime: number, dt: number, alpha: number) {
    showArena(map)
    syncPickups()
    updateTurbine(this.reduced ? 0 : gameTime)
    updateArena(match, this.reduced ? 0 : gameTime)
    const me = match.me,
      targetEye = me.sliding > 0 ? 0.89 : rules.eye
    if (this.cameraMatch !== match) {
      this.stanceEye = targetEye
      camera.fov = 78
      this.cameraMatch = match
      this.seenHp = match.fighters.map((a) => a.hp)
      this.seenFlash = match.fighters.map((a) => a.flash)
      this.seenCast = match.fighters.map((a) => a.cast?.age ?? -1)
      this.koAt = [-9, -9, -9, -9]
      this.holdAt = [-9, -9, -9, -9]; this.shakeAt = [-9, -9, -9, -9]
      this.trauma = 0
      shards.clear(); dust.clear(); streaks.clear(); sparkle.clear()
      this.seenLand = [1, 1, 1, 1]; this.seenDash = [0, 0, 0, 0]; this.emitAcc = [0, 0, 0, 0, 0, 0, 0, 0]
    }
    this.frameStep = Math.min(0.1, Math.max(0, gameTime - this.frameTime))
    this.frameTime = gameTime
    this.feel(match, gameTime)
    this.stanceEye += (targetEye - this.stanceEye) * (1 - Math.exp(-dt * 17))
    const eye = this.stanceEye
    const landing = Math.min(1,me.landingAge/.20)
    const compression = this.reduced ? 0 : .047 * Math.sin(Math.PI*landing)*(1-landing)*me.landingLoad
    const bob =
      !this.reduced && me.ground
        ? Math.sin(me.stride * 2) * Math.min(0.022, Math.hypot(me.vel.x, me.vel.z) * 0.003)
        : 0
    const targetFov =
      78 + (this.reduced ? 0 : Math.min(4, Math.max(0, Math.hypot(me.vel.x, me.vel.z) - kits[me.id].walk) * 0.8))
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 9))
    camera.updateProjectionMatrix()
    // Corrections glide out on a smoothstep ease.
    for (let i = 0; i < 4; i++) {
      if (this.glideAge[i] >= 1) continue
      this.glideAge[i] = Math.min(1, this.glideAge[i] + dt / this.glideTime[i])
      const t = this.glideAge[i]
      this.drawOffsets[i].copy(this.glideFrom[i]).multiplyScalar(1 - t * t * (3 - 2 * t))
    }
    camera.position.lerpVectors(me.previousP, me.p, alpha).add(this.drawOffsets[match.player] ?? ZERO).y += eye + bob + me.stairOffset - compression
    const look = facing(me.yaw, me.pitch)
    camera.lookAt(camera.position.clone().add(look))
    if (me.hp <= 0) {
      camera.position.y = me.p.y + 2.7
      camera.position.addScaledVector(facing(me.yaw, 0), -1.4)
      camera.lookAt(me.p.clone().add(vec(0, 0.65, 0)))
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.6)
    if (!this.reduced && this.trauma > 0) {
      // Rotation only, and only on the view: aim and movement never see it.
      const shake = this.trauma * this.trauma
      camera.rotateY(0.019 * shake * wobble(gameTime, 1))
      camera.rotateX(0.019 * shake * wobble(gameTime, 2))
      camera.rotateZ(0.024 * shake * wobble(gameTime, 3))
    }
    camera.updateMatrixWorld(true)
    for (const [i, r] of this.rigs.entries()) {
      const a = match.fighters[i],
        own = i === match.player,
        cast = a.cast,
        position = vec().lerpVectors(a.previousP, a.p, alpha).add(this.drawOffsets[i])
      const koAge = gameTime - this.koAt[i]
      const fading = a.hp <= 0 && !own && koAge < KO_TIME
      r.root.visible = a.hp > 0 || fading
      r.shadow.visible = (a.hp > 0 || fading) && !own
      r.bracket.hidden = r.label.hidden = true
      r.suit.geometry = own ? r.arms : r.full
      this.updateOutline(i,r.suit.geometry)
      r.root.position.copy(position)
      r.root.position.y += 0.014
      const recover = cast ? T.MathUtils.smoothstep(cast.age - S[i].release, 0.23, 0.72) : 1
      const offset = cast?.locked ? cast.yaw - a.yaw : 0
      const strikeYaw = a.yaw + Math.atan2(Math.sin(offset), Math.cos(offset)) * (1 - recover)
      r.root.rotation.set(0, own ? a.yaw : strikeYaw, 0)
      const fp = (globalThis as any).__fp?.[i] ?? FIRST_PERSON[i]
      r.root.scale.setScalar(own ? fp.scale : 1)
      if (fading) {
        // Pop up for a beat, then shrink into the shards.
        const k = koAge / KO_TIME
        const size = k < 0.22 ? 1 + 0.1 * (k / 0.22) : 1.1 * Math.pow(1 - (k - 0.22) / 0.78, 1.6)
        r.root.scale.set(size * (1 + 0.15 * (1 - size)), size, size * (1 + 0.15 * (1 - size)))
        r.shadow.scale.set(0.43 * size, 0.3 * size, 1)
      } else r.shadow.scale.set(0.43, 0.3, 1)
      if (own) {
        // Pivot the first-person arms about the eye as the aim pitches (plus the fighter's own tilt).
        // The tilt fades out looking down, where it would show the open shoulder ends of the cut-out arms.
        const pitch = a.pitch + (fp.tilt ?? 0) * T.MathUtils.clamp(1 + a.pitch / 0.6, 0, 1),
          base = vec(0, eye, 0),
          offset = base
            .clone()
            .multiplyScalar(fp.scale)
            .applyAxisAngle(vec(1, 0, 0), -pitch)
            .applyAxisAngle(vec(0, 1, 0), a.yaw)
        r.root.position.add(base.sub(offset))
        r.root.position.y += me.stairOffset
        r.root.rotation.set(-pitch, a.yaw, 0, 'YXZ')
        r.root.position.addScaledVector(facing(a.yaw, a.pitch), fp.forward)
        r.root.position.y -= fp.down
      }
      // Restore the sampled clip before applying the next frame's locomotion offsets.
      // Three's mixer skips writes to unchanged tracks, including a held pose.
      for (const joint of r.pose) joint.bone.quaternion.copy(joint.sampled)
      r.hips.position.copy(r.sampledHips)
      r.mix.setTime(cast ? Math.min(cast.age, S[i].clip - 0.0001) : 0)
      for (const joint of r.pose) {
        joint.sampled.copy(joint.bone.quaternion)
        joint.bone.quaternion.slerp(joint.rest, recover)
      }
      r.sampledHips.copy(r.hips.position)
      r.hips.position.lerp(r.restHips, recover)
      const [tr, tl, sr, sl, ur, ul, fr, fl, ch] = r.bones
      locomotion(a,strikeYaw,r.bones,r.hips as T.Bone,recover,own)
      // Idle life: breathing and a slow weight shift, only while standing still with nothing else going on.
      const resting = a.hp > 0 && a.ground && !cast && a.guard <= 0 && a.formTime <= 0 && a.gesture <= 0 &&
        a.sliding <= 0 && a.ride <= 0 && a.glide <= 0 && a.dash <= 0 && Math.hypot(a.vel.x, a.vel.z) < 0.6
      this.idle[i] += ((resting ? 1 : 0) - this.idle[i]) * (1 - Math.exp(-dt * (resting ? 3 : 12)))
      if (!own && !this.reduced && this.idle[i] > 0.001) breathe(r, i, gameTime, this.idle[i] * recover)
      const jab = a.gesture > 0 ? Math.sin(Math.PI * a.gesture / 0.2) * recover : 0
      ur.rotateX(-jab * .66)
      ul.rotateX(a.combo % 2 ? -jab * .52 : 0)
      if (a.formTime > 0 && recover > 0) {
        const progress = 1 - a.formTime / S[i].duration
        const bend = Math.sin(Math.PI * Math.max(0,progress)) * recover
        const arm = a.handSide > 0 ? ur : ul
        const wrist = a.handSide > 0 ? fr : fl
        if (i === 0) {
          ch.rotateY(a.handSide * bend * 0.58)
          arm.rotateY(-a.handSide * bend * 0.95)
          arm.rotateX(-0.45 * bend)
        } else if (i === 1) {
          arm.rotateZ(a.handSide * bend * 0.5)
          wrist.rotateY(a.handSide * Math.sin(progress * Math.PI * 2) * 0.76)
          ch.rotateY(a.handSide * bend * 0.30)
          ul.rotateX(-bend * 0.32)
        } else if (i === 2) {
          ch.rotateX(bend * 0.31)
          tr.rotateX(-bend * 0.48); sr.rotateX(bend * 0.62)
          ur.rotateX(-bend * 0.84); ul.rotateX(-bend * 0.84)
        } else {
          arm.rotateX(-bend * 0.92)
          wrist.rotateY(a.handSide * bend * 0.32)
          ch.rotateY(a.handSide * bend * 0.39)
        }
      }
      if (recover && (a.ride > 0 || a.glide > 0 || a.sliding > 0 || a.dash > .05)) {
        const low = a.sliding > 0
        tr.rotateX(-recover * (low ? 0.91 : 0.53))
        tl.rotateX(-recover * (low ? 0.32 : 0.23))
        sr.rotateX(0.74 * recover)
        sl.rotateX(0.43 * recover)
        ch.rotateX((low ? 0.22 : -0.12) * recover)
        if (low && !own) r.root.position.y -= 0.20 * recover
      }
      if (a.guard > 0) {
        const set = Math.min(1, (rules.guardTime-a.guard)*18, a.guard*12) * recover
        const contact = Math.min(1, a.counterFX*5)
        ch.rotateY([.42,-.22,0,.5][i]*set)
        ch.rotateX((i===2?.32:-.1)*set - contact*.16)
        ur.rotateX(-[.77,.95,.76,1.0][i]*set)
        ul.rotateX(-[.42,.95,.76,.53][i]*set)
        fr.rotateY((.58+contact*.22)*set)
        fl.rotateY(-(.58+contact*.22)*set)
        if(i===2){tr.rotateX(-.48*set);tl.rotateX(-.48*set);sr.rotateX(.75*set);sl.rotateX(.75*set)}
      }
      if(a.rail && !own && recover>.01){
        const side=a.surfaceNormal.x*Math.cos(a.yaw)-a.surfaceNormal.z*Math.sin(a.yaw)
        r.root.rotateZ(-side*(i===0?.49:.31)*recover)
        ch.rotateY(side*.24*recover)
        tr.rotateX(-.28*recover)
        sr.rotateX(.38*recover)
      }
      if(!own && i===3 && a.kickFX>0){
        const side=a.surfaceNormal.x*Math.cos(a.yaw)-a.surfaceNormal.z*Math.sin(a.yaw)
        const push=Math.min(1,a.kickFX/.20)*recover
        const [thigh,shin]=side<0?[tr,sr]:[tl,sl]
        thigh.rotateZ((side<0?-1:1)*push*.85)
        thigh.rotateX(-.50*push)
        shin.rotateX(.32*push)
        ch.rotateZ(side*.32*push)
      }
      const hit = Math.max(0, a.flash / 0.15)
      if (!own) ch.rotateX(-0.22 * hit)
      if (!own && r.root.visible) this.followThrough(r, a, i, recover, fading)
      if (!own && r.root.visible) {
        // Secondary motion last, on top of the finished pose.
        r.root.updateMatrixWorld(true)
        r.elbows.apply()
        r.wrists.apply()
        r.root.updateMatrixWorld(true)
        r.springs.update(this.frameStep, a.hp > 0 ? a.vel : still, a.hp <= 0 && !fading)
      }
      if (this.hitStop) this.applyHold(r, i, own, gameTime)
      const material = r.suit.material as T.MeshStandardMaterial
      if (material.emissive) material.emissive.setRGB(hit * 0.48, hit * 0.28, hit * 0.13)
      const flash = material.userData.flash as { value: T.Vector4 } | undefined
      if (flash) {
        if (fading) flash.value.set(1, 1, 1, 0.9 * (1 - koAge / KO_TIME) + 0.1)
        else {
          const tint = flashTint[Math.max(0, a.lastHitBy ?? i)] ?? flashTint[i]
          flash.value.set(tint.r, tint.g, tint.b, 0.72 * hit * hit)
        }
      }
      r.shadow.position.set(position.x, a.groundY + 0.02, position.z)
      if (vis(r.shield, a.hp > 0 && a.guard > 0 && i !== 2)) {
        r.shield.position.copy(position).y += a.sliding > 0 ? 0.76 : 1.12
        r.shield.rotation.set(0, a.yaw, i === 1 ? 0 : gameTime * (i === 0 ? 6 : -8), 'YXZ')
        r.shield.scale.setScalar(a.counterSpent ? 1.16 : 1)
      }
      if (vis(r.ride, a.hp > 0 && (a.ride > 0 || a.glide > 0 || a.dash > 0.02))) {
        r.ride.position.copy(position).y += 0.13
        r.ride.rotation.z = gameTime * 6
        r.ride.scale.setScalar(
          a.ride > 0 ? 1.35 * Math.max(0.22, Math.min(1, (0.92 - a.ride) * 12, a.ride * 10)) : 0.85,
        )
      }
      if (cast && !cast.blocked && a.hp > 0) {
        r.fx.root.position.copy(cast.origin)
        r.fx.root.rotation.set(-cast.pitch, cast.yaw, 0, 'YXZ')
        r.fx.update(cast.age - S[i].release)
      } else r.fx.root.visible = false
      if (
        !own &&
        a.hp > 0 &&
        me.hp > 0 &&
        a.p.distanceTo(me.p) < 21 &&
        match.los(camera.position, a.p.clone().add(vec(0, 1.45, 0)))
      ) {
        const screen = position
          .clone()
          .add(vec(0, 2.08, 0))
          .project(camera)
        if (screen.z < 1 && screen.z > 0 && Math.abs(screen.x) < 0.96 && Math.abs(screen.y) < 0.93) {
          r.label.textContent = S[i].name.toUpperCase() + '  ' + Math.ceil(a.hp) + ' HP'
          r.label.style.setProperty('--life', (100 * a.hp / a.maxHealth) + '%')
          r.label.hidden = false
          r.label.style.left = (screen.x * 0.5 + 0.5) * 100 + '%'
          r.label.style.top = (-screen.y * 0.5 + 0.5) * 100 + '%'
          const foot = position.clone().project(camera),
            height = Math.max(4, (screen.y - foot.y) * 0.5 * innerHeight)
          r.bracket.hidden = false
          r.bracket.style.left = (screen.x * 0.5 + 0.5) * 100 + '%'
          r.bracket.style.top = (0.5 - (foot.y + screen.y) * 0.25) * 100 + '%'
          r.bracket.style.setProperty('--bracket-height', height + 'px')
          r.bracket.style.setProperty('--bracket-width', height * 0.38 + 'px')
        }
      }
    }
    drawDefence(match)
    drawTechniques(match.forms, gameTime, (f, out) => this.rigs[f.owner].hands[Number(f.hand > 0)].getWorldPosition(out))
    pickupModels.forEach(({ group, plate }, i) => {
      const p = match.pickups[i]
      plate.visible = true
      group.visible = p.wait <= 0
      pickupModels[i].spin.rotation.y = gameTime * (pickupModels[i].kind === 'charge' ? 2.6 : 1.6)
      pickupModels[i].label.visible = group.position.distanceTo(camera.position) < 16
      group.position.y = p.y + 0.6 + (this.reduced ? 0 : Math.sin(gameTime * 3 + i) * 0.065)
      // A slow sparkle rises around pickups that are ready.
      if (group.visible && !this.reduced && sparkle.rand() < this.frameStep * 5) {
        const ang = sparkle.rand() * Math.PI * 2, tone = sparkleTone[pickupModels[i].kind]
        sparkle.emit(group.position.x + Math.cos(ang) * 0.38, p.y + 0.25 + sparkle.rand() * 0.5, group.position.z + Math.sin(ang) * 0.38,
          0, 0.55 + sparkle.rand() * 0.4, 0, 0.7 + sparkle.rand() * 0.3, 0.035 + sparkle.rand() * 0.02, tone[sparkle.rand() < 0.3 ? 1 : 0])
      }
    })
    drawWall(match.walls[0])
    emberPools.forEach((m, i) => {
      const h = match.hazards[i]
      if (vis(m, !!h)) {
        m.position.copy(h.p)
        ;(m.material as T.MeshBasicMaterial).opacity = 0.25 + h.life * 0.23
      }
    })
    // Shards age with game time, so they stay in step with the match whatever the frame rate.
    const step = Math.min(0.1, Math.max(0, gameTime - this.shardTime))
    this.shardTime = gameTime
    shards.update(this.reduced ? step * 1.6 : step)
    dust.update(step); streaks.update(step); sparkle.update(step)
    this.pickDetail(match, camera.position)
    renderRefraction(scene, camera)
    renderer.render(scene, camera)
  }
  /**
   * Follow-through (render only): the chest leans into speeding up and back when braking, the body rolls into
   * turns, and rivals squash a little on landing. Capped at 8 degrees, eased in and out, and scaled by
   * \`recover\`, so it fades to nothing while a signature clip plays.
   */
  private followThrough(r: Artist, a: Fighter, i: number, recover: number, fading: boolean) {
    const f = this.follow[i], dt = this.frameStep
    if (dt <= 0) return
    if (a.hp <= 0 || a.p.distanceToSquared(r.root.position) > 4) {
      f.vel.copy(a.vel)
      f.yaw = a.yaw
      f.turn = f.lean = f.roll = 0
    }
    // Acceleration from a velocity smoothed over ~0.1 s (ignores the vertical: jumps are not a lean).
    const k = 1 - Math.exp(-dt / 0.1)
    const ax = (a.vel.x - f.vel.x) / 0.1, az = (a.vel.z - f.vel.z) / 0.1
    f.vel.lerp(a.vel, k)
    let dy = a.yaw - f.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    f.yaw = a.yaw
    f.turn += (dy / dt - f.turn) * (1 - Math.exp(-dt / 0.08))
    const sin = Math.sin(a.yaw), cos = Math.cos(a.yaw)
    const ahead = ax * sin + az * cos
    const speed = Math.hypot(a.vel.x, a.vel.z)
    const ground = a.ground ? 1 : 0.4
    const leanTo = 0.14 * Math.tanh(ahead / 45) * ground
    // Centripetal pull in a turn: speed times turn rate, toward the inside.
    const rollTo = -0.12 * Math.tanh((speed * f.turn) / 30) * ground
    const ease = 1 - Math.exp(-dt / 0.07)
    f.lean += (leanTo - f.lean) * ease
    f.roll += (rollTo - f.roll) * ease
    const amount = this.reduced ? 0.5 * recover : recover
    const ch = r.bones[8]
    ch.rotateX(-f.lean * amount) // negative X tips this rig's chest forward
    r.root.rotateZ(f.roll * amount)
    // The head trails the turn by ~80 ms: it lags by the angle the body turned in that time, at most 9 degrees.
    const trail = T.MathUtils.clamp(-f.turn * 0.08, -0.16, 0.16)
    r.bones[11].rotateY(trail * amount)
    // Landing squash: up to 6% for 150 ms, volume kept.
    if (!fading && a.ground && a.landingAge < 0.15 && a.landingLoad > 0.2) {
      const q = 0.06 * Math.min(1, a.landingLoad) * Math.sin(Math.PI * (a.landingAge / 0.15)) * recover
      r.root.scale.y *= 1 - q
      const w = 1 / Math.sqrt(1 - q)
      r.root.scale.x *= w
      r.root.scale.z *= w
    }
  }
  private warmed = false
  /**
   * Shader warm-up: compiles every material in the scene, hidden effects included, once before the first
   * match, so the first Surge, wall or splash doesn't stall a frame while its shader compiles.
   */
  warm() {
    if (this.warmed) return
    this.warmed = true
    const hidden: T.Object3D[] = []
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
    try { renderer.compile(scene, camera) } finally { for (const o of hidden) o.visible = false }
  }
  /** Dust when a fighter lands or slides, element streaks when a rival dashes or rides. Render only. */
  private motionFx(a: Match['fighters'][number], i: number, own: boolean) {
    const dt = this.frameStep, r = dust.rand
    const alive = a.hp > 0
    // Landing: a low ring of dust that spreads from the feet, bigger for harder landings.
    if (alive && a.ground && a.landingAge < (this.seenLand[i] ?? 1) && a.landingLoad > 0.3) {
      const load = Math.min(1.4, a.landingLoad), n = Math.round(7 + 6 * load)
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + r() * 0.4, sp = 0.9 + 1.6 * load * (0.7 + r() * 0.5)
        dust.emit(a.p.x + Math.cos(ang) * 0.22, a.p.y + 0.05, a.p.z + Math.sin(ang) * 0.22, Math.cos(ang) * sp, 0.25 + r() * 0.35, Math.sin(ang) * sp,
          0.34 + r() * 0.16, (0.07 + r() * 0.05) * (0.8 + 0.4 * load), dustTone[k % 3])
      }
    }
    this.seenLand[i] = a.landingAge
    // Slide: a steady spray of dust kicked up behind the feet.
    const speed = Math.hypot(a.vel.x, a.vel.z)
    if (alive && a.sliding > 0 && a.ground && speed > 1) {
      this.emitAcc[i] += dt * 38
      const bx = -a.vel.x / speed, bz = -a.vel.z / speed
      while (this.emitAcc[i] >= 1) {
        this.emitAcc[i]--
        const side = (r() - 0.5) * 0.5
        dust.emit(a.p.x + bx * 0.25 - bz * side, a.p.y + 0.06, a.p.z + bz * 0.25 + bx * side,
          bx * speed * 0.18 - bz * side * 1.4, 0.35 + r() * 0.5, bz * speed * 0.18 + bx * side * 1.4, 0.32 + r() * 0.18, 0.06 + r() * 0.06, dustTone[(r() * 3) | 0])
      }
    } else this.emitAcc[i] = 0
    if (own || this.reduced || !alive) { this.seenDash[i] = a.dash; return }
    // Dash start: a burst of thin streaks along the body, trailing behind.
    const tone = streakTone[i]
    if (a.dash > 0 && (this.seenDash[i] ?? 0) <= 0 && speed > 1) {
      const bx = -a.vel.x / speed, bz = -a.vel.z / speed
      for (let k = 0; k < 9; k++) {
        const h = 0.25 + r() * 1.35, side = (r() - 0.5) * 0.7
        streaks.emit(a.p.x - bz * side, a.p.y + h, a.p.z + bx * side, bx * (3 + r() * 2), 0, bz * (3 + r() * 2), 0.18 + r() * 0.1, 0.03 + r() * 0.015, tone[k % 3], 9)
      }
    }
    this.seenDash[i] = a.dash
    // Wall ride and banked glide: a steady trail of streaks.
    if ((a.ride > 0 || a.glide > 0) && speed > 1) {
      this.emitAcc[4 + i] += dt * 30
      const bx = -a.vel.x / speed, bz = -a.vel.z / speed
      while (this.emitAcc[4 + i] >= 1) {
        this.emitAcc[4 + i]--
        const h = 0.3 + r() * 1.2, side = (r() - 0.5) * 0.6
        streaks.emit(a.p.x + bx * 0.3 - bz * side, a.p.y + h, a.p.z + bz * 0.3 + bx * side, bx * 2.2, 0, bz * 2.2, 0.2 + r() * 0.1, 0.026 + r() * 0.012, tone[(r() * 3) | 0], 8)
      }
    } else this.emitAcc[4 + i] = 0
  }
  /** Notices hits, knockouts, landings and nearby releases this frame: shards and camera trauma. Render only. */
  private feel(match: Match, gameTime: number) {
    const me = match.me
    for (const [i, a] of match.fighters.entries()) {
      const own = i === match.player
      const chest = vec(a.p.x, a.p.y + (a.sliding > 0 ? 0.6 : 1.1), a.p.z)
      const lostHp = (this.seenHp[i] ?? a.hp) - a.hp
      if (a.flash > (this.seenFlash[i] ?? 0) + 0.01 && lostHp > 0) {
        const by = a.lastHitBy ?? -1
        const from = by >= 0 && by !== i ? match.fighters[by].p : undefined
        const dir = from ? vec(a.p.x - from.x, 0.15, a.p.z - from.z).normalize() : undefined
        if (!own) shards.emit(chest, Math.round(5 + Math.min(10, lostHp / 5)), 3.2 + Math.min(3, lostHp / 18), elementShards[by >= 0 ? by : i], dir)
        // Heavy hits (signatures, knockouts): hold victim and attacker.
        if (this.hitStop && (lostHp >= 35 || a.hp <= 0)) {
          const len = a.hp <= 0 ? 0.08 : 0.05 + 0.03 * Math.min(1, (lostHp - 35) / 27)
          for (const k of by >= 0 && by !== i ? [i, by] : [i]) if (gameTime - this.holdAt[k] > this.holdLen[k]) { this.holdAt[k] = gameTime; this.holdLen[k] = len; this.heldPending[k] = true }
          this.shakeAt[i] = gameTime
        }
        if (own) this.trauma += Math.min(0.55, 0.2 + lostHp / 90)
        else if (by === match.player) this.trauma += Math.min(0.3, 0.08 + lostHp / 160)
      }
      if ((this.seenHp[i] ?? 0) > 0 && a.hp <= 0) {
        this.koAt[i] = gameTime
        shards.emit(chest, 26, 5.5, [...elementShards[i], '#ffffff'], undefined, 1.35)
        if (a.lastHitBy === match.player && !own) this.trauma += 0.32
      }
      const age = a.cast?.age ?? -1, release = S[i].release
      if (a.hp > 0 && age >= release && (this.seenCast[i] ?? -1) < release) {
        const d = a.p.distanceTo(me.p)
        this.trauma += own ? 0.16 : d < 14 ? 0.22 * (1 - d / 14) : 0
      }
      this.motionFx(a, i, own)
      this.seenHp[i] = a.hp
      this.seenFlash[i] = a.flash
      this.seenCast[i] = age
    }
    if (me.landingAge < this.seenLanding && me.landingLoad > 0.45) this.trauma += 0.2 * me.landingLoad
    this.seenLanding = me.landingAge
    this.trauma = Math.min(1, this.trauma)
  }
}
/** Breathing and a slow weight shift over the stance, scaled by `amount` (0..1). Offsets of a few degrees. */
function breathe(r: Artist, i: number, t: number, amount: number) {
  const [, , , , ur, ul, , , ch] = r.bones
  const rate = [0.36, 0.3, 0.24, 0.33][i]
  const b = Math.sin(t * Math.PI * 2 * rate + i * 1.7) * amount
  const sway = Math.sin(t * Math.PI * 2 * 0.11 + i * 2.3) * amount
  ch.rotateX(-0.032 * b)
  ch.rotateZ(0.022 * sway)
  ur.rotateZ(-0.022 * b)
  ul.rotateZ(0.022 * b)
  r.hips.position.y += 0.004 * b
}
