// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing
// here may throw when the SDK is missing: a blocked sdk.bloxity.io leaves the
// game fully playable on the default avatar and keyboard controls.
// Docs: https://docs.bloxity.io/#html5
import { GAME_SLUG, GAME_TITLE, SETTINGS, DEV_MODE, coerceSetting } from './config.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready`
// flips once auth has settled so the signed-in avatar load isn't pre-empted.
export const authState = { ready: false, user: null, guest: null }

let latestEquipped = null
let latestProportions = null
const avatarListeners = new Set()
const proportionListeners = new Set()
const authListeners = new Set()
const settingListeners = new Set()
const respawnListeners = new Set()
const unsubscribers = []

function emit(listeners, ...args) {
  for (const fn of listeners) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}

// Fires on any customizer change (may fire twice: optimistic, then confirmed;
// keep handlers idempotent). Each returns an unsubscribe.
export function onAvatarChanged(fn) {
  avatarListeners.add(fn)
  return () => avatarListeners.delete(fn)
}
export function onProportionsChanged(fn) {
  proportionListeners.add(fn)
  return () => proportionListeners.delete(fn)
}
export function subscribeAuth(fn) {
  authListeners.add(fn)
  fn(authState)
  return () => authListeners.delete(fn)
}
// fn(key, value) on every change of a SETTINGS key (already coerced).
export function onSetting(fn) {
  settingListeners.add(fn)
  return () => settingListeners.delete(fn)
}
// The portal's own pause-menu "Respawn" button.
export function onRespawnRequest(fn) {
  respawnListeners.add(fn)
  return () => respawnListeners.delete(fn)
}

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the
// portal handshake answers; a null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 2500
let settleTimer = null

function settleAuth() {
  settleTimer = null
  if (authState.ready) return
  authState.ready = true
  emit(authListeners, authState)
}

function onUser() {
  const SDK = sdk()
  const user = SDK ? SDK.auth.getUser() : null
  latestEquipped = null // a different account's equip event must not linger
  latestProportions = null

  if (user || authState.ready) {
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = null
    authState.ready = true
  } else if (!settleTimer) {
    settleTimer = setTimeout(settleAuth, GUEST_SETTLE_MS)
  }
  authState.user = user
  try {
    authState.guest = user || typeof SDK.auth.getGuest !== 'function' ? null : SDK.auth.getGuest()
  } catch {
    authState.guest = null
  }
  emit(authListeners, authState)
}

// Name for the HUD badge.
export function displayName() {
  const u = authState.user
  if (u) return u.displayName || u.username || u.name || 'Player'
  const g = authState.guest
  if (g) return g.displayName || g.username || g.name || 'Guest'
  return sdk() ? 'Guest' : 'Offline'
}

