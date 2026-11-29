import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, ConeGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { CHARACTER_COLORS } from '../config.js'
import { buildDefaultCharacter } from '../avatar/character.js'

// A detailed blocky chef built on the shared rig: rounded limbs, a painted face (eyes with
// highlights, brows, mouth, blush), hair styles, a double-breasted coat with buttons, apron,
// belt, cuffs, hands and shoes. Rig bone names are untouched so the animator and hats still work.
const hex = (c) => new Color(c).getHex()
const SKIN_H = hex(CHARACTER_COLORS.skin)
const HAIR_H = hex(CHARACTER_COLORS.hair)
const SUIT_H = hex(CHARACTER_COLORS.suit)
const pick = (a) => a[Math.floor(Math.random() * a.length)]

const mats = new Map()
const mat = (color, extra = {}) => {
  const key = color + JSON.stringify(extra)
  if (!mats.has(key)) mats.set(key, new MeshStandardMaterial({ color, roughness: 0.7, ...extra }))
  return mats.get(key)
}
const roundedCache = new Map()
function rounded(p) {
  const k = [p.width, p.height, p.depth].map((v) => v.toFixed(2)).join('x')
  if (!roundedCache.has(k)) roundedCache.set(k, new RoundedBoxGeometry(p.width, p.height, p.depth, 3, Math.min(0.16, Math.min(p.width, p.height, p.depth) * 0.22)))
  return roundedCache.get(k)
}
const part = (geo, material, x, y, z) => {
  const m = new Mesh(geo, material)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}
const shade = (c, k) => '#' + new Color(c).multiplyScalar(k).getHexString()

