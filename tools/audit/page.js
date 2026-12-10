// Injected helpers (audit only).
window.H = {
  strip(len = 16, half = 5) {
    const g = A.match.geo
    for (const hf of [half, 4, 3]) for (let z = -24; z <= 24; z += 1) for (let x = -20; x <= 20 - len; x += 1) {
      const cx = x + len / 2
      if (!g.some(b => b.top > 0.05 && Math.abs(cx - b.x) < b.w / 2 + len / 2 && Math.abs(z - b.z) < b.d / 2 + hf)) return { x, z, half: hf }
    }
    return null
  },
  place(id, x, z, yaw = 0) { const f = A.match.fighters[id]; f.p.set(x, 0, z); f.previousP.copy(f.p); f.vel.set(0, 0, 0); f.yaw = yaw; f.groundY = 0; f.ground = true; f.safe = 0; f.lastPos && f.lastPos.copy(f.p) },
  park(id) { const f = A.match.fighters[id]; f.hp = 0; f.dead = Infinity },
  still(ids) { const s = {}; for (const id of ids) s[id] = A.empty(); return s },
  sheet(cols, rows, cw, ch) { const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); H.c = c; H.g = g; H.cols = cols; H.cw = cw; H.ch = ch },
  cell(i, label, crop) { const d = A.renderer.domElement; crop = crop || [0, 0, d.width, d.height]; const x = (i % H.cols) * H.cw, y = Math.floor(i / H.cols) * H.ch; H.g.drawImage(d, crop[0], crop[1], crop[2], crop[3], x, y, H.cw, H.ch); if (label) { H.g.font = 'bold 15px Arial'; H.g.fillStyle = '#000a'; H.g.fillRect(x, y, H.g.measureText(label).width + 10, 21); H.g.fillStyle = '#fff'; H.g.fillText(label, x + 5, y + 16) } },
  out(q = 0.9) { return H.c.toDataURL('image/jpeg', q) },
  bone(id, name) { const v = new A.T.Vector3(); A.view.rigs[id].root.getObjectByName(name).getWorldPosition(v); return [v.x, v.y, v.z] },
}
// Open corridor: returns {x,z,dx,dz} start + unit direction with `len` metres clear, `half` metres each side, away from pickups.
H.corridor = (len = 28, half = 3) => {
  const g = A.match.geo, sup = A.match.pickups || []
  const clear = (x0, z0, x1, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = Math.abs(x1 - x0) / 2 + half, hd = Math.abs(z1 - z0) / 2 + half; return !g.some(b => b.top > 0.05 && Math.abs(cx - b.x) < b.w / 2 + hw && Math.abs(cz - b.z) < b.d / 2 + hd) }
  for (let z = -27; z <= 27; z += 1) for (let x = -21; x <= 21; x += 1) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const x1 = x + dx * len, z1 = z + dz * len
    if (Math.abs(x1) > 21 || Math.abs(z1) > 27) continue
    if (clear(x, z, x1, z1)) return { x, z, dx, dz }
  }
  return null
}
H.corridor2 = (len, half, minTop = 0.5) => {
  const g = A.match.geo
  const clear = (x0, z0, x1, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = Math.abs(x1 - x0) / 2 + half, hd = Math.abs(z1 - z0) / 2 + half; return !g.some(b => b.top > minTop && Math.abs(cx - b.x) < b.w / 2 + hw && Math.abs(cz - b.z) < b.d / 2 + hd) }
  const out = []
  for (let z = -27; z <= 27; z += 1) for (let x = -21; x <= 21; x += 1) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const x1 = x + dx * len, z1 = z + dz * len
    if (Math.abs(x1) > 21 || Math.abs(z1) > 27) continue
    if (clear(x, z, x1, z1)) out.push({ x, z, dx, dz })
  }
  return out
}
// Solo stage: hide everything except fighters; add a 1 m checker floor so foot sliding is visible.
H.stage = (on) => {
  const keep = new Set(); for (const r of A.view.rigs) for (const o of [r.root, r.shadow, r.fx.root, r.shield, r.ride]) keep.add(o)
  if (!H.floor) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#8d8a9c'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#7d7a8d'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32)
    const t = new A.T.CanvasTexture(c); t.wrapS = t.wrapT = A.T.RepeatWrapping; t.repeat.set(60, 60); t.magFilter = A.T.NearestFilter; t.colorSpace = A.T.SRGBColorSpace
    H.floor = new A.T.Mesh(new A.T.PlaneGeometry(120, 120), new A.T.MeshBasicMaterial({ map: t, fog: false })); H.floor.rotation.x = -Math.PI / 2; H.floor.position.y = 0.001; A.scene.add(H.floor)
  }
  H.hidden = []
  if (on) for (const o of A.scene.children) if (!keep.has(o) && o !== H.floor && o.visible && !o.isLight) { o.visible = false; H.hidden.push(o) }
  H.floor.visible = on
  H.bg = A.scene.background.clone(); if (on) A.scene.background.set('#b9b4c6')
}
H.unstage = () => { for (const o of H.hidden) o.visible = true; H.floor.visible = false; A.scene.background.copy(H.bg) }
// Render fighters only (stage) from a camera.
H.solo = (cam) => { A.render(cam); H.stage(true); A.camera.updateMatrixWorld(true); A.renderer.info.reset(); A.renderer.render(A.scene, A.camera); const i = { calls: A.renderer.info.render.calls, tris: A.renderer.info.render.triangles }; H.unstage(); return i }
