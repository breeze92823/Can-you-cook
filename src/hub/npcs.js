import { Color, Group, MeshStandardMaterial, Vector3 } from 'three'
import { CHARACTER_COLORS } from '../config.js'
import { buildDefaultCharacter } from '../avatar/character.js'
import { disposeAnimator, makeAnimator } from '../avatar/animator.js'
import { label } from '../propkit.js'
import { addBackpack, addHat } from './accessories.js'
import { buildChef } from './chef.js'
import { OBSTACLES, PLAZA } from './plaza.js'

// Crowd of blocky chefs: same procedural rig + animator as the player, re-coloured,
// with hats/backpacks, floating name tags and a tiny steering layer (waypoints).
const SKINS = ['#f2c79a', '#e0a77a', '#c58c5f', '#8d5a3a', '#ffe0c2', '#f6d5b8', '#6b4429']
const HAIRS = ['#2a1a10', '#4a2f1c', '#c9a15a', '#e8d9a0', '#f1f1f1', '#b3232e', '#7b3fb6', '#20243a', '#2a9d8f', '#ff7fb0']
const TOPS = ['#e24a4a', '#2f6fd0', '#f0f0f0', '#2a2a30', '#39a85a', '#f2b632', '#8e4ad8', '#ff7fb0', '#35c5c9', '#d96b1a', '#1a1a1a']
const PANTS = ['#222630', '#2b3a67', '#5a4636', '#e9e9e9', '#8a2a35', '#3b5d3a']
export const NAMES = ['Yuyuk_379', 'dddaaappp', 'Account Deleted', 'its_aarshiya', 'eccie', 'riczzzzz', 'fell', 'Shinwaa', 'Rafwww', 'qRaphvv', 'Chris', 'Excol', 'ENZ_Teruhiko', 'Kangker', 'invFlyz', 'ilovethaitea', 'raindeer842', 'frost_sammyyy', 'PenguinSatt', 'sfymrgx_02', 'Drey', 'itzme_sayti', 'Nasumimain', 'kucing_7450', 'pohsk668', 'RUOKutvth', 'Benzbot11', 'mommylonglegs', 'Zehalsking', 'krom', 'princesales48', 'Sigmaloseph']

const pick = (a) => a[Math.floor(Math.random() * a.length)]
const hex = (c) => new Color(c).getHex()
const SKIN_H = hex(CHARACTER_COLORS.skin)
const HAIR_H = hex(CHARACTER_COLORS.hair)
const SUIT_H = hex(CHARACTER_COLORS.suit)

function dress(avatar, c) {
  const cache = new Map()
  avatar.traverse((o) => {
    if (!o.isMesh) return
    const h = o.material.color.getHex()
    let col
    if (h === SKIN_H) col = c.skin
    else if (h === HAIR_H) col = c.hair
    else if (h === SUIT_H) col = o.parent?.name?.startsWith('Leg') ? c.pants : c.top
    else return
    if (!cache.has(col)) cache.set(col, new MeshStandardMaterial({ color: col, roughness: 0.7 }))
    o.material = cache.get(col)
  })
}

const ease = (t) => t * t * (3 - 2 * t)
const TAU = Math.PI * 2
const turn = (from, to, max) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return Math.abs(d) <= max ? to : from + Math.sign(d) * max
}