// The player's Bloxity profile picture (user, else the guest's derived one) as an absolute
// http(s) URL, '' when there is none. Relative paths resolve against the CDN (staticUrl).
export function getPfp() {
  const raw = authState.user?.pfp || authState.guest?.pfp
  if (typeof raw !== 'string' || !raw) return ''
  try {
    let base = 'https://static.bloxity.io'
    try {
      base = sdk()?.environment?.()?.staticUrl || base
    } catch {
      // Older SDK builds have no environment().
    }
    const url = new URL(raw, base)
    return /^https?:$/.test(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

// --- Init ---------------------------------------------------------------
let initialised = false

export function init() {
  if (initialised) return
  initialised = true

  const SDK = sdk()
  if (!SDK) {
    if (DEV_MODE) console.info('[bloxity] VITE_DEV_MODE=true: skipping SDK/CDN, running on the default avatar')
    else console.info('[bloxity] SDK not loaded: running offline on the default avatar')
    authState.ready = true
    emit(authListeners, authState)
    return
  }

  try {
    const onLocalhost = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
    SDK.init(onLocalhost ? { gameSlug: GAME_SLUG, portalUrl: 'https://bloxity.io' } : { gameSlug: GAME_SLUG })
    SDK.game.loadingStep(`Loading ${GAME_TITLE}`)

    for (const key of Object.keys(SETTINGS)) {
      const off = SDK.settings.listen(key, (raw) => {
        const next = coerceSetting(key, raw)
        if (settings[key] === next) return
        settings[key] = next
        emit(settingListeners, key, next)
      })
      if (typeof off === 'function') unsubscribers.push(off)
    }
    SDK.settings.triggerAll?.()

    unsubscribers.push(SDK.auth.onUserChanged(onUser))

    if (typeof SDK.avatar?.onAvatarChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onAvatarChanged((equipped) => {
          // The event payload wins over getEquipped(), which can lag the event.
          if (equipped && typeof equipped === 'object') latestEquipped = equipped
          emit(avatarListeners)
        }),
      )
    }
    if (typeof SDK.avatar?.onProportionsChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onProportionsChanged((proportions) => {
          if (proportions && typeof proportions === 'object') latestProportions = proportions
          emit(proportionListeners)
        }),
      )
    }

    unsubscribers.push(
      SDK.player.onEvent((event) => {
        if (event === 'respawn_request') emit(respawnListeners)
      }),
    )

    SDK.game.loadingStep('Building the island')
  } catch (err) {
    console.warn('[bloxity] init failed; running without the SDK', err)
    authState.ready = true
    emit(authListeners, authState)
  }
}

export function loadingStep(text) {
  try {
    sdk()?.game.loadingStep(text)
  } catch {
    // Non-fatal.
  }
}

let announcedFirstFrame = false

// Call once the scene has rendered: tells the portal loading is done.
export function notifyFirstFrame() {
  if (announcedFirstFrame) return
  announcedFirstFrame = true
  const SDK = sdk()
  if (!SDK) return
  try {
    SDK.game.loadingEnd()
    SDK.game.gameplayStart()
  } catch {
    // Non-fatal.
  }
}

export function teardown() {
  for (const off of unsubscribers.splice(0)) {
    try {
      off()
    } catch {
      // Tearing down anyway.
    }
  }
  try {
    sdk()?.game.gameplayEnd()
  } catch {
    // Non-fatal.
  }
}

// --- Avatar accessors (null when the SDK is unavailable or the call throws) ---
export function getEquippedAvatar() {
  if (latestEquipped) return latestEquipped
  try {
    return sdk()?.avatar.getEquipped() ?? null
  } catch {
    return null
  }
}

// { height, shoulderWidth, armLength, legOffsetX, torsoScaleX, neckHeight,
// headScale }, normalised around 1.0; loader.js applyProportions() consumes it.
export function getProportions() {
  try {
    const current = sdk()?.avatar.getProportions()
    return latestProportions ? { ...current, ...latestProportions } : current ?? null
  } catch {
    return latestProportions
  }
}

// Skin texture URL with the worn face, shirt and pants already drawn on.
export function getSkinTextureUrl() {
  try {
    const url = sdk()?.avatar?.getSkinTextureUrl?.()
    return typeof url === 'string' && url ? url : null
  } catch {
    return null
  }
}

export const canCustomize = () => typeof sdk()?.avatar?.toggleCustomizer === 'function'

// Opens / closes the portal's avatar editor; edits come back through onAvatarChanged.
export function toggleCustomizer() {
  try {
    sdk()?.avatar.toggleCustomizer()
  } catch {
    // Ignore.
  }
}

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint(userId) {
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  if (cold) console.info('[net] waking up a server...')
  return { endpoint, relayRoomId: roomId }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it is gone, full or
// can't be found. A bare id needs the matchmaker's cross-pod directory (a plain joinById through
// any relay would usually land on another pod); a relay~room id is joined through its relay.
export async function locateRoom(id) {
  const playUrl = (() => {
    try {
      return sdk()?.environment?.()?.playUrl
    } catch {
      return '' // Older SDK builds have no environment().
    }
  })()
  if (!playUrl || !id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  if (relay) return { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay }
  const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
  const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
  const r = rooms.find((r) => r.colyseusRoomId === roomId && !r.locked && r.players < r.maxPlayers)
  return r ? { endpoint: r.joinUrl, roomId: r.colyseusRoomId, relayRoomId: r.relayRoomId } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export function updateRoom(roomId) {
  try {
    sdk()?.game?.updateRoom?.(roomId)
  } catch {
    // Ignore.
  }
}

// --- Portal -----------------------------------------------------------
export function showMenu() {
  try {
    sdk()?.portal.showMenu(true)
  } catch {
    // Ignore.
  }
}

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}

export function requestFullscreen(on) {
  try {
    const SDK = sdk()
    if (!SDK) return
    if (on) SDK.portal.requestFullscreen()
    else SDK.portal.exitFullscreen()
  } catch {
    // Ignore.
  }
}

// ============================================================================
// Extra Bloxity integrations (everything except Gems, which this game never sells).
// ============================================================================
const safe = (fn, fallback = null) => {
  try {
    return fn() ?? fallback
  } catch {
    return fallback
  }
}

// --- Ads ---------------------------------------------------------------------
// Boxity may start a midroll at any time: the game MUST pause + mute on start and resume on end.
export function onAdBreak(onStart, onEnd) {
  const SDK = sdk()
  if (!SDK?.ads) return () => {}
  const offs = [
    safe(() => SDK.ads.onBreakStart((info) => onStart?.(info))),
    safe(() => SDK.ads.onBreakEnd((info) => onEnd?.(info))),
  ]
  return () => offs.forEach((off) => typeof off === 'function' && safe(off))
}

// Checks a reward token with the Bloxity API (each token verifies once, for this game, within 5 minutes).
// Grant the reward only when this resolves true.
export async function verifyAdReward(rewardToken) {
  if (!rewardToken) return false
  try {
    const res = await fetch(`${apiUrl()}/v1/ads/reward/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ gameSlug: GAME_SLUG, rewardToken }),
    })
    const out = res.ok ? await res.json() : null
    return !!out?.valid
  } catch {
    return false
  }
}

export const rewardedAdsAvailable = () => !!safe(() => sdk()?.ads?.isAvailable?.(), false)

// Resolves { status, rewardToken?, test?, reason? }; never rejects. Grant only on status 'completed'.
export async function showRewardedAd(placement = 'extra-wins') {
  try {
    return (await sdk().ads.showRewarded(placement)) || { status: 'error' }
  } catch {
    return { status: 'error' }
  }
}

// Which screens this game has, for Boxity's banner slots. Gameplay banners stay off (show: false).
export function declareAdScreens() {
  safe(() => sdk()?.ads?.declareScreens?.({ menu: {}, panel: {}, results: {}, gameplay: { show: false } }))
}
// Shows the banner layout for a screen type ('menu' | 'panel' | 'results'); returns a handle or null.
export function showAdScreen(type) {
  return safe(() => sdk()?.ads?.screen?.(type))
}
export function hideAdScreen() {
  safe(() => sdk()?.ads?.hideScreen?.())
}

// --- Leaderboards ------------------------------------------------------------
// Boards are created on first declaration; the portal draws the trophy button + panel itself.
export const BOARDS = [
  { id: 'wins', label: 'Most Wins', order: 'desc', mode: 'best', format: 'compact' },
  { id: 'chef-level', label: 'Chef Level', order: 'desc', mode: 'best' },
  { id: 'best-score', label: 'Best Audition', order: 'desc', mode: 'best' },
  { id: 'weekly-auditions', label: 'Weekly Auditions', order: 'desc', mode: 'sum', reset: 'weekly' },
]
export function defineLeaderboards() {
  safe(() => sdk()?.leaderboard?.define?.(BOARDS))
}
const lastSubmitted = {}
// Submits a final score; skips repeats of the same value ('sum' boards always send the delta).
export function submitScore(board, score) {
  const n = Math.floor(Number(score))
  if (!Number.isFinite(n) || n <= 0) return
  const sum = BOARDS.find((b) => b.id === board)?.mode === 'sum'
  if (!sum && lastSubmitted[board] === n) return
  const p = safe(() => sdk()?.leaderboard?.submit?.(board, n))
  // Remember a value only once Boxity accepted it (null = no signed-in player yet), so a guest's
  // score is sent again after sign-in.
  p?.then?.((r) => {
    if (r) lastSubmitted[board] = n
  })?.catch?.(() => {})
}
export const openLeaderboard = (board) => !!safe(() => sdk()?.leaderboard?.open?.(board), false)
export const getTop = (board, opts) => safe(() => sdk()?.leaderboard?.getTop?.(board, opts), Promise.resolve(null))

// --- Badges / ribbons (effects only: Boxity draws the popup; awards come from the game server) ---
export function onBadgeEarned(fn) {
  const off = safe(() => sdk()?.badges?.onEarned?.(fn))
  return typeof off === 'function' ? off : () => {}
}
export const getBadges = () => safe(() => sdk()?.badges?.getAll?.(), Promise.resolve([]))

// --- Chat ------------------------------------------------------------------------
// fn({ userId, username, text, isGif, isLocalPlayer }) for every room message (opt-in by subscribing).
export function onChatMessage(fn) {
  const off = safe(() => sdk()?.chat?.onMessage?.(fn))
  return typeof off === 'function' ? off : () => {}
}
// Speech bubble over a three.js object; the SDK trims the text and removes the bubble itself.
export function attachChatBubble(THREE, target, message, options) {
  const text = safe(() => sdk()?.chat?.bubbleText?.(message), message?.text || '')
  if (!text) return null
  return safe(() => sdk()?.chat?.attachBubble?.(THREE, target, text, { height: 7.6, scale: 2.2, ...options }))
}

// --- Emotes ------------------------------------------------------------------------
// The portal shows the emote button once the game registers the feature; picks come through
// player.onEvent('play_emote', id). The catalogue (clips) is fetched once from the API.
let emoteCatalogue = null
function apiUrl() {
  return safe(() => sdk()?.environment?.()?.apiUrl, 'https://api.bloxity.io')
}
async function loadEmoteCatalogue() {
  if (emoteCatalogue) return emoteCatalogue
  try {
    const res = await fetch(`${apiUrl()}/v1/avatar/emotes`)
    const json = res.ok ? await res.json() : {}
    emoteCatalogue = new Map((json.emotes || []).map((e) => [e.id, e]))
  } catch {
    emoteCatalogue = new Map()
  }
  return emoteCatalogue
}
// onPlay(clip) / onStop(); unknown ids are ignored silently.
export function installEmotes(onPlay, onStop) {
  const SDK = sdk()
  if (!SDK) return
  safe(() => SDK.game.registerFeature('emotes'))
  loadEmoteCatalogue()
  unsubscribers.push(
    safe(() =>
      SDK.player.onEvent(async (event, data) => {
        if (event === 'play_emote') {
          const emote = (await loadEmoteCatalogue()).get(String(data))
          if (emote?.clip) onPlay?.(emote.clip, emote)
        } else if (event === 'stop_emote') onStop?.()
      }),
    ) || (() => {}),
  )
}

// --- Chat setting + generic player events -------------------------------------------
export function onPlayerEvent(fn) {
  const off = safe(() => sdk()?.player?.onEvent?.(fn))
  unsubscribers.push(typeof off === 'function' ? off : () => {})
}

// --- Social / invites ------------------------------------------------------------------
export const inviteLink = (roomId) => safe(() => sdk()?.social?.getInviteFriendsLink?.(roomId ? { roomId } : undefined), '')
export const getFriends = () => safe(() => sdk()?.social?.getFriends?.(), Promise.resolve([]))
export const inviteFriend = (userId) => safe(() => sdk()?.social?.inviteFriend?.(userId), Promise.resolve(false))
// Friend-join toasts: playerInRoom for people already there, playerJoined for later arrivals.
export const playerJoined = (username) => safe(() => sdk()?.game?.playerJoined?.(username))
export const playerInRoom = (username) => safe(() => sdk()?.game?.playerInRoom?.(username))

// --- Character kit (three.js) ---------------------------------------------------------------------
// The portal's own outfit renderer: dresses the base rig with the player's whole look in one call.
// Resolves a handle ({ update, dispose, say, ... }) or null when the kit can't draw this look
// (kit off, custom character worn, load failure): the caller then uses the manual cosmetics path.
// The local player's outfit key (also what is relayed to the others), '' when unavailable.
export const outfitKey = () => {
  const k = safe(() => sdk()?.avatar?.getOutfitKey?.(), '')
  return typeof k === 'string' ? k : ''
}

// `key` dresses another player's rig with the key relayed from the server (default: the local look).
export async function dressWithKit(THREE, GLTFLoader, root, key) {
  const SDK = sdk()
  try {
    if (!SDK?.character?.isEnabled?.()) return null
    const outfitKey = key || SDK.avatar.getOutfitKey()
    if (!outfitKey || !SDK.character.canDress(outfitKey)) return null
    return (await SDK.character.dress({ THREE, GLTFLoader, root, outfitKey, proportions: 'game' })) || null
  } catch {
    return null
  }
}

// --- Party play (own servers) --------------------------------------------------------------------
// Boxity parties (up to 6 friends) must land in one room. enable() declares support; getLaunch() says
// whether this session was launched by a party: { launchId, roomKey, size, members, isStarter, managed }.
// When !managed, net.js seats everyone sharing roomKey in one room (server filterBy partyKey).
const PARTY_MAX = 8
let partyLaunch = null // Promise, started once at boot so connecting never waits for it
export function prefetchParty() {
  const SDK = sdk()
  if (!SDK?.party) return
  safe(() => SDK.party.enable({ maxPartySize: PARTY_MAX }))
  partyLaunch = Promise.resolve(safe(() => SDK.party.getLaunch())).catch(() => null)
}
// The cached launch, waiting at most `ms` (getLaunch resolves null after ~5 s off the game page).
export const getPartyLaunch = (ms = 1500) =>
  partyLaunch ? Promise.race([partyLaunch, new Promise((r) => setTimeout(() => r(null), ms))]) : Promise.resolve(null)
export const partyJoined = (roomId) => safe(() => sdk()?.party?.joined?.(roomId))
export const partyFailed = (reason) => safe(() => sdk()?.party?.failed?.(reason))

// --- Platform hub + hub skins screen (only when this game is the platform's hub) -------------------
// platform.getInfo() is null for every normal game; only the platform's admin-set hub gets an answer.
export const getPlatformInfo = () => Promise.resolve(safe(() => sdk()?.platform?.getInfo?.())).catch(() => null)
export const playPlatformGame = (slug) => safe(() => sdk()?.platform?.play?.(slug))
// Skins screen data: owned/equipped state. Buying uses Boxity's own Gems flow, so the game never offers it.
export async function getWardrobe() {
  try {
    const av = sdk()?.avatar
    if (!av?.getShopItems) return { signedIn: false, items: [] }
    const inv = (await av.getInventory?.()) || { signedIn: false }
    const page = await av.getShopItems({ limit: 100 })
    return { signedIn: !!inv.signedIn, items: (page?.items || []).filter((i) => i.owned) }
  } catch {
    return { signedIn: false, items: [] }
  }
}
export const toggleWardrobeItem = (itemId) => Promise.resolve(safe(() => sdk()?.avatar?.toggleItem?.(itemId))).catch(() => false)

// --- Play with friends ---------------------------------------------------------------------------
// ?instantMultiplayer=true (CrazyGames): net.js creates a fresh private room for the friends.
export const wantsInstantMultiplayer = () => {
  try {
    return new URLSearchParams(location.search).get('instantMultiplayer') === 'true'
  } catch {
    return false
  }
}
export const registerPlayWithFriends = () => safe(() => sdk()?.game?.registerFeature?.('play_with_friends'))

// --- Gameplay analytics ----------------------------------------------------------------
export const gameplayStart = () => safe(() => sdk()?.game?.gameplayStart?.())
export const gameplayEnd = () => safe(() => sdk()?.game?.gameplayEnd?.())

// --- Account token for the game server ---------------------------------------------------
// Sent in the room join options; the server verifies it (never trust a client-sent id).
export const getAuthToken = () => safe(() => sdk()?.auth?.getToken?.(), null)
export const getUserId = () => authState.user?._id || null
