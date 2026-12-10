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