export class Npc {
  constructor(sys, { name = null, x = 0, z = 0, yaw = 0, look = {} }) {
    this.sys = sys
    this.name = name
    this.group = new Group()
    this.tilt = new Group()
    this.group.add(this.tilt)
    const coat = look.coat ?? Math.random() < 0.18
    const c = { skin: pick(SKINS), hair: pick(HAIRS), top: coat ? '#f6f6f6' : pick(TOPS), pants: pick(PANTS), coat, ...look }
    this.avatar = buildChef(c)
    this.tilt.add(this.avatar)
    const r = Math.random()
    if (!look.noAcc) {
      if (r < 0.14) addHat(this.avatar, 'chef')
      else if (r < 0.24) addHat(this.avatar, 'beanie', pick(TOPS))
      else if (r < 0.32) addHat(this.avatar, 'cap', pick(TOPS))
      else if (r < 0.36) addHat(this.avatar, 'tophat')
      if (Math.random() < 0.2) addBackpack(this.avatar, pick(TOPS))
    }
    this.animator = makeAnimator(this.avatar)
    this.group.position.set(x, 0, z)
    this.yaw = yaw
    this.group.rotation.y = yaw
    this.path = []
    this.speed = 3.2
    this.faceYaw = null
    this.curSpeed = 0
    this.downT = 0 // seconds since toppled (0 = standing)
    this.down = false
    this.scaredT = 0
    this.hop = 0
    this.onArrive = null
    this.tag = null
    if (name) {
      this.tag = label(name, 0.46, { color: '#ffffff', outline: '#10101a', font: '600 56px Fredoka, "Arial Black", sans-serif', outlineWidth: 12, pad: 14 })
      this.tag.position.y = 2.45
      this.group.add(this.tag)
    }
    sys.scene.add(this.group)
  }

  // Swaps the procedural chef for another rig (a remote player's Bloxity skin + accessories). `kit` is
  // the Bloxity character-kit handle for that rig (disposed with the NPC).
  setBody(avatar, kit = null) {
    if (this.dead) {
      kit?.dispose()
      return
    }
    this.tilt.remove(this.avatar)
    disposeAnimator(this.animator)
    this.kit?.dispose()
    this.avatar = avatar
    this.kit = kit
    this.tilt.add(avatar)
    this.animator = makeAnimator(avatar)
  }

  get x() {
    return this.group.position.x
  }
  get z() {
    return this.group.position.z
  }

  walkTo(x, z, { speed = 3.2, face = null, then = null, append = false } = {}) {
    if (!append) this.path.length = 0
    this.path.push({ x, z })
    this.speed = speed
    this.faceYaw = face
    this.onArrive = then
  }

  stop() {
    this.path.length = 0
  }

  topple() {
    if (this.down) return false
    this.down = true
    this.downT = 0.0001
    return true
  }

  scare(sec = 2.5) {
    this.scaredT = sec
  }

  update(dt, t) {
    const p = this.group.position
    let moving = 0
    if (this.remote) {
      // A real player in the same lobby: follow the pose the server relays (smoothed).
      const r = this.remote
      const d = Math.hypot(r.x - p.x, r.z - p.z)
      if (d > 8) {
        p.x = r.x
        p.z = r.z
      } else {
        const k = 1 - Math.exp(-10 * dt)
        p.x += (r.x - p.x) * k
        p.z += (r.z - p.z) * k
      }
      p.y = r.y
      this.yaw = turn(this.yaw, r.yaw, 12 * dt)
      this.group.rotation.y = this.yaw
      // Fun buttons are cosmetic on real players too: a toppled / scared remote falls over or hops
      // on this screen only (their real position keeps following the relayed pose).
      if (!this.down && this.scaredT <= 0) {
        this.animator?.update(dt, { grounded: true, speed: r.speed, verticalVelocity: 0, turn: 0 })
        return
      }
    }
    if (this.down) {
      this.downT += dt
      const fall = Math.min(1, this.downT / 0.28)
      const rise = this.downT > 2.6 ? Math.min(1, (this.downT - 2.6) / 0.5) : 0
      const a = ease(fall) * (1 - ease(rise))
      this.tilt.rotation.x = -a * (Math.PI / 2 - 0.05)
      this.tilt.position.y = a * 0.28
      if (this.downT > 3.1) {
        this.down = false
        this.downT = 0
        this.tilt.rotation.x = 0
        this.tilt.position.y = 0
      }
      this.animator?.update(dt, { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 })
      return
    }
    if (this.remote) {
      // (scared remote) hop in place below
    } else if (this.path.length) {
      const tg = this.path[0]
      const dx = tg.x - p.x
      const dz = tg.z - p.z
      const d = Math.hypot(dx, dz)
      const step = this.speed * dt
      if (d <= step) {
        p.x = tg.x
        p.z = tg.z
        this.path.shift()
        if (!this.path.length && this.onArrive) {
          const cb = this.onArrive
          this.onArrive = null
          cb(this)
        }
      } else {
        p.x += (dx / d) * step
        p.z += (dz / d) * step
        this.yaw = turn(this.yaw, Math.atan2(dx, dz), 10 * dt)
        moving = this.speed
      }
    } else if (this.faceYaw != null) {
      this.yaw = turn(this.yaw, this.faceYaw, 6 * dt)
    }
    this.group.rotation.y = this.yaw
    this.curSpeed = moving
    let airborne = false
    let vv = 0
    if (this.scaredT > 0) {
      this.scaredT -= dt
      airborne = true
      vv = 7
      this.hop += dt * 16
      this.tilt.position.y = Math.abs(Math.sin(this.hop)) * 0.35
    } else if (this.tilt.position.y !== 0) {
      this.tilt.position.y = 0
    }
    this.animator?.update(dt, { grounded: !airborne, speed: moving, verticalVelocity: vv, turn: 0 })
  }

