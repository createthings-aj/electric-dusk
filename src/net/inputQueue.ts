import type { NetInput } from './protocol'

// One player's inputs on the server. Every input the client predicted is played on the server tick it was made for,
// so the client's replay after a snapshot lines up with what the server did.
//  - Each input carries the client's tick number (seq). The server plays seq `next` on each of its ticks.
//  - If that input has not arrived yet, the server plays a guess for it (the last movement and aim, no presses) and
//    still acknowledges it, so the client does not replay a tick the server already ran. When the real input turns up
//    late, it is not played again, but any presses in it (slide, dodge, mobility, ultimate, guard) carry over to the
//    next tick, so a press is never lost.
//  - The server tells the client whether its inputs are arriving late (run slightly fast and build a small buffer) or
//    piling up (run slightly slow and drain it), so a jittery connection settles on just enough buffer.

/** Buttons that act on the tick they are pressed (packInput bit order): slide, dodge, mobility, ultimate, guard. */
export const PRESS_BUTTONS = 0b1111100
/** After this many guessed ticks in a row (about 0.2 s) the player is stalled: stop acknowledging ticks they never sent. */
const STALL = 18
/** A backlog longer than this (about a third of a second) is cut back to BACKLOG_KEEP inputs. */
const BACKLOG = 30
const BACKLOG_KEEP = 8
/** Ask for a faster client while a guess was needed within this many ticks. */
const LATE_WINDOW = 45
/** Ask for a slower client when the queue never fell below this depth for a whole window of this many ticks. */
const SPARE = 4
const SPARE_WINDOW = 180

export class InputQueue {
  private q: NetInput[] = []
  private next = 0
  private newest = 0
  private last: NetInput | null = null
  private carry = 0
  private stalled = 0
  private lateAt = -1e9
  private low = Infinity
  private lowFrom = 0
  private lowDone = 0
  /** The newest seq the server has played (really or by a guess): sent back as the ack. */
  ack = 0
  /** Counts for tests and audits. */
  guessed = 0
  trimmed = 0

  push(n: NetInput) {
    const seq = n[0]
    // Seqs only go up on one connection; a lower one means the client started over (a rejoin).
    if (seq <= this.newest) {
      this.q.length = 0
      this.next = 0
      this.stalled = 0
    }
    this.newest = seq
    if (!this.next) this.next = seq
    if (seq < this.next) {
      this.carry |= n[3] & PRESS_BUTTONS
      return
    }
    this.q.push(n)
  }

  /** The input to play this tick, or null before the player has sent anything. */
  take(tick: number): NetInput | null {
    if (this.q.length > BACKLOG) {
      while (this.q.length > BACKLOG_KEEP) this.carry |= this.q.shift()![3] & PRESS_BUTTONS
      this.next = this.q[0][0]
      this.trimmed++
    }
    this.low = Math.min(this.low, this.q.length)
    if (tick - this.lowFrom >= SPARE_WINDOW) {
      this.lowDone = this.low
      this.low = Infinity
      this.lowFrom = tick
    }
    const head = this.q[0]
    if (head && head[0] === this.next) {
      this.q.shift()
      this.next++
      this.stalled = 0
      this.last = head
      this.ack = head[0]
      if (!this.carry) return head
      const n: NetInput = [head[0], head[1], head[2], head[3] | this.carry, head[4], head[5]]
      this.carry = 0
      return n
    }
    if (!this.last) return null
    // Late (or a gap): play a guess for `next`.
    this.lateAt = tick
    this.guessed++
    if (this.stalled < STALL) {
      this.ack = this.next
      this.next++
    }
    this.stalled++
    const l = this.last
    return [this.ack, l[1], l[2], l[3] & ~PRESS_BUTTONS, l[4], l[5]]
  }

  /** 1: inputs are arriving late, run the client a little fast. -1: a spare backlog, run it a little slow. 0: as is. */
  pace(tick: number) {
    if (tick - this.lateAt < LATE_WINDOW) return 1
    if (this.lowDone >= SPARE && this.low >= SPARE) return -1
    return 0
  }
}
