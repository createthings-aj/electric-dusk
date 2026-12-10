// Which fighter triangles can ever be seen. Each fighter is posed through its moves (signature, sprint, jump,
// guard, quick attack, slide, mobility, Surge, idle) and rendered with every triangle in its own ID colour from
// 14 directions at two distances. Prints how many triangles never showed, and writes the masks
// with `write`, src/art/fighterCull.json, the lists src/fighterCull.ts drops at load.
//   node tools/audit/visibility.cjs [webkit] [write]
const { harness, start, fs, path, root } = require('./lib.cjs')
const write = process.argv.includes('write'), engine = process.argv.find((a) => a === 'webkit') || 'chromium'
;(async () => {
  const { server, base } = await start()
  const { browser, page } = await harness(engine, base, { init: () => { globalThis.__noCull = true } })
  page.setDefaultTimeout(0)
  const result = await page.evaluate(async () => {
    const T = A.T, R = A.renderer, SIZE = 512
    const target = new T.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true })
    const pixels = new Uint8Array(SIZE * SIZE * 4)
    const idMat = new T.MeshBasicMaterial({ fog: false })
    idMat.onBeforeCompile = (s) => {
      s.vertexShader = 'flat varying float triId;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntriId=float(gl_VertexID/3);')
      s.fragmentShader = 'flat varying float triId;\n' + s.fragmentShader.replace(/}\s*$/, 'float k=triId+1.;gl_FragColor=vec4(mod(k,256.),mod(floor(k/256.),256.),floor(k/65536.),255.)/255.;\n}')
    }
    const cam = new T.PerspectiveCamera(50, 1, 0.05, 50)
    const dirs = []
    for (let a = 0; a < 8; a++) dirs.push([Math.cos(a * Math.PI / 4), 0.15, Math.sin(a * Math.PI / 4)])
    for (let a = 0; a < 4; a++) dirs.push([Math.cos(a * Math.PI / 2 + 0.4) * 0.7, 0.7, Math.sin(a * Math.PI / 2 + 0.4) * 0.7])
    dirs.push([0.05, 1, 0.05], [0.6, -0.35, 0.6])
    const out = {}
    for (let job = 0; job < 8; job++) {
      const id = job % 4, far = job >= 4
      const rig = A.view.rigs[id], geo = far ? rig.far : rig.full, seen = new Uint8Array(geo.attributes.position.count / 3)
      let views = 0
      const shoot = () => {
        rig.suit.geometry = geo
        rig.root.updateMatrixWorld(true)
        const keep = new Set()
        rig.root.traverse((o) => keep.add(o))
        for (let o = rig.root; o; o = o.parent) keep.add(o)
        const hidden = []
        A.scene.traverse((o) => { if (!keep.has(o) && o.visible && !o.children.some((c) => keep.has(c))) { o.visible = false; hidden.push(o) } })
        const extras = []
        rig.root.traverse((o) => { if (o !== rig.suit && (o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible) { o.visible = false; extras.push(o) } })
        const bg = A.scene.background, mat = rig.suit.material, fog = A.scene.fog
        A.scene.background = null; A.scene.fog = null; rig.suit.material = idMat
        const centre = new T.Vector3(); rig.root.getObjectByName('Chest').getWorldPosition(centre)
        R.setRenderTarget(target); R.setClearColor(0x000000, 0)
        for (const dist of [2.6, 1.3]) for (const d of dirs) {
          const v = new T.Vector3(...d).normalize()
          const look = dist < 2 ? centre.clone().add(new T.Vector3(0, 0.35, 0)) : centre
          cam.position.copy(look).addScaledVector(v, dist); cam.lookAt(look); cam.updateMatrixWorld(true)
          R.clear(); R.render(A.scene, cam)
          R.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels)
          for (let p = 0; p < pixels.length; p += 4) {
            const k = pixels[p] + pixels[p + 1] * 256 + pixels[p + 2] * 65536
            if (k) seen[k - 1] = 1
          }
          views++
        }
        R.setRenderTarget(null)
        rig.suit.material = mat; A.scene.background = bg; A.scene.fog = fog
        for (const o of hidden) o.visible = true
        for (const o of extras) o.visible = true
      }
      const sample = async (steps, every, input) => {
        A.start('signal-works', 30, 1)
        for (const k of [0, 1, 2, 3]) if (k !== id) H.park(k)
        H.place(id, -20, -27, Math.PI / 2)
        const f = A.match.fighters[id]
        f.energy = 100; f.ultimate = 100; f.surge = 100
        A.tick(20, { [id]: A.empty() })
        for (let t = 0; t < steps; t++) {
          A.tick(1, { [id]: Object.assign(A.empty(), input(t)) })
          if (t % every) continue
          A.render({ follow: (id + 1) % 4 })
          shoot()
        }
        await new Promise((r) => setTimeout(r, 0))
      }
      await sample(10, 5, () => ({}))
      await sample(Math.ceil((A.styles[id].release + 0.8) * 90), 4, (t) => ({ signature: t === 0 }))
      await sample(90, 6, () => ({ z: 1, sprint: true }))
      await sample(90, 6, (t) => ({ jump: t < 20, z: 0.6 }))
      await sample(60, 6, (t) => ({ guard: t === 0 }))
      await sample(60, 4, (t) => ({ quick: t === 0 }))
      await sample(60, 6, (t) => ({ z: 1, sprint: true, slide: t > 10 && t < 40 }))
      await sample(90, 6, (t) => ({ z: 1, mobility: t === 5 }))
      await sample(120, 6, (t) => ({ ultimate: t === 0 }))
      await sample(60, 6, (t) => ({ x: 1, dodge: t === 3 }))
      let n = 0
      for (const s of seen) n += s
      // Safety margin: also keep every triangle that shares a corner with a seen one.
      const pos = geo.attributes.position.array, key = (v) => pos[v * 3].toFixed(4) + ',' + pos[v * 3 + 1].toFixed(4) + ',' + pos[v * 3 + 2].toFixed(4)
      const seenCorner = new Set()
      for (let t = 0; t < seen.length; t++) if (seen[t]) for (let k = 0; k < 3; k++) seenCorner.add(key(t * 3 + k))
      const keep = Uint8Array.from(seen)
      for (let t = 0; t < seen.length; t++) if (!keep[t]) for (let k = 0; k < 3; k++) if (seenCorner.has(key(t * 3 + k))) { keep[t] = 1; break }
      const drop = []
      for (let t = 0; t < keep.length; t++) if (!keep[t]) { if (drop.length && drop[drop.length - 2] + drop[drop.length - 1] === t) drop[drop.length - 1]++; else drop.push(t, 1) }
      const kept = keep.reduce((a, b) => a + b, 0)
      // Same fingerprint as src/fighterCull.ts geometryHash.
      let h = 0x811c9dc5
      for (let i = 0; i < pos.length; i++) h = Math.imul(h ^ Math.round(pos[i] * 2000), 0x01000193)
      out[job] = { tris: seen.length, seen: n, kept, views, list: { hash: (h >>> 0).toString(16) + ':' + pos.length, tris: seen.length, drop } }
    }
    return out
  })
  for (const [id, r] of Object.entries(result)) console.log(['Air', 'Water', 'Earth', 'Fire'][id % 4] + (id >= 4 ? ' far' : ''), r.tris, 'triangles,', r.seen, 'seen,', r.kept, 'kept with margin (' + (100 * r.kept / r.tris).toFixed(1) + '%) over', r.views, 'views')
  if (write) {
    fs.writeFileSync(path.join(root, 'src/art/fighterCull.json'), JSON.stringify(Object.fromEntries(Object.entries(result).map(([id, r]) => [id, r.list]))) + '\n')
    console.log('wrote src/art/fighterCull.json')
  }
  await browser.close(); server.close()
})().catch((e) => { console.error(e); process.exit(1) })
