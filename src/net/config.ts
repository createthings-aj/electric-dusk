// Where the online lobby server (server/, a Cloudflare Worker) lives. Deployed with `cd server && npx wrangler deploy`.
// Leave it empty to switch online play off.
// For testing, ?server=http://127.0.0.1:8787 on the game URL points at a local `npm run dev` in server/.
export const LOBBY_SERVER = 'https://riftriot.online'

export function lobbyServer() {
  const override = new URLSearchParams(location.search).get('server')
  return (override && /^https?:\/\/[\w.:-]+$/.test(override) ? override : LOBBY_SERVER).replace(/\/$/, '')
}
