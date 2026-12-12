// Runs the golden-replay bot matches tick by tick and prints every fighter's state, so two builds can be compared.
// To see where a movement change first makes a match diverge, bundle this in two checkouts (git worktree add), e.g.
//   npx esbuild tools/audit/stepdiff.ts --bundle --platform=node --outfile=/tmp/new.cjs && node /tmp/new.cjs > new.json
// and compare the two outputs tick by tick.
import { Vector3 } from 'three'
import { Match, empty } from '../../src/sim'
import { rules } from '../../src/tuning'
import { useMap, signalWorks } from '../../src/level'
import { maps } from '../../src/maps'
import fixture from '../../tests/release-anchors.json'
const anchors = (fixture as number[][]).map(([x, y, z]) => new Vector3(x, y, z))
const out: Record<string, string[]> = {}
for (const def of maps) {
  useMap(def)
  const m = new Match(-1, 1, anchors, rules.seconds, rules.limit, 4242)
  const rows: string[] = []
  for (let t = 0; t < 90 * 30; t++) {
    m.tick(empty())
    rows.push(JSON.stringify(m.fighters.map((a) => [a.p.x, a.p.y, a.p.z, a.vel.x, a.vel.y, a.vel.z, a.ground, a.groundY, a.hp, a.stairOffset, a.sliding, a.airborneAge])))
    m.events.length = 0
  }
  out[def.id] = rows
}
useMap(signalWorks)
console.log(JSON.stringify(out))
