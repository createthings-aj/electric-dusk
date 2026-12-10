import { ArenaView } from '../../src/artists'
import { Match, empty, Fighter } from '../../src/sim'
import { scene, camera, renderer } from '../../src/art/strike/court'
import { useMap, signalWorks } from '../../src/level'
import { mapById } from '../../src/maps'
import { rules, styles, kits } from '../../src/tuning'
import * as T from 'three'
const view = new ArenaView()
const W = window as any
W.A = { ready: false }
view.load().then(() => {
  view.setArtwork('roster')
  view.resize()
  let match: any, ghost: any
  const A = W.A
  Object.assign(A, { view, scene, camera, renderer, T, rules, styles, kits, empty,
    start(mapId = 'signal-works', seed = 30, level = 1) {
      useMap(mapById(mapId))
      match = new Match(-1, level, view.rigs.map((r: any) => r.anchor.clone()), 180, 8, seed)
      ghost = new Fighter(0)
      Object.defineProperty(match, 'me', { get: () => ghost, configurable: true })
      A.match = match
      return true
    },
    // Run n ticks. scripts: {fighterId: Input} overrides bots.
    tick(n = 1, scripts: any = null) {
      const ev: any[] = []
      for (let k = 0; k < n; k++) {
        if (scripts) for (const id in scripts) match.inputs[id] = scripts[id]
        match.tick(scripts?.[match.player] ?? empty())
        for (const e of match.events) ev.push({ type: e.type, who: e.who, other: e.other, text: e.text, t: match.time })
        match.events.length = 0
      }
      return ev
    },
    // Spectator render: camera placed relative to fighter id (or absolute).
    render(cam: any, dt = 1 / 60) {
      ghost.p.set(0, 50, 0); ghost.previousP.copy(ghost.p); ghost.hp = 100
      view.render(match, match.time, dt, 1)
      const f = match.fighters[cam.follow ?? 0]
      const yaw = cam.world ? 0 : f.yaw
      const off = new T.Vector3(cam.x ?? 0, cam.y ?? 1.2, cam.z ?? 4).applyAxisAngle(new T.Vector3(0, 1, 0), yaw + (cam.orbit ?? 0))
      const target = cam.at ? new T.Vector3(...cam.at) : f.p.clone().add(new T.Vector3(0, cam.h ?? 0.95, 0))
      camera.position.copy(cam.from ? new T.Vector3(...cam.from) : target.clone().add(off))
      camera.fov = cam.fov ?? 40
      camera.updateProjectionMatrix()
      camera.lookAt(target)
      camera.updateMatrixWorld(true)
      view.pickDetail(match, camera.position)
      renderer.info.reset()
      renderer.render(scene, camera)
      return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }
    },
    // First-person: take fighter id's seat and render through the game's own camera (as in play).
    firstPerson(id: number) {
      match.player = id
      Object.defineProperty(match, 'me', { get: () => match.fighters[id], configurable: true })
      return true
    },
    renderOwn(dt = 1 / 60) {
      renderer.info.reset()
      view.render(match, match.time, dt, 1)
      return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }
    },
    shot(q = 0.9) { return renderer.domElement.toDataURL('image/jpeg', q) },
    state() { return match.fighters.map((f: any) => ({ id: f.id, x: f.p.x, y: f.p.y, z: f.p.z, yaw: f.yaw, hp: f.hp, vx: f.vel.x, vy: f.vel.y, vz: f.vel.z, ground: f.ground, stride: f.stride, cast: f.cast ? f.cast.age : -1, flash: f.flash, landingAge: f.landingAge, landingLoad: f.landingLoad, score: f.score })) },
  })
  A.ready = true
})
