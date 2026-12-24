// Cloudflare Pages advanced mode. Forward only /ws and only to the named V21 Worker.
// Credentials and match data stay in the original service. No Worker keys belong in this file.
const status = (result, code = 200) =>
  Response.json({ game: 'strike-era', result }, { status: code, headers: { 'Cache-Control': 'no-store' } })
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/ws') return env.ASSETS.fetch(request)
    if (request.method !== 'GET') return status('method', 405)
    if (!env.GAME?.fetch) return status('unbound', 503)
    try {
      if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
        // Only for the network check. A real connection also needs a WebSocket hello.
        const health = await env.GAME.fetch(new URL('/?v=21', url).href)
        return health.ok && (await health.text()).trim().replace(/^STRIKE +ERA /, 'STRIKEERA ') === 'STRIKEERA V21 | WebSocket: /ws'
          ? status('ready')
          : status('wrong-service', 502)
      }
      const origin = request.headers.get('Origin')
      if (origin !== url.origin) return status('origin', 403)
      // Keep the original upgrade headers, Origin, connecting IP and the WebSocket response.
      return await env.GAME.fetch(request)
    } catch {
      return status('unavailable', 502)
    }
  },
}
