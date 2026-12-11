// Beta report from the live D1 database (uses your wrangler login; nothing else needed).
//   npm run report            last 7 days
//   npm run report -- 30      last 30 days
//   npm run report -- 7 local the local database from `wrangler dev`
const { execFileSync } = require('child_process')
const days = Number(process.argv[2] || 7), where = process.argv[3] === 'local' ? '--local' : '--remote'
const since = Date.now() - days * 86400_000
function q(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'riftriot-beta', where, '--json', '--command', sql], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  return JSON.parse(out)[0].results
}
const day = "strftime('%Y-%m-%d', at / 1000, 'unixepoch')"
const section = (title, rows) => { console.log('\n## ' + title); rows.length ? console.table(rows) : console.log('(none)') }
console.log(`# Rift Riot beta report: last ${days} days (${where.slice(2)})`)
section('Per day', q(`SELECT ${day} AS day,
  SUM(kind = 'visit') AS visits, SUM(kind = 'start' AND data LIKE '%"practice"%') AS practice, SUM(kind = 'start' AND data LIKE '%"tutorial"%') AS tutorials,
  SUM(kind = 'online-start') AS online_matches, SUM(kind = 'error') AS errors
  FROM events WHERE at > ${since} GROUP BY day ORDER BY day`))
section('Browsers (visits)', q(`SELECT browser, COUNT(*) AS visits FROM events WHERE kind = 'visit' AND at > ${since} GROUP BY browser ORDER BY visits DESC`))
section('How it runs (finished or left matches)', q(`SELECT browser, COUNT(*) AS matches,
  ROUND(AVG(json_extract(data, '$.frameMs')), 1) AS avg_frame_ms, ROUND(AVG(json_extract(data, '$.p95Ms')), 1) AS p95_frame_ms,
  ROUND(100 * AVG(json_extract(data, '$.slowShare')), 1) AS slow_frames_pct, ROUND(AVG(json_extract(data, '$.quality')), 2) AS avg_quality_step
  FROM events WHERE kind = 'end' AND at > ${since} GROUP BY browser ORDER BY matches DESC`))
section('Online matches', q(`SELECT json_extract(data, '$.map') AS map, COUNT(*) AS matches, ROUND(AVG(json_extract(data, '$.seconds'))) AS avg_seconds,
  ROUND(AVG(json_extract(data, '$.humans')), 1) AS avg_humans_at_end, SUM(json_extract(data, '$.finished')) AS finished
  FROM events WHERE kind = 'online-end' AND at > ${since} GROUP BY map`))
section('Top errors', q(`SELECT json_extract(data, '$.message') AS message, json_extract(data, '$.where') AS place, version, COUNT(*) AS n
  FROM events WHERE kind = 'error' AND at > ${since} GROUP BY message, place, version ORDER BY n DESC LIMIT 15`))
section('Feedback from before the Google Form (newest first)', q(`SELECT datetime(at / 1000, 'unixepoch') AS utc, version, browser, context, text FROM feedback WHERE at > ${since} ORDER BY at DESC LIMIT 30`))