  dispose() {
    this.dead = true
    this.kit?.dispose()
    this.sys.scene.remove(this.group)
    disposeAnimator(this.animator)
  }
}

function blocked(ax, az, bx, bz) {
  for (const o of OBSTACLES) {
    const dx = bx - ax
    const dz = bz - az
    const l2 = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / l2))
    if (Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r + 0.6) return true
  }
  return false
}

export function createCrowd(scene) {
  const sys = { scene, all: [], wanderers: [] }
  const used = new Set()
  const nameBag = [...NAMES].sort(() => Math.random() - 0.5)
  sys.nextName = () => {
    const n = nameBag.length ? nameBag.pop() : 'Chef_' + Math.floor(Math.random() * 9000 + 1000)
    used.add(n)
    return n
  }
  sys.spawn = (o) => {
    const n = new Npc(sys, o)
    sys.all.push(n)
    return n
  }
  sys.remove = (n) => {
    n.dispose()
    sys.all.splice(sys.all.indexOf(n), 1)
    const i = sys.wanderers.indexOf(n)
    if (i >= 0) sys.wanderers.splice(i, 1)
  }
  sys.nearest = (x, z, maxD, filter) => {
    let best = null
    let bd = maxD
    for (const n of sys.all) {
      if (!n.name || n.down || (filter && !filter(n))) continue
      const d = Math.hypot(n.x - x, n.z - z)
      if (d < bd) {
        bd = d
        best = n
      }
    }
    return best
  }
  // Plaza wanderers: short hops between clear spots, idling in between.
  sys.addWanderer = (n) => {
    n.wait = Math.random() * 3
    n.wander = true
    sys.wanderers.push(n)
  }
  sys.update = (dt, t) => {
    for (const w of sys.wanderers) {
      if (w.down || w.scaredT > 0 || w.path.length) continue
      w.wait -= dt
      if (w.wait > 0) continue
      w.wait = 1.5 + Math.random() * 4
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * TAU
        const d = 4 + Math.random() * 9
        const nx = Math.max(PLAZA.minX + 3, Math.min(PLAZA.maxX - 3, w.x + Math.cos(a) * d))
        const nz = Math.max(PLAZA.minZ + 14, Math.min(PLAZA.maxZ - 3, w.z + Math.sin(a) * d))
        if (nz < -3 && Math.abs(nx) < 5) continue // keep off the carpet and the booth
        if (blocked(w.x, w.z, nx, nz)) continue
        w.walkTo(nx, nz, { speed: 2.2 + Math.random() * 1.2 })
        break
      }
    }
    for (const n of sys.all) n.update(dt, t)
  }
  return sys
}

export const tmpV = new Vector3()
