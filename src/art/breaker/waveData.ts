// Tidal Sweep's baked surface: 65 frames of quantised vertices (int16, /4096) and triangles.
// wave.bin is gzip of a lossless packing that compresses about twice as well as the raw frames:
//   'RRW1', frame count, then per frame (vertex count, index count), all as uint32 LE;
//   then every frame's positions as per-axis deltas, then every frame's indices encoded
//   against the running highest index; each of those two int16 streams is split into a
//   low-byte plane followed by a high-byte plane.
export type WaveFrame = { pos: Int16Array; idx: Uint16Array }

export function decodeWave(buffer: ArrayBuffer): WaveFrame[] {
  const dv = new DataView(buffer)
  if (dv.getUint32(0, true) !== 0x31575252) throw new Error('Unrecognised wave data')
  const count = dv.getUint32(4, true)
  const sizes: [number, number][] = []
  let vertices = 0,
    indices = 0
  for (let k = 0; k < count; k++) {
    const nv = dv.getUint32(8 + k * 8, true),
      ni = dv.getUint32(12 + k * 8, true)
    sizes.push([nv, ni])
    vertices += nv
    indices += ni
  }
  const bytes = new Uint8Array(buffer)
  let at = 8 + count * 8
  const unplane = (n: number) => {
    const out = new Int16Array(n),
      lo = bytes.subarray(at, at + n),
      hi = bytes.subarray(at + n, at + 2 * n)
    for (let i = 0; i < n; i++) out[i] = lo[i] | (hi[i] << 8)
    at += 2 * n
    return out
  }
  const deltas = unplane(vertices * 3),
    marks = unplane(indices)
  const frames: WaveFrame[] = []
  let p = 0,
    q = 0
  for (const [nv, ni] of sizes) {
    const pos = new Int16Array(nv * 3)
    for (let axis = 0; axis < 3; axis++) {
      let value = 0
      for (let i = 0; i < nv; i++) {
        value = (value + deltas[p + axis * nv + i]) << 16 >> 16
        pos[i * 3 + axis] = value
      }
    }
    p += nv * 3
    const idx = new Uint16Array(ni)
    let high = 0
    for (let i = 0; i < ni; i++) {
      const value = (high - marks[q + i]) & 0xffff
      idx[i] = value
      if (value === high) high++
    }
    q += ni
    frames.push({ pos, idx })
  }
  return frames
}

/** Fetches a gzip-wrapped binary asset (a URL or data: URL) and returns the inflated bytes. */
export async function inflate(url: string) {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error('Could not load ' + url)
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
