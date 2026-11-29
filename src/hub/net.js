import { Client } from '@colyseus/sdk'

// The shared Audition lobby (backend AuditionRoom, `audition`). Up to 8 real contestants per
// kitchen; the server owns every clock, the shared events, the mystery ingredient and the verdict.
// Everything here degrades to "offline": connect() resolves false when the server is unreachable
// and the hub falls back to its local solo simulation.
const DEFAULT_URL = 'ws://localhost:2567'

export function createNet() {
  let room = null
  let offset = 0 // server clock - local clock, ms (from every `phase` message)
  const last = { mystery: '', scale: 1 }
  const handlers = {}
  let results = null
  let resultWaiters = []
  const fire = (type, msg) => (handlers[type] || []).forEach((fn) => fn(msg))

  const api = {
    get online() {
      return !!room
    },
    get room() {
      return room
    },
    // Joins (or creates) a lobby. Resolves true once seated, false if the server is down/slow.
    async connect(options, timeoutMs = 2500) {
      if (room) return true
      const url = import.meta.env.VITE_SERVER_URL || DEFAULT_URL
      let joined = null
      try {
        const client = new Client(url)
        const pending = client.joinOrCreate('audition', options)
        const r = await Promise.race([pending, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs))])
        joined = r
      } catch (err) {
        return false
      }
      room = joined
      results = null
      last.mystery = ''
      room.onMessage('phase', (m) => {
        offset = m.now - Date.now()
        if (m.mystery) last.mystery = m.mystery
        if (m.scale) last.scale = m.scale
        fire('phase', m)
      })
      room.onMessage('event', (m) => fire('event', m))
      room.onMessage('guessResult', (m) => fire('guess', m))
      room.onMessage('results', (m) => {
        results = m
        resultWaiters.forEach((fn) => fn(m))
        resultWaiters = []
        fire('results', m)
      })
      room.onLeave(() => {
        room = null
        fire('left')
      })
      room.onError?.(() => {})
      return true
    },
    // Server clock now (ms).
    now: () => Date.now() + offset,
    phase: () => room?.state?.phase ?? '',
    // Seconds until the current phase ends / since it began (server clock).
    remaining: () => (room ? Math.max(0, (room.state.endsAt - api.now()) / 1000) : 0),
    sinceStart: () => (room ? Math.max(0, (api.now() - room.state.startedAt) / 1000) : 0),
    mystery: () => last.mystery,
    // Time scale of the server's clocks (1 in production; shrunk in tests / demos).
    scale: () => last.scale,
    npcNames: () => (room?.state?.npcNames || '').split(',').filter(Boolean),
    mine: () => room?.state?.seats?.get(room.sessionId),
    sessionId: () => room?.sessionId,
    // Every other real contestant: [{ id, name, x, y, z, yaw, speed, station, ready, connected }]
    others() {
      const out = []
      room?.state?.seats?.forEach((s, id) => {
        if (id !== room.sessionId) out.push({ id, name: s.name, x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, station: s.station, ready: s.ready, connected: s.connected, served: s.served })
      })
      return out
    },
    seatCount: () => room?.state?.seats?.size ?? 0,
    send: (type, msg) => room?.send(type, msg),
    on(type, fn) {
      ;(handlers[type] ||= []).push(fn)
      return () => (handlers[type] = handlers[type].filter((f) => f !== fn))
    },
    // Resolves with the server's verdict for this player (null if it never comes).
    waitResults(timeoutMs = 45000) {
      if (results) return Promise.resolve(results)
      return new Promise((resolve) => {
        const t = setTimeout(() => resolve(null), timeoutMs)
        resultWaiters.push((m) => {
          clearTimeout(t)
          resolve(m)
        })
      })
    },
    leave() {
      const r = room
      room = null
      results = null
      resultWaiters.forEach((fn) => fn(null))
      resultWaiters = []
      try {
        r?.leave()
      } catch {}
    },
  }
  return api
}
