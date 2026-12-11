// Beta telemetry: error reports and match counts, stored in D1 (see migrations/). Player feedback now goes to a
// Google Form (src/links.ts); the old feedback table is kept for the reports already in it.
// Privacy: no IP addresses, player ids, names or full user-agent strings are stored. Only the browser and system
// family ("Chrome / macOS"), the game version, and small facts about the game (map, fighter, seconds played).
// Players can see this in privacy.html.

export interface BetaEnv {
  DB?: D1Database
  VERSION?: string
}

const KINDS = new Set(['visit', 'start', 'end', 'error'])
const MAX_BODY = 2048

/** Browser and system family only. */
export function browserFamily(ua: string | null) {
  ua ??= ''
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /OPR\//.test(ua) ? 'Opera'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other'
  const system = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS'
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other'
  return browser + ' / ' + system
}

// A visitor may send a burst of reports, not a flood. Counted per address in this isolate's memory for one
// minute and never stored, so a busy Worker may count a little loosely, which is fine for this purpose.
const recent = new Map<string, { n: number; t: number }>()
function tooMany(request: Request, kind: string, perMinute: number) {
  const key = kind + ':' + (request.headers.get('cf-connecting-ip') ?? 'local')
  const now = Date.now()
  const r = recent.get(key)
  if (!r || now - r.t > 60_000) {
    if (recent.size > 5000) recent.clear()
    recent.set(key, { n: 1, t: now })
    return false
  }
  return ++r.n > perMinute
}

/** Keeps a reported object small and flat: short strings, finite numbers and booleans only. */
function tidy(data: unknown) {
  const out: Record<string, string | number | boolean> = {}
  if (!data || typeof data !== 'object') return out
  for (const [k, v] of Object.entries(data as Record<string, unknown>).slice(0, 12)) {
    const key = k.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24)
    if (!key) continue
    if (typeof v === 'string') out[key] = v.slice(0, 300)
    else if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.round(v * 100) / 100
    else if (typeof v === 'boolean') out[key] = v
  }
  return out
}

async function body(request: Request) {
  const text = await request.text()
  if (text.length > MAX_BODY * 2) return null
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
}

const version = (v: unknown) => String(v ?? '').replace(/[^a-zA-Z0-9.+-]/g, '').slice(0, 24) || 'unknown'

/** POST /api/log { k: kind, v: version, d: {...} } */
export async function handleLog(request: Request, env: BetaEnv) {
  if (!env.DB) return new Response(null, { status: 204 })
  if (tooMany(request, 'log', 30)) return new Response(null, { status: 429 })
  const b = await body(request)
  if (!b || !KINDS.has(String(b.k))) return new Response(null, { status: 400 })
  const data = JSON.stringify(tidy(b.d))
  if (data.length > MAX_BODY) return new Response(null, { status: 413 })
  await env.DB.prepare('INSERT INTO events (at, kind, version, browser, data) VALUES (?, ?, ?, ?, ?)')
    .bind(Date.now(), String(b.k), version(b.v), browserFamily(request.headers.get('user-agent')), data).run()
  return new Response(null, { status: 204 })
}

/** Server-side events (online matches). Never throws: telemetry must not break a room. */
export async function record(env: BetaEnv, kind: string, data: Record<string, unknown>) {
  if (!env.DB) return
  try {
    await env.DB.prepare('INSERT INTO events (at, kind, version, browser, data) VALUES (?, ?, ?, ?, ?)')
      .bind(Date.now(), kind, version(env.VERSION ?? 'server'), 'server', JSON.stringify(tidy(data))).run()
  } catch {}
}
