import { Client } from '@colyseus/sdk'
import * as bloxity from '../bloxity.js'

// The shared Audition lobby (backend AuditionRoom, `audition`). Up to 8 real contestants per
// kitchen; the server owns every clock, the shared events, the mystery ingredient and the verdict.
// Everything here degrades to "offline": connect() resolves false when the server is unreachable
// and the hub falls back to its local solo simulation.
const DEFAULT_URL = 'ws://localhost:2567'

// Rewarded-ad check on the game server: joins the throwaway `rewards` room, sends the Bloxity reward
// token, waits for the verdict and leaves. Resolves true / false (server answered) or null when the
// server could not be reached (the caller then falls back to checking with the Bloxity API directly).
export async function verifyRewardOnServer(token, timeoutMs = 9000) {
  let room = null
  try {
    const url = bloxity.canResolveServer() ? (await bloxity.resolveServerEndpoint(bloxity.getUserId())).endpoint : import.meta.env.VITE_SERVER_URL || DEFAULT_URL
    room = await Promise.race([new Client(url).joinOrCreate('rewards', {}), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs))])
    return await new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), timeoutMs)
      room.onMessage('verified', (m) => {
        clearTimeout(t)
        resolve(!!m?.valid)
      })
      room.send('verify', { token })
    })
  } catch {
    return null
  } finally {
    try {
      room?.leave()
    } catch {}
  }
}

