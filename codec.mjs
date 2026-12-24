// Create one encoder per outgoing browser WebSocket. Call only on messages
// selected for delivery. A dropped delta needs the next periodic full state.
export function createEncoder() {
  const period = 15
  let prior = null, frame = 0
  return function encode(packet) {
    const out = { ...packet }
    if (['start', 'finish', 'left', 'hello'].includes(packet.op)) {
      prior = null
      frame = 0
    }
    if (packet.op !== 's') return out
    const rows = packet.s?.list
    if (packet.frame21 || packet.delta21 || !Array.isArray(rows) || !rows.length ||
        rows.some(row => !Array.isArray(row) || row.length > 58)) {
      // A different upstream may already have encoded its own wire format.
      prior = null
      return out
    }
    const wire = JSON.stringify(rows)
    if (wire.length < 160) {
      prior = null
      return out
    }
    // Game.state() reuses mutable equipment arrays. Save exactly what JSON
    // transmits, including nulls in place of missing or non-finite values.
    const next = JSON.parse(wire)
    const old = prior
    prior = next
    if (frame >= 0x7fffffff) frame = 0
    out.frame21 = ++frame
    delete out.delta21
    if (!old || (frame - 1) % period === 0 || old.length !== next.length ||
        next.some((row, i) => row.length !== old[i].length || row[0] !== old[i][0])) return out

    const patches = next.map((row, i) => {
      const patch = [0, 0], base = old[i]
      for (let k = 0; k < row.length; k++) {
        const value = row[k], previous = base[k]
        if (value === previous || (value && previous && typeof value === 'object' &&
            typeof previous === 'object' && JSON.stringify(value) === JSON.stringify(previous))) continue
        patch[k < 29 ? 0 : 1] |= 1 << (k % 29)
        patch.push(rows[i][k])
      }
      return patch
    })
    // Keep a full frame on scene changes when masks and metadata would cost more.
    if (JSON.stringify(patches).length + 32 + String(frame).length >= wire.length) return out
    out.s = { ...packet.s, list: patches }
    out.delta21 = true
    return out
  }
}
