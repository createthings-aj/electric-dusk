// The online lobby protocol, shared by the game client (src/online.ts) and the Cloudflare server (server/).
// Kept free of browser, Three.js and Workers APIs so both sides and the tests can import it.

export const MAX_PLAYERS = 4
/** Map ids players can vote for, in the order the cards are shown. tests/match.ts checks it matches src/maps. */
export const MAP_IDS = ['signal-works', 'last-train-depot', 'monsoon-market', 'broadcast-peak'] as const
export type MapId = (typeof MAP_IDS)[number]
/** How long the map vote runs once it starts. It ends early when every player has voted. */
export const VOTE_SECONDS = 15
/** A quick-match room starts its vote by itself once this many players are in. */
export const QUICK_MIN_PLAYERS = 2
/** Seconds between the vote result and the fight starting. */
export const COUNTDOWN_SECONDS = 4
/** Seconds of 3, 2, 1, Fight! in the arena before an online fight begins (the server holds the sim still). */
export const FIGHT_COUNT_SECONDS = 3
/** The server sends a snapshot every this many sim ticks (90 per second). */
export const SNAPSHOT_TICKS = 5

export type Seat = { id: string; name: string; fighter: number; vote: MapId | null; host: boolean }
export type Phase = 'gathering' | 'voting' | 'chosen' | 'playing'
export type RoomState = {
  code: string
  quick: boolean
  phase: Phase
  seats: Seat[]
  /** Epoch ms when the vote closes, while phase is 'voting'. */
  voteEndsAt: number | null
  map: MapId | null
  seed: number | null
  /** Epoch ms when the fight starts, while phase is 'chosen'. */
  startsAt: number | null
}

/** One player's controls for one sim tick: [seq, x, z, buttons, yaw, pitch] (see src/net/snapshot.ts). */
export type NetInput = [number, number, number, number, number, number]
export type Slot = { id: string; name: string; fighter: number }
export type NetEvent = { type: string; who: number; other?: number; text?: string; p?: { x: number; y: number; z: number } }

export type ClientMsg =
  /** delta: this browser reads delta snapshots. */
  | { t: 'hello'; id: string; name: string; fighter: number; delta?: boolean }
  | { t: 'fighter'; fighter: number }
  | { t: 'vote'; map: MapId }
  /** Host only: start the vote (private rooms), or back to the room after a map is chosen. */
  | { t: 'start' }
  | { t: 'again' }
  /** Inputs for the next sim ticks, oldest first. */
  | { t: 'in'; i: NetInput[] }
  /** Round-trip probe: c is the client's clock (ms), echoed back in a pong. */
  | { t: 'ping'; c: number }

export type ServerMsg =
  | { t: 'state'; state: RoomState; you: string }
  | { t: 'error'; reason: 'full' | 'bad-room' | 'bad-message' }
  /** The fight begins (or is rejoined): everyone builds the same Match from map and seed. */
  | { t: 'start'; map: MapId; seed: number; slots: Slot[]; count?: number }
  /** k: server tick; a: the last of your inputs it has used; e: events since the last one; then either s, the whole
   * match (encodeMatch), or d, a delta against the previous snapshot on this connection (src/net/delta.ts). */
  | { t: 'snap'; k: number; a: number; b?: number; s?: Record<string, unknown>; d?: unknown; e: NetEvent[] }
  | { t: 'end' }
  | { t: 'pong'; c: number }

// Room codes avoid letters and digits that are easy to mix up (I/1, O/0).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function makeCode(random: () => number = Math.random) {
  let s = ''
  for (let i = 0; i < 5; i++) s += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]
  return s
}
export function isCode(s: string) {
  return /^[A-Z2-9]{5}$/.test(s) && [...s].every((c) => CODE_ALPHABET.includes(c))
}
export function isMap(s: unknown): s is MapId {
  return typeof s === 'string' && (MAP_IDS as readonly string[]).includes(s)
}
export function cleanName(s: unknown) {
  const name = String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16)
  return name && !offensive(name) ? name : 'Rioter'
}

// Names are shown to strangers, so slurs and the strongest profanity are refused (the player becomes "Rioter").
// Matching runs on a folded form: lower case, accents dropped, look-alike digits and symbols read as letters,
// letters allowed to repeat, so "F_u_u_c_k" and "5h1t" are caught.
// ANYWHERE words are refused inside any name. WORD words hide inside ordinary words (Scunthorpe, Cocktail, Dickens,
// Raccoon), so they are refused only as a whole word of the name, digits after them allowed ("Dick99").
const ANYWHERE = ['fuck', 'fuk', 'shit', 'bitch', 'whore', 'rapist', 'nazi', 'hitler', 'porn', 'nigger', 'nigga', 'faggot', 'fagot', 'retard', 'tranny', 'kike', 'wetback']
const WORD = ['cunt', 'cock', 'dick', 'pussy', 'slut', 'rape', 'kkk', 'spic', 'chink', 'coon', 'fag', 'cum', 'tit', 'tits']
const FOLDS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i' }
const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/./g, (c) => FOLDS[c] ?? c).replace(/[^a-z]/g, '')
// Each letter may repeat ("fuuuck"), but a doubled letter in the word must stay doubled, so the country Niger passes.
const stretch = (w: string) => w.split('').map((c) => c + '+').join('')
const ANYWHERE_RE = new RegExp(ANYWHERE.map(stretch).join('|'))
const WORD_RE = new RegExp('^(?:' + WORD.map(stretch).join('|') + ')$')
export function offensive(name: string) {
  if (ANYWHERE_RE.test(fold(name))) return true
  return name.split(/[\s_.-]+/).some((w) => WORD_RE.test(fold(w.replace(/\d+$/, ''))))
}

/** The map with the most votes; ties are broken at random, and with no votes any map can come up. */
export function tally(seats: Pick<Seat, 'vote'>[], random: () => number = Math.random): MapId {
  const counts = new Map<MapId, number>()
  for (const s of seats) if (s.vote) counts.set(s.vote, (counts.get(s.vote) ?? 0) + 1)
  const best = Math.max(0, ...counts.values())
  const pool = best ? MAP_IDS.filter((m) => counts.get(m) === best) : [...MAP_IDS]
  return pool[Math.floor(random() * pool.length)]
}

export function votesFor(state: RoomState, map: MapId) {
  return state.seats.filter((s) => s.vote === map).length
}
