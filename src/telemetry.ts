// Beta telemetry, client side: one visit per page load, a record when each match starts and ends (with frame-time
// numbers, so real machines show how the game runs on them), and up to five error reports per page load.
// Nothing personal is sent: no player id, no name, no page address. The server stores the browser and system family
// only (server/src/beta.ts). Browsers that ask not to be tracked (Do Not Track, Global Privacy Control) send nothing.
import { lobbyServer } from './net/config'

declare const __RIFT_VERSION__: string
/** The build: git commit, with "+" when built from uncommitted changes. "dev" in test bundles. */
export const VERSION = typeof __RIFT_VERSION__ === 'string' ? __RIFT_VERSION__ : 'dev'

const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
const optedOut = nav.globalPrivacyControl === true || nav.doNotTrack === '1' || new URLSearchParams(location.search).has('notrack')
// Pages opened from a file (Play.html offline) or a local test server do not report (?telemetrytest makes them).
const live = (/^https:/.test(location.protocol) && !/localhost|127\.0\.0\.1/.test(location.hostname)) || new URLSearchParams(location.search).has('telemetrytest')

export function report(kind: 'visit' | 'start' | 'end' | 'error', data: Record<string, unknown> = {}) {
  if (optedOut || !live) return
  const body = JSON.stringify({ k: kind, v: VERSION, d: data })
  try {
    fetch(lobbyServer() + '/api/log', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {})
  } catch {}
}

/** Sends the in-game feedback form; the server passes it on to the owner's Google Form. Resolves true once it is recorded. */
export async function sendFeedback(answers: { kind: string; email: string; text: string }, context: Record<string, unknown>) {
  try {
    const r = await fetch(lobbyServer() + '/api/feedback', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...answers, v: VERSION, c: context }),
    })
    return r.ok
  } catch {
    return false
  }
}

// Errors: the message and where it happened (file name and line only, no query strings), at most five per load.
let errors = 0
const seen = new Set<string>()
function reportError(message: string, where: string, stack = '') {
  const key = message + where
  if (errors >= 5 || seen.has(key)) return
  seen.add(key)
  errors++
  const trim = (s: string) => s.replace(/https?:\/\/[^\s)]*\/([^/\s)?#]+)(\?[^\s):]*)?/g, '$1')
  report('error', { message: trim(message).slice(0, 300), where: trim(where).slice(0, 120), stack: trim(stack).split('\n').slice(0, 4).join(' | ').slice(0, 300) })
}
export function watchErrors() {
  addEventListener('error', (e) => reportError(String(e.message || e.error || 'error'), (e.filename || '') + ':' + e.lineno + ':' + e.colno, e.error?.stack))
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string; stack?: string } | undefined
    reportError('unhandled: ' + String(r?.message ?? r), '', r?.stack)
  })
}

// Matches: frame times are collected while playing and summarised when the match ends.
let current: { mode: string; map: string; fighter: number; at: number; frames: number[] } | null = null
export function matchStarted(mode: 'practice' | 'tutorial' | 'online', map: string, fighter: number) {
  if (current) matchEnded('left')
  current = { mode, map, fighter, at: performance.now(), frames: [] }
  report('start', { mode, map, fighter })
}
export function matchFrame(ms: number) {
  if (current && ms > 0 && ms < 1000 && current.frames.length < 30000) current.frames.push(ms)
}
export function matchEnded(how: 'finished' | 'left', extra: Record<string, unknown> = {}) {
  if (!current) return
  const c = current
  current = null
  const f = [...c.frames].sort((a, b) => a - b)
  const at = (q: number) => (f.length ? f[Math.min(f.length - 1, Math.floor(q * f.length))] : 0)
  report('end', {
    mode: c.mode, map: c.map, fighter: c.fighter, how, seconds: (performance.now() - c.at) / 1000,
    frameMs: f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0, p95Ms: at(0.95), p99Ms: at(0.99),
    slowShare: f.length ? f.filter((x) => x > 33.4).length / f.length : 0, ...extra,
  })
}
