import * as T from 'three'
const sat = (v) => Math.max(0, Math.min(1, v))
const smooth = (v) => {
  v = sat(v)
  return v * v * (3 - 2 * v)
}
const v = (x, y, z) => new T.Vector3(x, y, z)
const wind = ['#f2fff7', '#9fe7d6', '#e0fff6'],
  water = ['#145c99', '#178ebe', '#37c8e5', '#abf3ee', '#eaffff']
export function makeFX(i: number, anchor: T.Vector3, windDistance = 1.5) {
  const root = new T.Group(),
    pieces = []
  function part(geom, color, fn) {
    const mesh = new T.Mesh(geom, new T.MeshBasicMaterial({ color, side: T.DoubleSide, fog: false }))
    root.add(mesh)
    pieces.push([mesh, fn])
    return mesh
  }
  // Paired curves form tapered surfaces with a faceted edge.
  function strip(n, a, b) {
    const pts = [],
      idx = []
    for (let k = 0; k <= n; k++) {
      pts.push(...a(k / n).toArray(), ...b(k / n).toArray())
      if (k) {
        let j = k * 2
        idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setIndex(idx)
    return g
  }
  function flight(m, t, life, dist, arrival = 1, fade = 0.65) {
    const u = sat(t / life)
    m.position.copy(anchor)
    m.position.z += sat(u / arrival) * dist
    m.scale.setScalar(Math.max(0.001, smooth(t / 0.13) * (1 - smooth((u - fade) / (1 - fade)))))
    return u
  }
  const cube = new T.BoxGeometry()
  if (i === 0) {
    for (let j = 0; j < 6; j++) {
      const p = (u, edge) => {
        const a = u * (j % 2 ? 3.5 : 4.7) + j * 1.46,
          r = (j < 3 ? 0.4 : 0.53) + edge * 0.053 * Math.sin(u * Math.PI)
        return v(r * Math.cos(a), r * Math.sin(a), u * 0.28 + (j % 3) * 0.115)
      }
      part(
        strip(
          18,
          (u) => p(u, 0),
          (u) => p(u, 1),
        ),
        wind[j % 3],
        (m, t) => {
          const longer = windDistance > 1.5
          const u = longer ? flight(m, t, 0.86, windDistance, 0.8, 0.82) : flight(m, t, 0.76, windDistance)
          m.rotation.z = u * 3.5
          m.scale.multiplyScalar(0.55 + 0.7 * u)
        },
      )
    }
  } else if (i === 1) {
    for (let j = 0; j < 5; j++) {
      const p = (u, e) => {
        const a = u * 4.1 - 0.53,
          profile = Math.sin(Math.PI * u)
        return v(
          Math.sin(a) * 0.15 + 0.12 * Math.sin(u * 5),
          -0.22 + 0.36 * (1 - Math.cos(a)) + (j + e) * 0.084 * profile,
          0.02 + u * 1.08 + 0.2 * Math.sin(a) - 0.56 * smooth((u - 0.7) / 0.3) + (j + e) * 0.035 * profile,
        )
      }
      part(
        strip(
          14,
          (u) => p(u, 0),
          (u) => p(u, 1),
        ),
        water[j],
        (m, t) => {
          const u = flight(m, t, 0.82, 1.16)
          m.position.y -= 0.11 * u
          m.scale.x *= 1.4
        },
      )
    }
    for (let j = 0; j < 8; j++) {
      part(
        new T.ConeGeometry(0.082 + (j % 3) * 0.022, 0.3 + (j % 4) * 0.07, 4),
        water[2 + (j % 3)],
        (m, t) => {
          const u = (t - 0.46) / 0.54
          m.visible = u > 0 && u < 1
          if (!m.visible) return
          m.position
            .copy(anchor)
            .add(
              v(
                Math.sin(j * 8) * (0.1 + u * 0.4),
                0.1 + Math.cos(j * 5) * (0.1 + u * 0.34) - 0.25 * u * u,
                1.54 + (j % 3) * 0.13 + u * 0.26,
              ),
            )
          m.rotation.set(0.45 + j * 0.19, 0, Math.sin(j * 4) * 0.8)
          m.scale.setScalar(Math.max(0.001, Math.sin(Math.PI * u)))
        },
      )
    }
  } else if (i === 2) {
    for (let j = 0; j < 11; j++) {
      const side = (j % 3) - 1,
        row = Math.floor(j / 3),
        h = 0.27 + row * 0.13 + (side === 0 ? 0.23 : 0),
        width = 0.19 + (j % 4) * 0.035
      for (let cap = 0; cap < 2; cap++)
        part(cube, cap ? '#e9bd68' : ['#765342', '#a16f3e', '#886849'][j % 3], (m, t) => {
          const u = t - row * 0.083 - Math.abs(side) * 0.035,
            up = smooth(u / 0.14) * (1 - smooth((u - 0.55) / 0.29))
          m.visible = up > 0.004
          if (!m.visible) return
          m.position.set(
            anchor.x + side * (0.17 + 0.035 * row),
            0.016 + (cap ? h + 0.025 : h / 2) * up,
            anchor.z + 0.24 + row * 0.38 + side * 0.052 + cap * 0.035,
          )
          m.rotation.set(0.085 + 0.08 * row, side * 0.28, -side * 0.095)
          m.scale.set(width * (cap ? 1.02 : 1), up * (cap ? 0.048 : h), 0.32)
        })
    }
    for (let j = 0; j < 9; j++) {
      const side = j % 2 ? 1 : -1,
        row = j % 4
      part(cube, j % 3 ? '#6d5747' : '#cca667', (m, t) => {
        const u = t - 0.025 - row * 0.08,
          up = smooth(u / 0.13) * (1 - smooth((u - 0.56) / 0.27))
        m.visible = up > 0.004
        if (!m.visible) return
        m.position.set(
          anchor.x + side * (0.23 + (j % 3) * 0.074),
          0.08 * up,
          anchor.z + 0.3 + row * 0.35 + 0.035 * j,
        )
        m.rotation.set(0.38, side * 0.56, side * 0.55)
        m.scale.set(0.066 + (j % 3) * 0.038, 0.24 * up, 0.2)
      })
    }
  } else {
    for (let j = 0; j < 5; j++) {
      const p = (u, e) => {
        const thick = Math.pow(Math.sin(Math.PI * u), 0.78) * (1 - u * 0.57)
        return v(
          -0.1 + u * 0.62,
          0.03 + u * 0.67 - 0.22 * Math.sin(u * Math.PI) + (j + e - 2.5) * 0.082 * thick,
          0.04 + u * 1.18 + (j + e - 2.5) * 0.064 * thick,
        )
      }
      part(
        strip(
          10,
          (u) => p(u, 0),
          (u) => p(u, 1),
        ),
        ['#e83c39', '#ff7336', '#ffbc45', '#fff1a5', '#ff743f'][j],
        (m, t) => {
          const u = flight(m, t, 0.55, 0.85)
          m.rotation.z = -0.21 + 0.34 * u
        },
      )
    }
  }
  for (let j = 0; j < 14; j++) {
    const angle = j * 2.4,
      reach = 0.32 + (j % 4) * 0.1
    part(
      cube,
      [
        wind[j % 3],
        water[j % 5],
        ['#cba263', '#997349', '#e3bd89'][j % 3],
        ['#ff663d', '#ffc049', '#ffeb9b'][j % 3],
      ][i],
      (m, t) => {
        const age = (t - (i === 2 ? 0.12 : 0.05) - (j % 4) * 0.032) / (0.46 + (j % 3) * 0.08)
        m.visible = age > 0 && age < 1
        if (!m.visible) return
        m.position
          .copy(anchor)
          .add(
            v(
              Math.cos(angle) * age * reach,
              (i === 2 ? 0.07 : 0) +
                Math.sin(angle) * age * reach +
                (i === 2 ? 0.7 : 0) * Math.sin(age * Math.PI),
              (0.25 + age * (0.72 + (j % 4) * 0.2)) * (i === 0 ? windDistance / 1.5 : 1),
            ),
          )
        m.scale.setScalar((0.022 + 0.008 * (j % 4)) * Math.sin(Math.PI * age))
        m.scale.z *= i === 3 ? 3 : 1.4
        m.rotation.set(age * 3, angle, age * 2)
      },
    )
  }
  return {
    root,
    update(t) {
      root.visible = t >= 0 && t < 1.4
      if (!root.visible) return
      for (const [m, fn] of pieces) {
        m.visible = true
        fn(m, t)
      }
    },
  }
}
