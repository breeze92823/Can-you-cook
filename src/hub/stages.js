import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Color,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RAPIER, addFixed } from '../physics.js'
import { neon, put, solidBox, std } from '../propkit.js'
import { paintPlanks } from '../textures.js'
import { canvasTex, glowTex, liveTex, mkCanvas, signTex, stripeTex } from './tex.js'

// Phase 2 + 3 + 4/5 sets, built far from the plaza and entered by teleporting:
//  - HOLDING ROOM: warm dining hall (parquet, navy carpet, set tables, piano, bar, arched windows, chandeliers)
//  - BACKSTAGE CORRIDOR: dark wings with curtains, flight cases, stage lights, monitors, portraits
//  - KITCHEN: cream hall + red wood floor + copper pans + striped pantry; red-brick judges wall + marble table; balcony
export const HOLD = { ox: 300, hx: 20, hz: 15, spawn: { x: 300, z: 12 }, door: { x: 300, z: -14.3 } }
export const CORR = { ox: 600, len: 44, start: { x: 600, z: 3 }, end: { x: 600, z: -38 } }
export const KITCHEN = { ox: 900, start: { x: 900, z: 17 } }

const rnd = (a, b) => a + Math.random() * (b - a)
const flat = (c, r = 0.9, extra) => new MeshStandardMaterial({ color: c, roughness: r, ...extra })
const GOLD = () => std('#e3b13c', { metalness: 0.85, roughness: 0.3 })
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, r)
const glow = (g, x, y, z, color, size, op = 0.6) => {
  const s = new Sprite(new SpriteMaterial({ map: glowTex(), color, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: op }))
  s.scale.set(size, size, 1)
  s.position.set(x, y, z)
  g.add(s)
  return s
}
function room(ox, w, d, h, zc = 0) {
  addFixed(RAPIER.ColliderDesc.cuboid(w / 2 + 2, 1, d / 2 + 2), { x: ox, y: -1, z: zc }, null, { friction: 0.9 })
  addFixed(RAPIER.ColliderDesc.cuboid(w / 2 + 2, 1, d / 2 + 2), { x: ox, y: h + 1, z: zc })
  solidBox(0.5, h, d / 2 + 1, ox - w / 2 - 0.5, h / 2, zc)
  solidBox(0.5, h, d / 2 + 1, ox + w / 2 + 0.5, h / 2, zc)
  solidBox(w / 2 + 1, h, 0.5, ox, h / 2, zc - d / 2 - 0.5)
  solidBox(w / 2 + 1, h, 0.5, ox, h / 2, zc + d / 2 + 0.5)
}

// --- procedural textures ----------------------------------------------------------------------------
function marbleTex() {
  const c = mkCanvas(512, 512)
  const g = c.getContext('2d')
  g.fillStyle = '#0a0a0d'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 18; i++) {
    let x = rnd(0, 512)
    let y = rnd(0, 512)
    let a = rnd(0, 6.28)
    g.strokeStyle = `rgba(222,176,96,${rnd(0.35, 0.8)})`
    g.shadowColor = 'rgba(255,200,110,0.6)'
    g.shadowBlur = 5
    g.lineWidth = rnd(1, 3.2)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 40; k++) {
      a += rnd(-0.55, 0.55)
      x += Math.cos(a) * 16
      y += Math.sin(a) * 16
      g.lineTo(x, y)
      if (Math.random() < 0.08) {
        g.moveTo(x, y)
        a += rnd(-1.2, 1.2)
      }
    }
    g.stroke()
  }
  return canvasTex(c, { wrap: true })
}
function brickTex() {
  const c = mkCanvas(256, 256)
  const g = c.getContext('2d')
  g.fillStyle = '#3b1a14'
  g.fillRect(0, 0, 256, 256)
  for (let r = 0; r < 16; r++) {
    for (let k = 0; k < 9; k++) {
      const x = k * 32 + (r % 2 ? -16 : 0)
      const sh = 0.8 + Math.random() * 0.4
      g.fillStyle = `rgb(${Math.round(120 * sh)},${Math.round(38 * sh)},${Math.round(26 * sh)})`
      g.fillRect(x + 1.5, r * 16 + 1.5, 29, 13)
    }
  }
  return canvasTex(c, { wrap: true })
}
function gridGlassTex() {
  const c = mkCanvas(512, 320)
  const g = c.getContext('2d')
  const pal = ['#e8333a', '#ff8a1e', '#ffd23a', '#4cc35a', '#2aa8c9', '#3a6fe0', '#8a4ad8', '#ff5fa8']
  for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = pal[Math.floor(Math.random() * pal.length)]
    g.fillRect(x * 64, y * 64, 64, 64)
  }
  g.strokeStyle = '#15110e'
  g.lineWidth = 6
  for (let x = 0; x <= 8; x++) {
    g.beginPath()
    g.moveTo(x * 64, 0)
    g.lineTo(x * 64, 320)
    g.stroke()
  }
  for (let y = 0; y <= 5; y++) {
    g.beginPath()
    g.moveTo(0, y * 64)
    g.lineTo(512, y * 64)
    g.stroke()
  }
  return canvasTex(c)
}
function portraitTex(hat) {
  const c = mkCanvas(256, 320)
  const g = c.getContext('2d')
  g.fillStyle = '#e3b13c'
  g.fillRect(0, 0, 256, 320)
  const bg = g.createLinearGradient(0, 0, 0, 320)
  bg.addColorStop(0, '#5b4a3a')
  bg.addColorStop(1, '#2b221a')
  g.fillStyle = bg
  g.fillRect(14, 14, 228, 292)
  g.fillStyle = ['#f2c79a', '#c58c5f', '#8d5a3a'][hat % 3]
  g.beginPath()
  g.ellipse(128, 150, 44, 52, 0, 0, 6.28)
  g.fill()
  g.fillStyle = '#fff'
  g.fillRect(84, 205, 88, 100)
  g.beginPath()
  g.ellipse(128, 86, 50, 22, 0, 0, 6.28)
  g.fill()
  g.fillRect(86, 50, 84, 40)
  g.fillStyle = '#222'
  for (const x of [112, 144]) {
    g.beginPath()
    g.arc(x, 148, 4, 0, 6.28)
    g.fill()
  }
  return canvasTex(c)
}
const textPlane = (text, w, h, o = {}) => {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: signTex(text, { w: 512, h: Math.max(64, Math.round(512 * (h / w))), ...o }), emissive: '#fff', emissiveIntensity: o.glow ?? 0.35, roughness: 0.7 }))
  m.material.emissiveMap = m.material.map
  return m
}

// --- call board (shared) -----------------------------------------------------------------------------
export function makeCallBoard(w = 4, h = 2.7) {
  const state = { n: 0, name: '' }
  const paint = (g, W, H) => {
    g.fillStyle = '#0a0a10'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#e3b13c'
    g.lineWidth = 8
    g.strokeRect(10, 10, W - 20, H - 20)
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = '700 70px Fredoka, "Arial Black", sans-serif'
    g.fillText('NOW', W / 2, 90)
    g.fillText('CALLING', W / 2, 165)
    g.fillStyle = '#ffe27a'
    g.fillText('# ' + state.n, W / 2, 240)
    g.font = '700 46px Fredoka, "Arial Black", sans-serif'
    g.fillStyle = '#ffffff'
    g.fillText(String(state.name).toUpperCase(), W / 2, 305)
  }
  const t = liveTex(512, 340, paint)
  const mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#fff', emissiveIntensity: 0.6 }))
  return {
    mesh,
    set(n, name = '') {
      state.n = n
      state.name = name
      paint(t.image.getContext('2d'), t.image.width, t.image.height)
      t.needsUpdate = true
    },
  }
}

// ===================================================================================================
// HOLDING ROOM
// ===================================================================================================
function chandelier(g, x, y, z, light) {
  const gold = GOLD()
  put(g, new CylinderGeometry(0.03, 0.03, 11 - y, 5), gold, x, (11 + y) / 2, z, false)
  put(g, new SphereGeometry(0.2, 8, 6), gold, x, y + 0.6, z)
  for (const [r, yy, n] of [[1.3, y, 10], [0.8, y + 0.55, 6]]) {
    put(g, new TorusGeometry(r, 0.07, 6, 20), gold, x, yy, z).rotation.x = Math.PI / 2
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28
      const bx = x + Math.cos(a) * r
      const bz = z + Math.sin(a) * r
      put(g, new CylinderGeometry(0.04, 0.04, 0.3, 6), std('#fff6dd'), bx, yy + 0.2, bz, false)
      put(g, new SphereGeometry(0.075, 8, 6), neon('#ffe9b0', 3.4), bx, yy + 0.42, bz, false)
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.28
    put(g, new SphereGeometry(0.07, 6, 5), std('#fff', { transparent: true, opacity: 0.7 }), x + Math.cos(a) * 1.0, y - 0.35 - (i % 2) * 0.15, z + Math.sin(a) * 1.0, false)
  }
  glow(g, x, y + 0.3, z, '#ffd890', 6, 0.55)
  if (light) {
    const l = new PointLight('#ffcf8a', 55, 28, 2)
    l.position.set(x, y - 0.5, z)
    g.add(l)
  }
}

function dinnerTable(g, x, z) {
  put(g, new CylinderGeometry(0.09, 0.09, 0.95, 6), std('#2a1a12'), x, 0.47, z)
  put(g, rbox(2.4, 0.08, 1.5, 0.03), flat('#f7efd8', 0.85), x, 1.0, z)
  put(g, rbox(2.5, 0.5, 1.6, 0.05), flat('#f7efd8', 0.95), x, 0.8, z)
  put(g, new BoxGeometry(2.0, 0.015, 0.3), flat('#d6c8a0', 0.9), x, 1.045, z, false)
  for (const [dx, dz, r] of [[-0.6, 0.98, Math.PI], [0.6, 0.98, Math.PI], [-0.6, -0.98, 0], [0.6, -0.98, 0], [1.55, 0, -Math.PI / 2], [-1.55, 0, Math.PI / 2]]) {
    const c = new Group()
    c.position.set(x + dx, 0, z + dz)
    c.rotation.y = r
    g.add(c)
    put(c, rbox(0.62, 0.12, 0.62, 0.04), flat('#1c4a35', 0.7), 0, 0.55, 0)
    put(c, rbox(0.62, 1.0, 0.12, 0.05), flat('#1c4a35', 0.7), 0, 1.05, -0.3)
    put(c, new BoxGeometry(0.5, 0.08, 0.14), GOLD(), 0, 1.5, -0.3, false)
    for (const [lx, lz] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]]) put(c, new BoxGeometry(0.07, 0.55, 0.07), std('#1a0f0a'), lx, 0.27, lz, false)
  }
  for (const dx of [-0.7, 0.7]) {
    for (const dz of [-0.4, 0.4]) {
      put(g, new CylinderGeometry(0.27, 0.24, 0.035, 16), flat('#ffffff', 0.25), x + dx, 1.07, z + dz, false)
      put(g, new CylinderGeometry(0.17, 0.15, 0.02, 14), flat('#e8eef6', 0.3), x + dx, 1.09, z + dz, false)
      put(g, new BoxGeometry(0.22, 0.02, 0.22), flat('#c9a24a', 0.6), x + dx, 1.1, z + dz + (dz > 0 ? 0.28 : -0.28), false)
      put(g, new CylinderGeometry(0.07, 0.025, 0.2, 10, 1, true), std('#e8f4ff', { transparent: true, opacity: 0.45, roughness: 0.05, side: DoubleSide }), x + dx + 0.3, 1.17, z + dz, false)
    }
  }
  put(g, new CylinderGeometry(0.08, 0.1, 0.16, 10), flat('#f1e9d6', 0.4), x, 1.12, z, false)
  put(g, new SphereGeometry(0.035, 6, 5), neon('#ffcf6a', 3), x, 1.25, z, false)
  glow(g, x, 1.27, z, '#ffbf70', 0.9, 0.7)
  solidBox(1.3, 0.6, 0.85, x, 0.6, z)
}

