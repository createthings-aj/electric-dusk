// Snapshot bandwidth probe: a four-bot server match on every map, encoded the way the server sends it.
// Prints kilobytes per second for whole snapshots and for deltas, raw and deflated, and checks that
// every delta rebuilds the exact snapshot. Run with: node tools/audit/netsize.cjs
import { Vector3 } from 'three'
import { deflateRawSync, createDeflateRaw, constants } from 'node:zlib'
/** Bytes on the wire with permessage-deflate (one stream per connection, flushed per message), as the live server negotiates. */
async function streamed(msgs: string[]) {
  const z = createDeflateRaw({ windowBits: 15 }); let n = 0
  z.on('data', (c: Buffer) => { n += c.length })
  for (const m of msgs) await new Promise<void>((ok) => { z.write(m); z.flush(constants.Z_SYNC_FLUSH, () => ok()) })
  return n
}
import { Match, empty } from '../../src/sim'
import { rules } from '../../src/tuning'
import { useMap, signalWorks } from '../../src/level'
import { maps } from '../../src/maps'
import { encodeMatch } from '../../src/net/snapshot'
import { diff, patch, roundDerived } from '../../src/net/delta'
// Byte planes: all first bytes of the XOR words, then all second bytes, and so on (zeros cluster).
const planes = (w: number[]) => { const n = w.length, out = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) for (let b = 0; b < 4; b++) out[b * n + i] = (w[i] >>> (8 * b)) & 255; return out }
import { SNAPSHOT_TICKS } from '../../src/net/protocol'
import fixture from '../../tests/release-anchors.json'
const anchors = fixture.map(([x, y, z]) => new Vector3(x, y, z))
const secs = 40
const main = async () => {
for (const def of maps) {
  useMap(def)
  const m = new Match(-1, 1, anchors, rules.seconds, rules.limit, 777)
  let prev: unknown = null, client: unknown = null
  const t = { full: 0, fullZ: 0, delta: 0, deltaZ: 0, maxDelta: 0, xz: 0, rz: 0, r: 0 }
  let prevR: unknown = null
  const fulls: string[] = [], rounded: string[] = []
  for (let k = 1; k <= secs * 90; k++) {
    m.tick(empty())
    if (k % SNAPSHOT_TICKS) continue
    const snap = JSON.parse(JSON.stringify(encodeMatch(m)))
    const full = JSON.stringify(snap)
    t.full += full.length; t.fullZ += deflateRawSync(full).length
    const d = prev === null ? { '$=': snap } : diff(prev, snap) ?? {}
    const wire = JSON.stringify(d)
    t.delta += wire.length; t.deltaZ += deflateRawSync(wire).length; t.maxDelta = Math.max(t.maxDelta, wire.length)
    const bits: number[] = [], dx = prev === null ? d : diff(prev, snap, bits) ?? {}
    const xs = JSON.stringify(dx)
    t.xz += deflateRawSync(Buffer.concat([Buffer.from(xs), planes(bits)])).length
    const back = patch(JSON.parse(JSON.stringify(prev)), JSON.parse(xs), bits)
    if (JSON.stringify(back) !== full) throw Error(def.name + ': xor rebuild differs at tick ' + k)
    client = patch(client, JSON.parse(wire))
    if (JSON.stringify(client) !== full) throw Error(def.name + ': delta rebuild differs at tick ' + k)
    const rs = roundDerived(JSON.parse(full)), rw = JSON.stringify(prevR === null ? { '$=': rs } : diff(prevR, rs) ?? {})
    fulls.push(full); rounded.push(rw)
    t.r += rw.length; t.rz += deflateRawSync(rw).length; prevR = rs
    prev = snap
  }
  const sf = await streamed(fulls), sr = await streamed(rounded)
  const kb = (b: number) => (b / secs / 1024).toFixed(1).padStart(6)
  console.log(def.name.padEnd(18), 'KB/s full', kb(t.full), ' full+deflate', kb(t.fullZ), ' delta', kb(t.delta), ' delta+deflate', kb(t.deltaZ), ' xor+deflate', kb(t.xz), ' rounded', kb(t.r), ' rounded+deflate', kb(t.rz), ' largest delta', (t.maxDelta / 1024).toFixed(1), 'KB')
  console.log(''.padEnd(18), 'ON THE WIRE (permessage-deflate): today', kb(sf), ' rounded deltas', kb(sr))
}
useMap(signalWorks)
}
main()
