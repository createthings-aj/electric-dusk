import * as T from 'three'

// Pooled, instanced effects: one draw call each, nothing allocated per frame.
// Effects are spawned from what the renderer already sees (hits, knockouts), never from the simulation,
// so they cannot change movement or move timing.

const MAX = 320
/** Flat cel shards: faceted chips that burst out, tumble, fall and shrink away. */
export function shardBurst(scene: T.Scene) {
  const geometry = new T.TetrahedronGeometry(1, 0)
  const material = new T.MeshBasicMaterial({ color: 0xffffff })
  const mesh = new T.InstancedMesh(geometry, material, MAX)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0, new T.Color())
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const p = new Float32Array(MAX * 3),
    v = new Float32Array(MAX * 3),
    spin = new Float32Array(MAX * 3),
    age = new Float32Array(MAX),
    life = new Float32Array(MAX),
    size = new Float32Array(MAX)
  let live = 0
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler(),
    s = new T.Vector3(),
    at = new T.Vector3(),
    c = new T.Color()
  let seed = 9
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296)
  return {
    /** count shards from `origin`, flung `speed` m/s, biased along `dir` (may be zero), in `colors`. */
    emit(origin: T.Vector3, count: number, speed: number, colors: (string | number)[], dir?: T.Vector3, scale = 1) {
      for (let k = 0; k < count && live < MAX; k++) {
        const i = live++
        const a = rand() * Math.PI * 2,
          up = rand() * 1.2 - 0.25,
          r = speed * (0.45 + rand() * 0.7)
        p[i * 3] = origin.x
        p[i * 3 + 1] = origin.y
        p[i * 3 + 2] = origin.z
        v[i * 3] = Math.cos(a) * r + (dir ? dir.x * speed * 0.6 : 0)
        v[i * 3 + 1] = (up + 0.55) * r + (dir ? dir.y * speed * 0.6 : 0)
        v[i * 3 + 2] = Math.sin(a) * r + (dir ? dir.z * speed * 0.6 : 0)
        for (let j = 0; j < 3; j++) spin[i * 3 + j] = (rand() - 0.5) * 18
        age[i] = 0
        life[i] = 0.32 + rand() * 0.3
        size[i] = (0.035 + rand() * 0.05) * scale
        mesh.setColorAt(i, c.set(colors[k % colors.length]))
      }
      mesh.instanceColor!.needsUpdate = true
    },
    update(dt: number) {
      for (let i = 0; i < live; i++) {
        age[i] += dt
        if (age[i] >= life[i]) {
          // Swap the last live shard into this slot.
          const j = --live
          for (const arr of [p, v, spin]) for (let k = 0; k < 3; k++) arr[i * 3 + k] = arr[j * 3 + k]
          age[i] = age[j]
          life[i] = life[j]
          size[i] = size[j]
          mesh.getColorAt(j, c)
          mesh.setColorAt(i, c)
          mesh.instanceColor!.needsUpdate = true
          i--
          continue
        }
        const drag = Math.exp(-dt * 3.2)
        v[i * 3] *= drag
        v[i * 3 + 2] *= drag
        v[i * 3 + 1] = v[i * 3 + 1] * drag - 14 * dt
        for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt
        const u = age[i] / life[i]
        // Pop to full size fast, hold, then shrink away over the last 40%.
        const g = size[i] * Math.min(1, u * 8) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1)
        e.set(spin[i * 3] * age[i], spin[i * 3 + 1] * age[i], spin[i * 3 + 2] * age[i])
        m.compose(at.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), q.setFromEuler(e), s.set(g, g * 1.6, g))
        mesh.setMatrixAt(i, m)
      }
      mesh.count = live
      mesh.instanceMatrix.needsUpdate = true
    },
    clear() {
      live = 0
      mesh.count = 0
    },
  }
}

/**
 * A pooled particle field of one flat cel shape (dust puffs, speed streaks, sparkles): one draw call,
 * fixed arrays, nothing allocated per frame. Each particle pops in over the first eighth of its life,
 * holds, then shrinks away, so the effect peaks early and leaves a short tail.
 */
export function particleField(scene: T.Scene, geometry: T.BufferGeometry, max: number, opts: { gravity: number; drag: number; align: boolean }) {
  const material = new T.MeshBasicMaterial({ color: 0xffffff })
  const mesh = new T.InstancedMesh(geometry, material, max)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0, new T.Color())
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const p = new Float32Array(max * 3), v = new Float32Array(max * 3)
  const age = new Float32Array(max), life = new Float32Array(max), size = new Float32Array(max), stretch = new Float32Array(max), turn = new Float32Array(max)
  const col = new Float32Array(max * 3)
  let live = 0, seed = 17, dirty = false
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296)
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), at = new T.Vector3(), d = new T.Vector3(), c = new T.Color()
  const Y = new T.Vector3(0, 1, 0)
  return {
    rand,
    /** One particle. `stretchBy` lengthens aligned shapes along their velocity. */
    emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, lifeS: number, sizeM: number, color: T.Color, stretchBy = 1) {
      if (live >= max) return
      const i = live++
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z
      v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz
      age[i] = 0; life[i] = lifeS; size[i] = sizeM; stretch[i] = stretchBy; turn[i] = rand() * Math.PI * 2
      col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b
      dirty = true
    },
    update(dt: number) {
      const drag = Math.exp(-dt * opts.drag)
      for (let i = 0; i < live; i++) {
        age[i] += dt
        if (age[i] >= life[i]) {
          const j = --live
          for (const arr of [p, v, col]) for (let k = 0; k < 3; k++) arr[i * 3 + k] = arr[j * 3 + k]
          age[i] = age[j]; life[i] = life[j]; size[i] = size[j]; stretch[i] = stretch[j]; turn[i] = turn[j]
          dirty = true
          i--
          continue
        }
        v[i * 3] *= drag; v[i * 3 + 2] *= drag
        v[i * 3 + 1] = v[i * 3 + 1] * drag + opts.gravity * dt
        for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt
        const u = age[i] / life[i]
        const g = size[i] * Math.min(1, u * 8) * (u > 0.55 ? 1 - (u - 0.55) / 0.45 : 1)
        if (opts.align) {
          d.set(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])
          const speed = d.length()
          if (speed > 1e-4) q.setFromUnitVectors(Y, d.multiplyScalar(1 / speed)); else q.identity()
          s.set(g, g * stretch[i], g)
        } else {
          q.setFromAxisAngle(Y, turn[i] + age[i] * 2)
          s.set(g, g * 0.62, g)
        }
        m.compose(at.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), q, s)
        mesh.setMatrixAt(i, m)
      }
      if (dirty) {
        for (let i = 0; i < live; i++) mesh.setColorAt(i, c.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]))
        mesh.instanceColor!.needsUpdate = true
        dirty = false
      }
      mesh.count = live
      mesh.instanceMatrix.needsUpdate = true
    },
    clear() { live = 0; mesh.count = 0 },
  }
}
