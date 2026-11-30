import {
  BoxGeometry,
  PointLight,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { SPAWN } from '../config.js'
import { inputState, onKey } from '../input.js'
import { getYaw, setView, syncYawToPlayer } from '../camera.js'
import { player, resetPlayer } from '../player.js'
import { label } from '../propkit.js'
import { getMood, initAudio, installAudioUnlock, isMuted, setFountainDistance, setMood, setMuted, sfx } from './audio.js'
import { LESSONS, LESSON_LEVELS, LOGIN_DAYS, MAX_TIER, QUESTS, QUEST_ALL_BONUS, QUIZ, RECIPES, SENSEI_TIPS, SHOP, SLOTS, STAR_REWARD, TIERS, CRATES, iconOf, ingredientOfDay, levelGift, questsFor, starsFor, themeOfWeek, titleFor } from './content.js'
import { addApron, addHat, removeApron } from './accessories.js'
import { createCrowd } from './npcs.js'
import { CHALLENGE_SPOT, FOUNTAIN, MARKET_SPOT, PLAZA, PRACTICE_SPOT, QUEUE, buildPlaza, slotPos } from './plaza.js'
import { createParticles } from './particles.js'
import { createUI } from './ui.js'
import { CORR, HOLD, KITCHEN, buildStages } from './stages.js'
import { createCooking } from './cooking.js'
import { createNet, createPlazaNet, verifyRewardOnServer } from './net.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadBaseCharacter } from '../avatar/character.js'
import * as THREE_NS from 'three'
import * as bloxity from '../bloxity.js'

// The hub: plaza + crowd + the whole "join the line -> register" flow, the HUD
// actions (kill / scare / emoji / shuffle / tomato rain / chaos), shop, rewards,
// awards and saving. Prices are Wins only (never premium currency).
const SAVE_KEY = 'cyc_save_v1'
const SKIP_PRICE = 50
const SKIPTIME_PRICE = 150 // holding-room Skip Time (Wins only, buyer only)
const SERVE_EVERY = 3.4
const LINE_TARGET = 13
const rnd = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const CANCEL = new Error('cancel')

const PLAYTIME = [
  { t: 30, c: 20 },
  { t: 90, c: 40 },
  { t: 180, c: 80 },
  { t: 300, c: 150 },
  { t: 600, c: 300 },
]
const AWARDS = [
  { id: 'joined', name: 'Fresh Meat', icon: '🥩', desc: 'Join the line', stat: 'joined', goal: 1, reward: 20 },
  { id: 'registered', name: 'Signed Up', icon: '🎟️', desc: 'Get registered', stat: 'registered', goal: 1, reward: 50 },
  { id: 'splats', name: 'Tomato Thrower', icon: '🍅', desc: 'Splat 100 tomatoes', stat: 'splats', goal: 100, reward: 60 },
  { id: 'buys', name: 'Big Spender', icon: '🛍️', desc: 'Buy 3 items', stat: 'buys', goal: 3, reward: 80 },
  { id: 'coins', name: 'Coin Collector', icon: '🪙', desc: 'Pick up 20 coins', stat: 'coins', goal: 20, reward: 70 },
  { id: 'auditions', name: 'Never Give Up', icon: '\u{1F4AA}', desc: 'Attempt 3 auditions', stat: 'auditions', goal: 3, reward: 60 },
  { id: 'perfects', name: 'Perfectionist', icon: '⭐', desc: 'Get 10 Perfect grades', stat: 'perfects', goal: 10, reward: 70 },
  { id: 'aprons', name: 'Contestant!', icon: '\u{1F94B}', desc: 'Pass the audition: win your white apron', stat: 'aprons', goal: 1, reward: 150 },
  { id: 'burned', name: 'Burned It But Kept Going', icon: '\u{1F525}', desc: 'Serve a dish you burned', stat: 'burnedOn', goal: 1, reward: 40 },
  { id: 'stir10', name: 'Perfect Stir x10', icon: '\u{1F963}', desc: 'Get 10 Perfect stirs', stat: 'perfectStir', goal: 10, reward: 80 },
  { id: 'practice', name: 'Practice Makes Perfect', icon: '\u{1F373}', desc: 'Finish 5 practice rounds', stat: 'practice', goal: 5, reward: 50 },
  { id: 'recipe1', name: 'Recipe Hunter', icon: '\u{1F4D6}', desc: 'Discover your first recipe', stat: 'recipesFound', goal: 1, reward: 60 },
  { id: 'recipe10', name: 'Cookbook Author', icon: '\u{1F4DA}', desc: 'Discover 10 recipes', stat: 'recipesFound', goal: 10, reward: 300 },
  { id: 'bronze', name: 'Bronze Chef', icon: '\u{1F949}', desc: 'Win the Bronze Apron', stat: 'tierBronze', goal: 1, reward: 100 },
  { id: 'gold', name: 'Golden Touch', icon: '\u{1F947}', desc: 'Win the Gold Apron', stat: 'tierGold', goal: 1, reward: 250 },
  { id: 'black', name: 'Black Apron Legend', icon: '\u{1F5A4}', desc: 'Win the Black Apron', stat: 'tierBlack', goal: 1, reward: 500 },
  { id: 'combo5', name: 'On Fire', icon: '\u{1F525}', desc: 'Hit a x5 Perfect combo', stat: 'combo5', goal: 1, reward: 80 },
  { id: 'stars15', name: 'Academy Graduate', icon: '\u{1F393}', desc: 'Earn 15 academy stars', stat: 'lessonStars', goal: 15, reward: 200 },
  { id: 'quests', name: 'Busy Chef', icon: '\u{1F4DC}', desc: 'Finish 10 daily quests', stat: 'questsDone', goal: 10, reward: 150 },
]
const PRACTICE_LIST = [
  ['chop', 'Chop', '\u{1F52A}'],
  ['pan', 'Pan / Bake', '\u{1F373}'],
  ['stir', 'Sauce Stir', '\u{1F963}'],
  ['season', 'Season', '\u{1F9C2}'],
  ['plate', 'Plate Up', '\u{1F37D}️'],
]
const PRACTICE_CAP = 60 // Wins per day from practice
const STREAK_STEP = 0.1 // each top-half finish in a row after the first adds +10% of the audition payout...
const STREAK_MAX = 0.5 // ...capped at +50%

export async function createHub({ scene, camera, renderer, getAvatar, playEmote, stopEmote }) {
  // --- save ----------------------------------------------------------------------------
  // Progress lives ONLY on the game server (backend PlazaRoom `saveProgress`, Mongo `chefs`): nothing
  // is kept in the browser. A signed-in player's save arrives with `progress` once the plaza room
  // answers; a guest (or an offline session) keeps a fresh save for this page only.
  const fresh = () => ({ coins: 0, owned: {}, hat: null, daily: 0, stats: {}, awards: {}, contestant: 789, xp: 0, level: 1, apron: false, failStreak: 0, winStreak: 0, bestStreak: 0, firstRun: '', pb: {}, prac: { d: '', earned: 0 }, chal: {}, tier: -1, recipes: {}, equip: {}, quests: { d: '', base: {}, claimed: {} }, login: { last: '', n: 0 }, lessons: {} })
  let save = fresh()
  try {
    localStorage.removeItem(SAVE_KEY) // an old browser save from earlier builds: never read, never written
  } catch {}
  const lobby = createPlazaNet() // the shared plaza room (line, calls, players, fun buttons, save)
  let saveState = 'waiting' // waiting (no answer yet) | server (signed in: saved) | page (guest/offline/error: not saved)
  let saveTimer = 0
  const pushSave = () => {
    saveTimer = 0
    if (saveState === 'server') lobby.send('saveProgress', save)
  }
  // Boxity leaderboards: debounced so a coin pickup streak sends one submit, not dozens.
  let reportTimer = 0
  const reportScores = () => {
    clearTimeout(reportTimer)
    reportTimer = 0
    bloxity.submitScore('wins', save.coins)
    bloxity.submitScore('chef-level', save.level)
  }
  // Send the pending scores when the tab is hidden / closed, and again after sign-in or sign-out.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && reportScores())
  window.addEventListener('pagehide', reportScores)
  bloxity.subscribeAuth((s) => s.ready && reportScores())
  const persist = () => {
    if (saveState === 'server' && !saveTimer) saveTimer = setTimeout(pushSave, 1600)
    if (!reportTimer) reportTimer = setTimeout(reportScores, 8000)
  }
  window.addEventListener('pagehide', () => saveTimer && pushSave())
  const stat = (k, n = 1) => {
    rollQuests()
    save.stats[k] = (save.stats[k] || 0) + n
    for (const a of AWARDS) {
      if (!save.awards[a.id] && (save.stats[a.stat] || 0) >= a.goal) {
        save.awards[a.id] = true
        addCoins(a.reward)
        ui.toast(`🏆 Award unlocked: ${a.name}! +${a.reward}`, 'good')
        sfx.fanfare()
      }
    }
    refreshQuestBang()
    persist()
  }
  // --- daily quests: progress = stats gained since the day's quests were rolled ------------------------
  function rollQuests() {
    const today = new Date().toDateString()
    if (save.quests?.d === today) return
    const base = {}
    for (const q of questsFor()) base[q.stat] = save.stats[q.stat] || 0
    save.quests = { d: today, base, claimed: {} }
  }
  const questProg = (q) => Math.min(q.goal, (save.stats[q.stat] || 0) - (save.quests.base?.[q.stat] ?? save.stats[q.stat] ?? 0))
  const questReady = () => questsFor().some((q) => !save.quests.claimed?.[q.id] && questProg(q) >= q.goal)
  function refreshQuestBang() {
    if (save.quests?.d === new Date().toDateString()) ui.setQuestBang(questReady())
  }
  // --- apron ladder ----------------------------------------------------------------------------------
  const heldTier = () => (typeof save.tier === 'number' ? save.tier : save.apron ? 0 : -1)
  const nextTier = () => Math.min(MAX_TIER, heldTier() + 1)
  const apronColor = (t) => (t >= 0 ? TIERS[Math.min(MAX_TIER, t)].color : null)
  function refreshTitle() {
    const t = titleFor(save.level, heldTier())
    const tier = heldTier()
    ui.setTitle(`${t.name}${tier >= 0 ? ' · ' + TIERS[tier].short + ' APRON' : ''}`, tier >= 3 ? '#ffd23a' : '')
  }
  const equipped = (slot) => {
    const id = save.equip?.[slot]
    return id && save.owned[id] ? SHOP.find((x) => x.id === id) || null : null
  }

  // --- systems -------------------------------------------------------------------------------
  const ui = createUI()
  const fx = createParticles(scene, renderer)
  const plaza = buildPlaza(scene, fx)
  const crowd = createCrowd(scene)
  const stages = buildStages(scene)
  installAudioUnlock()

  const addCoins = (n) => {
    const v = Math.round(n * (save.owned.x2 && n > 0 ? 2 : 1))
    save.coins += v
    ui.setCoins(save.coins)
    persist()
    return v
  }
  const spend = (n) => {
    if (save.coins < n) {
      sfx.error()
      ui.toast('Not enough Wins!', 'bad')
      return false
    }
    save.coins -= n
    ui.setCoins(save.coins, true)
    persist()
    return true
  }
  ui.setCoins(save.coins, true)

  // --- the shared plaza room: save channel + shared line + other players --------------------------
  function applySave() {
    if (save.apron && !(save.tier >= 0)) save.tier = 0 // saves from before the apron ladder
    if (save.tier >= 0) save.apron = true
    save.equip ||= {}
    if (save.hat && !save.equip.hat) save.equip.hat = save.hat
    rollQuests()
    refreshTitle()
    refreshQuestBang()
    ui.setCoins(save.coins, true)
    ui.setXp(save.level, save.xp / xpNeed(save.level))
    updatePrices()
    applyCosmetics(getAvatar())
    ui.setBang(claimable())
    sendLook()
  }
  lobby.on('progress', (doc) => {
    save = { ...fresh(), ...doc }
    saveState = 'server'
    applySave()
    ui.toast('Progress loaded', 'good')
  })
  lobby.on('noProgress', () => {
    // Signed in with no save yet: start saving this session's fresh progress. Guests: page only.
    saveState = bloxity.getUserId() ? 'server' : 'page'
    if (saveState === 'server') pushSave()
  })
  lobby.on('serverError', () => {
    saveState = 'page' // the save could not be read: never overwrite it
    ui.toast('Could not load your save - progress this session will not be saved', 'bad')
  })
  const sendLook = () => lobby.send('look', { hat: save.hat || '', apron: !!save.apron, tier: heldTier(), outfit: bloxity.outfitKey() })
  bloxity.onAvatarChanged(sendLook) // a customizer edit: the others redraw this player's new skin
  const lobbyOpts = () => ({ name: (save.chefName ||= (bloxity.getUserId() && bloxity.displayName()) || 'Chef_' + Math.floor(1000 + Math.random() * 9000)), hat: save.hat || '', apron: !!save.apron, tier: heldTier(), outfit: bloxity.outfitKey() })
  lobby.connect(lobbyOpts).then((ok) => {
    if (!ok && saveState === 'waiting') saveState = 'page'
  })
  // A sign-in / sign-out mid-session reloads the matching save.
  let authUser = bloxity.getUserId()
  bloxity.subscribeAuth(() => {
    const u = bloxity.getUserId()
    if (u === authUser) return
    authUser = u
    saveState = 'waiting'
    lobby.reconnect(lobbyOpts)
  })

  // Chef XP: every action earns some, so even a failed audition levels you up.
  const xpNeed = (lv) => 100 + (lv - 1) * 60
  function addXp(n) {
    save.xp += n
    while (save.xp >= xpNeed(save.level)) {
      save.xp -= xpNeed(save.level)
      save.level++
      const gift = levelGift(save.level)
      let what = ''
      if (gift.item && !save.owned[gift.item]) {
        save.owned[gift.item] = true
        const it = SHOP.find((x) => x.id === gift.item)
        what = `Unlocked: ${it.icon} ${it.name}!`
      } else {
        const v = addCoins(gift.coins || 50)
        what = `+${v} Wins`
      }
      const before = titleFor(save.level - 1, heldTier()).id
      const tt = titleFor(save.level, heldTier())
      if (tt.id !== before) what += ` · New title: ${tt.name}!`
      ui.splash(`LEVEL ${save.level}!`, what)
      ui.toast(`⭐ Chef level ${save.level}! ${what}`, 'good')
      sfx.levelUp()
      fx.confetti(player.renderPosition.x, 2.5, player.renderPosition.z, 50)
      refreshTitle()
    }
    persist()
    ui.setXp(save.level, save.xp / xpNeed(save.level))
  }
  function recordPb(key, g) {
    const old = save.pb[key] || 0
    if (g > old + 0.001) {
      save.pb[key] = g
      persist()
      if (old > 0) ui.toast(`New best ${key.replace('p_', '')}: ${Math.round(g * 100)}%!`, 'good')
    }
  }
  const GRADE = (g) => (g >= 0.9 ? 'PERFECT' : g >= 0.6 ? 'GOOD' : 'OK')
  function practiceDone(kind, g) {
    const today = new Date().toDateString()
    if (save.prac.d !== today) save.prac = { d: today, earned: 0 }
    const want = g >= 0.9 ? 4 : g >= 0.6 ? 2 : 0
    const give = Math.max(0, Math.min(want, PRACTICE_CAP - save.prac.earned))
    save.prac.earned += give
    const got = give ? addCoins(give) : 0
    addXp(3)
    recordPb('p_' + kind, g)
    stat('practice')
    sfx.ding()
    ui.toast(`Practice: ${GRADE(g)}${got ? ' +' + got + ' Wins' : ''} (${save.prac.earned}/${PRACTICE_CAP} today)`, g >= 0.6 ? 'good' : '')
  }

  // --- floaters (emoji / text above heads) -------------------------------------------------------------
  const emojiTex = {}
  const floaters = []
  function emojiTexture(e) {
    if (emojiTex[e]) return emojiTex[e]
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    g.font = '100px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(e, 64, 72)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return (emojiTex[e] = t)
  }
  function floater(e, x, y, z, size = 1.2, life = 1.8) {
    const s = new Sprite(new SpriteMaterial({ map: emojiTexture(e), transparent: true, depthWrite: false, fog: false }))
    s.position.set(x + rnd(-0.2, 0.2), y, z)
    s.scale.setScalar(0.1)
    scene.add(s)
    floaters.push({ s, vy: rnd(1.3, 1.9), t: 0, life, size })
  }

  // --- crowd + queue ----------------------------------------------------------------------------------
  const line = [] // { npc } or { player: true }
  const receptionist = crowd.spawn({ name: null, x: 0, z: QUEUE.boothZ - 0.45, yaw: 0, look: { hair: '#f0e4ee', top: '#16255a', skin: '#f6d5b8', noAcc: true, style: 'long', coat: false, apron: false, mouth: 'smile' } })
  receptionist.group.position.y = 0.6
  const FACE_BOOTH = Math.PI
  // No bots: the line only ever holds the real player (the receptionist is the only NPC left).

  let callNum = save.contestant
  plaza.callNo.set(callNum)
  let serveT = 0
  let mode = 'free' // free | queue | register | enter
  let joinCooldown = 0
  let regToken = 0
  let qFree = false // in line but roaming: the place is held
  let qForced = false // called back to the carpet at #3
  let qLostT = 0 // online: seconds queued without a place in the server's line (dropped -> back to free)

  // Online the line order is the server's (shared by everyone in the plaza); offline it is local.
  const playerIdx = () => (lobby.online ? lobby.line().indexOf(lobby.sessionId) : line.findIndex((e) => e.player))
  const lineLen = () => (lobby.online ? lobby.line().length : line.length)
  const inLane = (x, z) => Math.abs(x) < 1.3 && z < -3.2

  function routeNpc(n, i) {
    const s = slotPos(i)
    if (n.slotIdx === i && (n.path.length || Math.hypot(n.x - s.x, n.z - s.z) < 0.05)) return
    n.slotIdx = i
    if (!inLane(n.x, n.z) && n.z > -6) {
      n.walkTo(0, -2.8, { speed: 3.8 })
      n.walkTo(s.x, s.z, { speed: 3.8, face: FACE_BOOTH, append: true })
    } else n.walkTo(s.x, s.z, { speed: 3.4, face: FACE_BOOTH })
  }

  function refill() {} // bots removed: nothing to top the line up with

  function serveFront() {
    const e = line[0]
    if (!e?.npc) return
    line.shift()
    const n = e.npc
    callNum++
    plaza.callNo.set(callNum)
    sfx.ding()
    n.walkTo(-6.4, -33.3, { speed: 3.4 })
    n.walkTo(QUEUE.door.x, -40.3, {
      speed: 3.4,
      append: true,
      then: (m) => {
        fx.poof(m.x, 1, m.z + 0.5, { count: 8, color: '#fff2c8', size: 0.8 })
        crowd.remove(m)
      },
    })
    refill()
  }

  // --- player in the line ---------------------------------------------------------------------------------
  const drive = { path: [], idx: -1 }
  const PLAYER_SPEED = 5.4
  function drivePlayer(dt) {
    const idx = playerIdx()
    if (idx < 0) return
    const s = slotPos(idx)
    if (drive.idx !== idx) {
      drive.idx = idx
      const p = player.position
      drive.path = !inLane(p.x, p.z) && p.z > -6 ? [{ x: 0, z: -2.8 }, s] : [s]
    } else drive.path[drive.path.length - 1] = s
    const p = player.position
    let vx = 0
    let vz = 0
    let face = player.facing
    if (drive.path.length) {
      const tg = drive.path[0]
      const dx = tg.x - p.x
      const dz = tg.z - p.z
      const d = Math.hypot(dx, dz)
      const step = PLAYER_SPEED * dt
      if (d <= step) {
        resetPlayer({ x: tg.x, y: SPAWN.y, z: tg.z }, d > 0.001 && drive.path.length > 1 ? Math.atan2(dx, dz) : FACE_BOOTH)
        if (drive.path.length > 1) drive.path.shift()
        else drive.path[0] = tg
        if (drive.path.length === 1 && d <= step) face = FACE_BOOTH
      } else {
        vx = (dx / d) * PLAYER_SPEED
        vz = (dz / d) * PLAYER_SPEED
        face = Math.atan2(dx, dz)
        resetPlayer({ x: p.x + (dx / d) * step, y: SPAWN.y, z: p.z + (dz / d) * step }, face)
      }
    }
    player.velocity.x = vx
    player.velocity.z = vz
    const atSlot = Math.hypot(p.x - s.x, p.z - s.z) < 0.08
    if (atSlot) player.facing += (Math.atan2(Math.sin(FACE_BOOTH - player.facing), Math.cos(FACE_BOOTH - player.facing))) * Math.min(1, dt * 8)
    return atSlot
  }

  function joinLine(front = false) {
    if (mode !== 'free') return
    mode = 'queue'
    player.locked = true
    qFree = false
    qForced = false
    drive.idx = -1
    if (lobby.online) lobby.send('joinLine')
    else if (front) line.unshift({ player: true })
    else line.push({ player: true })
    qLostT = 0
    stat('joined')
    sfx.join()
    ui.toast('You joined the line!', 'good')
    fx.sparkle(player.position.x, 1.2, player.position.z, { count: 14 })
    setView(0, 0.46, 11.5)
    refreshLineUI()
  }

  function leaveLine(teleport = true) {
    lobby.send('leaveLine')
    const i = line.findIndex((e) => e.player)
    if (i >= 0) line.splice(i, 1)
    if (teleport) {
      resetPlayer({ x: 0, y: SPAWN.y, z: -0.4 }, 0)
      syncYawToPlayer()
    }
    player.locked = false
    mode = 'free'
    joinCooldown = 4
    refreshLineUI()
    refill()
  }

  function refreshLineUI() {
    const i = playerIdx()
    ui.setLine(mode === 'queue' && i >= 0, i + 1, save.owned.skip ? 0 : SKIP_PRICE)
  }

  // --- registration scene ----------------------------------------------------------------------------------
  let pendingPick = null
  const wait = (ms, tok) => new Promise((r) => setTimeout(r, ms)).then(() => {
    if (tok !== regToken) throw CANCEL
  })
  async function say(text, tok, speed = 32) {
    for (let i = 1; i <= text.length; i++) {
      ui.speech.text(text.slice(0, i))
      if (i % 2 === 0) sfx.type()
      await wait(speed, tok)
    }
  }
  function ask(question, options, seconds, tok) {
    return new Promise((resolve, reject) => {
      let left = seconds
      const done = (i) => {
        clearInterval(iv)
        pendingPick = null
        ui.speech.clearOptions()
        resolve(i)
      }
      pendingPick = done
      ui.speech.options(options, (i) => {
        sfx.click()
        done(i)
      })
      const iv = setInterval(() => {
        if (tok !== regToken) {
          clearInterval(iv)
          pendingPick = null
          return reject(CANCEL)
        }
        left -= 0.1
        ui.speech.text(`${question} (${Math.max(0, left).toFixed(1)}s)`)
        if (left <= 0) {
          sfx.error()
          done(Math.floor(Math.random() * options.length))
        }
      }, 100)
      ui.speech.text(`${question} (${seconds.toFixed(1)}s)`)
    })
  }

  const showLine = (v) => line.forEach((e) => e.npc && (e.npc.group.visible = v))
  let ticket = 0 // contestant number from the plaza server's desk call (0 = offline)
  lobby.on('ticket', (m) => (ticket = m.no))
  lobby.on('calling', (m) => {
    plaza.callNo.set(m.no)
    callNum = m.no
    sfx.ding() // the bell: everyone in the line steps forward
  })
  lobby.on('lineTimeout', () => {
    if (mode === 'queue') {
      leaveLine(false)
      ui.toast('You took too long at the front - you left the line', 'bad')
    }
  })
  let regBonusPaid = false // the desk's +50 Wins: first registration of this session only
  async function registration() {
    const tok = ++regToken
    mode = 'register'
    ticket = 0
    lobby.send('atDesk')
    ui.setLine(false)
    ui.setPrompt(false)
    setView(0, 0.14, 4.6)
    ui.speech.show(true)
    showLine(false)
    try {
      await wait(500, tok)
      await say('Welcome to Next Chef Studios!', tok)
      await wait(700, tok)
      const answers = ['My grandma', 'The internet', 'Nobody. Sadly.']
      const reactions = ["Aww, grandma's recipes. A classic!", 'The internet? Bold. Very bold.', "Nobody? Sadly... let's fix that!"]
      ui.speech.text('')
      const pick_ = await ask('Who taught you to cook?', answers, 7.9, tok)
      await say(reactions[pick_], tok)
      await wait(900, tok)
      // Online the number comes from the shared NOW CALLING board (the server's desk); offline it is local.
      for (let i = 0; i < 20 && lobby.online && !ticket; i++) await wait(100, tok)
      const no = ticket || save.contestant
      save.contestant = no + 1
      if (!ticket) {
        callNum = no
        plaza.callNo.set(no)
      }
      persist()
      await say(`You're contestant #${no}. Good luck in there!`, tok)
      sfx.ding()
      await wait(1300, tok)
      await say("Number's on your sticker. Next!", tok, 26)
      await wait(700, tok)
      ui.speech.show(false)
      showLine(true)
      stat('registered')
      // The desk bonus is paid once per session, so looping the line is not a Wins farm.
      if (!regBonusPaid) {
        regBonusPaid = true
        ui.toast(`Registered! +${addCoins(50)} Wins`, 'good')
      } else ui.toast('Registered! Good luck, chef!', 'good')
      if (save.firstRun !== new Date().toDateString()) setTimeout(() => ui.toast("Today's first audition pays DOUBLE Wins!", 'good'), 1600)
      fx.confetti(player.position.x, 2.2, player.position.z, 90)
      sfx.fanfare()
      sfx.confetti()
      lobby.send('registered') // the shared line moves up
      // walk to the studio door
      mode = 'enter'
      drive.walk = [{ x: -6.4, z: -33.3 }, { x: QUEUE.door.x, z: -40.0 }]
      line.shift()
      refill()
      setView(Math.PI * 0.75, 0.3, 8)
      await wait(2800, tok)
      // Apron holders audition again too (Encore runs) until the Main Competition is built.
      enterHolding(tok)
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  function endPhase(tok, no) {
    if (tok !== regToken) return
    ui.fade(true, `<h1 class="o">You're in, contestant #${no}!</h1><p>The audition kitchen opens in the next phase.</p><button class="btn o" id="back-hub" style="background:linear-gradient(#a6ff2e,#52d400)">Back to the plaza</button>`)
    document.getElementById('back-hub').onclick = () => {
      sfx.click()
      ui.fade(false)
      regToken++
      drive.walk = null
      player.locked = false
      resetPlayer(SPAWN, Math.PI)
      syncYawToPlayer()
      setView(0, 0.42, 11)
      mode = 'free'
      joinCooldown = 6
    }
  }

  // --- tomato rain --------------------------------------------------------------------------------------------
  const MAXT = 220
  const tomBody = new InstancedMesh(new SphereGeometry(0.3, 12, 9), new MeshStandardMaterial({ color: '#e0242c', roughness: 0.3 }), MAXT)
  const tomLeaf = new InstancedMesh(new ConeGeometry(0.2, 0.14, 5), new MeshStandardMaterial({ color: '#3fbf4a', roughness: 0.7 }), MAXT)
  for (const m of [tomBody, tomLeaf]) {
    m.frustumCulled = false
    m.castShadow = true
    scene.add(m)
  }
  const tom = Array.from({ length: MAXT }, () => ({ on: false, x: 0, y: 0, z: 0, vy: 0, rx: 0, rz: 0, sp: 0 }))
  const dummy = new Object3D()
  const hide = new Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < MAXT; i++) {
    tomBody.setMatrixAt(i, hide)
    tomLeaf.setMatrixAt(i, hide)
  }
  const decals = []
  const decalMat = new MeshBasicMaterial({ color: '#b3141e', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const decalGeo = new CircleGeometry(1, 10)
  let rainT = 0
  let rainRate = 38
  let splatSfxT = 0
  function startRain(sec = 5, rate = 38) {
    rainT = Math.max(rainT, sec)
    rainRate = rate
    sfx.whoosh()
  }
  let rainAcc = 0
  function updateTomatoes(dt) {
    if (rainT > 0) {
      rainT -= dt
      rainAcc += dt * rainRate
      while (rainAcc > 1) {
        rainAcc--
        const t = tom.find((q) => !q.on)
        if (!t) break
        const a = rnd(0, 6.28)
        const r = Math.sqrt(Math.random()) * 17
        Object.assign(t, { on: true, x: player.position.x + Math.cos(a) * r, z: player.position.z + Math.sin(a) * r, y: rnd(22, 34), vy: -rnd(8, 14), rx: rnd(0, 6), rz: rnd(0, 6), sp: rnd(-6, 6) })
        if (mode === 'free' || mode === 'queue') {
          t.x = Math.max(PLAZA.minX + 1, Math.min(PLAZA.maxX - 1, t.x))
          t.z = Math.max(PLAZA.minZ + 1, Math.min(PLAZA.maxZ - 1, t.z))
        }
      }
    }
    splatSfxT -= dt
    for (let i = 0; i < MAXT; i++) {
      const t = tom[i]
      if (!t.on) continue
      t.vy -= 9 * dt
      t.y += t.vy * dt
      t.rx += t.sp * dt
      if (t.y <= 0.3) {
        t.on = false
        tomBody.setMatrixAt(i, hide)
        tomLeaf.setMatrixAt(i, hide)
        fx.splat(t.x, 0.15, t.z)
        stat('splats')
        if (splatSfxT <= 0) {
          sfx.splat()
          splatSfxT = 0.07
        }
        const d = new Mesh(decalGeo, decalMat.clone())
        d.rotation.x = -Math.PI / 2
        d.position.set(t.x, 0.035 + Math.random() * 0.01, t.z)
        d.scale.setScalar(rnd(0.5, 0.95))
        d.userData.life = 6
        scene.add(d)
        decals.push(d)
        if (decals.length > 70) {
          const o = decals.shift()
          scene.remove(o)
          o.material.dispose()
        }
        for (const n of crowd.all) {
          if (n.name && !n.down && Math.hypot(n.x - t.x, n.z - t.z) < 0.9) n.scare(0.7)
        }
        continue
      }
      dummy.position.set(t.x, t.y, t.z)
      dummy.rotation.set(t.rx, 0, t.rz)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      tomBody.setMatrixAt(i, dummy.matrix)
      dummy.position.y += 0.27
      dummy.updateMatrix()
      tomLeaf.setMatrixAt(i, dummy.matrix)
    }
    tomBody.instanceMatrix.needsUpdate = tomLeaf.instanceMatrix.needsUpdate = true
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i]
      d.userData.life -= dt
      d.material.opacity = Math.min(0.8, d.userData.life / 2)
      if (d.userData.life <= 0) {
        scene.remove(d)
        d.material.dispose()
        decals.splice(i, 1)
      }
    }
  }



  // --- z-fighting guard: decal-like meshes (signs, posters, carpets, rings) are pulled toward the camera ---
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry || Array.isArray(o.material)) return
    const t = o.geometry.type
    const gp = o.geometry.parameters || {}
    const small = Math.max(gp.width || 0, gp.height || 0, gp.outerRadius || 0, gp.radius || 0) < 30
    const thinBox = t === 'BoxGeometry' && Math.min(gp.width, gp.height, gp.depth) <= 0.2 && o.geometry.parameters.height <= 0.2
    if (((t === 'PlaneGeometry' || t === 'RingGeometry' || t === 'CircleGeometry') && small) || thinBox) {
      o.material.polygonOffset = true
      o.material.polygonOffsetFactor = -2
      o.material.polygonOffsetUnits = -2
    }
  })
  // --- phases 2-5: holding room, backstage walk, kitchen, judging -----------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const fmtT = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
  let holdT = 300
  let called = false
  let doorOpen = 0
  let holdNpcs = []
  let walker = null
  let lastDt = 0.016
  const cam = { mode: null, t: 0 }
  const tele = (x, y, z, face) => {
    resetPlayer({ x, y, z }, face)
    syncYawToPlayer()
  }
  const walkPlayer = (path, speed) => new Promise((res) => (walker = { path: [...path], speed, res }))
  async function fadeTo(fn) {
    ui.fade(true, '')
    await sleep(650)
    await fn()
    await sleep(150)
    ui.fade(false)
    await sleep(450)
  }
  function marker(text, x, y, z) {
    const g = new Group()
    g.position.set(x, y, z)
    const tag = label(text, 0.9, { color: '#ffffff', outline: '#10101a', font: '700 64px Fredoka, "Arial Black", sans-serif', outlineWidth: 14, pad: 14 })
    tag.position.y = 0.9
    const cone = new Mesh(new ConeGeometry(0.35, 0.7, 4), new MeshBasicMaterial({ color: '#ffd23a' }))
    cone.rotation.x = Math.PI
    g.add(tag, cone)
    scene.add(g)
    return { remove: () => scene.remove(g), update: (t) => (cone.position.y = Math.sin(t * 4) * 0.15) }
  }
  function setTimerTag(n) {
    const sec = Math.ceil(n.timer)
    if (n.ttSec === sec) return
    n.ttSec = sec
    if (n.tt) n.group.remove(n.tt)
    n.tt = label(fmtT(sec), 0.32, { color: '#ffffff', outline: '#10101a', font: '600 48px Fredoka, "Arial Black", sans-serif', outlineWidth: 10, pad: 10 })
    n.tt.position.y = 2.95
    n.group.add(n.tt)
  }

  let guess = null // the holding-room mystery-ingredient vote
  let ready = false // bought Skip Time in the holding room
  let snackT = 0
  const VIP_SEAT = { x: HOLD.ox + 7.5, z: HOLD.door.z + 3.2 } // by the bar, next to the audition doors
  const net = createNet() // the shared Audition lobby (falls back to solo when the server is down)
  const remotes = new Map() // sessionId -> Npc driven by that player's relayed pose
  const cooking = createCooking({
    ui, sfx, fx, stages, crowd, ox0: 0, net,
    // World point -> screen pixels (the power cut's lit circle sits on your station).
    project: (x, y, z) => {
      const v = new Vector3(x, y, z).project(camera)
      if (v.z > 1) return null
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight }
    },
    releasePlayer: () => (player.locked = false),
    lockPlayer: () => (player.locked = true),
    teleport: tele, setView, fadeTo,
    owned: (id) => !!save.owned[id],
    spend, addCoins, stat, floater,
    playerPos: () => player.renderPosition,
    marker,
    finish: (r) => endCooking(r),
    auditionBonus,
    hasApron: () => !!save.apron,
    hasTier: (t) => heldTier() >= t,
    tier: () => nextTier(),
    equip: equipped,
    sprite: (e, size = 0.4) => {
      const s = new Sprite(new SpriteMaterial({ map: emojiTexture(e), transparent: true, depthWrite: false }))
      s.scale.setScalar(size)
      return s
    },
    shake: (a) => (shakeAmt = Math.max(shakeAmt, a)),
    act: (kind) => playAct(kind),
    focusJudge: (n) => {
      cam.judge = n || null
      cam.mode = n ? 'judge' : null
      if (!n) setView(0, 0.2, 6.5)
    },
    snapshot: () => {
      try {
        renderer.render(scene, camera)
        return renderer.domElement.toDataURL('image/jpeg', 0.72)
      } catch {
        return null
      }
    },
    closeSide: () => closeSideGame(),
    assist: () => Math.min(3, save.failStreak || 0),
    xp: addXp,
    pb: recordPb,
    practiceDone,
    onReveal: (m) => {
      ui.vote(false)
      if (!guess) return
      if (guess === m) {
        const v = addCoins(30)
        sfx.coin()
        ui.toast(`You guessed the mystery ingredient! +${v} Wins`, 'good')
      } else ui.toast(`You guessed ${guess} - it was ${m}!`)
      guess = null
    },
  })

  // Joins the shared lobby for this audition group (up to 8 real chefs). Offline = solo.
  async function connectLobby(tok) {
    const name = (save.chefName ||= 'Chef_' + Math.floor(1000 + Math.random() * 9000))
    persist()
    const ok = await net.connect({ name, assist: Math.min(3, save.failStreak || 0), tier: nextTier(), look: bloxity.outfitKey() }, bloxity.canResolveServer() ? 70000 : 2500)
    if (tok !== regToken || mode !== 'holding') {
      net.leave()
      return
    }
    if (!ok) {
      ui.toast('Lobby server offline - auditioning solo')
      return
    }
    holdT = net.remaining()
    ui.toast(`Joined the lobby: ${Math.max(1, net.seatCount())}/8 chefs`, 'good')
    net.on('left', () => {
      clearRemotes()
      // A deploy / scale-down closes rooms: a waiting player simply re-resolves and rejoins.
      if (tok === regToken && mode === 'holding' && !called && bloxity.canResolveServer()) {
        ui.toast('Reconnecting to the lobby...')
        setTimeout(() => tok === regToken && mode === 'holding' && connectLobby(tok), 800)
        return
      }
      if (mode !== 'finished' && mode !== 'free') ui.toast('Lost connection to the lobby - finishing solo')
    })
  }

  function clearRemotes() {
    for (const n of remotes.values()) crowd.remove(n)
    remotes.clear()
  }

  // Sends our pose ~10x/s and draws every other real chef in the lobby from theirs.
  let poseT = 0
  function syncRemotes(dt) {
    if (!net.online) {
      if (remotes.size) clearRemotes()
      return
    }
    poseT -= dt
    if (poseT <= 0) {
      poseT = 0.1
      const p = player.renderPosition
      net.send('pose', { x: p.x, y: p.y, z: p.z, yaw: player.facing, speed: Math.hypot(player.velocity.x, player.velocity.z) })
    }
    const seen = new Set()
    for (const o of net.others()) {
      if (!o.connected) continue
      seen.add(o.id)
      let n = remotes.get(o.id)
      if (!n) {
        n = crowd.spawn({ name: o.name, x: o.x, z: o.z, yaw: o.yaw })
        dressRemote(n, o.outfit)
        bloxity.playerJoined(o.name) // friend-join toast (non-friends show nothing)
        n.remote = { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: 0 }
        remotes.set(o.id, n)
        ui.toast(`${o.name} joined your group (${net.seatCount()}/8)`)
      }
      Object.assign(n.remote, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: o.speed })
      // Holding room: each contestant's own mini-timer floats over their head (0:00 once Ready).
      if (mode === 'holding' && !called) {
        n.timer = o.ready ? 0 : holdT
        setTimerTag(n)
      } else if (n.tt) {
        n.group.remove(n.tt)
        n.tt = null
        n.ttSec = null
      }
    }
    for (const [id, n] of remotes) {
      if (!seen.has(id)) {
        crowd.remove(n)
        remotes.delete(id)
        ui.toast('A chef left the lobby')
      }
    }
  }

  // --- other players in the plaza (plaza room) ------------------------------------------------------
  const plazaRemotes = new Map() // plaza sessionId -> Npc driven by that player's relayed pose

  // Draws a remote player with their own Bloxity skin + accessories (Bloxity's character kit on the base rig).
  // Falls back to the game's chef figure when the kit is off, the key is empty or loading fails.
  async function dressRemote(n, key) {
    if (!key || !bloxity.sdk()) return
    try {
      const root = await loadBaseCharacter()
      const kit = await bloxity.dressWithKit(THREE_NS, GLTFLoader, root, key)
      if (!kit || n.dead) {
        kit?.dispose()
        return
      }
      n.setBody(root, kit)
      const c = n.cosmetics
      if (c?.hat) addHat(n.avatar, c.hat, '#e63946')
      if (c?.apron) addApron(n.avatar, c.apronColor || '#ffffff')
    } catch {
      // Keep the default chef figure.
    }
  }
  let plazaPoseT = 0
  let wasAway = null
  const HAT_OF = (id) => SHOP.find((s) => s.id === id)?.hat ?? null
  function clearPlazaRemotes() {
    for (const n of plazaRemotes.values()) crowd.remove(n)
    plazaRemotes.clear()
  }
  function syncPlaza(dt) {
    if (!lobby.online) {
      if (plazaRemotes.size) clearPlazaRemotes()
      return
    }
    const here = inPlaza()
    if (here !== !wasAway) {
      wasAway = !here
      lobby.send('away', { away: !here })
    }
    if (here && (plazaPoseT -= dt) <= 0) {
      plazaPoseT = 0.1
      const p = player.renderPosition
      lobby.send('pose', { x: p.x, y: p.y, z: p.z, yaw: player.facing, speed: Math.hypot(player.velocity.x, player.velocity.z) })
    }
    const seen = new Set()
    if (here) {
      for (const o of lobby.others()) {
        if (o.away) continue
        seen.add(o.id)
        let n = plazaRemotes.get(o.id)
        const look = o.hat + (o.apron ? '+apron' + (o.tier ?? 0) : '') + '|' + (o.outfit || '')
        if (n && n.look !== look) {
          crowd.remove(n)
          plazaRemotes.delete(o.id)
          n = null
        }
        if (!n) {
          n = crowd.spawn({ name: o.name, x: o.x, z: o.z, yaw: o.yaw, look: { noAcc: true, apron: false } })
          n.look = look
          n.plazaId = o.id
          if (HAT_OF(o.hat)) addHat(n.avatar, HAT_OF(o.hat), '#e63946')
          const ac = apronColor(Math.max(0, o.tier ?? 0)) || '#ffffff'
          if (o.apron) addApron(n.avatar, ac)
          n.cosmetics = { hat: HAT_OF(o.hat), apron: !!o.apron, apronColor: ac }
          dressRemote(n, o.outfit)
          n.remote = { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: 0 }
          plazaRemotes.set(o.id, n)
          bloxity.playerInRoom?.(o.name)
        }
        Object.assign(n.remote, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: o.speed })
      }
    }
    for (const [id, n] of plazaRemotes) {
      if (!seen.has(id)) {
        crowd.remove(n)
        plazaRemotes.delete(id)
      }
    }
  }
  lobby.on('fx', (m) => {
    const name = lobby.name(m.from)
    if (!inPlaza() || muted.has(name)) return
    const n = plazaRemotes.get(m.from)
    const p = player.renderPosition
    if (m.kind === 'scare') {
      scareAll(true)
      floater('😱', p.x, p.y + 2.8, p.z, 1.2, 1.6)
    } else if (m.kind === 'emoji' && n && m.e) floater(m.e, n.x, 2.9, n.z, 1.6, 2)
    else if (m.kind === 'tomato') startRain(3, 24)
    else if (m.kind === 'chaos') {
      startChaos(true)
      ui.toast(`🔥 ${name} started CHAOS! 🔥`, 'bad')
    } else if (m.kind === 'shuffle') shuffle(true)
  })
  lobby.on('boards', (b) => {
    boards = b || {}
    drawBoards()
  })

  // --- mini challenges (played while queued; shared leaderboard on the plaza server) -------------
  const CHALLENGES = [
    { id: 'chop10', name: 'Chop 10 Carrots', icon: '\u{1F955}', desc: 'Ten clean chops in the green, as fast as you can.', fmt: (v) => v.toFixed(2) + 's', lower: true },
    { id: 'stir', name: 'Perfect Stir', icon: '\u{1F963}', desc: 'Hold the stir in the green for as long as you can (15 s).', fmt: (v) => v.toFixed(1) + 's', lower: false },
  ]
  let boards = {}
  function drawBoards() {
    const rows = {}
    const names = {}
    for (const c of CHALLENGES) {
      names[c.id] = c.name
      const list = lobby.online ? boards[c.id] || [] : save.chal?.[c.id] != null ? [{ name: 'You', value: save.chal[c.id] }] : []
      rows[c.id] = list.map((r) => ({ ...r, label: c.fmt(r.value) }))
    }
    plaza.setBoards(rows, names)
  }
  drawBoards()
  function challengeDone(c, value) {
    const old = save.chal?.[c.id]
    const better = old == null || (c.lower ? value < old : value > old)
    save.chal = { ...(save.chal || {}), ...(better ? { [c.id]: value } : {}) }
    lobby.send('challenge', { id: c.id, value })
    addXp(3)
    stat('challenges')
    let got = 0
    if (better) {
      const today = new Date().toDateString()
      if (save.prac.d !== today) save.prac = { d: today, earned: 0 }
      const give = Math.max(0, Math.min(6, PRACTICE_CAP - save.prac.earned))
      save.prac.earned += give
      got = give ? addCoins(give) : 0
      sfx.fanfare()
    } else sfx.ding()
    ui.toast(`${c.name}: ${c.fmt(value)}${better ? ' - New best!' : ''}${got ? ' +' + got + ' Wins' : ''}`, better ? 'good' : '')
    persist()
    drawBoards()
  }
  let chalRaf = 0
  function closeChallenge() {
    cancelAnimationFrame(chalRaf)
    chalRaf = 0
    ui.mg(null)
  }
  function playChallenge(c) {
    ui.closePanel()
    if (cooking.active) return
    let last = performance.now()
    const loop = (fn) => {
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        if (fn(dt) !== false) chalRaf = requestAnimationFrame(step)
      }
      chalRaf = requestAnimationFrame(step)
    }
    const shell = (html) => {
      const m = ui.mg(c.name.toUpperCase(), html)
      const x = document.createElement('button')
      x.className = 'mgx'
      x.textContent = '✕'
      x.onclick = closeChallenge
      m.querySelector('.mgp').appendChild(x)
      return m
    }
    const $c = (sel) => document.querySelector('#mg ' + sel)
    if (c.id === 'chop10') {
      let x = 0
      let dir = 1
      let good = 0
      let t0 = 0
      shell(`<div class="mgh">Tap CHOP (or Space) with the needle in the green. 10 good chops!</div><div class="mgbar"><div class="z" style="left:40%;width:20%;background:#4cd964"></div><div class="nd" id="nd"></div></div><div class="mgrow"><div class="mgres o" id="res">0 / 10 \u{1F955}</div><button class="go" id="go">CHOP!</button></div>`)
      loop((dt) => {
        x += dir * dt * 1.6
        if (x > 1) (x = 1), (dir = -1)
        if (x < 0) (x = 0), (dir = 1)
        const nd = $c('#nd')
        if (!nd) return false
        nd.style.left = x * 100 + '%'
        if (t0) $c('#res').textContent = `${good} / 10 \u{1F955}  ${((performance.now() - t0) / 1000).toFixed(1)}s`
      })
      $c('#go').onclick = () => {
        if (!t0) t0 = performance.now()
        const ok = Math.abs(x - 0.5) < 0.1
        if (ok) good++
        sfx.bonk()
        if (good >= 10) {
          const v = (performance.now() - t0) / 1000
          closeChallenge()
          challengeDone(c, Math.max(2.5, v))
        }
      }
    } else {
      let v = 0.1
      let held = 0
      let t = 0
      shell(`<div class="mgh">Tap STIR! (or Space) to keep the dial in the green for 15 s</div><div class="mgbar"><div class="z" style="left:42%;width:26%;background:#4cd964"></div><div class="z" style="left:88%;width:9%;background:#ff5a5a"></div><div class="nd" id="nd"></div></div><div class="mgrow"><div class="mgres o" id="res">Stir faster!</div><button class="go" id="go">STIR!</button></div>`)
      loop((dt) => {
        t += dt
        v = Math.max(0, v - dt * 0.22)
        const ok = v > 0.42 && v < 0.68
        if (ok) held += dt
        const nd = $c('#nd')
        if (!nd) return false
        nd.style.left = Math.min(1, v) * 100 + '%'
        $c('#res').textContent = (v < 0.42 ? 'Stir faster!' : ok ? 'Perfect stir!' : 'Too fast!') + `  ${held.toFixed(1)}s / ${Math.max(0, 15 - t).toFixed(0)}s left`
        if (t >= 15) {
          closeChallenge()
          challengeDone(c, Math.min(15, held))
          return false
        }
      })
      $c('#go').onclick = () => {
        v = Math.min(1.05, v + 0.1)
        sfx.pop()
      }
    }
  }
  // Space = the challenge's main button (same as the kitchen minigames).
  window.addEventListener(
    'keydown',
    (e) => {
      if (!chalRaf || e.code !== 'Space' || e.repeat) return
      const b = document.querySelector('#mg #go')
      if (!b) return
      e.preventDefault()
      e.stopImmediatePropagation()
      b.click()
    },
    true,
  )
  function openChallenges() {
    if (ui.panelOpen()) return
    const body = document.createElement('div')
    body.style.display = 'contents'
    for (const c of CHALLENGES) {
      const best = save.chal?.[c.id]
      const card = document.createElement('div')
      card.className = 'card'
      const top = (lobby.online ? boards[c.id] || [] : []).slice(0, 5).map((r, i) => `${i + 1}. ${String(r.name).replace(/[<>&]/g, '')} - ${c.fmt(r.value)}`).join('<br>')
      card.innerHTML = `<div class="ci">${c.icon}</div><div class="cn o">${c.name}</div><div class="cd">${c.desc}<br><b>Your best: ${best != null ? c.fmt(best) : '-'}</b></div><div class="cd" style="text-align:left">${top || (lobby.online ? 'No scores yet - be the first!' : 'Leaderboard offline')}</div>`
      const b = document.createElement('button')
      b.textContent = 'Play'
      b.onclick = () => playChallenge(c)
      card.appendChild(b)
      body.appendChild(card)
    }
    ui.panel('Mini Challenges', body)
  }

  // --- holding-room practice stations (chop, stir, season, plate: no penalty) ---------------------------
  const holdStations = [
    { kind: 'chop', name: 'Chop', icon: '\u{1F52A}', x: HOLD.ox - 16, z: 6 },
    { kind: 'stir', name: 'Stir', icon: '\u{1F963}', x: HOLD.ox - 16, z: 0 },
    { kind: 'season', name: 'Season', icon: '\u{1F9C2}', x: HOLD.ox - 16, z: -6 },
    { kind: 'plate', name: 'Plate', icon: '\u{1F37D}', x: HOLD.ox + 16, z: 4 },
    { kind: 'quiz', name: 'Taste Test', icon: '\u{1F445}', x: HOLD.ox + 16, z: -2, game: true },
    { kind: 'catch', name: 'Veggie Catch', icon: '\u{1F955}', x: HOLD.ox + 16, z: -8, game: true },
  ]
  {
    const counter = new MeshStandardMaterial({ color: '#f4efe6', roughness: 0.5 })
    const top = new MeshStandardMaterial({ color: '#2b2b33', roughness: 0.3 })
    for (const h of holdStations) {
      const g = new Group()
      g.position.set(h.x, 0, h.z)
      const base = new Mesh(new BoxGeometry(1.6, 1.0, 1.6), counter)
      base.position.y = 0.5
      base.castShadow = base.receiveShadow = true
      const slab = new Mesh(new BoxGeometry(1.75, 0.1, 1.75), top)
      slab.position.y = 1.05
      const tag = label(h.game ? `${h.icon} ${h.name.toUpperCase()}` : `${h.icon} PRACTICE ${h.name.toUpperCase()}`, 0.42, { color: '#ffffff', outline: '#10101a', font: '700 56px Fredoka, "Arial Black", sans-serif', outlineWidth: 12, pad: 12 })
      tag.position.y = 2.3
      g.add(base, slab, tag)
      scene.add(g)
    }
  }

  async function enterHolding(tok) {
    ui.fade(true, '')
    await sleep(700)
    if (tok !== regToken) return
    mode = 'holding'
    player.locked = false
    drive.walk = null
    tele(HOLD.spawn.x, SPAWN.y, HOLD.spawn.z, Math.PI)
    setView(0, 0.4, 9)
    holdT = 300
    called = false
    doorOpen = 0
    stages.hold.setDoor(0)
    stages.hold.board.set(callNum, '')
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    ui.fade(false)
    ui.holdShow(true)
    $('b-skiptime').style.display = ''
    ui.setLine(false)
    ui.caption("Welcome to the holding room! Grab a seat - we'll call your number.", 6000)
    // "Guess the Mystery Ingredient": a right guess pays a bonus at the reveal.
    ready = false
    guess = null
    const real = cooking.rollMystery()
    const opts = [real, ...cooking.MYSTERY.filter((n) => n !== real).sort(() => Math.random() - 0.5).slice(0, 3)].sort(() => Math.random() - 0.5)
    ui.vote(true, opts, (n) => {
      guess = n
      net.send('guess', { name: n })
      sfx.pop()
      ui.toast(`You guessed ${n}! We'll see at the reveal`)
    })
    ui.toast('Practice, play the Taste Test or Veggie Catch while you wait!')
    setMood('chill')
    quizLeft = 10
    connectLobby(tok)
  }

  function holdUpdate(dt, t) {
    stages.hold.update(t)
    if (!called) {
      holdT = net.online ? net.remaining() : holdT - dt
      const chefs = net.online ? ` · ${net.seatCount()}/8 chefs` : ''
      $('hold-label').textContent = ready ? `READY! Doors open in ${fmtT(holdT)}${chefs}` : 'Until Your Audition ' + fmtT(holdT) + chefs
      $('bigtimer').textContent = ready ? '0:00' : fmtT(holdT)
      if (ready && (snackT -= dt) <= 0) {
        snackT = 6
        const p = player.renderPosition
        floater(pick(['🍿', '🥤', '🧁']), p.x, p.y + 2.8, p.z, 1.2, 1.8) // VIP snack emote
      }
    }
    for (const n of holdNpcs) {
      if (n.leaving) continue
      n.timer -= dt
      setTimerTag(n)
      if (!n.path.length && !n.down) {
        n.wait -= dt
        if (n.wait < 0) {
          n.wait = rnd(2, 6)
          n.walkTo(n.aisle, rnd(-11, 11), { speed: 2 })
        }
      }
      if (n.timer <= 0) {
        n.leaving = true
        callNum++
        stages.hold.board.set(callNum, n.name)
        sfx.ding()
        n.walkTo(n.aisle, -12, { speed: 3 })
        n.walkTo(HOLD.door.x, HOLD.door.z + 1.2, { speed: 3, append: true, then: (m) => { fx.poof(m.x, 1, m.z, { count: 6 }); holdNpcs.splice(holdNpcs.indexOf(m), 1); crowd.remove(m) } })
      }
    }
    const callNow = net.online ? ['called', 'walk', 'reveal'].includes(net.phase()) : holdT <= 0
    if (callNow && !called) {
      called = true
      const no = save.contestant - 1
      stages.hold.board.set(no, 'YOU')
      ui.callBanner(`NOW CALLING  #${no}`, 5000)
      ui.caption('Your audition is up! Head to the kitchen.', 7000)
      sfx.fanfare()
      $('hold-label').textContent = 'Head through the door!'
    }
    if (called) {
      doorOpen = Math.min(1, doorOpen + dt * 0.8)
      stages.hold.setDoor(doorOpen)
      // Online, the walk starts for the whole group when the server's call ends, wherever you stand.
      const atDoor = Math.hypot(player.position.x - HOLD.door.x, player.position.z - HOLD.door.z) < 3.4
      // Skip Time buyers are first through the door: they go in as soon as it opens.
      if ((atDoor || (ready && doorOpen >= 1) || (net.online && ['walk', 'reveal', 'pantry', 'cook'].includes(net.phase()))) && mode === 'holding') cutscene()
    }
  }

  const T_WALK = 26 // server walk phase (backend audition.ts T.walk), seconds before scale
  async function cutscene() {
    const tok = ++regToken
    // Online the cutscene is fitted to the server's clock so everyone lands in the kitchen for the
    // shared reveal: walk speed and the sweep shrink to the time left; offline it plays in full.
    let budget = Infinity
    if (net.online) {
      const ph = net.phase()
      budget = ph === 'called' ? net.remaining() + T_WALK * net.scale() : ph === 'walk' ? net.remaining() : 0
    }
    const FIXED = 3.2 // fades + door
    let sweepDur = 6.5
    let walkDur = (CORR.end.z + 3 - CORR.start.z) / -3.3
    if (budget < FIXED + sweepDur + walkDur) {
      walkDur = Math.max(1.2, Math.min(walkDur, budget - FIXED - 2.5))
      sweepDur = Math.max(0, Math.min(6.5, budget - FIXED - walkDur))
    }
    cam.sweepDur = sweepDur
    mode = 'cutscene'
    closeSideGame()
    player.locked = true
    ui.vote(false)
    ui.holdShow(false)
    ui.caption('')
    ui.fade(true, '')
    await sleep(700)
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    tele(CORR.start.x, SPAWN.y, CORR.start.z, Math.PI)
    stages.corr.setDoor(0)
    cam.mode = 'follow'
    ui.fade(false)
    ui.caption('BACKSTAGE', 3500)
    await walkPlayer([{ x: CORR.end.x, z: CORR.end.z + 3 }], Math.abs(CORR.end.z + 3 - CORR.start.z) / walkDur)
    if (tok !== regToken) return
    ui.caption('Take a deep breath, chef...', 3000)
    for (let i = 0; i <= 20; i++) {
      stages.corr.setDoor(i / 20)
      await sleep(55)
    }
    sfx.whoosh()
    await sleep(500)
    ui.fade(true, '')
    await sleep(700)
    if (tok !== regToken) return
    ui.caption('')
    tele(KITCHEN.start.x, SPAWN.y, KITCHEN.start.z, Math.PI)
    cam.mode = 'sweep'
    cam.t = 0
    ui.fade(false)
    fx.confetti(KITCHEN.ox, 5, 4, 110)
    sfx.fanfare()
    sfx.confetti()
    {
      const th = themeOfWeek()
      ui.caption(th.id === 'classic' ? 'STAGE 1 - Welcome to the kitchen, chef!' : `STAGE 1 - ${th.name}! Welcome to the kitchen, chef!`, 5000)
    }
    await sleep(sweepDur * 1000)
    if (tok !== regToken) return
    cam.mode = null
    setView(0, 0.38, 11)
    mode = 'cook'
    player.locked = false
    cooking.start()
  }

  // Replay bonuses on top of the audition payout (`base`, before the Double Wins pass): the day's first
  // audition pays double, and each top-half finish in a row after the first adds STREAK_STEP (capped).
  // Called once per finished audition, before endCooking, while save.apron still says whether this was
  // the first pass. Pays the extra itself and returns what the results screen shows.
  function auditionBonus(pass, base) {
    const encore = pass && heldTier() >= nextTier()
    const lines = []
    let coins = 0
    const today = new Date().toDateString()
    if (save.firstRun !== today) {
      save.firstRun = today
      const got = addCoins(base)
      coins += got
      lines.push(`Daily first run +${got}`)
    }
    const lostStreak = pass ? 0 : save.winStreak || 0
    if (pass) {
      save.winStreak = (save.winStreak || 0) + 1
      save.bestStreak = Math.max(save.bestStreak || 0, save.winStreak)
      const k = Math.min(STREAK_MAX, (save.winStreak - 1) * STREAK_STEP)
      if (k > 0) {
        const got = addCoins(Math.round(base * k))
        coins += got
        lines.push(`${save.winStreak}-win streak +${got}`)
      }
    } else save.winStreak = 0
    persist()
    return { coins, lines, streak: save.winStreak, lostStreak, encore }
  }

  function endCooking(r) {
    cooking.stop()
    net.leave()
    clearRemotes()
    mode = 'finished'
    player.locked = true
    stat('auditions')
    if (!net.online) {
      bloxity.submitScore('weekly-auditions', 1)
      bloxity.submitScore('best-score', Math.round(r.score * 100))
    }
    const xpGain = r.pass ? 80 + 20 * (r.tier || 0) : 25 + Math.round(r.score * 30)
    const b = r.bonus || { coins: 0, lines: [], streak: 0, lostStreak: 0, encore: false }
    const lines = [...b.lines]
    const tier = TIERS[r.tier || 0]
    let newTier = false
    if (r.pass) {
      if (heldTier() < (r.tier || 0)) {
        newTier = true
        save.tier = r.tier || 0
        save.apron = true
        if (save.tier >= 1) {
          const v = addCoins(tier.reward)
          lines.push(`${tier.name} +${v}`)
        }
        stat(['tierWhite', 'tierBronze', 'tierSilver', 'tierGold', 'tierBlack'][save.tier])
        applyCosmetics(getAvatar())
        sendLook()
        refreshTitle()
      }
      save.failStreak = 0
      stat('aprons')
      sfx.fanfare()
    } else save.failStreak = (save.failStreak || 0) + 1
    // Recipe book, ingredient of the day, combo award.
    let discovered = false
    if (r.recipe) {
      stat('recipes')
      if (!save.recipes[r.recipe.id]) {
        save.recipes[r.recipe.id] = true
        discovered = true
        stat('recipesFound')
      }
    }
    const iod = ingredientOfDay()
    if (r.basket?.includes(iod)) stat('dailyDish')
    if ((r.bestCombo || 0) >= 5) stat('combo5')
    addXp(xpGain)
    persist()
    const pct = (v) => Math.round(v * 100)
    const bar = (name, v) => `<div class="rb"><span>${name}</span><div class="bar"><i style="width:${pct(v)}%"></i></div><b>${pct(v)}%</b></div>`
    const sorted = r.board.slice().sort((a, b) => b.score - a.score)
    const rows = sorted.map((e, k) => `<div class="rr ${e.you ? 'me' : ''}"><span>${k + 1}</span><span>${String(e.name).replace(/[<>&]/g, '')}</span><b>${pct(e.score)}%</b></div>`).join('')
    // Rivalry: who you beat / who beat you, by how much.
    const meI = sorted.findIndex((e) => e.you)
    let rival = ''
    if (meI >= 0 && sorted.length > 1) {
      const me = sorted[meI]
      const below = sorted[meI + 1]
      const above = sorted[meI - 1]
      if (above) rival = `${String(above.name).replace(/[<>&]/g, '')} beat you by ${Math.max(1, pct(above.score - me.score))}% - rematch?`
      else if (below) rival = `You beat ${String(below.name).replace(/[<>&]/g, '')} by ${Math.max(1, pct(me.score - below.score))}%!`
    }
    const weakPct = pct(r.q[r.weak])
    const title = r.pass ? (newTier ? `${tier.short} APRON!` : 'TOP HALF AGAIN!') : r.closeCall ? 'SO CLOSE!' : 'NOT TODAY'
    const assist = !r.pass ? `<div class="chip">Comeback assist active: bigger green zones + extra cooking time next try</div>` : ''
    const next = TIERS[nextTier()]
    const passLine = newTier
      ? r.tier === 0
        ? 'You ranked in the top half of the real chefs. Your white apron is yours for good!'
        : `You earned the ${tier.name}!${nextTier() > (r.tier || 0) ? ` Next up: the ${next.name} (harder, pass at ${pct(next.passMin)}%).` : ' The highest apron there is!'}`
      : `Top half again!${b.streak > 1 ? ` Win streak: ${b.streak}.` : ''}`
    const failLine = (r.closeCall ? 'You just missed the cut. Close call bonus earned!' : 'Every try pays: Wins, XP and a tip are yours.') + (b.lostStreak > 1 ? ` Your ${b.lostStreak}-win streak ended.` : '')
    const chips = []
    if (r.recipe) chips.push(`<span class="g">${r.recipe.icon} ${r.recipe.name}${discovered ? ' - NEW!' : ''}</span>`)
    else chips.push('<span>No recipe - try matching ingredients!</span>')
    chips.push(r.fit > 0 ? `<span class="g">Method fit: ${r.method}</span>` : r.fit < 0 ? `<span class="r">Wrong method: ${r.method}</span>` : '')
    if (r.twist) chips.push(r.twistOk ? '<span class="g">Judge\'s Twist met</span>' : '<span class="r">Twist missed</span>')
    if (r.rush) chips.push('<span class="g">Rush order bonus</span>')
    if (r.bestCombo > 1) chips.push(`<span class="y">Best combo x${r.bestCombo}</span>`)
    if (r.basket?.includes(iod)) chips.push(`<span class="g">${iconOf(iod)} Ingredient of the Day</span>`)
    const votes = (r.votes || []).map((v) => (v ? '\u{1F44D}' : '\u{1F44E}')).join('')
    const html = `<div class="res">
      <h1 class="o ${r.pass ? 'pass' : 'fail'}">${title}</h1>
      <p class="sub">${tier.name} audition. ${r.of > 1 ? `You placed #${r.rank} of ${r.of} real chefs. ` : ''}${r.pass ? passLine : failLine}</p>
      ${rival ? `<div class="rival o">${rival}</div>` : ''}
      <div class="cols">
        <div class="col">
          ${r.photo ? `<img class="photo" src="${r.photo}" alt="Your dish">` : ''}
          ${votes ? `<div class="votes">${votes}</div>` : ''}
          ${bar('Mystery ingredient', r.cats.mystery)}${bar('Technique', r.cats.technique)}${bar('Presentation + speed', r.cats.presentation)}
          <div class="steps4">${['chop', 'cook', 'season', 'plate'].map((k) => `<span class="${r.q[k] >= 0.9 ? 'g' : r.q[k] >= 0.6 ? 'y' : 'r'}">${k} ${pct(r.q[k])}%</span>`).join('')}</div>
          <div class="chips">${chips.join('')}</div>
          <div class="tip">\u{1F4A1} ${weakPct >= 90 ? '<b>Judges:</b> Flawless technique on every step - keep cooking like that!' : `<b>Judge tip (${r.tip[0]} ${weakPct}%):</b> ${r.tip[1]}`}</div>
          ${assist}
        </div>
        <div class="col">
          <div class="board"><div class="rr head"><span>#</span><span>Chef</span><b>Score</b></div>${rows}</div>
          <p class="rule">Pass: top half of the real chefs and at least ${pct(tier.passMin)}%.</p>
        </div>
      </div>
      <div class="pay"><span>+${r.coins} Wins</span><span>+${xpGain} XP</span>${r.perfects ? `<span>${r.perfects} Perfect${r.perfects > 1 ? 's' : ''}</span>` : ''}${lines.map((l) => `<span>${l}</span>`).join('')}</div>
      <div class="btns">
        <button class="btn o gr" id="res-again">${r.pass ? `▶ Go for ${TIERS[nextTier()].short}` : '▶ Rematch'}</button>
        ${r.pass && r.weak ? '' : `<button class="btn o bl" id="res-prac">\u{1F393} Academy: ${r.tip[0]}</button>`}
        ${r.photo ? '<button class="btn o" id="res-photo" style="background:linear-gradient(#ff9ad5,#d6337a)">\u{1F4F8} Save Photo</button>' : ''}
        <button class="btn o" id="res-back" style="background:linear-gradient(#8a93c9,#5b64a0)">Back to the plaza</button>
      </div>
    </div>`
    ui.fade(true, html)
    if (r.pass) {
      fx.confetti(player.position.x, 2.5, player.position.z, 120)
      sfx.confetti()
    }
    if (discovered) {
      setTimeout(() => {
        ui.splash('RECIPE DISCOVERED!', `${r.recipe.icon} ${r.recipe.name} added to your Recipe Book`)
        sfx.discover()
      }, 600)
    }
    const again = () => {
      sfx.click()
      toPlaza()
      tele(QUEUE.entrance.x, SPAWN.y, QUEUE.entrance.z + 0.8, Math.PI)
      joinCooldown = 0
      joinLine()
    }
    const g = (id) => document.getElementById(id)
    if (g('res-again')) g('res-again').onclick = again
    if (g('res-prac')) {
      g('res-prac').onclick = () => {
        sfx.click()
        toPlaza()
        openPractice(r.tip[2])
      }
    }
    if (g('res-photo')) {
      g('res-photo').onclick = () => {
        const a = document.createElement('a')
        a.href = r.photo
        a.download = `can-you-cook-${(r.recipe?.id || r.mystery || 'dish').toLowerCase()}.jpg`
        a.click()
        sfx.click()
      }
    }
    g('res-back').onclick = () => {
      sfx.click()
      toPlaza()
    }
  }

  function toPlaza() {
    regToken++
    setMood('chill')
    closeSideGame()
    net.leave()
    clearRemotes()
    showLine(true)
    cooking.stop()
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    ui.holdShow(false)
    ui.caption('')
    ui.speech.show(false)
    ui.fade(false)
    ui.stage(false)
    ui.basket(null)
    ui.actShow(false)
    ui.subtitle('', '')
    ui.dark(0)
    cam.mode = null
    walker = null
    drive.walk = null
    const pi = playerIdx()
    if (pi >= 0) line.splice(pi, 1)
    player.locked = false
    tele(SPAWN.x, SPAWN.y, SPAWN.z, Math.PI)
    setView(0, 0.42, 11)
    mode = 'free'
    joinCooldown = 5
    refreshLineUI()
    refill()
  }

  function throwT() {
    if (cooking.phase !== 'wait') return
    const p = player.renderPosition
    // Cosmetic tomatoes at the other contestants on the balcony (a random spot when alone).
    const others = [...remotes.values()]
    const tg = others.length ? pick(others) : null
    const x = tg ? tg.x + rnd(-0.4, 0.4) : p.x + rnd(-4, 5)
    const z = tg ? tg.z + rnd(-0.4, 0.4) : p.z + rnd(-6, 4)
    if (tg) tg.scare(0.6)
    fx.splat(x, p.y + 1, z)
    sfx.splat()
    stat('splats')
    floater('🍅', x, p.y + 2.5, z, 1.2, 1)
  }
  function cheer() {
    if (cooking.phase !== 'wait') return
    const p = player.renderPosition
    fx.confetti(p.x, p.y + 2.5, p.z, 40)
    sfx.confetti()
    floater('🎉', p.x, p.y + 3, p.z, 1.6, 1.6)
  }
  onKey('KeyT', throwT)
  onKey('KeyG', cheer)

  // --- HUD actions ----------------------------------------------------------------------------------------------------
  const named = () => crowd.all.filter((n) => n.name)
  const inPlaza = () => ['free', 'queue', 'register', 'enter'].includes(mode)
  // Fun buttons are cosmetic only (never scores, timers or places): in the plaza everyone sees them
  // through the plaza room; a muted player's are ignored.
  const relay = (kind, extra) => inPlaza() && lobby.send('fx', { kind, ...extra })
  function scareAll(remote = false) {
    if (!remote) relay('scare')
    for (let i = 0; i < 3; i++) setTimeout(() => sfx.squeak(), i * 140)
    for (const n of named()) {
      n.scare(2.8)
      floater('😱', n.x, 2.7, n.z, 1.2, 1.6)
      if (n.wander) {
        const a = rnd(0, 6.28)
        n.walkTo(Math.max(PLAZA.minX + 3, Math.min(PLAZA.maxX - 3, n.x + Math.cos(a) * 9)), Math.max(-2, Math.min(PLAZA.maxZ - 3, n.z + Math.sin(a) * 9)), { speed: 6.5 })
      }
    }
    stat('scares')
    if (!remote) ui.toast('Boo! 💀')
  }
  let emojiCd = 0
  const EMOJIS = ['😀', '😂', '😎', '🤩', '😍', '🥳', '🤯', '😭', '🔥', '❤️', '👍', '🍳', '🤤', '😱']
  function emoji() {
    if (emojiCd > 0) return
    emojiCd = 0.25
    sfx.pop()
    const e = pick(EMOJIS)
    floater(e, player.renderPosition.x, 2.9, player.renderPosition.z, 1.6, 2)
    relay('emoji', { e })
  }
  // Shuffle Line is a show, not a reorder: everyone on the carpet hops in a puff of smoke, and
  // nobody's place in the line ever changes.
  function shuffle(remote = false) {
    if (!remote) relay('shuffle')
    sfx.whoosh()
    for (const n of named()) {
      if (Math.abs(n.x) < 3 && n.z < -3) {
        n.scare(1.2)
        fx.poof(n.x, 1, n.z, { count: 5, color: '#cfe8ff', size: 0.7 })
      }
    }
    if (mode === 'queue') fx.poof(player.position.x, 1, player.position.z, { count: 6, color: '#cfe8ff', size: 0.7 })
    if (!remote) {
      stat('shuffles')
      ui.toast('Line shuffled! 🔀 (Just for fun - nobody loses their place)')
    }
  }
  let chaosT = 0
  let moodBeforeChaos = 'chill'
  function startChaos(remote = false) {
    if (chaosT > 0) return
    if (!remote) relay('chaos')
    chaosT = 12
    ui.chaos(true)
    moodBeforeChaos = getMood()
    setMood('chaos')
    sfx.chaos()
    startRain(12, 70)
    scareAll(true)
    if (!remote) ui.toast('🔥 CHAOS! 🔥', 'bad')
  }
  let judge = false
  let judgeTag = null
  function toggleJudge() {
    judge = !judge
    if (judge && !judgeTag) {
      judgeTag = label('⚖ JUDGE', 0.55, { color: '#ffe27a', outline: '#3a1a00', font: '700 64px Fredoka, "Arial Black", sans-serif', outlineWidth: 14, pad: 14 })
      judgeTag.position.y = 2.7
    }
    if (judge) scene.add(judgeTag)
    else if (judgeTag) scene.remove(judgeTag)
    sfx.fanfare()
    ui.toast(judge ? 'You are now a Judge! 🧑‍⚖️' : 'Judge mode off')
  }

  function gated(id, run, nameForToast) {
    if (save.owned[id]) return run()
    const price = SHOP.find((s) => s.id === id).price
    const prev = ui.panelOpen()
    if (prev) return
    const body = document.createElement('div')
    body.style.gridColumn = '1 / -1'
    body.innerHTML = `<div class="card"><div class="ci">${SHOP.find((s) => s.id === id).icon}</div><div class="cn o">${nameForToast}</div><div class="cd">Unlock it with Wins!</div><div class="price o"><i class="coin"></i><b>${price}</b></div><button class="alt">Buy</button></div>`
    const p = ui.panel(nameForToast, body)
    body.querySelector('button').onclick = () => {
      if (buy(id)) {
        p.close()
        run()
      }
    }
  }

  // --- shop / rewards / awards -----------------------------------------------------------------------------
  function buy(id) {
    const it = SHOP.find((s) => s.id === id)
    if (save.owned[id]) return true
    if (it.lv && save.level < it.lv) {
      sfx.error()
      ui.toast(`Reach Chef Level ${it.lv} to buy ${it.name}`, 'bad')
      return false
    }
    const price = marketPrice(it)
    if (!spend(price)) return false
    save.owned[id] = true
    stat('buys')
    sfx.buy()
    fx.sparkle(player.renderPosition.x, 1.4, player.renderPosition.z, { count: 20 })
    ui.toast(`Bought ${it.name}!`, 'good')
    if (it.slot && it.slot !== 'perk') equip(it)
    updatePrices()
    return true
  }
  function equip(it, slot = it?.slot || 'hat') {
    save.equip ||= {}
    save.equip[slot] = it ? it.id : null
    if (slot === 'hat') save.hat = it ? it.id : null
    applyCosmetics(getAvatar())
    if (slot === 'hat') sendLook()
    persist()
  }
  function applyCosmetics(avatar) {
    if (!avatar) return
    const it = SHOP.find((s) => s.id === save.hat)
    addHat(avatar, it?.hat ?? null, it?.color || '#e63946')
    const t = heldTier()
    if (save.apron || t >= 0) addApron(avatar, apronColor(Math.max(0, t)))
    else removeApron(avatar)
  }
  function updatePrices() {
    refreshLineUI()
  }

  let shopTab = 'hat'
  function openShop() {
    const body = document.createElement('div')
    body.style.display = 'contents'
    const render = () => {
      body.innerHTML = ''
      const tabs = document.createElement('div')
      tabs.className = 'ptabs'
      for (const [id, name] of [['hat', '🎩 Hats'], ['knife', '🔪 Knives'], ['pan', '🍳 Pans'], ['plate', '🍽️ Plates'], ['trail', '✨ Trails'], ['perk', '⭐ Perks']]) {
        const b = document.createElement('button')
        b.textContent = name
        b.className = shopTab === id ? 'on' : ''
        b.onclick = () => {
          shopTab = id
          sfx.click()
          render()
        }
        tabs.appendChild(b)
      }
      body.appendChild(tabs)
      for (const it of SHOP.filter((x) => (x.slot || 'perk') === shopTab)) {
        const owned = !!save.owned[it.id]
        const locked = !owned && it.lv && save.level < it.lv
        const card = document.createElement('div')
        card.className = 'card' + (owned ? ' done' : '') + (locked ? ' locked' : '')
        const isOn = it.slot && save.equip?.[it.slot] === it.id
        const price = marketPrice(it)
        card.innerHTML = `<div class="ci">${it.icon}</div><div class="cn o">${it.name}</div><div class="cd">${it.desc}</div>${locked ? `<div class="lvreq">Unlocks at Chef Lv ${it.lv}</div>` : ''}${owned ? '' : `<div class="price o"><i class="coin"></i><b>${price}</b>${price < it.price ? ` <s style="opacity:.6">${it.price}</s>` : ''}</div>`}`
        const b = document.createElement('button')
        if (!owned) {
          b.textContent = locked ? `Lv ${it.lv}` : 'Buy'
          b.className = 'alt'
          b.disabled = !!locked
          b.onclick = () => {
            if (buy(it.id)) render()
          }
        } else if (it.slot && it.slot !== 'perk') {
          b.textContent = isOn ? 'Unequip' : 'Equip'
          b.onclick = () => {
            equip(isOn ? null : it, it.slot)
            sfx.pop()
            render()
          }
        } else {
          b.textContent = 'Owned'
          b.disabled = true
        }
        card.appendChild(b)
        body.appendChild(card)
      }
    }
    render()
    ui.panel('Shop', body)
  }

  // --- Night Market: the day's deals + the Ingredient of the Day + this week's kitchen ------------------------------
  const dealIds = () => {
    const pool = SHOP.filter((x) => x.slot !== 'perk').map((x) => x.id)
    let h = (new Date().getFullYear() * 400 + new Date().getMonth() * 32 + new Date().getDate()) >>> 0
    const out = []
    while (out.length < 3 && pool.length) {
      h = (Math.imul(h ^ (h >>> 7), 2654435761) >>> 0) + 1
      out.push(pool.splice(h % pool.length, 1)[0])
    }
    return out
  }
  // Market deals are 25% off (still Wins only).
  const marketPrice = (it) => (dealIds().includes(it.id) ? Math.round(it.price * 0.75) : it.price)
  function openMarket() {
    if (ui.panelOpen()) return
    const body = document.createElement('div')
    body.style.display = 'contents'
    const render = () => {
      body.innerHTML = ''
      const iod = ingredientOfDay()
      const th = themeOfWeek()
      const note = document.createElement('div')
      note.className = 'pnote'
      note.innerHTML = `Ingredient of the Day: <b>${iconOf(iod)} ${iod}</b> - cook with it for a quest bonus!<br>This week in the kitchen: <b>${th.name}</b>`
      body.appendChild(note)
      for (const id of dealIds()) {
        const it = SHOP.find((x) => x.id === id)
        const owned = !!save.owned[id]
        const locked = !owned && it.lv && save.level < it.lv
        const c = document.createElement('div')
        c.className = 'card' + (owned ? ' done' : '') + (locked ? ' locked' : '')
        c.innerHTML = `<div class="ci">${it.icon}</div><div class="cn o">${it.name}</div><div class="tag">TODAY 25% OFF</div><div class="cd">${it.desc}</div>${locked ? `<div class="lvreq">Unlocks at Chef Lv ${it.lv}</div>` : ''}${owned ? '' : `<div class="price o"><i class="coin"></i><b>${marketPrice(it)}</b> <s style="opacity:.6">${it.price}</s></div>`}`
        const b = document.createElement('button')
        b.textContent = owned ? 'Owned' : locked ? `Lv ${it.lv}` : 'Buy'
        b.className = 'alt'
        b.disabled = owned || !!locked
        b.onclick = () => buy(id) && render()
        c.appendChild(b)
        body.appendChild(c)
      }
      // A recipe hint: one undiscovered recipe, two of its ingredients revealed.
      const hidden = RECIPES.filter((x) => !save.recipes[x.id])
      if (hidden.length) {
        const rr = hidden[(new Date().getDate() + save.level) % hidden.length]
        const c = document.createElement('div')
        c.className = 'card'
        c.innerHTML = `<div class="ci">🔮</div><div class="cn o">Recipe Rumour</div><div class="cd">The stall keeper whispers: "Try ${rr.needs.slice(0, 2).map((n) => iconOf(n) + ' ' + n).join(' + ')}... and ${rr.needs.length - 2} more. ${rr.method === 'raw' ? 'Serve it raw.' : rr.method === 'oven' ? 'Bake it.' : 'Pan it.'}"</div>`
        body.appendChild(c)
      }
    }
    render()
    ui.panel('Night Market', body)
  }

  let sessionT = 0
  let adBusy = false
  const AD_REWARD = 150 // Wins for a finished rewarded video (Wins only, never premium currency)
  const playClaimed = {}
  const DAY = 20 * 3600 * 1000
  const loginToday = () => save.login?.last === new Date().toDateString()
  const claimable = () => !loginToday() || PLAYTIME.some((r, i) => sessionT >= r.t && !playClaimed[i])
  void DAY
  function openRewards() {
    const body = document.createElement('div')
    body.style.display = 'contents'
    const render = () => {
      body.innerHTML = ''
      // 7-day login calendar: come back on consecutive days for bigger rewards (a missed day restarts it).
      const today = new Date().toDateString()
      const yday = new Date(Date.now() - 86400000).toDateString()
      const lg = save.login || { last: '', n: 0 }
      const got = lg.last === today
      const streakAlive = lg.last === yday || got
      const dayIdx = got ? (lg.n - 1) % 7 : streakAlive ? lg.n % 7 : 0
      const cal = document.createElement('div')
      cal.className = 'cal'
      cal.innerHTML = LOGIN_DAYS.map((c, i) => `<div class="d ${i < dayIdx || (got && i === dayIdx) ? 'got' : ''} ${i === dayIdx ? 'today' : ''}">Day ${i + 1}<b>${c}</b></div>`).join('')
      body.appendChild(cal)
      const daily = document.createElement('div')
      daily.className = 'card'
      daily.style.gridColumn = '1 / -1'
      daily.innerHTML = `<div class="ci">🎁</div><div class="cn o">Daily Login - Day ${dayIdx + 1}</div><div class="cd">${got ? 'Claimed! Come back tomorrow for Day ' + ((dayIdx + 1) % 7 + 1) + '.' : 'Your reward for today is ready!'}</div><div class="price o"><i class="coin"></i><b>${LOGIN_DAYS[dayIdx]}</b></div>`
      const db = document.createElement('button')
      db.textContent = got ? 'Claimed' : 'Claim'
      db.disabled = got
      db.onclick = () => {
        save.login = { last: today, n: (streakAlive ? lg.n : 0) + 1 }
        save.daily = Date.now()
        const v = addCoins(LOGIN_DAYS[dayIdx])
        sfx.coin()
        sfx.confetti()
        fx.confetti(player.renderPosition.x, 2, player.renderPosition.z, 40 + dayIdx * 10)
        ui.toast(`Day ${dayIdx + 1} login: +${v} Wins!`, 'good')
        if (dayIdx === 6) ui.splash('7-DAY STREAK!', `+${v} Wins - see you tomorrow, chef!`)
        ui.setBang(claimable())
        persist()
        render()
      }
      daily.appendChild(db)
      body.appendChild(daily)
      PLAYTIME.forEach((r, i) => {
        const c = document.createElement('div')
        const got = playClaimed[i]
        const can = sessionT >= r.t && !got
        c.className = 'card' + (got ? ' done' : '')
        const rem = Math.max(0, r.t - sessionT)
        c.innerHTML = `<div class="ci">⏱️</div><div class="cn o">${r.t >= 60 ? r.t / 60 + ' min' : r.t + ' sec'}</div><div class="cd">${got ? 'Claimed!' : can ? 'Ready!' : Math.ceil(rem) + 's left'}</div><div class="price o"><i class="coin"></i><b>${r.c}</b></div>`
        const b = document.createElement('button')
        b.textContent = got ? 'Claimed' : can ? 'Claim' : 'Wait'
        b.disabled = !can
        b.onclick = () => {
          playClaimed[i] = true
          const v = addCoins(r.c)
          sfx.coin()
          ui.toast(`+${v} Wins!`, 'good')
          ui.setBang(claimable())
          render()
        }
        c.appendChild(b)
        body.appendChild(c)
      })
      if (bloxity.rewardedAdsAvailable()) {
        const ad = document.createElement('div')
        ad.className = 'card'
        ad.innerHTML = `<div class="ci">📺</div><div class="cn o">Watch &amp; Win</div><div class="cd">Watch a short video for bonus Wins!</div><div class="price o"><i class="coin"></i><b>${AD_REWARD}</b></div>`
        const ab = document.createElement('button')
        ab.textContent = adBusy ? 'Loading...' : 'Watch'
        ab.className = 'alt'
        ab.disabled = adBusy
        ab.onclick = async () => {
          adBusy = true
          render()
          const res = await bloxity.showRewardedAd('extra-wins')
          adBusy = false
          // Grant only for a token Boxity confirms (valid once, for this game): the game server checks
          // it; if the server is unreachable the browser asks the Bloxity API directly.
          const verified = res.status === 'completed' ? (await verifyRewardOnServer(res.rewardToken)) ?? (await bloxity.verifyAdReward(res.rewardToken)) : false
          if (verified) {
            const v = addCoins(AD_REWARD)
            sfx.coin()
            ui.toast(`Thanks for watching! +${v} Wins`, 'good')
          } else if (res.status === 'denied') ui.toast('Try again in a little while')
          else if (res.status !== 'skipped') ui.toast('No video available right now')
          render()
        }
        ad.appendChild(ab)
        body.appendChild(ad)
      }
    }
    render()
    const iv = setInterval(() => {
      if (!ui.panelOpen()) return clearInterval(iv)
      render()
    }, 1000)
    ui.panel('Rewards', body, { onClose: () => clearInterval(iv) })
  }

  function openAwards() {
    const body = document.createElement('div')
    body.style.display = 'contents'
    for (const a of AWARDS) {
      const have = Math.min(a.goal, save.stats[a.stat] || 0)
      const done = !!save.awards[a.id]
      const c = document.createElement('div')
      c.className = 'card' + (done ? ' done' : '')
      c.innerHTML = `<div class="ci">${a.icon}</div><div class="cn o">${a.name}</div><div class="cd">${a.desc}</div><div class="bar"><i style="width:${(have / a.goal) * 100}%"></i></div><div class="price o">${done ? '✔ Done' : `${have}/${a.goal}`} <i class="coin"></i><b>${a.reward}</b></div>`
      body.appendChild(c)
    }
    ui.panel('Awards', body)
  }

  // --- coins in the plaza ------------------------------------------------------------------------------------------
  const coinGeo = new CylinderGeometry(0.46, 0.46, 0.1, 20)
  const coinMat = new MeshStandardMaterial({ color: '#ffc42b', metalness: 0.9, roughness: 0.25, emissive: '#a86b00', emissiveIntensity: 0.6 })
  const coins = [[-18, -10], [16, -18], [28, 4], [-26, 18], [2, 22], [-36, -2], [36, -14], [12, 30], [-12, 10], [22, 22], [-30, 30], [30, 34]].map(([x, z]) => {
    const g = new Group()
    g.position.set(x, 1.1, z)
    const m = new Mesh(coinGeo, coinMat)
    m.rotation.x = Math.PI / 2
    m.castShadow = true
    g.add(m)
    scene.add(g)
    return { g, m, x, z, t: 0, on: true }
  })

  // --- interaction + buttons ---------------------------------------------------------------------------------------------
  let target = null
  let stallNear = null // 'practice' | 'challenge' | 'hold:<kind>'
  const muted = new Set() // player names whose fun buttons / emojis are ignored (this session)
  function playerCard(n) {
    const body = document.createElement('div')
    body.style.cssText = 'grid-column:1/-1;display:flex;flex-direction:column;gap:calc(var(--u)*1.2);align-items:center'
    const render = () => {
      const isMuted = muted.has(n.name)
      body.innerHTML = `<div class="cd" style="font-size:calc(var(--u)*2.2)">${isMuted ? 'Muted: their emojis and fun buttons are hidden for you.' : 'Fun buttons and emojis from this chef show on your screen.'}</div>`
      const row = document.createElement('div')
      row.style.cssText = 'display:flex;gap:calc(var(--u)*1.2);flex-wrap:wrap;justify-content:center'
      const mk = (txt, fn) => {
        const b = document.createElement('button')
        b.className = 'btn o'
        b.style.cssText = 'min-height:44px;min-width:44px;padding:0 calc(var(--u)*2)'
        b.textContent = txt
        b.onclick = fn
        row.appendChild(b)
      }
      mk(isMuted ? '🔊 Unmute' : '🔇 Mute', () => {
        if (isMuted) muted.delete(n.name)
        else muted.add(n.name)
        sfx.click()
        render()
      })
      for (const reason of ['Spam', 'Rude', 'Cheating']) {
        mk('🚩 Report: ' + reason, () => {
          const id = n.plazaId || lobby.others().find((o) => o.name === n.name)?.id
          lobby.send('report', { id, reason })
          ui.toast(`Reported ${n.name}. Thanks - they are muted for you too.`, 'good')
          muted.add(n.name)
          ui.closePanel()
        })
      }
      body.appendChild(row)
    }
    render()
    ui.panel(n.name, body)
  }
  function interact() {
    if (cooking.active) return cooking.interact()
    if (ui.panelOpen()) return
    if (stallNear === 'practice') return openPractice()
    if (stallNear === 'challenge') return openChallenges()
    if (stallNear === 'market') return openMarket()
    if (stallNear === 'hold:quiz') return startQuiz()
    if (stallNear === 'hold:catch') return startCatch()
    if (stallNear?.startsWith('hold:')) return cooking.practice(stallNear.slice(5))
    if (!target || target.down) return
    playerCard(target)
  }
  onKey('KeyE', interact)
  document.getElementById('prompt').addEventListener('click', interact)
  for (const [code, i] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2], ['Numpad1', 0], ['Numpad2', 1], ['Numpad3', 2]]) {
    onKey(code, () => pendingPick?.(i))
  }

  // --- Chef Academy: three lessons per minigame (faster each level), 1-3 stars, + free practice ----------
  let academyTab = 'lessons'
  const lessonKey = (kind, lv) => kind + lv
  const lessonStars = (kind, lv) => save.lessons?.[lessonKey(kind, lv)] || 0
  const lessonOpen = (kind, lv) => lv === 1 || lessonStars(kind, lv - 1) >= 1
  function startLesson(kind, L) {
    ui.closePanel()
    const ok = cooking.practice(kind, {
      speed: L.speed,
      zone: L.zone,
      onDone: (g) => {
        const stars = starsFor(g)
        const old = lessonStars(kind, L.lv)
        save.lessons ||= {}
        addXp(4 + stars * 2)
        stat('practice')
        recordPb('p_' + kind, g)
        if (stars > old) {
          save.lessons[lessonKey(kind, L.lv)] = stars
          const v = addCoins((stars - old) * STAR_REWARD)
          stat('lessonStars', stars - old)
          sfx.unlock()
          ui.splash('★'.repeat(stars) + '☆'.repeat(3 - stars), `${LESSONS.find((x) => x.kind === kind).name} ${L.lv} - +${v} Wins`)
        } else {
          sfx.ding()
          ui.toast(`${'★'.repeat(stars) || 'No stars'} - your best is ${'★'.repeat(old)}. ${stars < 3 ? 'Try again!' : ''}`, stars ? 'good' : '')
        }
        if (stars < 3) setTimeout(() => ui.caption('Chef Sensei: ' + pick(SENSEI_TIPS), 6000), 900)
        persist()
      },
    })
    if (!ok) ui.toast('Finish what you are doing first!')
  }
  function openPractice(focusKind) {
    if (cooking.active || !['free', 'queue', 'holding'].includes(mode)) return ui.toast('The academy is open in the plaza and the holding room')
    if (ui.panelOpen()) return
    if (focusKind) academyTab = 'lessons'
    const body = document.createElement('div')
    body.style.display = 'contents'
    const render = () => {
      body.innerHTML = ''
      const tabs = document.createElement('div')
      tabs.className = 'ptabs'
      for (const [id, name] of [['lessons', '🎓 Lessons'], ['free', '🍳 Free Practice']]) {
        const b = document.createElement('button')
        b.textContent = name
        b.className = academyTab === id ? 'on' : ''
        b.onclick = () => {
          academyTab = id
          sfx.click()
          render()
        }
        tabs.appendChild(b)
      }
      body.appendChild(tabs)
      const total = LESSONS.reduce((n, l) => n + LESSON_LEVELS.reduce((m, L) => m + lessonStars(l.kind, L.lv), 0), 0)
      const note = document.createElement('div')
      note.className = 'pnote'
      if (academyTab === 'lessons') {
        note.innerHTML = `Chef Sensei: "Each lesson is faster with a smaller green zone. Earn stars for Wins!" <b>${total} / ${LESSONS.length * 9} ★</b>`
        body.appendChild(note)
        for (const l of LESSONS) {
          for (const L of LESSON_LEVELS) {
            const st = lessonStars(l.kind, L.lv)
            const open = lessonOpen(l.kind, L.lv)
            const c = document.createElement('div')
            c.className = 'card' + (open ? '' : ' locked') + (st === 3 ? ' done' : '')
            if (focusKind && l.kind === focusKind && open && st < 3) c.style.boxShadow = '0 0 0 4px #ffd23a'
            c.innerHTML = `<div class="ci">${l.icon}</div><div class="cn o">${l.name} ${L.lv}</div><div class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</div><div class="cd">${open ? `Speed x${L.speed} · up to ${STAR_REWARD * 3} Wins` : `Get 1★ on ${l.name} ${L.lv - 1}`}</div>`
            const b = document.createElement('button')
            b.textContent = open ? (st ? 'Replay' : 'Start') : 'Locked'
            b.disabled = !open
            b.onclick = () => startLesson(l.kind, L)
            c.appendChild(b)
            body.appendChild(c)
          }
        }
      } else {
        const today = new Date().toDateString()
        const earned = save.prac.d === today ? save.prac.earned : 0
        note.textContent = `Practice has no penalties. Perfect grades pay a few Wins (${earned}/${PRACTICE_CAP} today).`
        body.appendChild(note)
        for (const [kind, name, icon] of PRACTICE_LIST) {
          const best = save.pb['p_' + kind]
          const c = document.createElement('div')
          c.className = 'card'
          c.innerHTML = `<div class="ci">${icon}</div><div class="cn o">${name}</div><div class="cd">${best ? 'Best: ' + Math.round(best * 100) + '%' : 'Not tried yet'}</div>`
          const b = document.createElement('button')
          b.textContent = 'Play'
          b.onclick = () => {
            ui.closePanel()
            cooking.practice(kind)
          }
          c.appendChild(b)
          body.appendChild(c)
        }
      }
    }
    render()
    ui.panel('Chef Academy', body)
  }

  // --- daily quests ---------------------------------------------------------------------------------------------
  function openQuests() {
    rollQuests()
    const body = document.createElement('div')
    body.style.display = 'contents'
    const render = () => {
      body.innerHTML = ''
      const list = questsFor()
      const iod = ingredientOfDay()
      const note = document.createElement('div')
      note.className = 'pnote'
      note.innerHTML = `New quests every day. Finish all three for a <b>+${QUEST_ALL_BONUS} Wins</b> bonus. Ingredient of the Day: <b>${iconOf(iod)} ${iod}</b>`
      body.appendChild(note)
      for (const q of list) {
        const have = Math.max(0, questProg(q))
        const done = have >= q.goal
        const claimed = !!save.quests.claimed?.[q.id]
        const c = document.createElement('div')
        c.className = 'card' + (claimed ? ' done' : '')
        c.innerHTML = `<div class="ci">${claimed ? '✅' : done ? '🎉' : '📜'}</div><div class="cn o">${q.desc}</div><div class="bar"><i style="width:${(have / q.goal) * 100}%"></i></div><div class="price o">${have}/${q.goal} <i class="coin"></i><b>${q.reward}</b></div>`
        const b = document.createElement('button')
        b.textContent = claimed ? 'Claimed' : done ? 'Claim' : 'In progress'
        b.disabled = claimed || !done
        b.className = done && !claimed ? 'alt' : ''
        b.onclick = () => {
          save.quests.claimed = { ...(save.quests.claimed || {}), [q.id]: true }
          let v = addCoins(q.reward)
          stat('questsDone')
          sfx.coin()
          if (list.every((x) => save.quests.claimed[x.id])) {
            v += addCoins(QUEST_ALL_BONUS)
            ui.splash('ALL QUESTS DONE!', `+${QUEST_ALL_BONUS} bonus Wins`)
            sfx.levelUp()
            fx.confetti(player.renderPosition.x, 2.5, player.renderPosition.z, 80)
          }
          ui.toast(`Quest complete: +${v} Wins`, 'good')
          refreshQuestBang()
          persist()
          render()
        }
        c.appendChild(b)
        body.appendChild(c)
      }
    }
    render()
    ui.panel('Daily Quests', body)
  }

  // --- recipe book ---------------------------------------------------------------------------------------------------
  function openRecipes() {
    const body = document.createElement('div')
    body.style.display = 'contents'
    const found = RECIPES.filter((r) => save.recipes?.[r.id]).length
    const note = document.createElement('div')
    note.className = 'pnote'
    note.innerHTML = `Put all of a recipe's ingredients in your basket (and cook it the right way) for a big judge bonus. <b>${found} / ${RECIPES.length} discovered</b>`
    body.appendChild(note)
    for (const r of RECIPES) {
      const have = !!save.recipes?.[r.id]
      const c = document.createElement('div')
      c.className = 'card' + (have ? ' done' : ' locked')
      const how = r.method === 'raw' ? '🥗 Raw' : r.method === 'oven' ? '♨️ Bake' : '🍳 Pan'
      c.innerHTML = have
        ? `<div class="ci">${r.icon}</div><div class="cn o">${r.name}</div><div class="cd">${r.needs.map((n) => iconOf(n) + ' ' + n).join(' · ')}</div><div class="tag">${how} · +${Math.round(r.bonus * 100)}%</div>`
        : `<div class="ci">❔</div><div class="cn o">???</div><div class="cd">${r.needs.length} ingredients · starts with ${iconOf(r.needs[0])}</div><div class="tag">${how}</div>`
      body.appendChild(c)
    }
    ui.panel('Recipe Book', body)
  }

  // --- side games: holding-room Taste Test + Veggie Catch (also on the balcony) -------------------------------------
  let sideRaf = 0
  let sideLocked = false
  let quizLeft = 10
  function closeSideGame() {
    cancelAnimationFrame(sideRaf)
    sideRaf = 0
    ui.side(null)
    if (sideLocked) {
      sideLocked = false
      if (['holding', 'cook'].includes(mode) || cooking.phase === 'wait') player.locked = false
    }
  }
  function sideShell(title, inner) {
    const el = ui.side(`<button class="sx" id="sd-x">✕</button><div class="sh o">${title}</div>${inner}`)
    el.querySelector('#sd-x').onclick = () => {
      sfx.close()
      closeSideGame()
    }
    return el
  }
  function startQuiz() {
    if (quizLeft <= 0) return ui.toast('No more taste tests this wait - try Veggie Catch!')
    const [answer, clue] = pick(QUIZ)
    const wrong = QUIZ.map((q) => q[0]).filter((n) => n !== answer).sort(() => Math.random() - 0.5).slice(0, 3)
    const opts = [answer, ...wrong].sort(() => Math.random() - 0.5)
    const el = sideShell(`\u{1F445} TASTE TEST (${quizLeft} left)`, `<div class="clue o">"${clue}"</div><div class="opts">${opts.map((o) => `<button data-n="${o}">${iconOf(o)} ${o}</button>`).join('')}</div>`)
    el.querySelectorAll('.opts button').forEach((b) => {
      b.onclick = () => {
        const ok = b.dataset.n === answer
        el.querySelectorAll('.opts button').forEach((x) => {
          x.disabled = true
          if (x.dataset.n === answer) x.className = 'ok'
        })
        if (!ok) b.className = 'no'
        quizLeft--
        stat('quiz')
        if (ok) {
          const v = addCoins(3)
          sfx.good()
          ui.pop(`+${v}`, 'good')
        } else sfx.miss()
        setTimeout(() => ui.$('side').classList.contains('show') && (quizLeft > 0 ? startQuiz() : closeSideGame()), 900)
      }
    })
  }
  function startCatch() {
    cancelAnimationFrame(sideRaf)
    const el = sideShell('\u{1F955} VEGGIE CATCH', `<div class="catch" id="ct"><div class="bowl" id="bowl"></div></div><div class="srow"><span id="ct-s">Score 0</span><span id="ct-t">30s</span></div><div class="pnote" style="margin-top:4px">Drag (or ←/→) to catch veggies. Avoid the bombs!</div>`)
    if (!player.locked) {
      player.locked = true
      sideLocked = true
    }
    const box = el.querySelector('#ct')
    const bowl = el.querySelector('#bowl')
    let bx = 0.5
    let score = 0
    let t = 30
    let spawn = 0
    const items = []
    const keys = { l: false, r: false }
    const veg = Object.values(CRATES).flat().map((x) => x[1])
    const move = (e) => {
      const r = box.getBoundingClientRect()
      bx = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width))
    }
    box.addEventListener('pointerdown', (e) => {
      move(e)
      try {
        box.setPointerCapture(e.pointerId)
      } catch {}
    })
    box.addEventListener('pointermove', (e) => (e.buttons || e.pointerType !== 'mouse') && move(e))
    box.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && move(e))
    const kd = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = e.type === 'keydown'
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = e.type === 'keydown'
    }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', kd)
    let last = performance.now()
    const step = (now) => {
      if (!document.body.contains(bowl)) {
        window.removeEventListener('keydown', kd)
        window.removeEventListener('keyup', kd)
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      t -= dt
      bx = Math.max(0.08, Math.min(0.92, bx + ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * dt * 1.4))
      bowl.style.left = bx * 100 + '%'
      spawn -= dt
      if (spawn <= 0) {
        spawn = Math.max(0.28, 0.75 - (30 - t) * 0.015)
        const bomb = Math.random() < 0.16
        const d = document.createElement('div')
        d.className = 'f'
        d.textContent = bomb ? '💣' : pick(veg)
        box.appendChild(d)
        items.push({ d, x: 0.08 + Math.random() * 0.84, y: -0.05, v: 0.35 + Math.random() * 0.35 + (30 - t) * 0.01, bomb })
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]
        it.y += it.v * dt
        it.d.style.left = it.x * 100 + '%'
        it.d.style.top = it.y * 100 + '%'
        if (it.y > 0.86 && it.y < 0.98 && Math.abs(it.x - bx) < 0.12) {
          if (it.bomb) {
            score = Math.max(0, score - 3)
            sfx.splat()
          } else {
            score++
            sfx.pop()
          }
          it.d.remove()
          items.splice(i, 1)
        } else if (it.y > 1.05) {
          it.d.remove()
          items.splice(i, 1)
        }
      }
      el.querySelector('#ct-s').textContent = 'Score ' + score
      el.querySelector('#ct-t').textContent = Math.max(0, Math.ceil(t)) + 's'
      if (t <= 0) {
        window.removeEventListener('keydown', kd)
        window.removeEventListener('keyup', kd)
        stat('caught', score)
        const v = score ? addCoins(Math.min(10, Math.floor(score / 3))) : 0
        save.chal = { ...(save.chal || {}), catch: Math.max(save.chal?.catch || 0, score) }
        persist()
        sfx.fanfare()
        sideShell('\u{1F955} VEGGIE CATCH', `<div class="clue o">You caught ${score}!</div><div class="pnote">Best: ${save.chal.catch}${v ? ` · +${v} Wins` : ''}</div><div class="opts" style="grid-template-columns:1fr"><button id="ct-again" class="ok">Play again</button></div>`)
        ui.$('side').querySelector('#ct-again').onclick = startCatch
        return
      }
      sideRaf = requestAnimationFrame(step)
    }
    sideRaf = requestAnimationFrame(step)
  }

  // --- chef actions on the avatar while a minigame is open (chop / stir / shake) ----------------------------------------
  const ACTS = {
    chop: { len: 0.42, loop: true, tracks: { ArmR1: [[0, -75, 0, 10], [0.21, -15, 0, 10], [0.42, -75, 0, 10]], Spine2: [[0, 8, 0, 0], [0.42, 8, 0, 0]], Neck1: [[0, 18, 0, 0], [0.42, 18, 0, 0]] } },
    stir: { len: 0.8, loop: true, tracks: { ArmR1: [[0, -55, 20, -15], [0.2, -55, -10, 0], [0.4, -55, 20, 15], [0.6, -55, 40, 0], [0.8, -55, 20, -15]], Neck1: [[0, 15, 0, 0], [0.8, 15, 0, 0]] } },
    shake: { len: 0.3, loop: true, tracks: { ArmR1: [[0, -95, 0, 0], [0.15, -70, 0, 0], [0.3, -95, 0, 0]], ArmR2: [[0, -20, 0, 0], [0.15, 10, 0, 0], [0.3, -20, 0, 0]] } },
  }
  function playAct(kind) {
    if (kind && ACTS[kind]) playEmote?.(ACTS[kind])
    else stopEmote?.()
  }

  // --- Chef Sensei at the academy stall --------------------------------------------------------------------------------
  const sensei = crowd.spawn({ name: 'Chef Sensei', x: PRACTICE_SPOT.x - 1.3, z: PRACTICE_SPOT.z, yaw: Math.PI / 2, look: { top: '#ffffff', pants: '#222', hair: '#dcdcdc', skin: '#e0b48c', coat: true, beard: true, style: 'fringe', apron: false, mouth: 'smile', noAcc: true } })
  addHat(sensei.avatar, 'chef', '#ffffff')
  let senseiCd = 0
  const marketKeeper = crowd.spawn({ name: 'Market Mo', x: MARKET_SPOT.x - 1.3, z: MARKET_SPOT.z, yaw: Math.PI / 2, look: { top: '#6a2bd6', pants: '#222', hair: '#3a2010', skin: '#a8714a', coat: false, style: 'spiky', apron: false, mouth: 'smile', noAcc: true } })
  void marketKeeper

  const $ = ui.$
  $('b-practice').onclick = () => openPractice()
  $('t-shop').onclick = openShop

  // --- Bloxity platform hub (only when this game is a platform's hub; null for a normal game) ---------
  // "More Games" lists the platform's games; "Skins" is the hub skins screen (wear what you own).
  // Buying skins uses Boxity's own Gems flow, so this game never offers it.
  bloxity.getPlatformInfo().then((info) => {
    if (!info) return
    const mk = (id, icon, text, fn) => {
      const b = document.createElement('button')
      b.className = 'btn o'
      b.id = id
      b.innerHTML = `<span class="bi">${icon}</span>${text}`
      b.onclick = fn
      $('top').appendChild(b)
    }
    mk('b-moregames', '🎮', 'More Games', () => {
      const body = document.createElement('div')
      body.style.display = 'contents'
      for (const g of info.games || []) {
        const c = document.createElement('div')
        c.className = 'card'
        const name = document.createElement('div')
        name.className = 'cn o'
        name.textContent = g.name
        const live = document.createElement('div')
        live.className = 'cd'
        live.textContent = `${g.livePlayers || 0} playing${g.isTop ? ' · Top game' : ''}`
        const b = document.createElement('button')
        b.className = 'alt'
        b.textContent = 'Play'
        b.onclick = () => bloxity.playPlatformGame(g.slug) // Boxity asks the player to confirm
        c.append(name, live, b)
        body.appendChild(c)
      }
      if (!body.children.length) body.textContent = 'No games yet.'
      ui.panel(info.name || 'More Games', body)
    })
    mk('b-skins', '🧥', 'Skins', async () => {
      const body = document.createElement('div')
      body.style.display = 'contents'
      body.textContent = 'Loading...'
      ui.panel('Skins', body)
      const w = await bloxity.getWardrobe()
      body.textContent = ''
      if (!w.signedIn) body.textContent = 'Sign in to wear your skins.'
      else if (!w.items.length) body.textContent = 'You do not own any skins yet.'
      for (const it of w.items) {
        const c = document.createElement('div')
        c.className = 'card'
        const name = document.createElement('div')
        name.className = 'cn o'
        name.textContent = it.name
        const b = document.createElement('button')
        const setLabel = () => (b.textContent = it.equipped ? 'Take off' : 'Wear')
        setLabel()
        b.onclick = async () => {
          b.disabled = true
          if (await bloxity.toggleWardrobeItem(it.id)) it.equipped = !it.equipped
          b.disabled = false
          setLabel()
        }
        c.append(name, b)
        body.appendChild(c)
      }
    })
  })
  $('t-rewards').onclick = openRewards
  $('t-awards').onclick = openAwards
  $('t-quests').onclick = openQuests
  $('t-recipes').onclick = openRecipes
  {
    // Balcony: Veggie Catch next to THROW / CHEER.
    const b = document.createElement('button')
    b.className = 'btn o'
    b.id = 'b-catch'
    b.style.background = 'linear-gradient(#7be25f,#2f9a3b)'
    b.textContent = '🥕 CATCH (C)'
    b.onclick = () => cooking.phase === 'wait' && startCatch()
    $('actbtns').appendChild(b)
    onKey('KeyC', () => cooking.phase === 'wait' && !ui.$('side').classList.contains('show') && startCatch())
  }
  $('t-scare').onclick = () => scareAll()
  $('t-shuffle').onclick = () => shuffle()
  $('t-emoji').onclick = emoji
  $('t-tomato').onclick = () => {
    startRain(5, 38)
    relay('tomato')
  }
  for (const id of ['t-judge', 't-chaos']) $(id).style.display = 'none' // Be a Judge / Start Chaos are disabled
  $('b-reset').onclick = () => {
    toPlaza()
    fx.poof(player.position.x, 1, player.position.z, { count: 14 })
    sfx.pop()
  }
  // Skip To End: the paid skip for where you are (Skip Line in the plaza, Skip Time in the holding
  // room). Never a free skip, and it never shortens anyone else's wait.
  $('b-skipend').onclick = () => {
    if (mode === 'holding') return $('b-skiptime').click()
    if (mode === 'free') {
      tele(QUEUE.entrance.x, SPAWN.y, QUEUE.entrance.z, Math.PI)
      joinLine()
    }
    if (mode === 'queue') $('b-skipline').click()
  }
  $('b-skipline').onclick = () => {
    const i = playerIdx()
    if (mode !== 'queue' || i < 0) return
    if (i === 0) return ui.toast("You're already first!")
    // Online the contestant registering at the desk keeps their turn: #2 is already next.
    if (lobby.online && i === 1) return ui.toast("You're up next!")
    if (!save.owned.skip && !spend(SKIP_PRICE)) return
    if (lobby.online) lobby.send('skipLine')
    else line.unshift(...line.splice(i, 1))
    sfx.whoosh()
    sfx.coin()
    fx.sparkle(player.position.x, 1.4, player.position.z, { count: 16, color: '#7dff6a' })
    ui.toast('Skipped ahead!', 'good')
    refreshLineUI()
  }
  $('b-leave').onclick = () => {
    if (mode === 'queue') {
      leaveLine()
      ui.toast('You left the line')
    }
  }
  $('b-skiptime').onclick = () => {
    if (cooking.skipWait()) return
    if (mode === 'holding' && !called) {
      if (ready) return ui.toast("You're already READY - first through the door at 0:00!")
      if (!spend(SKIPTIME_PRICE)) return
      // Buyer only: the buyer is marked Ready, their own timer reads 0:00 and they get the VIP perk
      // (a seat at the bar by the doors, a snack, a few Wins). The group still waits the full shared
      // 5:00; the buyer is simply first through the door when it opens.
      ready = true
      const v = addCoins(10)
      if (net.online) net.send('ready')
      tele(VIP_SEAT.x, SPAWN.y, VIP_SEAT.z, Math.PI)
      snackT = 0
      fx.sparkle(VIP_SEAT.x, 1.4, VIP_SEAT.z, { count: 18, color: '#ffd23a' })
      ui.toast(`You're READY! VIP bar seat + snack, +${v} Wins. You'll be first through the door at 0:00`, 'good')
    }
  }
  $('b-throw').onclick = throwT
  $('b-cheer').onclick = cheer
  const muteBtn = $('mute')
  muteBtn.textContent = isMuted() ? '🔇' : '🔊'
  muteBtn.onclick = () => {
    initAudio()
    setMuted(!isMuted())
    muteBtn.textContent = isMuted() ? '🔇' : '🔊'
  }
  updatePrices()
  ui.setXp(save.level, save.xp / xpNeed(save.level))
  ui.setBang(claimable())
  setTimeout(() => ui.toast('Walk onto the glowing ring to JOIN THE LINE!'), 1200)
  setTimeout(() => mode === 'free' && ui.rate(true), 30000)

  // --- per-frame ---------------------------------------------------------------------------------------------------------------
  let stepAcc = 0
  let wasGrounded = true
  let lastVy = 0
  let clock = 0
  let lastLineLen = -1
  const focus = new Vector3()
  const shake = { x: 0, y: 0 }
  let shakeAmt = 0
  let trailAcc = 0
  let themeLight = null
  let themeFxAcc = 0
  const judgeCam = new Vector3()

  function update(dt, t) {
    clock = t
    sessionT += dt
    emojiCd -= dt
    joinCooldown -= dt
    const p = player.renderPosition
    focus.set(p.x, p.y, p.z)

    plaza.setJoinVisible(mode === 'free')

    // join trigger
    if (mode === 'free' && joinCooldown <= 0 && !ui.panelOpen()) {
      if (Math.hypot(p.x - QUEUE.entrance.x, p.z - QUEUE.entrance.z) < 2.3 && lineLen() < QUEUE.max) joinLine()
    }

    // line logic
    if (mode === 'queue' && lobby.online && playerIdx() < 0) {
      // Joined but not (or no longer) in the server's line: give it a moment, then step out.
      if ((qLostT += dt) > 4) {
        leaveLine(false)
        ui.toast('You lost your place in the line', 'bad')
      }
    } else qLostT = 0
    if (mode === 'queue') {
      const idx = playerIdx()
      const needBack = idx >= 0 && idx <= 2
      if (needBack && !qForced) {
        qForced = true
        qFree = false
        player.locked = true
        drive.idx = -1
        ui.caption("You're almost up! Head to the carpet...", 3500)
        sfx.ding()
      }
      if (!qFree) {
        const atSlot = drivePlayer(dt)
        if (atSlot && !needBack) {
          qFree = true
          player.locked = false
          ui.toast("Your place is held - go explore! You'll be called back at #3", 'good')
        }
        if (idx === 0 && atSlot) registration()
      }
    }
    if (mode === 'enter' && drive.walk?.length) {
      const tg = drive.walk[0]
      const dx = tg.x - player.position.x
      const dz = tg.z - player.position.z
      const d = Math.hypot(dx, dz)
      const step = 5 * dt
      if (d <= step) drive.walk.shift()
      else {
        resetPlayer({ x: player.position.x + (dx / d) * step, y: SPAWN.y, z: player.position.z + (dz / d) * step }, Math.atan2(dx, dz))
        player.velocity.x = (dx / d) * 5
        player.velocity.z = (dz / d) * 5
      }
    }
    line.forEach((e, i) => e.npc && routeNpc(e.npc, i))
    const front = line[0]
    if (front?.npc && mode !== 'register' && mode !== 'enter') {
      const s = slotPos(0)
      if (Math.hypot(front.npc.x - s.x, front.npc.z - s.z) < 0.4) {
        serveT += dt
        if (serveT > SERVE_EVERY) {
          serveT = 0
          serveFront()
          refreshLineUI()
        }
      } else serveT = 0
    }
    if (line.length !== lastLineLen) {
      lastLineLen = line.length
      refreshLineUI()
    }
    if (mode === 'queue') {
      const i = playerIdx()
      if (i >= 0) $('line-pos').textContent = 'Position In Line: #' + (i + 1)
    }

    lastDt = dt
    if (walker) {
      const tg = walker.path[0]
      const dx = tg.x - player.position.x
      const dz = tg.z - player.position.z
      const d = Math.hypot(dx, dz)
      const step = walker.speed * dt
      if (d <= step) {
        walker.path.shift()
        if (!walker.path.length) {
          player.velocity.x = player.velocity.z = 0
          walker.res()
          walker = null
        }
      } else {
        resetPlayer({ x: player.position.x + (dx / d) * step, y: SPAWN.y, z: player.position.z + (dz / d) * step }, Math.atan2(dx, dz))
        player.velocity.x = (dx / d) * walker.speed
        player.velocity.z = (dz / d) * walker.speed
      }
    }
    if (mode === 'holding') holdUpdate(dt, t)
    syncRemotes(dt)
    syncPlaza(dt)
    if (cooking.active) {
      cooking.update(dt, t)
      const K = stages.kitchen
      const cook = cooking.phase === 'cook'
      K.setCooking(cook)
      K.update(t)
      if (cook || cooking.phase === 'pantry') {
        const st = K.stations[Math.random() < 0.55 ? 1 : Math.floor(Math.random() * K.stations.length)]
        if (Math.random() < dt * 14) fx.spawn({ x: st.x - 1.2 + rnd(-0.2, 0.2), y: 2.5, z: st.z + 0.3 + rnd(-0.2, 0.2), vx: rnd(-0.1, 0.1), vy: rnd(0.8, 1.5), vz: rnd(-0.1, 0.1), life: rnd(1.1, 1.8), size: 0.4, size2: 1.4, color: '#ffffff', alpha: 0.32 })
      }
    }
    // this week's kitchen theme: a tinted light + falling snow / rising bubbles / twinkling stars
    if (cooking.active) {
      const th = themeOfWeek()
      if (th.tint && !themeLight) {
        themeLight = new PointLight(th.tint, 14, 45, 1.2)
        themeLight.position.set(KITCHEN.ox, 9, 0)
        scene.add(themeLight)
      }
      if (th.fx && (themeFxAcc += dt * 10) > 1) {
        themeFxAcc = 0
        const k = th.fx.kind
        fx.spawn({ x: p.x + rnd(-14, 14), y: k === 'snow' ? 9 : k === 'bubbles' ? 0.5 : rnd(4, 9), z: p.z + rnd(-12, 8), vx: rnd(-0.2, 0.2), vy: k === 'snow' ? -1.2 : k === 'bubbles' ? 1 : 0, vz: rnd(-0.2, 0.2), life: k === 'stars' ? 1.2 : 6, size: k === 'stars' ? 0.25 : 0.22, size2: k === 'bubbles' ? 0.35 : 0.1, color: th.fx.color, alpha: 0.75, additive: k === 'stars', shape: 2 })
      }
    } else if (themeLight) {
      scene.remove(themeLight)
      themeLight = null
    }
    // cosmetic trail behind the player while moving
    const trail = equipped('trail')
    if (trail && Math.hypot(player.velocity.x, player.velocity.z) > 1 && (trailAcc += dt * 22) > 1) {
      trailAcc = 0
      fx.spawn({ x: p.x + rnd(-0.25, 0.25), y: p.y + 0.3, z: p.z + rnd(-0.25, 0.25), vx: rnd(-0.2, 0.2), vy: rnd(0.3, 0.8), vz: rnd(-0.2, 0.2), life: rnd(0.6, 1), size: 0.35, size2: 0.05, color: trail.id === 'trail_fire' ? pick(['#ff6a00', '#ffb02e', '#ff3d00']) : trail.color, additive: true, alpha: 0.9, shape: 2 })
    }
    // the Sensei greets you with a tip now and then
    senseiCd -= dt
    if (inPlaza() && senseiCd <= 0 && Math.hypot(p.x - PRACTICE_SPOT.x, p.z - PRACTICE_SPOT.z) < 7) {
      senseiCd = 25
      ui.caption('Chef Sensei: ' + pick(SENSEI_TIPS), 6000)
    }
    crowd.update(dt, t)
    plaza.update(dt, t, focus)
    updateTomatoes(dt)
    fx.update(dt, camera)
    ui.tick(dt)

    // grade / event shake (decays fast); chaos below drives its own
    if (chaosT <= 0) {
      shake.x = shakeAmt ? rnd(-1, 1) * shakeAmt : 0
      shake.y = shakeAmt ? rnd(-1, 1) * shakeAmt : 0
      shakeAmt = shakeAmt > 0.002 ? shakeAmt * Math.exp(-dt * 9) : 0
    }
    // chaos
    if (chaosT > 0) {
      chaosT -= dt
      shake.x = rnd(-0.12, 0.12)
      shake.y = rnd(-0.12, 0.12)
      for (let i = 0; i < 3; i++) fx.spawn({ x: p.x + rnd(-18, 18), y: 0.2, z: p.z + rnd(-18, 18), vx: rnd(-0.5, 0.5), vy: rnd(2, 4), vz: rnd(-0.5, 0.5), life: rnd(1, 2), size: rnd(0.2, 0.5), size2: 0.05, color: pick(['#ff7a1a', '#ffb02e', '#ff3d00']), additive: true, shape: 2, alpha: 0.9 })
      if (Math.random() < dt * 1.2) for (const n of named()) if (n.wander && !n.down) n.walkTo(Math.max(PLAZA.minX + 3, Math.min(PLAZA.maxX - 3, n.x + rnd(-10, 10))), Math.max(-2, Math.min(PLAZA.maxZ - 3, n.z + rnd(-10, 10))), { speed: 6 })
      if (chaosT <= 0) {
        ui.chaos(false)
        setMood(moodBeforeChaos || 'chill')
        shake.x = shake.y = 0
        ui.toast('Chaos is over... for now.')
      }
    }

    // floaters
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]
      f.t += dt
      f.s.position.y += f.vy * dt
      f.vy *= 0.985
      const k = f.t / f.life
      const pop = Math.min(1, f.t / 0.18)
      f.s.scale.setScalar(f.size * (0.4 + 0.6 * (1 - Math.pow(1 - pop, 3))) * (1 + Math.sin(f.t * 8) * 0.04))
      f.s.material.opacity = Math.min(1, (1 - k) * 3)
      if (k >= 1) {
        scene.remove(f.s)
        f.s.material.dispose()
        floaters.splice(i, 1)
      }
    }

    // judge tag follows
    if (judge && judgeTag) judgeTag.position.set(p.x, p.y + 2.7, p.z)

    // coins
    for (const c of coins) {
      if (!c.on) {
        c.t -= dt
        if (c.t <= 0) {
          c.on = true
          c.g.visible = true
          fx.sparkle(c.x, 1.1, c.z, { count: 5, size: 0.4 })
        }
        continue
      }
      c.m.rotation.z += dt * 3
      c.g.position.y = 1.1 + Math.sin(t * 2.4 + c.x) * 0.15
      if (Math.hypot(p.x - c.x, p.z - c.z) < 1.7 && p.y < 2.6) {
        c.on = false
        c.t = 25
        c.g.visible = false
        const v = addCoins(5)
        stat('coins')
        sfx.coin()
        fx.sparkle(c.x, 1.2, c.z, { count: 12 })
        void v
      }
    }

    // interact prompt
    target = ['free', 'queue', 'holding'].includes(mode) ? crowd.nearest(p.x, p.z, 3.6, (n) => n !== receptionist && !!n.remote) : null
    stallNear = null
    if (mode === 'free' || (mode === 'queue' && qFree)) {
      if (Math.hypot(p.x - PRACTICE_SPOT.x, p.z - PRACTICE_SPOT.z) < 4.2) stallNear = 'practice'
      else if (Math.hypot(p.x - CHALLENGE_SPOT.x, p.z - CHALLENGE_SPOT.z) < 4.2) stallNear = 'challenge'
      else if (Math.hypot(p.x - MARKET_SPOT.x, p.z - MARKET_SPOT.z) < 4.2) stallNear = 'market'
    } else if (mode === 'holding') {
      const st = !ui.$('side').classList.contains('show') && holdStations.find((h) => Math.hypot(p.x - h.x, p.z - h.z) < 2.6)
      if (st) stallNear = 'hold:' + st.kind
    }
    if (cooking.active) {
      const pr = cooking.prompt()
      ui.setPrompt(!!pr, '', pr?.action, pr?.name)
    } else if (stallNear && !ui.panelOpen()) {
      const h = stallNear.startsWith('hold:') && holdStations.find((x) => 'hold:' + x.kind === stallNear)
      ui.setPrompt(true, '', h ? (h.game ? 'Play ' + h.name : 'Practise ' + h.name) : stallNear === 'practice' ? 'Chef Academy' : stallNear === 'market' ? 'Night Market' : 'Mini Challenges', 'Press E / tap')
    } else ui.setPrompt(!!target && !ui.panelOpen(), target?.name, 'Player ⚙', 'Press E / tap')

    // audio feedback for movement
    const speed = Math.hypot(player.velocity.x, player.velocity.z)
    if (player.grounded && speed > 1) {
      stepAcc += speed * dt
      const stride = speed > 10 ? 1.9 : 1.3
      if (stepAcc > stride) {
        stepAcc = 0
        sfx.step()
      }
    }
    if (wasGrounded && !player.grounded && player.velocity.y > 3) sfx.jump()
    if (!wasGrounded && player.grounded && lastVy < -7) sfx.land()
    wasGrounded = player.grounded
    lastVy = player.velocity.y
    setFountainDistance(Math.hypot(p.x - FOUNTAIN.x, p.z - FOUNTAIN.z))
    if (Math.floor(sessionT) % 2 === 0) {
      ui.setBang(claimable())
      refreshQuestBang()
    }
  }

  function postCamera() {
    if (cam.mode === 'follow') {
      const p = player.renderPosition
      camera.position.set(p.x + Math.sin(clock * 0.5) * 0.5, p.y + 2.3, p.z + 6.6)
      camera.lookAt(p.x, p.y + 1.5, p.z - 5)
    } else if (cam.mode === 'sweep') {
      cam.t += lastDt
      const k = Math.min(1, cam.t / Math.max(0.1, cam.sweepDur ?? 6.5))
      const e = k * k * (3 - 2 * k)
      camera.position.set(KITCHEN.ox - 6 + 24 * e, 2.4 + 7 * e, KITCHEN.start.z + 3 - 5 * e)
      camera.lookAt(KITCHEN.ox, 2.5, -2)
    }
    if (cam.mode === 'judge' && cam.judge) {
      const j = cam.judge
      if (!cam.jInit) {
        judgeCam.copy(camera.position)
        cam.jInit = true
      }
      const k = 1 - Math.exp(-lastDt * 3.5)
      judgeCam.x += (j.x - judgeCam.x) * k
      judgeCam.y += (3.1 - judgeCam.y) * k
      judgeCam.z += (j.z + 3.4 - judgeCam.z) * k
      camera.position.copy(judgeCam)
      camera.lookAt(j.x, 2.5, j.z)
    } else cam.jInit = false
    if (shake.x || shake.y) {
      camera.position.x += shake.x
      camera.position.y += shake.y
    }
  }

  return { update, postCamera, applyCosmetics, ui, save: () => save, get mode() { return mode }, debug: { net, lobby, plazaRemotes, muted, holdStations, remotes, cooking, endCooking, auditionBonus, stages, joinLine, skipToFront: () => $('b-skipend').click(), serve: serveFront, startRain, scareAll, line, crowd } }
}
