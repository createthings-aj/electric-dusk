import type { Solid } from './types'

/** A collider that also tells the renderer how to dress it. */
export type Mass = Solid & { kind: string }
export const mass = (kind: string, x: number, z: number, w: number, d: number, top: number, base = 0): Mass => ({
  kind, x, z, w, d, top, base,
})

/**
 * Walkable stairs from the ground up to `top`, each riser at most 0.2 m (fighters step up 0.24 m).
 * (x, z) is the edge of the landing the stairs meet; (dx, dz) points away from the landing, down the flight.
 * `width` is across the flight.
 */
export function stairs(x: number, z: number, dx: number, dz: number, top: number, width: number, kind = 'stair'): Mass[] {
  const n = Math.ceil(top / 0.2 - 1e-6),
    rise = top / n,
    depth = 0.42
  return Array.from({ length: n - 1 }, (_, k) => {
    // k = 0 is the step next to the landing, one riser below it.
    const along = 0.21 + 0.02 + k * depth,
      cx = x + dx * along,
      cz = z + dz * along
    return mass(kind, cx, cz, dx ? depth : width, dz ? depth : width, top - (k + 1) * rise)
  })
}

/** Perimeter walls just outside the play bounds. */
export function perimeter(b: { x: number; z: number }, height: number, kind = 'wall'): Mass[] {
  return [
    mass(kind, -b.x - 0.4, 0, 0.8, 2 * b.z, height),
    mass(kind, b.x + 0.4, 0, 0.8, 2 * b.z, height),
    mass(kind, 0, -b.z - 0.4, 2 * b.x + 0.8, 0.8, height),
    mass(kind, 0, b.z + 0.4, 2 * b.x + 0.8, 0.8, height),
  ]
}
