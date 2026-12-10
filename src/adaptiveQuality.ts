// Adaptive resolution: when frames run long the game draws at a lower resolution, and goes back up once there
// is room again. Pure logic (no DOM), fed one frame time at a time, so tests can drive it.
//
// - Target: about 55 fps, or 80% of the display's own rate on displays slower than that.
// - Down: more than a quarter of the frames in 2 s run long -> one step down the ladder.
// - Not helping: if 2 s later frames are not at least 8% faster, one more step; if even the lowest step does not
//   help, the slowness is not about resolution (a busy CPU, say, or a 30 fps power-saving cap), so it goes back and adapting pauses for 30 s, doubling each time.
// - Up: after 10 s with almost no long frames, one step up. A step up that has to be undone doubles that wait
//   (up to 80 s), so the controller settles instead of bouncing.
// - Changes wait for a calm moment (not hit, not casting) unless frames are very slow (worse than 30 fps).
export const LADDER = [1, 0.85, 0.72, 0.6] as const

export class AdaptiveQuality {
  level = 0
  private window: number[] = []
  private windowStart = 0
  private clock = 0
  private vsync = 1000 / 60
  private recent: number[] = []
  private holdUntil = 0
  private upWait = 10_000
  private holdFor = 30_000
  private quietSince = 0
  /** While stepping down: the mean frame time and level before the first step, to check it helped. */
  private checkFrom: number | null = null
  private checkLevel = 0
  private lastUpAt = -Infinity
  /** Set by the caller: what to do when the level changes (resize the canvas). */
  onChange: (scale: number) => void = () => {}

  get scale() { return LADDER[this.level] }

  /** The frame time (ms) the controller aims to stay under. */
  budget() { return Math.max(1000 / 55, this.vsync * 1.25) }

  /** Play started or resumed: the next 3 s of frames carry loading and shader work, so they are not judged. */
  settle() {
    this.window = []
    this.windowStart = this.clock + 3000
    this.checkFrom = null
  }

  /** dt: this frame's time in ms. calm: no fight going on around the player right now. */
  frame(dt: number, calm: boolean) {
    if (!(dt > 0) || dt > 250) return // tab switches and loading hitches say nothing about steady cost
    this.clock += dt
    // The display's own frame time: a low percentile of recent frames.
    this.recent.push(dt)
    if (this.recent.length > 300) this.recent.shift()
    // Capped at 17.5 ms (57 Hz) so a machine that is slow everywhere does not read as a slow display.
    if (this.recent.length >= 60) this.vsync = Math.min(17.5, [...this.recent].sort((a, b) => a - b)[Math.floor(this.recent.length * 0.05)])
    if (this.clock < this.windowStart) return
    const long = dt > this.budget()
    if (long) this.quietSince = this.clock
    this.window.push(dt)
    if (this.clock - this.windowStart < 2000) return
    const frames = this.window
    this.window = []
    this.windowStart = this.clock
    const mean = frames.reduce((a, b) => a + b, 0) / frames.length
    const longShare = frames.filter((f) => f > this.budget()).length / frames.length
    if (this.checkFrom !== null) {
      // The steps down just taken: did they help? Frames come in whole display intervals, so one step may not
      // show yet; keep going down to the bottom before deciding it was not about resolution.
      const before = this.checkFrom
      this.checkFrom = null
      if (mean > before * 0.92 && this.level < LADDER.length - 1) {
        this.checkFrom = before
        this.set(this.level + 1)
        return
      }
      if (mean > before * 0.92) {
        this.set(this.checkLevel)
        this.holdUntil = this.clock + this.holdFor
        this.holdFor = Math.min(240_000, this.holdFor * 2)
        return
      }
    }
    if (this.clock < this.holdUntil) return
    if (longShare > 0.25 && this.level < LADDER.length - 1 && (calm || mean > 34)) {
      // A step up that did not last makes the next one wait longer.
      if (this.clock - this.lastUpAt < this.upWait + 4000) this.upWait = Math.min(80_000, this.upWait * 2)
      this.checkFrom = mean
      this.checkLevel = this.level
      this.set(this.level + 1)
      this.quietSince = this.clock
      return
    }
    if (this.level > 0 && calm && this.clock - this.quietSince >= this.upWait && longShare < 0.02) {
      this.lastUpAt = this.clock
      this.set(this.level - 1)
      this.quietSince = this.clock
    }
  }

  private set(level: number) {
    level = Math.max(0, Math.min(LADDER.length - 1, level))
    if (level === this.level) return
    this.level = level
    this.onChange(this.scale)
  }

  /** For checks and the test hook. */
  state() {
    return { level: this.level, scale: this.scale, budget: +this.budget().toFixed(1), vsync: +this.vsync.toFixed(1), held: this.clock < this.holdUntil, upWait: this.upWait }
  }
}