export function createNet() {
  let room = null
  let offset = 0 // server clock - local clock, ms (from every `phase` message)
  const last = { mystery: '', scale: 1, twist: '' }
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
      let joined = null
      let relayRoomId = ''
      const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])
      // Signed-in players send their Bloxity token; the server verifies it (never a client-sent id).
      const opts = { ...options, token: bloxity.getAuthToken() || undefined }
      // Own-server party play: a party seats together in one room (server filterBy partyKey).
      const party = bloxity.canResolveServer() ? await bloxity.getPartyLaunch() : null
      // Always sent: an empty key keeps non-party players out of a party's room (server filterBy partyKey).
      opts.partyKey = party && !party.managed && party.roomKey ? String(party.roomKey) : ''
      try {
        if (bloxity.canResolveServer()) {
          // Bloxity hosting: the matchmaker picks (or wakes) a pod; each endpoint is pinned to one pod,
          // so a new Client per attempt. Cold starts take up to ~45 s: retry with backoff, give up ~60 s.
          const deadline = Date.now() + 60000
          const launch = bloxity.launchRoomId()
          for (let attempt = 0; !joined; attempt++) {
            try {
              let target = null
              if (launch && attempt === 0) target = await bloxity.locateRoom(launch).catch(() => null)
              if (bloxity.wantsInstantMultiplayer() && attempt >= 0 && !target) {
                // CrazyGames "Play with friends": a fresh private room that friends are seated into.
                const ep = await bloxity.resolveServerEndpoint(bloxity.getUserId())
                relayRoomId = ep.relayRoomId
                joined = await new Client(ep.endpoint).create('audition', { ...opts, private: true })
              } else if (target) {
                relayRoomId = target.relayRoomId
                joined = await new Client(target.endpoint).joinById(target.roomId, opts)
              } else {
                const ep = await bloxity.resolveServerEndpoint(bloxity.getUserId())
                relayRoomId = ep.relayRoomId
                joined = await new Client(ep.endpoint).joinOrCreate('audition', opts)
              }
            } catch (err) {
              if (Date.now() > deadline) throw err
              await new Promise((r) => setTimeout(r, Math.min(4000, 800 * 2 ** attempt)))
            }
          }
          if (party) bloxity.partyJoined(joined.roomId)
          // Friends who accept an invite land in this exact room.
          bloxity.updateRoom(relayRoomId ? `${relayRoomId}~${joined.roomId}` : joined.roomId)
        } else {
          const url = import.meta.env.VITE_SERVER_URL || DEFAULT_URL
          joined = await withTimeout(new Client(url).joinOrCreate('audition', opts), timeoutMs)
        }
      } catch (err) {
        if (party) bloxity.partyFailed('connect-failed')
        return false
      }
      room = joined
      results = null
      last.mystery = ''
      last.twist = ''
      room.onMessage('phase', (m) => {
        offset = m.now - Date.now()
        if (m.mystery) last.mystery = m.mystery
        if (typeof m.twist === 'string') last.twist = m.twist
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
        bloxity.updateRoom('')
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
    // Judge's Twist for this run: a pantry category the dish should include ("" = none).
    twist: () => last.twist,
    // Time scale of the server's clocks (1 in production; shrunk in tests / demos).
    scale: () => last.scale,
    npcNames: () => (room?.state?.npcNames || '').split(',').filter(Boolean),
    mine: () => room?.state?.seats?.get(room.sessionId),
    sessionId: () => room?.sessionId,
    // Every other real contestant: [{ id, name, x, y, z, yaw, speed, station, ready, connected }]
    others() {
      const out = []
      room?.state?.seats?.forEach((s, id) => {
        if (id !== room.sessionId) out.push({ id, name: s.name, x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, station: s.station, ready: s.ready, connected: s.connected, served: s.served, outfit: s.look })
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
      bloxity.updateRoom('')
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

// The shared plaza (backend PlazaRoom, `plaza`): everyone in the plaza sees the same velvet-rope
// line, the NOW CALLING board, each other and each other's fun buttons. It is also the save channel:
// the client keeps NO progress in the browser; a signed-in player's progress lives only on the server
// (`progress` on join, `saveProgress` snapshots). Guests (and an offline session) keep theirs for the
// page only. Reconnects on its own while the page is open.
export function createPlazaNet() {
  let room = null
  let connecting = false
  let retryT = 0
  let lastOpts = null
  const handlers = {}
  const fire = (type, msg) => (handlers[type] || []).forEach((fn) => fn(msg))
  const api = {
    get online() {
      return !!room
    },
    get sessionId() {
      return room?.sessionId
    },
    on(type, fn) {
      ;(handlers[type] ||= []).push(fn)
    },
    async connect(opts) {
      lastOpts = opts
      if (room || connecting) return !!room
      connecting = true
      try {
        const o = { ...opts(), token: bloxity.getAuthToken() || undefined, partyKey: '' }
        const party = bloxity.canResolveServer() ? await bloxity.getPartyLaunch() : null
        if (party && !party.managed && party.roomKey) o.partyKey = String(party.roomKey)
        const url = bloxity.canResolveServer() ? (await bloxity.resolveServerEndpoint(bloxity.getUserId())).endpoint : import.meta.env.VITE_SERVER_URL || DEFAULT_URL
        const joined = await Promise.race([new Client(url).joinOrCreate('plaza', o), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), bloxity.canResolveServer() ? 60000 : 2500))])
        room = joined
        for (const t of ['progress', 'noProgress', 'serverError', 'ticket', 'calling', 'fx', 'boards', 'lineTimeout', 'reported']) room.onMessage(t, (m) => fire(t, m))
        room.onLeave(() => {
          if (room !== joined) return // replaced by reconnect()
          room = null
          fire('left')
          api.retry()
        })
        room.onError?.(() => {})
        room.send('load') // handlers are on: the server answers with the save + the boards
        fire('joined')
        return true
      } catch {
        api.retry()
        return false
      } finally {
        connecting = false
      }
    },
    // Leave and join again (a sign-in / sign-out: the server then answers with that account's save).
    reconnect(opts) {
      const r = room
      room = null
      if (r) {
        try {
          r.leave()
        } catch {}
      }
      return api.connect(opts || lastOpts)
    },
    retry() {
      clearTimeout(retryT)
      retryT = setTimeout(() => lastOpts && api.connect(lastOpts), 15000)
    },
    send: (type, msg) => {
      try {
        room?.send(type, msg)
      } catch {}
    },
    line: () => (room ? [...room.state.line] : []),
    callNo: () => room?.state?.callNo ?? 0,
    // Every other plaza player: [{ id, name, x, y, z, yaw, speed, away, hat, apron }]
    others() {
      const out = []
      room?.state?.players?.forEach((p, id) => {
        if (id !== room.sessionId) out.push({ id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed, away: p.away, hat: p.hat, apron: p.apron, outfit: p.outfit })
      })
      return out
    },
    name: (id) => room?.state?.players?.get(id)?.name ?? '',
  }
  return api
}