// --- faces -----------------------------------------------------------------------------------
const faceCache = new Map()
function faceTexture(style, eye) {
  const key = style + eye
  if (faceCache.has(key)) return faceCache.get(key)
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  g.clearRect(0, 0, 256, 256)
  // blush
  g.fillStyle = 'rgba(255,110,120,0.28)'
  for (const x of [58, 198]) {
    g.beginPath()
    g.ellipse(x, 158, 22, 12, 0, 0, 6.28)
    g.fill()
  }
  // eyes
  for (const x of [88, 168]) {
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.ellipse(x, 120, 17, 22, 0, 0, 6.28)
    g.fill()
    g.fillStyle = eye
    g.beginPath()
    g.ellipse(x + 1, 123, 11, 15, 0, 0, 6.28)
    g.fill()
    g.fillStyle = '#10121a'
    g.beginPath()
    g.ellipse(x + 1, 124, 6.5, 9, 0, 0, 6.28)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(x + 5, 116, 4, 0, 6.28)
    g.fill()
    g.beginPath()
    g.arc(x - 3, 131, 2, 0, 6.28)
    g.fill()
    g.strokeStyle = 'rgba(30,20,20,0.9)'
    g.lineWidth = 4
    g.beginPath()
    g.ellipse(x, 120, 17, 22, 0, Math.PI * 1.1, Math.PI * 1.9)
    g.stroke()
  }
  // brows
  g.strokeStyle = 'rgba(40,25,15,0.85)'
  g.lineWidth = 7
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(68, 84 + (style === 'smirk' ? 4 : 0))
  g.quadraticCurveTo(88, 74, 108, 82)
  g.moveTo(148, 82)
  g.quadraticCurveTo(168, 72 - (style === 'smirk' ? 6 : 0), 188, 84)
  g.stroke()
  // mouth
  g.strokeStyle = '#6b2a2a'
  g.fillStyle = '#6b2020'
  g.lineWidth = 6
  g.beginPath()
  if (style === 'open') {
    g.ellipse(128, 188, 24, 18, 0, 0, Math.PI)
    g.fill()
    g.fillStyle = '#f26b78'
    g.beginPath()
    g.ellipse(128, 200, 13, 7, 0, 0, Math.PI)
    g.fill()
  } else if (style === 'smirk') {
    g.moveTo(100, 188)
    g.quadraticCurveTo(130, 204, 164, 180)
    g.stroke()
  } else {
    g.moveTo(98, 182)
    g.quadraticCurveTo(128, 212, 158, 182)
    g.stroke()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  faceCache.set(key, t)
  return t
}

const HAIR_STYLES = ['short', 'long', 'bun', 'spiky', 'fringe']
const SHOES = ['#1b1b22', '#f2f2f2', '#3b2a1e', '#c2262e']

export function buildChef(look = {}) {
  const c = {
    skin: look.skin ?? '#f2c79a',
    hair: look.hair ?? '#4a2f1c',
    top: look.top ?? '#2f6fd0',
    pants: look.pants ?? '#222630',
    eye: look.eye ?? pick(['#5b3a1e', '#2d6bd0', '#2f8a4a', '#6b6f7a']),
    style: look.style ?? pick(HAIR_STYLES),
    mouth: look.mouth ?? pick(['smile', 'smile', 'open', 'smirk']),
    apron: look.apron ?? Math.random() < 0.3,
    apronColor: look.apronColor ?? pick(['#f4f4f4', '#d64545', '#2a4a8a', '#2f2f35']),
    coat: look.coat ?? false,
    beard: look.beard ?? false,
    glasses: look.glasses ?? false,
    shoe: look.shoe ?? pick(SHOES),
  }
  const avatar = buildDefaultCharacter()
  // recolour + round the shared geometry
  avatar.traverse((o) => {
    if (!o.isMesh) return
    const h = o.material.color.getHex()
    let col
    if (h === SKIN_H) col = c.skin
    else if (h === HAIR_H) col = c.hair
    else if (h === SUIT_H) col = o.parent?.name?.startsWith('Leg') ? c.pants : c.top
    else return
    o.material = mat(col, col === c.hair ? { roughness: 0.55 } : {})
    if (o.geometry.type === 'BoxGeometry') o.geometry = rounded(o.geometry.parameters)
  })
  const n = avatar.nodes
  const neck = n.Neck1
  const spine = n.Spine1
  // face
  const face = new Mesh(new PlaneGeometry(1.25, 1.25), new MeshStandardMaterial({ map: faceTexture(c.mouth, c.eye), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }))
  face.position.set(0, 0.82, 0.81)
  neck.add(face)
  // ears + nose
  for (const x of [-0.82, 0.82]) neck.add(part(new SphereGeometry(0.17, 8, 6), mat(c.skin), x, 0.78, 0))
  const nose = part(new SphereGeometry(0.1, 8, 6), mat(shade(c.skin, 0.93)), 0, 0.68, 0.84)
  neck.add(nose)
  // hair styles
  const hairM = mat(c.hair, { roughness: 0.55 })
  if (c.style === 'long') {
    neck.add(part(new RoundedBoxGeometry(1.85, 1.9, 0.35, 2, 0.1), hairM, 0, 0.5, -0.72))
    for (const x of [-0.86, 0.86]) neck.add(part(new RoundedBoxGeometry(0.22, 1.5, 0.95, 2, 0.08), hairM, x, 0.55, -0.12))
  } else if (c.style === 'bun') {
    neck.add(part(new SphereGeometry(0.46, 12, 10), hairM, 0, 1.95, -0.25))
    neck.add(part(new CylinderGeometry(0.2, 0.2, 0.15, 8), mat('#d64545'), 0, 1.58, -0.25))
  } else if (c.style === 'spiky') {
    for (let i = 0; i < 7; i++) {
      const s = part(new ConeGeometry(0.22, 0.7, 5), hairM, -0.65 + i * 0.22, 1.72, ((i % 2) - 0.5) * 0.5)
      s.rotation.z = (i - 3) * -0.12
      neck.add(s)
    }
  } else if (c.style === 'fringe') {
    neck.add(part(new RoundedBoxGeometry(1.7, 0.3, 0.32, 2, 0.08), hairM, 0, 1.32, 0.74))
  }
  if (c.beard) neck.add(part(new RoundedBoxGeometry(1.0, 0.5, 0.4, 2, 0.12), hairM, 0, 0.22, 0.62))
  if (c.beard) neck.add(part(new RoundedBoxGeometry(0.55, 0.1, 0.12, 2, 0.04), hairM, 0, 0.52, 0.86)) // moustache
  if (c.glasses) {
    const gm = mat('#16161c', { metalness: 0.6, roughness: 0.3 })
    for (const x of [-0.3, 0.3]) neck.add(part(new TorusGeometry(0.2, 0.035, 6, 14), gm, x, 0.84, 0.87))
    neck.add(part(new BoxGeometry(0.2, 0.04, 0.04), gm, 0, 0.88, 0.87))
  }
  // neckerchief / collar
  neck.add(part(new CylinderGeometry(0.5, 0.55, 0.22, 10), mat(c.coat ? '#ffffff' : shade(c.top, 1.18)), 0, 0.05, 0))
  // torso details
  const white = '#f6f6f6'
  if (c.coat) {
    for (const x of [-0.24, 0.24]) for (let i = 0; i < 4; i++) spine.add(part(new SphereGeometry(0.075, 8, 6), mat('#e9e9ef', { metalness: 0.3, roughness: 0.35 }), x, 0.55 + i * 0.45, 0.36))
    spine.add(part(new BoxGeometry(0.06, 2.3, 0.05), mat(shade(c.top, 0.85)), 0, 1.2, 0.37))
  }
  spine.add(part(new RoundedBoxGeometry(1.42, 0.2, 0.76, 2, 0.06), mat('#1a1410', { roughness: 0.5 }), 0, 0.1, 0)) // belt
  spine.add(part(new BoxGeometry(0.24, 0.2, 0.06), mat('#d8b24a', { metalness: 0.8, roughness: 0.3 }), 0, 0.1, 0.4))
  if (c.apron) {
    spine.add(part(new RoundedBoxGeometry(1.2, 2.2, 0.1, 2, 0.04), mat(c.apronColor, { roughness: 0.85 }), 0, 0.9, 0.38))
    spine.add(part(new RoundedBoxGeometry(0.7, 0.5, 0.06, 2, 0.03), mat(shade(c.apronColor, 0.82)), 0, 0.7, 0.45)) // pocket
    spine.add(part(new BoxGeometry(0.1, 0.9, 0.08), mat(c.apronColor), -0.4, 2.2, 0.3))
    spine.add(part(new BoxGeometry(0.1, 0.9, 0.08), mat(c.apronColor), 0.4, 2.2, 0.3))
  }
  // arms: cuff + hand
  for (const arm of [n.ArmL1, n.ArmR1]) {
    if (!arm) continue
    arm.add(part(new RoundedBoxGeometry(0.74, 0.3, 0.74, 2, 0.08), mat(c.coat ? white : shade(c.top, 1.2)), 0, -1.7, -0.4))
    arm.add(part(new RoundedBoxGeometry(0.62, 0.62, 0.62, 3, 0.16), mat(c.skin), 0, -2.18, -0.4))
  }
  // legs: shoes with soles
  for (const leg of [n.LegL1, n.LegR1]) {
    if (!leg) continue
    leg.add(part(new RoundedBoxGeometry(0.78, 0.5, 1.0, 3, 0.16), mat(c.shoe, { roughness: 0.5 }), 0, -2.18, 0.14))
    leg.add(part(new RoundedBoxGeometry(0.8, 0.12, 1.02, 2, 0.04), mat('#f4f4f4', { roughness: 0.6 }), 0, -2.38, 0.14))
  }
  avatar.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  avatar.nodes = {}
  avatar.traverse((o) => {
    if (o.name) avatar.nodes[o.name] = o
  })
  return avatar
}
