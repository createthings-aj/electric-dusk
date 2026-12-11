// Which hit marker a hit earns, read from the match's events (so it works the same solo and online).
// A crit is a hit that got the element bonus in Match.damage (sim.ts): the move's element beats the target and the
// hit was not guarded. The element comes from the move, not the attacker (a turned shot keeps its element), and
// melee combos and the map's train carry none.
import { kits, styles } from './tuning'

/** The element a hit's move carries, from its name; -1 for none. */
export function moveElement(text = '') {
  const name = text.replace(/^Surge · /, '')
  if (name === 'Cinders') return 3
  return styles.findIndex((s) => s.basic === name || s.move === name)
}

type HitEvent = { type: string; who: number; other?: number; text?: string }
export type MarkerKind = 'blocked' | 'hit' | 'crit' | 'ko'

/** guarded: "defender:attacker" pairs that reported a block in the same frame. */
export function hitKind(e: HitEvent, guarded: Set<string>): MarkerKind {
  if (guarded.has(e.other + ':' + e.who)) return 'blocked'
  const element = moveElement(e.text)
  return element >= 0 && kits[element].beats === e.other ? 'crit' : 'hit'
}
export function guardedPairs(events: HitEvent[]) {
  const set = new Set<string>()
  for (const e of events) if (e.type === 'block') set.add(e.who + ':' + e.other)
  return set
}
