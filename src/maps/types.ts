import type { Vector3 } from 'three'

// Metres in world space; y is up and north is -Z.
export type Solid = { x: number; z: number; w: number; d: number; top: number; base: number }
export type Supply = { x: number; y: number; z: number; kind: 'health' | 'energy' | 'charge' }
export type Pad = { x: number; z: number; vy: number; vz: number; deck: number; label: string }
export type Rect = { x: number; z: number; w: number; d: number }

/** A timed set piece the simulation runs (the renderer and HUD read `Match.mapState`). */
export type MapEvent =
  /** A train crosses the arena along x on the line z, every `period` s after `first`, warning `warn` s ahead. */
  | { kind: 'express'; z: number; half: number; period: number; warn: number; pass: number; first: number; damage: number }
  /** Low zones flood for `rise` s every `period` s: Water wades faster, everyone else slower. */
  | { kind: 'tide'; zones: Rect[]; period: number; rise: number; first: number; depth: number }
  /** A spotlight sweeps the map in the windows given as [from, to] seconds remaining; standing in it builds Surge. */
  | { kind: 'spotlight'; windows: [number, number][]; radius: number; path: { x: number; z: number } }

export type MapDef = {
  id: string
  name: string
  blurb: string
  favours: string
  /** Half extents; integers, because the bots' route grid has one cell per metre. */
  bounds: { x: number; z: number }
  solids: Solid[]
  /** Stairs the bots may climb from the side. */
  sideSteps: Solid[]
  /** [x, z, y?] respawn sites. */
  spawns: number[][]
  supplies: Supply[]
  pads: Pad[]
  /** The player's opening position and facing: [x, y, z, yaw]. */
  start: [number, number, number, number]
  /** Three lanes of [x, y, z] openings; each rival takes one opening from a different lane. */
  lanes: number[][][]
  /** Steers a bot to the foot of a climb before it aims for a raised goal. */
  approach?: (from: Vector3, destination: Vector3) => Vector3
  event?: MapEvent
}