function archWindow(g, x, y, z, rotY) {
  const w = new Group()
  w.position.set(x, y, z)
  w.rotation.y = rotY
  g.add(w)
  const t = liveTex(256, 512, (c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H)
    gr.addColorStop(0, '#fffbe8')
    gr.addColorStop(1, '#ffeeb8')
    c.fillStyle = gr
    c.beginPath()
    c.moveTo(0, H)
    c.lineTo(0, 130)
    c.arc(W / 2, 130, W / 2, Math.PI, 0)
    c.lineTo(W, H)
    c.closePath()
    c.fill()
    c.strokeStyle = '#f4f0e6'
    c.lineWidth = 9
    c.beginPath()
    c.moveTo(W / 2, 0)
    c.lineTo(W / 2, H)
    for (const yy of [180, 330]) {
      c.moveTo(0, yy)
      c.lineTo(W, yy)
    }
    c.stroke()
  })
  const glass = new Mesh(new PlaneGeometry(2.8, 5.6), new MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }))
  glass.position.y = 0.2
  w.add(glass)
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) put(w, new BoxGeometry(0.34, 6.6, 0.4 + (k % 2) * 0.12), flat(k % 2 ? '#8a1426' : '#6d0f1e', 0.95), sx * (1.85 + k * 0.17), 0.1, 0.18 + (k % 2) * 0.06, false)
    put(w, new CylinderGeometry(0.06, 0.06, 0.4, 8), GOLD(), sx * 1.5, -0.6, 0.45, false).rotation.z = Math.PI / 2
  }
  put(w, rbox(5.0, 0.55, 0.55, 0.12), flat('#7a1424', 0.9), 0, 3.35, 0.2, false)
  put(w, new CylinderGeometry(0.06, 0.06, 5.6, 8), GOLD(), 0, 3.0, 0.45, false).rotation.z = Math.PI / 2
  glow(w, 0, 0, 0.7, '#fff0c4', 10, 0.5)
  const shaft = new Mesh(new PlaneGeometry(2.6, 11), new MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.07, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
  shaft.position.set(0, -2.2, 3.4)
  shaft.rotation.x = -1.0
  w.add(shaft)
}

