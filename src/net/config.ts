// Where the online lobby server (server/, a Cloudflare Worker) lives. Empty until it is deployed:
// then set this to its URL, for example 'https://rift-riot-lobby.<account>.workers.dev'.
// For testing, ?server=http://127.0.0.1:8787 on the game URL points at a local `npm run dev` in server/.
export const LOBBY_SERVER = ''

export function lobbyServer() {
  const override = new URLSearchParams(location.search).get('server')
  return (override && /^https?:\/\/[\w.:-]+$/.test(override) ? override : LOBBY_SERVER).replace(/\/$/, '')
}