function buildHolding(scene) {
  const { ox, hx, hz } = HOLD
  const g = new Group()
  scene.add(g)
  const W = hx * 2
  const D = hz * 2
  const H = 11
  room(ox, W, D, H)
  const wood = canvasTex(paintPlanks(512, 8, 11).color, { wrap: true, repeatX: W / 30, repeatY: D / 30 })
  const floor = new Mesh(new PlaneGeometry(W, D), new MeshStandardMaterial({ map: wood, color: '#b0653c', roughness: 0.38, metalness: 0.05 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(ox, 0.001, 0)
  floor.receiveShadow = true
  g.add(floor)
  put(g, new BoxGeometry(31.4, 0.03, 22.4), flat('#e3b13c', 0.5, { metalness: 0.5 }), ox, 0.02, -1, false)
  put(g, new BoxGeometry(30.6, 0.045, 21.6), flat('#0f1436', 1), ox, 0.025, -1, false)
  put(g, new BoxGeometry(29.6, 0.05, 20.6), flat('#161c48', 1), ox, 0.027, -1, false)
  const wallMat = flat('#f2e0b2', 0.9)
  const wains = flat('#173a2c', 0.75)
  for (const [x, z, w, ry] of [[ox, -hz, W, 0], [ox, hz, W, Math.PI], [ox - hx, 0, D, Math.PI / 2], [ox + hx, 0, D, -Math.PI / 2]]) {
    const wg = new Group()
    wg.position.set(x, 0, z)
    wg.rotation.y = ry
    g.add(wg)
    put(wg, new BoxGeometry(w, H, 0.4), wallMat, 0, H / 2, -0.2)
    put(wg, new BoxGeometry(w, 1.7, 0.5), wains, 0, 0.85, -0.2)
    for (let px = -w / 2 + 1.5; px < w / 2 - 1; px += 3) put(wg, new BoxGeometry(2.4, 1.1, 0.06), flat('#1d4a38', 0.7), px, 0.85, 0.07, false)
    put(wg, new BoxGeometry(w, 0.14, 0.62), GOLD(), 0, 1.75, -0.2, false)
    put(wg, new BoxGeometry(w, 0.3, 0.6), flat('#fff6d8'), 0, 0.15, -0.2, false)
    put(wg, new BoxGeometry(w, 0.5, 0.6), flat('#fff3d4'), 0, H - 0.25, -0.2, false)
    put(wg, new BoxGeometry(w, 0.12, 0.66), GOLD(), 0, H - 0.6, -0.2, false)
  }
  put(g, new BoxGeometry(W + 2, 0.5, D + 2), flat('#fbeccb'), ox, H + 0.25, 0).castShadow = true
  for (let x = -hx + 5; x < hx; x += 10) put(g, new BoxGeometry(0.7, 0.6, D), flat('#c9a56a', 0.8), ox + x, H - 0.3, 0, false)
  for (let z = -hz + 5; z < hz; z += 10) put(g, new BoxGeometry(W, 0.6, 0.7), flat('#c9a56a', 0.8), ox, H - 0.3, z, false)
  for (const z of [-9, 0, 9]) {
    archWindow(g, ox - hx + 0.3, 5.0, z, Math.PI / 2)
    archWindow(g, ox + hx - 0.3, 5.0, z, -Math.PI / 2)
  }
  for (const [x, z] of [[-10, -8], [10, -8], [-10, 6], [10, 6], [0, -1]]) chandelier(g, ox + x, 8.2, z, x === 0 || z === -8)
  for (const cx of [-10, 0, 10]) for (let r = 0; r < 4; r++) dinnerTable(g, ox + cx, -9 + r * 6)
  for (const sx of [-1, 1]) {
    for (const z of [-4.5, 4.5, -13, 13]) {
      const sc = new Group()
      sc.position.set(ox + sx * (hx - 0.3), 4.0, z)
      g.add(sc)
      put(sc, new BoxGeometry(0.15, 0.5, 0.25), GOLD(), 0, 0, 0, false)
      put(sc, new ConeGeometry(0.28, 0.45, 10, 1, true), flat('#fff1d0', 0.8, { side: DoubleSide, emissive: '#ffcf8a', emissiveIntensity: 0.6 }), -sx * 0.25, 0.3, 0, false)
      glow(sc, -sx * 0.3, 0.2, 0, '#ffd890', 1.8, 0.6)
    }
  }
  const bb = new Mesh(new PlaneGeometry(6, 4), new MeshStandardMaterial({ map: liveTex(512, 340, (c, Wd, Hd) => {
    c.fillStyle = '#101010'
    c.fillRect(0, 0, Wd, Hd)
    c.fillStyle = '#fff3d2'
    c.textAlign = 'center'
    c.font = 'italic 700 66px Fredoka, "Arial Black", sans-serif'
    ;['TODAY THE', 'JUDGES CRAVE', 'COMFORT', 'FOOD'].forEach((l, i) => c.fillText(l, Wd / 2, 80 + i * 78))
  }), roughness: 0.8 }))
  bb.position.set(ox + 17.5, 6.2, -hz + 0.3)
  bb.scale.set(0.7, 0.7, 1)
  bb.rotation.z = 0.05
  g.add(bb)
  put(g, new BoxGeometry(4.5, 0.2, 0.25), GOLD(), ox + 17.5, 7.65, -hz + 0.3, false).rotation.z = 0.05
  put(g, new BoxGeometry(4.5, 0.2, 0.25), GOLD(), ox + 17.5, 4.75, -hz + 0.3, false).rotation.z = 0.05
  const board = makeCallBoard(4.6, 3.05)
  board.mesh.position.set(ox - 11, 6.4, -hz + 0.3)
  g.add(board.mesh)
  put(g, new BoxGeometry(5, 0.18, 0.25), GOLD(), ox - 11, 8.0, -hz + 0.28, false)
  for (let i = 0; i < 4; i++) {
    const pf = new Mesh(new PlaneGeometry(1.2, 1.5), new MeshStandardMaterial({ map: portraitTex(i), roughness: 0.6 }))
    pf.position.set(ox + (i < 2 ? -19 + i * 1.7 : -7 + (i - 2) * 1.7), 5.4, -hz + 0.3)
    g.add(pf)
  }
  for (const [x, z, ry] of [[hx - 0.55, 12, -Math.PI / 2], [-hx + 0.55, -12, Math.PI / 2]]) {
    const e = new Group()
    e.position.set(ox + x, 2.0, z)
    e.rotation.y = ry
    g.add(e)
    put(e, new CylinderGeometry(0.14, 0.14, 0.7, 10), flat('#c91d24', 0.35, { metalness: 0.3 }), 0, 0, 0, false)
    put(e, new CylinderGeometry(0.05, 0.05, 0.2, 8), std('#222'), 0, 0.45, 0, false)
    put(e, new BoxGeometry(0.34, 0.06, 0.06), std('#222'), 0, 0.53, 0, false)
  }
  const iv = textPlane('INTERVIEW', 2.2, 5.6, { bg: '#0f1d4a', fg: '#ffffff', border: '#e3b13c', size: 70 })
  iv.rotation.y = Math.PI / 2
  iv.position.set(ox - hx + 0.5, 6.0, 12.5)
  g.add(iv)
  const clock = new Group()
  clock.position.set(ox, 9.1, -hz + 0.3)
  clock.scale.setScalar(0.85)
  g.add(clock)
  put(clock, new CylinderGeometry(1.25, 1.25, 0.2, 28), GOLD(), 0, 0, 0, false).rotation.x = Math.PI / 2
  put(clock, new CylinderGeometry(1.08, 1.08, 0.22, 28), flat('#fffbe8'), 0, 0, 0.02, false).rotation.x = Math.PI / 2
  for (let i = 0; i < 12; i++) put(clock, new BoxGeometry(0.06, 0.2, 0.04), std('#222'), Math.sin((i / 12) * 6.28) * 0.9, Math.cos((i / 12) * 6.28) * 0.9, 0.16, false).rotation.z = -(i / 12) * 6.28
  put(clock, new BoxGeometry(0.07, 0.8, 0.05), std('#111'), 0.2, 0.28, 0.18, false).rotation.z = -0.5
  put(clock, new BoxGeometry(0.05, 0.55, 0.05), std('#111'), -0.1, 0.15, 0.2, false).rotation.z = 0.3
  // bar
  const bz = -hz + 1.7
  put(g, rbox(10, 1.25, 1.7, 0.08), flat('#3a2013', 0.4), ox + 10, 0.62, bz)
  put(g, rbox(10.4, 0.14, 1.9, 0.05), flat('#14141c', 0.15, { metalness: 0.3 }), ox + 10, 1.3, bz, false)
  put(g, new CylinderGeometry(0.05, 0.05, 10, 8), GOLD(), ox + 10, 0.3, bz + 1.0, false).rotation.z = Math.PI / 2
  solidBox(5, 0.7, 0.9, ox + 10, 0.7, bz)
  const bottles = new InstancedMesh(new CylinderGeometry(0.09, 0.11, 0.55, 8), new MeshStandardMaterial({ roughness: 0.2, metalness: 0.1 }), 60)
  const o = new Object3D()
  const bc = ['#2d7d4a', '#b11a2b', '#e6c34a', '#2a5ab0', '#ffffff', '#7a3a1e']
  for (let r = 0; r < 3; r++) {
    put(g, new BoxGeometry(10, 0.08, 0.5), flat('#4a2a18', 0.5), ox + 10, 2.4 + r * 1.3, -hz + 0.55, false)
    for (let k = 0; k < 20; k++) {
      o.position.set(ox + 5.7 + k * 0.48, 2.72 + r * 1.3, -hz + 0.55)
      o.updateMatrix()
      const i = r * 20 + k
      bottles.setMatrixAt(i, o.matrix)
      bottles.setColorAt(i, new Color(bc[(i * 7) % 6]))
    }
  }
  bottles.castShadow = true
  g.add(bottles)
  const cafe = textPlane('CAFE', 4, 1.3, { bg: '#7a5a38', fg: '#ffe9b0', border: '#7a5a38', size: 110, glow: 0.12 })
  cafe.position.set(ox + 10, 7.2, -hz + 0.3)
  g.add(cafe)
  for (let i = 0; i < 4; i++) {
    put(g, new CylinderGeometry(0.28, 0.28, 0.12, 14), flat('#7a1424', 0.5), ox + 7 + i * 1.9, 0.85, bz + 1.8)
    put(g, new CylinderGeometry(0.05, 0.05, 0.85, 8), GOLD(), ox + 7 + i * 1.9, 0.42, bz + 1.8, false)
    put(g, new CylinderGeometry(0.22, 0.22, 0.05, 12), GOLD(), ox + 7 + i * 1.9, 0.03, bz + 1.8, false)
  }
  // grand piano
  const pg = new Group()
  pg.position.set(ox - 14, 0, -hz + 3.5)
  pg.rotation.y = 0.35
  g.add(pg)
  const black = std('#0b0b0f', { roughness: 0.15, metalness: 0.25 })
  put(pg, rbox(3.4, 0.5, 1.7, 0.12), black, 0, 1.0, 0)
  put(pg, rbox(3.3, 0.06, 1.6, 0.03), black, 0.0, 1.6, -0.2).rotation.x = 0.55
  put(pg, new BoxGeometry(2.5, 0.12, 0.45), flat('#f4f4f4', 0.4), 0, 1.0, 1.02, false)
  for (let k = 0; k < 14; k++) put(pg, new BoxGeometry(0.07, 0.05, 0.28), std('#111'), -1.1 + k * 0.17, 1.08, 1.08, false)
  for (const [lx, lz] of [[-1.5, -0.6], [1.5, -0.6], [-1.3, 0.7]]) put(pg, new CylinderGeometry(0.08, 0.06, 0.8, 8), black, lx, 0.4, lz, false)
  put(pg, rbox(1.3, 0.12, 0.55, 0.04), flat('#2a1810', 0.4), 0, 0.62, 1.7)
  for (const lx of [-0.5, 0.5]) put(pg, new BoxGeometry(0.08, 0.6, 0.08), flat('#2a1810', 0.4), lx, 0.3, 1.7, false)
  solidBox(1.9, 0.7, 1.5, ox - 14, 0.7, -hz + 3.5, 0.35)
  for (const [x, z] of [[-hx + 1.5, hz - 1.5], [hx - 1.5, hz - 1.5], [-5, hz - 1.2], [5, hz - 1.2], [-hx + 1.4, -3], [hx - 1.4, 3]]) {
    put(g, new CylinderGeometry(0.55, 0.42, 0.9, 12), flat('#f0eadc', 0.6), ox + x, 0.45, z)
    put(g, new ConeGeometry(0.62, 2.6, 8), flat('#2f7a3d', 0.8, { flatShading: true }), ox + x, 2.2, z)
    put(g, new ConeGeometry(0.4, 1.4, 8), flat('#3f9a4c', 0.8, { flatShading: true }), ox + x, 3.5, z)
    solidBox(0.5, 1, 0.5, ox + x, 1, z)
  }
  // far door
  const door = new Group()
  door.position.set(HOLD.door.x, 0, -hz + 0.1)
  g.add(door)
  put(door, new BoxGeometry(5.4, 5.8, 0.3), flat('#2a140c', 0.5), 0, 2.9, 0)
  put(door, new TorusGeometry(2.7, 0.2, 8, 24, Math.PI), GOLD(), 0, 4.5, 0.18)
  const leaves = []
  for (const s of [-1, 1]) {
    const pivot = new Group()
    pivot.position.set(s * 2.4, 0, 0.3)
    door.add(pivot)
    put(pivot, new BoxGeometry(2.4, 4.7, 0.14), flat('#3a1d12', 0.45), -s * 1.2, 2.35, 0)
    put(pivot, new BoxGeometry(1.5, 1.8, 0.16), new MeshStandardMaterial({ color: '#aac0c8', roughness: 0.1, metalness: 0.3, emissive: '#8aa0a8', emissiveIntensity: 0.25 }), -s * 1.2, 3.1, 0.02, false)
    put(pivot, new BoxGeometry(0.1, 0.5, 0.1), GOLD(), -s * 0.2, 2.2, 0.15, false)
    leaves.push({ pivot, s })
  }
  const glowPlane = new Mesh(new PlaneGeometry(4.8, 4.8), new MeshBasicMaterial({ color: '#ffd890', transparent: true, opacity: 0 }))
  glowPlane.position.set(0, 2.4, 0.2)
  door.add(glowPlane)
  const callSign = textPlane('AUDITIONS', 4, 0.9, { bg: '#7a0d1c', fg: '#fff', border: '#e3b13c', size: 90 })
  callSign.position.set(0, 6.3, 0.2)
  door.add(callSign)
  const arrow = new Mesh(new ConeGeometry(0.7, 1.2, 4), new MeshBasicMaterial({ color: '#7dff6a' }))
  arrow.rotation.x = Math.PI
  arrow.position.set(0, 7.55, 0.3)
  arrow.visible = false
  door.add(arrow)
  return {
    root: g,
    board,
    arrow,
    setDoor(open) {
      for (const l of leaves) l.pivot.rotation.y = l.s * -open * 1.5
      glowPlane.material.opacity = open * 0.85
      arrow.visible = open > 0.01 && open < 1.01
    },
    update(t) {
      arrow.position.y = 7.55 + Math.sin(t * 4) * 0.2
    },
  }
}

// ===================================================================================================
// BACKSTAGE CORRIDOR
// ===================================================================================================
function buildCorridor(scene) {
  const { ox, len } = CORR
  const g = new Group()
  scene.add(g)
  const W = 6.4
  const H = 5.6
  const zc = 3 - len / 2 + 2
  addFixed(RAPIER.ColliderDesc.cuboid(W / 2 + 1, 1, len / 2 + 2), { x: ox, y: -1, z: zc })
  solidBox(0.5, H, len / 2, ox - W / 2 - 0.5, H / 2, zc)
  solidBox(0.5, H, len / 2, ox + W / 2 + 0.5, H / 2, zc)
  addFixed(RAPIER.ColliderDesc.cuboid(W / 2 + 1, 1, len / 2 + 2), { x: ox, y: H + 1, z: zc })
  const dark = flat('#14131c', 0.9)
  put(g, new BoxGeometry(W, 0.1, len), flat('#1a1620', 0.22, { metalness: 0.2 }), ox, -0.05, zc, false)
  put(g, new BoxGeometry(2.5, 0.04, len), GOLD(), ox, 0.012, zc, false)
  put(g, new BoxGeometry(2.2, 0.05, len), flat('#6d0a1a', 1), ox, 0.022, zc, false)
  put(g, new BoxGeometry(W, 0.3, len), dark, ox, H + 0.15, zc)
  for (let z = 1; z > -len + 6; z -= 3.4) {
    put(g, new CylinderGeometry(0.3, 0.3, 0.1, 16), neon('#fff1cc', 2.0), ox, H - 0.02, z, false)
    put(g, new TorusGeometry(0.32, 0.04, 6, 16), std('#2a2a30'), ox, H - 0.04, z, false).rotation.x = Math.PI / 2
    glow(g, ox, H - 0.5, z, '#ffe3aa', 1.8, 0.22)
  }
  for (const z of [-4, -18, -32]) {
    const l = new PointLight('#ffcf9a', 14, 18, 2)
    l.position.set(ox, H - 1, z)
    g.add(l)
  }
  put(g, new BoxGeometry(0.5, H, len), flat('#0b1233', 1), ox - W / 2 - 0.25, H / 2, zc)
  for (let z = 1.5; z > -len + 3; z -= 0.9) put(g, new BoxGeometry(0.4 + (Math.round(z * 3) % 2) * 0.16, H, 0.5), flat(Math.round(z) % 2 ? '#12204f' : '#0e1a42', 1), ox - W / 2 + 0.1, H / 2, z, false)
  for (let z = -7.6; z > -10.6; z -= 0.6) put(g, new BoxGeometry(0.5 + (Math.round(z * 5) % 2) * 0.12, H, 0.5), flat('#8d1426', 1), ox - W / 2 + 0.2, H / 2, z, false)
  put(g, new BoxGeometry(0.5, H, len), flat('#2a1612', 0.65), ox + W / 2 + 0.25, H / 2, zc)
  for (let z = 1.5; z > -len + 3; z -= 2.2) put(g, new BoxGeometry(0.12, H - 0.6, 1.9), flat('#35201a', 0.6), ox + W / 2 - 0.06, H / 2, z, false)
  put(g, new BoxGeometry(0.3, 0.2, len), flat('#f0a530', 0.35, { metalness: 0.4 }), ox + W / 2 - 0.15, 1.5, zc, false)
  const mt = marbleTex()
  mt.repeat.set(1, 6)
  put(g, new BoxGeometry(0.85, 1.0, len - 6), new MeshStandardMaterial({ map: mt, roughness: 0.15, metalness: 0.2 }), ox + W / 2 - 0.5, 0.5, zc - 1)
  put(g, new BoxGeometry(0.95, 0.06, len - 6), flat('#f0a530', 0.3, { metalness: 0.5 }), ox + W / 2 - 0.5, 1.03, zc - 1, false)
  for (const z of [-7, -16, -26, -32]) {
    put(g, new CylinderGeometry(0.28, 0.22, 0.45, 10), flat('#f0eadc', 0.6), ox + W / 2 - 0.5, 1.3, z)
    put(g, new IcosahedronGeometry(0.5, 0), flat('#2f7a3d', 0.8, { flatShading: true }), ox + W / 2 - 0.5, 1.9, z)
    put(g, new IcosahedronGeometry(0.34, 0), flat('#3f9a4c', 0.8, { flatShading: true }), ox + W / 2 - 0.4, 2.25, z + 0.2)
  }
  put(g, new BoxGeometry(0.5, 0.02, 0.35), flat('#f4f4f4', 0.8), ox + W / 2 - 0.55, 1.07, -11, false).rotation.y = 0.2
  for (let i = 0; i < 3; i++) {
    const pf = new Mesh(new PlaneGeometry(0.9, 1.15), new MeshStandardMaterial({ map: portraitTex(i), roughness: 0.6 }))
    pf.position.set(ox + W / 2 - 0.02, 3.4, -21.5 + i * -1.25)
    pf.rotation.y = -Math.PI / 2
    g.add(pf)
  }
  ;[['KITCHEN', '#fff'], ['STAGE 1', '#ffe27a'], ['JUDGES', '#fff']].forEach(([txt, fg], i) => {
    put(g, new BoxGeometry(0.08, 2.0, 2.5), std('#08090e'), ox + W / 2 - 0.04, 3.2, -8 - i * 2.5, false)
    const s = textPlane(txt, 2.3, 1.8, { bg: '#0c1a33', fg, border: '#2d6bd0', sub: i === 1 ? '● LIVE' : '● REC', size: 60, glow: 0.5 })
    s.position.set(ox + W / 2 - 0.09, 3.2, -8 - i * 2.5)
    s.rotation.y = -Math.PI / 2
    g.add(s)
  })
  put(g, new BoxGeometry(0.1, 1.9, 2.8), flat('#f0a530', 0.4, { metalness: 0.4 }), ox + W / 2 - 0.06, 3.3, -17, false)
  const stage = textPlane('STAGE 1', 2.6, 1.7, { bg: '#14100c', fg: '#ffe9b0', border: '#f0a530', size: 70, glow: 0.3 })
  stage.position.set(ox + W / 2 - 0.13, 3.3, -17)
  stage.rotation.y = -Math.PI / 2
  g.add(stage)
  for (const z of [-6, -12.5, -25]) {
    for (let k = 0; k < 2; k++) {
      put(g, rbox(1.5, 1.05, 1.8, 0.05), flat('#101014', 0.4, { metalness: 0.3 }), ox - W / 2 + 1.0, 0.52 + k * 1.1, z)
      for (const dz of [-0.7, 0.7]) put(g, new BoxGeometry(1.54, 1.07, 0.06), std('#8e8ea0', { metalness: 0.85, roughness: 0.3 }), ox - W / 2 + 1.0, 0.52 + k * 1.1, z + dz, false)
      put(g, new BoxGeometry(0.1, 0.1, 0.3), std('#c8c8d4', { metalness: 0.9 }), ox - W / 2 + 1.78, 0.6 + k * 1.1, z, false)
    }
    solidBox(0.75, 1.1, 0.9, ox - W / 2 + 1.0, 1.1, z)
  }
  for (const z of [-3, -15, -29]) {
    put(g, new CylinderGeometry(0.05, 0.05, 3.4, 6), std('#0a0a0a'), ox - W / 2 + 0.8, 1.7, z)
    for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3]]) put(g, new BoxGeometry(0.08, 0.08, 0.5), std('#0a0a0a'), ox - W / 2 + 0.8 + dx, 0.05, z + dz, false)
    put(g, new CylinderGeometry(0.3, 0.45, 0.8, 12), std('#0a0a0a'), ox - W / 2 + 0.9, 3.5, z).rotation.z = -1.1
    put(g, new RingGeometry(0, 0.3, 16), neon('#fff6d8', 4), ox - W / 2 + 1.12, 3.4, z, false).rotation.y = Math.PI / 2
    glow(g, ox - W / 2 + 1.25, 3.4, z, '#fff2cc', 1.6, 0.5)
  }
  const ch = new Group()
  ch.position.set(ox + 1.5, 0, -33.5)
  ch.rotation.y = 3.0
  g.add(ch)
  put(ch, rbox(0.6, 0.1, 0.6, 0.03), flat('#7a4b22', 0.5), 0, 0.5, 0)
  put(ch, rbox(0.6, 0.9, 0.1, 0.03), flat('#7a4b22', 0.5), 0, 1.0, -0.28)
  for (const [lx, lz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) put(ch, new BoxGeometry(0.06, 0.5, 0.06), flat('#7a4b22', 0.5), lx, 0.25, lz, false)
  const door = new Group()
  door.position.set(ox, 0, -len + 4)
  g.add(door)
  put(door, new BoxGeometry(W, H, 0.4), flat('#1d1209', 0.6), 0, H / 2, -0.2)
  put(door, new TorusGeometry(2.1, 0.17, 8, 22, Math.PI), GOLD(), 0, 3.3, 0.1)
  const light = new Mesh(new PlaneGeometry(4.4, 5.4), new MeshBasicMaterial({ color: '#fff3d8', transparent: true, opacity: 0 }))
  light.position.set(0, 2.7, -0.05)
  door.add(light)
  const leaves = []
  for (const s of [-1, 1]) {
    const pivot = new Group()
    pivot.position.set(s * 2.1, 0, 0.15)
    door.add(pivot)
    put(pivot, new BoxGeometry(2.1, 4.5, 0.12), flat('#3a1d12', 0.5), -s * 1.05, 2.25, 0)
    put(pivot, new BoxGeometry(1.4, 1.6, 0.14), new MeshStandardMaterial({ color: '#99aabb', roughness: 0.1, emissive: '#d9a45a', emissiveIntensity: 0.7 }), -s * 1.05, 3.1, 0.02, false)
    leaves.push({ pivot, s })
  }
  glow(door, 0, 3, 0.8, '#ffcf8a', 7, 0.35)
  solidBox(W / 2, H / 2, 0.4, ox, H / 2, -len + 3.4)
  return {
    root: g,
    setDoor(o) {
      for (const l of leaves) l.pivot.rotation.y = l.s * -o * 1.7
      light.material.opacity = o
    },
  }
}


// --- pantry produce: recognisable little models -------------------------------------------------------------
function crateProduce(g, cat, k, x, y, z) {
  const mk = (geo, color, px, py, pz, extra, sc) => {
    const m = put(g, geo, flat(color, 0.55, extra), px, py, pz, false)
    if (sc) m.scale.set(...sc)
    return m
  }
  const ico = (r) => new IcosahedronGeometry(r, 1)
  if (cat === 0 && k === 0) {
    for (let i = 0; i < 7; i++) mk(new BoxGeometry(0.28, 0.2, 0.28), '#e6f6ff', x + (i % 4) * 0.3 - 0.1, y - 0.02, z - 0.28 + Math.floor(i / 4) * 0.4, { transparent: true, opacity: 0.8, roughness: 0.1 })
    for (let i = 0; i < 3; i++) {
      const fx = x + 0.1 + i * 0.42
      const fz = z - 0.25 + (i % 2) * 0.45
      mk(ico(0.2), '#a9bfd2', fx, y + 0.18, fz, { metalness: 0.5, roughness: 0.25 }, [2.3, 0.7, 0.8]).rotation.y = 0.4 * i
      mk(new ConeGeometry(0.14, 0.26, 4), '#8aa3b8', fx - 0.52, y + 0.18, fz, { metalness: 0.4 }).rotation.z = Math.PI / 2
      mk(new SphereGeometry(0.03, 6, 5), '#111', fx + 0.37, y + 0.26, fz + 0.09)
    }
  } else if (cat === 0 && k === 1) {
    for (let i = 0; i < 3; i++) {
      const lx = x + 0.15 + i * 0.42
      const lz = z - 0.22 + (i % 2) * 0.4
      mk(new CylinderGeometry(0.1, 0.12, 0.5, 8), '#d6342a', lx, y + 0.12, lz, { metalness: 0.2 }).rotation.z = Math.PI / 2
      for (let t = 0; t < 3; t++) mk(new SphereGeometry(0.1 - t * 0.02, 8, 6), '#c42a22', lx - 0.32 - t * 0.12, y + 0.1, lz, {}, [1, 0.8, 1.2])
      for (const sz of [-1, 1]) {
        mk(ico(0.1), '#e03a2e', lx + 0.34, y + 0.14, lz + sz * 0.17, {}, [1.5, 0.7, 1])
        mk(new CylinderGeometry(0.008, 0.008, 0.5, 4), '#8a1a14', lx + 0.4, y + 0.3, lz + sz * 0.08).rotation.z = 1.1
      }
    }
  } else if (cat === 0) {
    for (let i = 0; i < 4; i++) {
      const sx = x + 0.1 + i * 0.36
      mk(new RoundedBoxGeometry(0.32, 0.12, 0.42, 2, 0.04), '#c2403a', sx, y + 0.05, z + (i % 2) * 0.22 - 0.15)
      mk(new BoxGeometry(0.28, 0.02, 0.05), '#fbe6e0', sx, y + 0.12, z + (i % 2) * 0.22 - 0.15).rotation.y = 0.3
    }
  } else if (cat === 1 && k === 0) {
    for (let i = 0; i < 2; i++) {
      const sx = x + 0.3 + i * 0.7
      mk(new CylinderGeometry(0.3, 0.34, 0.6, 12), '#efe3c4', sx, y + 0.22, z, { roughness: 0.9 })
      mk(new ConeGeometry(0.2, 0.2, 8), '#efe3c4', sx, y + 0.62, z, { roughness: 0.9 })
      mk(new CylinderGeometry(0.31, 0.31, 0.05, 12), '#c8442a', sx, y + 0.45, z)
    }
  } else if (cat === 1 && k === 1) {
    for (let i = 0; i < 3; i++) {
      const bx = x + 0.1 + i * 0.45
      mk(new RoundedBoxGeometry(0.4, 0.2, 0.7, 3, 0.09), '#c98a3f', bx, y + 0.08, z + (i % 2) * 0.1)
      for (let t = 0; t < 3; t++) mk(new BoxGeometry(0.04, 0.02, 0.22), '#e8c07a', bx, y + 0.19, z - 0.2 + t * 0.2 + (i % 2) * 0.1).rotation.y = 0.5
    }
  } else if (cat === 1) {
    for (let i = 0; i < 3; i++) for (let t = 0; t < 8; t++) mk(new CylinderGeometry(0.012, 0.012, 0.7, 4), '#f0cf6a', x + 0.15 + i * 0.45 + (t % 3) * 0.04, y + 0.05 + (t % 2) * 0.04, z - 0.1 + (t % 4) * 0.04, {}).rotation.x = Math.PI / 2
    for (let i = 0; i < 3; i++) mk(new CylinderGeometry(0.05, 0.05, 0.03, 8), '#c9442a', x + 0.15 + i * 0.45, y + 0.05, z)
  } else if (cat === 2 && k === 0) {
    for (let i = 0; i < 6; i++) {
      const mx = x + (i % 3) * 0.4 + 0.1
      const mz = z - 0.2 + Math.floor(i / 3) * 0.42
      mk(new CylinderGeometry(0.06, 0.08, 0.2, 7), '#efe6d2', mx, y + 0.08, mz)
      mk(new SphereGeometry(0.19, 10, 6, 0, 6.28, 0, Math.PI / 2), '#b88a5a', mx, y + 0.16, mz)
    }
  } else if (cat === 2 && k === 1) {
    for (let i = 0; i < 8; i++) {
      const c = mk(new ConeGeometry(0.075, 0.55, 6), '#ee7d22', x + 0.1 + (i % 4) * 0.33, y + 0.06 + Math.floor(i / 4) * 0.08, z - 0.15 + Math.floor(i / 4) * 0.3)
      c.rotation.z = Math.PI / 2 + rnd(-0.2, 0.2)
      c.rotation.y = rnd(-0.3, 0.3)
    }
  } else if (cat === 2) {
    for (let i = 0; i < 8; i++) {
      const tx = x + (i % 4) * 0.33 + 0.1
      const tz = z - 0.2 + Math.floor(i / 4) * 0.4
      mk(new SphereGeometry(0.17, 10, 8), '#d6342a', tx, y + 0.1, tz, { roughness: 0.3 })
      mk(new ConeGeometry(0.08, 0.05, 5), '#3f9a4c', tx, y + 0.27, tz)
    }
  } else if (cat === 3 && k === 0) {
    for (let i = 0; i < 8; i++) mk(new SphereGeometry(0.15, 10, 8), '#f2d52a', x + (i % 4) * 0.33 + 0.1, y + 0.08 + Math.floor(i / 4) * 0.05, z - 0.2 + Math.floor(i / 4) * 0.4, {}, [1.25, 0.9, 0.9])
  } else if (cat === 3 && k === 1) {
    for (let i = 0; i < 8; i++) {
      mk(new SphereGeometry(0.17, 10, 8), i % 2 ? '#d6342a' : '#f08a22', x + (i % 4) * 0.33 + 0.1, y + 0.1, z - 0.2 + Math.floor(i / 4) * 0.4, { roughness: 0.35 })
    }
  } else if (cat === 3) {
    for (let i = 0; i < 26; i++) mk(new SphereGeometry(0.07, 7, 6), i % 3 ? '#4a2a8a' : '#d63a7a', x + rnd(0, 1.2), y + 0.06 + rnd(0, 0.08), z + rnd(-0.28, 0.28), { roughness: 0.3 })
  } else if (cat === 4 && k === 0) {
    for (let i = 0; i < 4; i++) {
      mk(new CylinderGeometry(0.14, 0.14, 0.3, 10), '#e0a22a', x + 0.15 + i * 0.35, y + 0.12, z, { transparent: true, opacity: 0.9, roughness: 0.15 })
      mk(new CylinderGeometry(0.15, 0.15, 0.06, 10), '#8a5a22', x + 0.15 + i * 0.35, y + 0.3, z)
    }
  } else if (cat === 4) {
    for (let i = 0; i < 4; i++) {
      const c = k === 1 ? '#2a1410' : '#c7262e'
      mk(new CylinderGeometry(0.08, 0.1, 0.4, 8), c, x + 0.15 + i * 0.32, y + 0.17, z, { roughness: 0.2 })
      mk(new CylinderGeometry(0.035, 0.05, 0.12, 8), '#f4f4f4', x + 0.15 + i * 0.32, y + 0.42, z)
    }
  } else if (cat === 5 && k === 0) {
    for (let i = 0; i < 4; i++) for (let t = 0; t < 4; t++) mk(new ConeGeometry(0.05, 0.4, 5), '#4fae52', x + 0.15 + i * 0.35 + (t - 1.5) * 0.04, y + 0.18, z + (t - 1.5) * 0.06).rotation.z = (t - 1.5) * 0.18
  } else if (cat === 5 && k === 1) {
    for (let i = 0; i < 7; i++) {
      mk(new SphereGeometry(0.14, 8, 6), '#f4eee0', x + 0.1 + (i % 4) * 0.33, y + 0.09, z - 0.2 + Math.floor(i / 4) * 0.4, { roughness: 0.6 }, [1, 0.85, 1])
      mk(new ConeGeometry(0.04, 0.1, 5), '#e8e0cc', x + 0.1 + (i % 4) * 0.33, y + 0.22, z - 0.2 + Math.floor(i / 4) * 0.4)
    }
  } else if (cat === 6 && k === 0) {
    for (let i = 0; i < 2; i++) {
      mk(new CylinderGeometry(0.28, 0.32, 0.55, 10), '#f7f3ea', x + 0.3 + i * 0.7, y + 0.2, z, { roughness: 0.95 })
      mk(new BoxGeometry(0.3, 0.12, 0.02), '#2a5ab0', x + 0.3 + i * 0.7, y + 0.25, z + 0.31)
    }
  } else if (cat === 6 && k === 1) {
    for (let i = 0; i < 8; i++) mk(new SphereGeometry(0.1, 8, 6), '#f4ead6', x + 0.15 + (i % 4) * 0.3, y + 0.08, z - 0.15 + Math.floor(i / 4) * 0.3, { roughness: 0.4 }, [1, 1.3, 1])
  } else if (cat === 6) {
    for (let i = 0; i < 4; i++) mk(new BoxGeometry(0.3, 0.12, 0.18), '#f6d860', x + 0.15 + i * 0.33, y + 0.06, z, { roughness: 0.5 })
  } else if (cat === 7 && k === 0) {
    for (let i = 0; i < 9; i++) mk(ico(0.13), '#b88a4a', x + 0.1 + (i % 3) * 0.4, y + 0.09, z - 0.25 + Math.floor(i / 3) * 0.25, { flatShading: true }, [1.3, 0.9, 1])
  } else if (cat === 7) {
    crateProduce(g, 1, k, x, y, z)
  } else {
    mk(new CylinderGeometry(0.34, 0.26, 0.2, 14), '#f6f2e8', x + 0.55, y + 0.05, z, { roughness: 0.3 })
    for (let i = 0; i < 10; i++) mk(new SphereGeometry(0.07, 7, 6), i % 3 ? '#4a5a22' : '#2a2a1a', x + 0.55 + rnd(-0.22, 0.22), y + 0.17, z + rnd(-0.22, 0.22))
  }
}

// ===================================================================================================
// KITCHEN
// ===================================================================================================
function buildKitchen(scene) {
  const { ox } = KITCHEN
  const g = new Group()
  scene.add(g)
  const W = 56
  const D = 44
  const H = 14
  room(ox, W, D, H)
  const cream = flat('#f1e0b8', 0.9)
  const redwood = flat('#5a2418', 0.6)
  const wood = canvasTex(paintPlanks(512, 8, 5).color, { wrap: true, repeatX: W / 30, repeatY: D / 30 })
  const floor = new Mesh(new PlaneGeometry(W, D), new MeshStandardMaterial({ map: wood, color: '#cf6a40', roughness: 0.3, metalness: 0.06 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(ox, 0.001, 0)
  floor.receiveShadow = true
  g.add(floor)
  put(g, new BoxGeometry(4.8, 0.03, 36), GOLD(), ox, 0.02, 4, false)
  put(g, new BoxGeometry(4.3, 0.045, 35.6), flat('#7a0f1e', 1), ox, 0.025, 4, false)
  const bt = brickTex()
  bt.repeat.set(W / 8, 2)
  put(g, new BoxGeometry(W, H, 0.6), new MeshStandardMaterial({ map: bt, roughness: 0.85 }), ox, H / 2, -D / 2)
  for (const [x, z, w, d] of [[ox, D / 2, W, 0.6], [ox - W / 2, 0, 0.6, D], [ox + W / 2, 0, 0.6, D]]) {
    put(g, new BoxGeometry(w, H, d), cream, x, H / 2, z)
    put(g, new BoxGeometry(w + (d > w ? 0 : 0.2), 2.2, d + (d > w ? 0.2 : 0)), redwood, x + (x > ox ? -0.1 : x < ox ? 0.1 : 0), 1.1, z + (z > 0 ? -0.1 : 0), false)
    put(g, new BoxGeometry(w + (d > w ? 0 : 0.3), 0.14, d + (d > w ? 0.3 : 0)), GOLD(), x + (x > ox ? -0.1 : x < ox ? 0.1 : 0), 2.25, z + (z > 0 ? -0.1 : 0), false)
  }
  put(g, new BoxGeometry(W, 0.6, D), flat('#2a1612', 0.7), ox, H + 0.3, 0).castShadow = true
  for (let x = -24; x <= 24; x += 8) put(g, new BoxGeometry(0.7, 0.7, D), flat('#3a1d12', 0.7), ox + x, H - 0.35, 0, false)
  for (let z = -16; z <= 18; z += 8) for (const x of [-18, -6, 6, 18]) put(g, new BoxGeometry(5.5, 0.12, 1.1), neon('#ffffff', 2.2), ox + x, H - 0.1, z, false)
  for (const x of [-20, -8, 4, 16]) for (const z of [-10, 4, 16]) {
    put(g, new CylinderGeometry(0.16, 0.2, 0.4, 8), std('#111'), ox + x, H - 1.2, z, false)
    put(g, new CylinderGeometry(0.03, 0.03, 1.2, 4), std('#111'), ox + x, H - 0.6, z, false)
  }
  const col = (x, z, h = H - 0.6) => {
    put(g, new BoxGeometry(1.0, h, 1.0), cream, x, h / 2, z)
    for (const y of [0.18, h - 0.18]) put(g, new BoxGeometry(1.35, 0.36, 1.35), flat('#e8d2a0', 0.7), x, y, z)
    put(g, new BoxGeometry(1.4, 0.1, 1.4), GOLD(), x, 0.4, z, false)
    solidBox(0.55, h / 2, 0.55, x, h / 2, z)
  }
  for (const x of [-10, 10]) col(ox + x, 4.5)
  for (const x of [-12, 12]) col(ox + x, -11)
  // wall signs / props (left wall)
  const clockG = new Group()
  clockG.position.set(ox - W / 2 + 0.35, 8.2, 10)
  clockG.rotation.y = Math.PI / 2
  g.add(clockG)
  put(clockG, new CylinderGeometry(1.2, 1.2, 0.2, 28), GOLD(), 0, 0, 0, false).rotation.x = Math.PI / 2
  put(clockG, new CylinderGeometry(1.04, 1.04, 0.22, 28), flat('#fffbe8'), 0, 0, 0.02, false).rotation.x = Math.PI / 2
  put(clockG, new BoxGeometry(0.07, 0.75, 0.05), std('#111'), 0.2, 0.25, 0.18, false).rotation.z = -0.5
  const st1 = textPlane('STAGE 1', 2.6, 1.4, { bg: '#0a0a0a', fg: '#ffffff', border: '#444', size: 90, glow: 0.25 })
  st1.position.set(ox - W / 2 + 0.34, 7.0, 6)
  st1.rotation.y = Math.PI / 2
  g.add(st1)
  const onair = textPlane('ON AIR', 2.2, 0.8, { bg: '#7a0d1c', fg: '#ff4d4d', border: '#ff4d4d', size: 80, glow: 0.9 })
  onair.position.set(ox - W / 2 + 0.34, 9.6, -2)
  onair.rotation.y = Math.PI / 2
  g.add(onair)
  const exit = textPlane('EXIT', 1.6, 0.6, { bg: '#7a0d1c', fg: '#ffffff', border: '#ffffff', size: 70, glow: 0.9 })
  exit.position.set(ox + W / 2 - 0.34, 6.4, 12)
  exit.rotation.y = -Math.PI / 2
  g.add(exit)
  for (let i = 0; i < 3; i++) {
    const ch = textPlane('CHAMPION SEASON ' + (i + 1), 2.6, 1.8, { bg: '#0f0f12', fg: '#ffe9b0', border: '#e3b13c', size: 40, glow: 0.2 })
    ch.position.set(ox - W / 2 + 0.34, 5.6, -10 - i * 3.6)
    ch.rotation.y = Math.PI / 2
    g.add(ch)
  }
  const glassWin = new Mesh(new PlaneGeometry(11, 6.8), new MeshBasicMaterial({ map: gridGlassTex(), toneMapped: false }))
  glassWin.position.set(ox - 14, 8.6, -D / 2 + 0.34)
  g.add(glassWin)
  put(g, new BoxGeometry(11.4, 0.3, 0.3), flat('#15110e'), ox - 14, 12.1, -D / 2 + 0.3, false)
  glow(g, ox - 14, 8.6, -D / 2 + 2, '#ffd29a', 12, 0.25)

  // stations
  const marble = std('#eee3cf', { roughness: 0.25 })
  const stations = []
  const flames = []
  const copper = std('#d9772a', { metalness: 0.9, roughness: 0.28 })
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c
      const x = ox - 15 + c * 10
      const z = -1 + r * 11
      const s = new Group()
      s.position.set(x, 0, z)
      g.add(s)
      put(s, rbox(5, 1.65, 2.2, 0.05), flat('#6a2a1c', 0.55), 0, 0.83, 0)
      put(s, rbox(5.2, 0.14, 2.4, 0.04), marble, 0, 1.72, 0, false)
      const plaque = textPlane('NEXT CHEF!', 2.4, 0.55, { bg: '#16120f', fg: '#ffe9b0', border: '#16120f', size: 60, glow: 0.2 })
      plaque.position.set(0, 0.85, 1.12)
      s.add(plaque)
      for (const dx of [-1.55, -0.85]) for (const dz of [-0.2, 0.55]) {
        put(s, new TorusGeometry(0.22, 0.04, 6, 16), std('#cfcfd8', { metalness: 0.8 }), dx, 1.8, dz, false).rotation.x = Math.PI / 2
        put(s, new CylinderGeometry(0.07, 0.07, 0.03, 8), std('#111'), dx, 1.8, dz, false)
      }
      put(s, new BoxGeometry(1.1, 0.04, 0.8), std('#111114', { roughness: 0.2 }), 1.3, 1.8, 0.3, false)
      put(s, new CylinderGeometry(0.03, 0.03, 0.55, 6), std('#c8c8d0', { metalness: 0.9 }), 1.3, 2.05, -0.1, false)
      put(s, new TorusGeometry(0.22, 0.03, 6, 10, Math.PI), std('#c8c8d0', { metalness: 0.9 }), 1.3, 2.32, 0.1, false)
      put(s, rbox(1.3, 0.09, 0.8, 0.03), flat('#c98a4b', 0.55), -0.1, 1.84, -0.5, false)
      put(s, new BoxGeometry(0.55, 0.03, 0.18), std('#c8c8d0', { metalness: 0.9 }), 0.1, 1.9, -0.5, false)
      put(s, new CylinderGeometry(0.37, 0.34, 0.45, 14), std('#aab0bb', { metalness: 0.85, roughness: 0.25 }), -1.2, 2.1, 0.3)
      put(s, new CylinderGeometry(0.38, 0.38, 0.05, 14), std('#c3c8d2', { metalness: 0.85, roughness: 0.2 }), -1.2, 2.35, 0.3, false)
      put(s, new CylinderGeometry(0.4, 0.38, 0.1, 16), std('#15151a', { metalness: 0.5, roughness: 0.35 }), 0.3, 1.9, 0.5, false)
      put(s, new BoxGeometry(0.7, 0.05, 0.1), std('#15151a'), 0.9, 1.9, 0.5, false)
      put(s, new CylinderGeometry(0.2, 0.2, 0.45, 10), flat('#efe6d2', 0.5), 2.1, 2.0, -0.7)
      for (let u = 0; u < 5; u++) put(s, new CylinderGeometry(0.02, 0.02, 0.62, 5), flat(['#c98a4b', '#aab0bb', '#7a4b22', '#aab0bb', '#d9772a'][u], 0.4), 2.04 + u * 0.04, 2.35, -0.7, false).rotation.z = (u - 2) * 0.12
      for (let b = 0; b < 3; b++) put(s, new CylinderGeometry(0.07, 0.08, 0.34, 8), flat(['#d9a521', '#e6e6e6', '#b3262e'][b], 0.25), -2.1 + b * 0.2, 2.0, -0.8, false)
      for (let pl = 0; pl < 4; pl++) put(s, new CylinderGeometry(0.3, 0.27, 0.03, 16), flat('#ffffff', 0.25), -0.6, 1.82 + pl * 0.03, 0.2, false)
      put(s, new CylinderGeometry(0.16, 0.2, 0.7, 10), std('#efe6d2', { roughness: 0.6 }), 2.8, 0.35, 1.3)
      for (let d = 0; d < 3; d++) {
        put(s, new BoxGeometry(1.45, 1.15, 0.02), flat('#7a3322', 0.45), -1.6 + d * 1.6, 0.85, 1.1, false)
        put(s, new BoxGeometry(1.25, 0.95, 0.025), flat('#6a2a1c', 0.5), -1.6 + d * 1.6, 0.85, 1.105, false)
        put(s, new CylinderGeometry(0.025, 0.025, 0.3, 6), GOLD(), -1.6 + d * 1.6 + (d === 1 ? 0.6 : d === 0 ? 0.6 : -0.6), 1.05, 1.15, false)
      }
      put(s, new BoxGeometry(0.5, 0.55, 0.03), flat(idx % 2 ? '#c8222a' : '#2a5ab0', 0.9), -2.3, 1.42, 1.13, false)
      put(s, new BoxGeometry(0.5, 0.06, 0.03), flat('#ffffff', 0.9), -2.3, 1.62, 1.14, false)
      put(s, new BoxGeometry(0.3, 0.45, 0.25), flat('#8a5a30', 0.6), 1.9, 2.05, -0.1)
      for (let q = 0; q < 3; q++) put(s, new BoxGeometry(0.05, 0.2, 0.03), std('#111'), 1.8 + q * 0.1, 2.34, -0.1, false)
      put(s, new CylinderGeometry(0.16, 0.12, 0.2, 10), flat('#b0522a', 0.7), -2.3, 1.9, -0.7)
      put(s, new IcosahedronGeometry(0.2, 0), flat('#3f9a4c', 0.8, { flatShading: true }), -2.3, 2.08, -0.7, false)
      const fl = new Group()
      fl.visible = false
      for (const dx of [-1.55, -0.85]) for (const dz of [-0.2, 0.55]) {
        const f = put(fl, new ConeGeometry(0.16, 0.34, 6), neon('#ff8a2a', 2.6), dx, 1.98, dz, false)
        f.userData.base = f.position.y
      }
      s.add(fl)
      flames.push(fl)
      const rack = new Group()
      rack.position.set(0, 6.3, 0)
      s.add(rack)
      put(rack, new BoxGeometry(4.4, 0.1, 0.12), std('#1a1a1e'), 0, 0, 0, false)
      for (const dx of [-2.1, 2.1]) put(rack, new CylinderGeometry(0.015, 0.015, 7, 4), std('#222'), dx, 3.5, 0, false)
      for (let k = 0; k < 6; k++) {
        const pan = new Group()
        pan.position.set(-1.8 + k * 0.72, -0.15, 0)
        rack.add(pan)
        put(pan, new CylinderGeometry(0.03, 0.03, 0.5, 4), std('#222'), 0, 0.2, 0, false)
        put(pan, new CylinderGeometry(0.34, 0.3, 0.1, 16), copper, 0, -0.35, 0)
      }
      const num = new Mesh(new PlaneGeometry(1.0, 1.1), new MeshStandardMaterial({ map: signTex(String(idx + 1), { w: 128, h: 140, bg: '#e8651a', fg: '#ffffff', border: '#7a2a05', size: 100 }), emissive: '#fff', emissiveIntensity: 0.3 }))
      num.material.emissiveMap = num.material.map
      num.position.set(0, 5.1, 1.3)
      s.add(num)
      put(s, new CylinderGeometry(0.015, 0.015, 3.2, 4), std('#222'), -0.4, 6.7, 1.3, false)
      put(s, new CylinderGeometry(0.015, 0.015, 3.2, 4), std('#222'), 0.4, 6.7, 1.3, false)
      // oven window on the middle door (the BAKE spot)
      put(s, new BoxGeometry(0.9, 0.45, 0.03), std('#1a0f0a', { roughness: 0.1, metalness: 0.3, emissive: '#ff7a1a', emissiveIntensity: 0.25 }), 0, 0.95, 1.13, false)
      solidBox(2.5, 0.9, 1.1, x, 0.9, z)
      stations.push({
        x,
        z,
        idx,
        parts: {
          board: { x: x - 0.1, y: 1.9, z: z - 0.5 },
          pan: { x: x + 0.3, y: 2.0, z: z + 0.5 },
          oven: { x, y: 1.0, z: z + 1.15 },
          pot: { x: x - 1.2, y: 2.4, z: z + 0.3 },
          season: { x: x - 1.9, y: 2.2, z: z - 0.8 },
          plate: { x: x - 0.6, y: 1.9, z: z + 0.2 },
        },
      })
    }
  }

  // pantry
  const px = ox + 22.5
  const awn = new Mesh(new BoxGeometry(6.2, 0.15, 36), new MeshStandardMaterial({ map: stripeTex('#2f5aa8', '#ffffff', 14), roughness: 0.9 }))
  awn.position.set(px + 0.2, 5.4, 1)
  awn.rotation.z = -0.16
  awn.castShadow = true
  g.add(awn)
  for (let z = -15; z <= 15; z += 6) put(g, new BoxGeometry(6.2, 0.4, 0.5), flat('#e8d2a0', 0.7), px + 0.2, 4.6, z, false)
  for (const z of [-16, 0, 16]) {
    put(g, new BoxGeometry(0.7, 5.2, 0.7), cream, px - 3, 2.6, z)
    solidBox(0.4, 2.6, 0.4, px - 3, 2.6, z)
  }
  const pantrySign = textPlane('PANTRY', 5.5, 1.5, { bg: '#1f6b3a', fg: '#ffffff', border: '#e3b13c', size: 110, glow: 0.3 })
  pantrySign.position.set(px - 3.4, 7.2, 0)
  pantrySign.rotation.y = -Math.PI / 2
  g.add(pantrySign)
  const shelfBottles = new InstancedMesh(new CylinderGeometry(0.1, 0.12, 0.6, 8), new MeshStandardMaterial({ roughness: 0.25 }), 3 * 36)
  const jars = new InstancedMesh(new SphereGeometry(0.2, 10, 8), std('#f4f1e8', { roughness: 0.2, emissive: '#fff2c8', emissiveIntensity: 0.5 }), 36)
  const dummy = new Object3D()
  const bcol = ['#d62a2a', '#e8c82a', '#3aa655', '#4a1a14']
  for (let t = 0; t < 3; t++) {
    put(g, new BoxGeometry(0.8, 0.1, 36), flat('#14402a', 0.6), ox + 27.3, 2.8 + t * 1.5, 0)
    for (let k = 0; k < 36; k++) {
      dummy.position.set(ox + 27.2, 3.2 + t * 1.5, -17.5 + k)
      dummy.updateMatrix()
      shelfBottles.setMatrixAt(t * 36 + k, dummy.matrix)
      shelfBottles.setColorAt(t * 36 + k, new Color(bcol[(k * 3 + t) % 4]))
    }
  }
  for (let k = 0; k < 36; k++) {
    dummy.position.set(ox + 27.2, 1.55, -17.5 + k)
    dummy.updateMatrix()
    jars.setMatrixAt(k, dummy.matrix)
  }
  g.add(shelfBottles, jars)
  // [sign, produce visual (crateProduce cat)]
  const CATS = [['CARBS', 7], ['SAUCES', 4], ['FRUIT', 3], ['GRAINS', 1], ['BAKING', 6], ['GARNISH', 5], ['VEG', 2]]
  const crates = []
  const shelf = (name, vis, z, base, cold) => {
    put(g, rbox(3.4, 1.0, 3.8, 0.04), base, px, 0.5, z)
    for (let k = 0; k < 3; k++) {
      const cz = z - 1.1 + k * 1.1
      put(g, rbox(1.4, 0.45, 0.95, 0.03), flat('#b98250', 0.75), px - 0.4, 1.22, cz)
      for (const [dx, dz] of [[-1.05, cz - 0.45], [-1.05, cz + 0.45], [0.25, cz - 0.45], [0.25, cz + 0.45]]) put(g, new BoxGeometry(0.08, 0.5, 0.08), flat('#8a5a30', 0.8), px + dx, 1.22, dz, false)
      crateProduce(g, vis, k, px - 1.0, 1.46, cz)
    }
    const sg = textPlane(name, 3.2, 0.9, cold ? { bg: '#10243a', fg: '#9be4ff', border: '#9be4ff', size: 80, glow: 0.8 } : { bg: '#0a0a0a', fg: '#ffffff', border: '#444', size: 80, glow: 0.35 })
    sg.position.set(px - 1.75, 3.2, z)
    sg.rotation.y = -Math.PI / 2
    g.add(sg)
    for (const dz of [-1.5, 1.5]) put(g, new CylinderGeometry(0.02, 0.02, 1.3, 4), std('#222'), px - 1.75, 4.1, z + dz, false)
    solidBox(1.7, 0.6, 1.9, px, 0.6, z)
    crates.push({ id: name.toLowerCase(), name, x: px - 2.4, z, cold: !!cold })
  }
  CATS.forEach(([name, vis], i) => shelf(name, vis, -11 + i * 4.9, flat('#14402a', 0.6), false))
  // COLD ROOM: the proteins, in a frosted bay by the cold-room door (back corner), apart from the pantry
  shelf('PROTEIN', 0, -18.6, std('#cfe6f2', { roughness: 0.2, metalness: 0.4 }), true)
  put(g, new BoxGeometry(3.9, 2.6, 0.08), new MeshStandardMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }), px - 0.1, 1.3, -16.4, false)
  put(g, new BoxGeometry(3.9, 0.08, 4.4), neon('#9be4ff', 1.2), px - 0.1, 2.62, -18.6, false)
  const coldLight = new PointLight('#9be4ff', 18, 7, 2)
  coldLight.position.set(px, 3, -18.6)
  g.add(coldLight)
  const cold = new Group()
  cold.position.set(ox + W / 2 - 0.35, 0, -19)
  cold.rotation.y = -Math.PI / 2
  g.add(cold)
  put(cold, new BoxGeometry(2.6, 3.8, 0.3), std('#c9d2d8', { metalness: 0.7, roughness: 0.3 }), 0, 1.9, 0)
  put(cold, new BoxGeometry(0.1, 0.8, 0.14), std('#333'), 0.9, 1.8, 0.2, false)
  const cs = textPlane('COLD ROOM', 2.8, 0.7, { bg: '#10243a', fg: '#9be4ff', border: '#9be4ff', size: 70, glow: 0.8 })
  cs.position.set(0, 4.4, 0.2)
  cold.add(cs)

  // judges' end
  const jz = -D / 2 + 3.2
  put(g, new BoxGeometry(28, 0.3, 7), flat('#2a1810', 0.5), ox, 0.15, -D / 2 + 4)
  solidBox(14, 0.15, 3.5, ox, 0.15, -D / 2 + 4)
  const mt = marbleTex()
  mt.repeat.set(3, 1)
  put(g, rbox(19, 1.15, 1.7, 0.05), new MeshStandardMaterial({ map: mt, roughness: 0.12, metalness: 0.25 }), ox, 0.9, jz)
  put(g, new BoxGeometry(19.1, 0.05, 1.75), GOLD(), ox, 1.5, jz, false)
  put(g, new BoxGeometry(19.1, 0.05, 1.75), GOLD(), ox, 0.4, jz, false)
  const jsign = textPlane('JUDGES ONLY', 2.6, 0.6, { bg: '#0a0a0a', fg: '#ffe9b0', border: '#e3b13c', size: 60, glow: 0.4 })
  jsign.position.set(ox + 6.5, 1.0, jz + 0.9)
  g.add(jsign)
  for (const jx of [-5, 0, 5]) {
    put(g, new CylinderGeometry(0.4, 0.36, 0.04, 18), flat('#ffffff', 0.2), ox + jx, 1.55, jz + 0.1, false)
    put(g, new BoxGeometry(0.3, 0.04, 0.3), flat('#fff', 0.6), ox + jx + 0.6, 1.55, jz + 0.3, false)
    put(g, new CylinderGeometry(0.04, 0.04, 0.3, 8), std('#c8c8d0', { metalness: 0.9 }), ox + jx - 0.6, 1.7, jz + 0.4, false)
  }
  for (const [bx2, cols] of [[-2.6, ['#e8d23a', '#8fd13a']], [2.6, ['#e8452a', '#4fb25a']]]) {
    const bowl = put(g, new SphereGeometry(0.42, 14, 8, 0, 6.28, 0, Math.PI / 2), flat('#f6f2e8', 0.3, { side: DoubleSide }), ox + bx2, 1.82, jz, false)
    bowl.rotation.x = Math.PI
    for (let q = 0; q < 5; q++) put(g, new IcosahedronGeometry(0.15, 0), flat(cols[q % 2], 0.5, { flatShading: true }), ox + bx2 + rnd(-0.2, 0.2), 1.62 + rnd(0, 0.2), jz + rnd(-0.2, 0.2), false)
  }
  for (const cx of [-7.8, 7.8]) {
    put(g, new CylinderGeometry(0.4, 0.4, 0.05, 16), flat('#ffffff', 0.2), ox + cx, 1.55, jz, false)
    put(g, new SphereGeometry(0.4, 14, 8, 0, 6.28, 0, Math.PI / 2), std('#b97a3a', { metalness: 0.9, roughness: 0.25 }), ox + cx, 1.58, jz, false)
  }
  const neonTex = liveTex(1024, 256, (c, Wd, Hd) => {
    c.fillStyle = '#3a0e0e'
    c.fillRect(0, 0, Wd, Hd)
    c.shadowColor = '#ffb03a'
    c.shadowBlur = 40
    c.fillStyle = '#ffd88a'
    c.font = '700 150px Fredoka, "Arial Black", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('NEXT CHEF!', Wd / 2, Hd / 2 + 6)
  })
  const nsign = new Mesh(new PlaneGeometry(15, 3.75), new MeshStandardMaterial({ map: neonTex, emissiveMap: neonTex, emissive: '#fff', emissiveIntensity: 1.4 }))
  nsign.position.set(ox, 7.6, -D / 2 + 0.34)
  g.add(nsign)
  glow(g, ox, 7.6, -D / 2 + 1.5, '#ffb050', 18, 0.4)
  const s1 = textPlane('STAGE 1', 3.4, 2, { bg: '#0a0a0a', fg: '#ffffff', border: '#555', size: 100, glow: 0.4 })
  s1.position.set(ox - 11, 7.6, -D / 2 + 0.34)
  g.add(s1)
  const live = textPlane('● LIVE', 3.4, 1.4, { bg: '#1a0a0a', fg: '#ff2a2a', border: '#ff2a2a', size: 100, glow: 1.2 })
  live.position.set(ox + 11, 7.6, -D / 2 + 0.34)
  g.add(live)
  const winners = textPlane('WINNERS', 3, 0.6, { bg: '#e3b13c', fg: '#1a1208', border: '#e3b13c', size: 60, glow: 0.3 })
  winners.position.set(ox - 9, 3.8, -D / 2 + 0.34)
  g.add(winners)
  for (const bx2 of [-10, 10]) {
    put(g, new CylinderGeometry(0.55, 0.42, 0.7, 12), flat('#b0522a', 0.7), ox + bx2, 0.65, -D / 2 + 2.2)
    put(g, new CylinderGeometry(0.06, 0.1, 1.2, 6), flat('#5a3a22'), ox + bx2, 1.5, -D / 2 + 2.2, false)
    for (const [dx, dy, sc] of [[0, 2.3, 0.7], [0.45, 2.0, 0.5], [-0.4, 2.1, 0.55]]) put(g, new IcosahedronGeometry(sc, 0), flat('#4f6a2a', 0.8, { flatShading: true }), ox + bx2 + dx, dy, -D / 2 + 2.2)
    solidBox(0.5, 1, 0.5, ox + bx2, 1, -D / 2 + 2.2)
  }
  const gc = new Mesh(new CircleGeometry(1.35, 32), flat('#e8a21c', 0.35, { metalness: 0.4, emissive: '#6a3d00', emissiveIntensity: 0.4 }))
  gc.rotation.x = -Math.PI / 2
  gc.position.set(ox, 0.34, jz + 3.6)
  g.add(gc)

  // windows with light shafts on the front wall, hanging herbs + ivy along the pantry awning
  for (const wx of [-20, -7, 7, 20]) archWindow(g, ox + wx, 7.4, D / 2 - 0.3, Math.PI)
  const leafMat = flat('#3f9d52', 0.9, { flatShading: true })
  for (let z = -16; z <= 16; z += 1.5) {
    for (let k = 0; k < 4 + Math.floor(rnd(0, 4)); k++) put(g, new IcosahedronGeometry(0.16, 0), leafMat, px - 3.0 + rnd(-0.1, 0.1), 4.45 - k * 0.22, z + rnd(-0.2, 0.2), false)
  }
  for (let z = -15; z <= 15; z += 3) {
    put(g, new CylinderGeometry(0.01, 0.01, 0.9, 4), std('#8a6a3a'), px - 2.6, 4.0, z, false)
    for (let q = 0; q < 6; q++) put(g, new ConeGeometry(0.06, 0.36, 5), flat(['#4fae52', '#6bbf4a', '#9bd35a'][q % 3], 0.8), px - 2.6 + (q - 2.5) * 0.04, 3.4 - (q % 2) * 0.08, z + (q - 2.5) * 0.04, false)
  }
  // judges: leather chairs, nameplates, notepads, water glasses, warm under-table LED, uplights on the brick
  const JN = ['MATEO', 'PRIYA', 'BLAKE']
  ;[-5, 0, 5].forEach((jx, i) => {
    const ch = new Group()
    ch.position.set(ox + jx, 0.3, jz - 2.1)
    g.add(ch)
    put(ch, rbox(1.1, 0.2, 1.0, 0.07), flat('#3a1810', 0.4), 0, 0.7, 0)
    put(ch, rbox(1.1, 1.6, 0.2, 0.08), flat('#3a1810', 0.4), 0, 1.5, -0.45)
    for (let q = 0; q < 4; q++) put(ch, new SphereGeometry(0.035, 6, 5), GOLD(), -0.4 + q * 0.27, 2.05, -0.34, false)
    put(ch, new CylinderGeometry(0.06, 0.06, 0.7, 6), std('#1a1a1e', { metalness: 0.6 }), 0, 0.35, 0, false)
    put(ch, new CylinderGeometry(0.4, 0.4, 0.06, 8), std('#1a1a1e', { metalness: 0.6 }), 0, 0.03, 0, false)
    const np = textPlane(JN[i], 0.9, 0.28, { bg: '#e3b13c', fg: '#1a1208', border: '#e3b13c', size: 60, glow: 0.4 })
    np.position.set(ox + jx, 1.62, jz + 0.88)
    np.rotation.x = -0.55
    g.add(np)
    put(g, rbox(0.4, 0.03, 0.55, 0.01), flat('#f6f2e8', 0.8), ox + jx - 1.1, 1.56, jz + 0.15, false).rotation.y = 0.2
    put(g, new CylinderGeometry(0.012, 0.012, 0.28, 5), std('#111'), ox + jx - 0.95, 1.6, jz + 0.15, false).rotation.z = 1.4
    put(g, new CylinderGeometry(0.1, 0.07, 0.24, 10, 1, true), std('#e8f4ff', { transparent: true, opacity: 0.45, roughness: 0.05, side: DoubleSide }), ox + jx + 1.0, 1.68, jz + 0.2, false)
    glow(g, ox + jx, 6, -D / 2 + 0.9, '#ffcf8a', 5, 0.32)
    const cone = new Mesh(new ConeGeometry(2.4, 10, 20, 1, true), new MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.045, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
    cone.position.set(ox + jx, 6.4, jz + 0.5)
    g.add(cone)
  })
  put(g, new BoxGeometry(18.6, 0.06, 0.06), neon('#ffb35a', 1.8), ox, 0.34, jz + 0.88, false)
  put(g, new BoxGeometry(18.6, 0.05, 0.05), neon('#ffb35a', 1.6), ox, 1.46, jz + 0.88, false)

  // THE PASS: where chefs hand their plated dish over to the judges
  const passZ = -12.4
  const passX = ox + 6.5 // off to the side so it never blocks the judging shot
  put(g, rbox(5, 1.3, 1.2, 0.05), std('#c9ced6', { metalness: 0.85, roughness: 0.25 }), passX, 0.65, passZ)
  put(g, new BoxGeometry(5.2, 0.08, 1.4), std('#e9edf2', { metalness: 0.9, roughness: 0.15 }), passX, 1.34, passZ, false)
  for (const dx of [-1.6, 0, 1.6]) {
    put(g, new CylinderGeometry(0.03, 0.03, 1.4, 5), std('#222'), passX + dx, 2.1, passZ, false)
    put(g, new ConeGeometry(0.35, 0.3, 12, 1, true), std('#b3262e', { side: DoubleSide }), passX + dx, 2.75, passZ, false)
    put(g, new SphereGeometry(0.12, 8, 6), neon('#ffb35a', 2.2), passX + dx, 2.62, passZ, false)
  }
  const passSign = textPlane('THE PASS', 2.4, 0.55, { bg: '#16120f', fg: '#ffe9b0', border: '#e3b13c', size: 64, glow: 0.4 })
  passSign.position.set(passX, 0.75, passZ + 0.62)
  g.add(passSign)
  solidBox(2.5, 0.65, 0.6, passX, 0.65, passZ)
  // fire extinguishers on the two front pillars (grease fire)
  const extinguishers = []
  for (const ex of [-10, 10]) {
    const e = new Group()
    e.position.set(ox + ex, 0, 5.05)
    g.add(e)
    put(e, new CylinderGeometry(0.2, 0.2, 0.85, 12), std('#d8202a', { roughness: 0.35 }), 0, 0.75, 0)
    put(e, new SphereGeometry(0.2, 12, 6, 0, 6.28, 0, Math.PI / 2), std('#d8202a', { roughness: 0.35 }), 0, 1.17, 0, false)
    put(e, new CylinderGeometry(0.05, 0.05, 0.18, 6), std('#222'), 0, 1.38, 0, false)
    put(e, new BoxGeometry(0.28, 0.05, 0.08), std('#222'), 0.08, 1.46, 0, false)
    put(e, new CylinderGeometry(0.025, 0.025, 0.5, 5), std('#222'), 0.22, 1.2, 0.05, false).rotation.z = 0.3
    put(e, new BoxGeometry(0.3, 0.3, 0.02), flat('#ffffff', 0.5), 0, 0.8, 0.2, false)
    extinguishers.push({ x: ox + ex, z: 5.05, mesh: e })
  }

  // lighting
  for (const jx of [-5, 0, 5]) {
    const sp = new SpotLight('#fff1d4', 520, 36, 0.5, 0.7, 2)
    sp.position.set(ox + jx * 0.6, 11, -D / 2 + 12)
    sp.target.position.set(ox + jx, 1.6, -D / 2 + 4.6)
    g.add(sp, sp.target)
  }
  for (const [x, z] of [[-16, 12], [16, 12], [-16, -2], [16, -2], [0, 6], [0, -12]]) {
    const l = new PointLight('#ffe9c8', 60, 36, 2)
    l.position.set(ox + x, 10, z)
    g.add(l)
  }

  // balcony
  const bx = ox - 25.2
  put(g, new BoxGeometry(5.4, 0.4, 28), flat('#7a3a1e', 0.45), bx, 3.3, 0)
  solidBox(2.7, 0.2, 14, bx, 3.3, 0)
  put(g, new BoxGeometry(0.16, 0.12, 28), GOLD(), bx + 2.6, 4.6, 0, false)
  for (let z = -13.5; z <= 13.5; z += 0.9) put(g, new CylinderGeometry(0.03, 0.03, 0.9, 5), GOLD(), bx + 2.6, 4.1, z, false)
  solidBox(0.1, 0.8, 14, bx + 2.7, 4.3, 0)
  for (const z of [-12, -6, 0, 6]) {
    put(g, new BoxGeometry(0.8, H - 0.6, 0.8), cream, bx + 2.7, (H - 0.6) / 2, z)
    solidBox(0.4, (H - 0.6) / 2, 0.4, bx + 2.7, (H - 0.6) / 2, z)
  }
  for (let z = -13; z <= 13; z += 1.5) {
    for (const cx of [-1.3, -0.1]) {
      put(g, rbox(0.9, 0.14, 0.9, 0.04), flat('#b3121e', 0.7), bx + cx, 3.95, z, false)
      put(g, rbox(0.14, 0.9, 0.9, 0.04), flat('#b3121e', 0.7), bx + cx - 0.4, 4.4, z, false)
      for (const [lx, lz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) put(g, new BoxGeometry(0.06, 0.4, 0.06), flat('#3a1d12'), bx + cx + lx, 3.7, z + lz, false)
    }
  }
  const bsign = textPlane('THE BALCONY', 9, 1.8, { bg: '#0a0a0a', fg: '#e3b13c', border: '#e3b13c', size: 100, glow: 0.3 })
  bsign.position.set(ox - W / 2 + 0.34, 7.2, 6)
  bsign.rotation.y = Math.PI / 2
  g.add(bsign)
  const ramp = put(g, rbox(4, 0.25, 7.83, 0.04), flat('#7a3a1e', 0.5), bx, 1.75, 17.5)
  ramp.rotation.x = 0.4636
  for (const sx of [-2, 2]) put(g, new BoxGeometry(0.1, 0.9, 7.8), GOLD(), bx + sx, 2.3, 17.5, false).rotation.x = 0.4636
  addFixed(RAPIER.ColliderDesc.cuboid(2, 0.125, 3.915), { x: bx, y: 1.75, z: 17.5 }, { x: Math.sin(0.4636 / 2), y: 0, z: 0, w: Math.cos(0.4636 / 2) }, { friction: 0.9 })
  const bl = new PointLight('#ffd9a0', 70, 22, 2)
  bl.position.set(bx, 6.5, 0)
  g.add(bl)

  let cookingOn = false
  return {
    root: g,
    stations,
    crates,
    judgeZ: -D / 2 + 5,
    balcony: { x: bx, y: 3.5, z: 12 },
    judgeTable: { x: ox, z: jz },
    pass: { x: passX, z: passZ, y: 1.4 },
    pantry: { x: px - 2.4, z: 3 },
    coldRoom: { x: px - 2.4, z: -18.6 },
    extinguishers,
    setCooking(on) {
      cookingOn = on
      flames.forEach((f, i) => (f.visible = on && (i === 1 || i % 3 === 0)))
    },
    update(t) {
      if (!cookingOn) return
      flames.forEach((f, i) => {
        if (!f.visible) return
        f.children.forEach((c, k) => {
          const w = 0.8 + Math.sin(t * 14 + i * 3 + k * 1.7) * 0.25
          c.scale.set(w, 0.8 + Math.sin(t * 17 + k) * 0.35, w)
        })
      })
    },
  }
}

export function buildStages(scene) {
  return { hold: buildHolding(scene), corr: buildCorridor(scene), kitchen: buildKitchen(scene) }
}
