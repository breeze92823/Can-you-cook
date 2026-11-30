import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  ShapeGeometry,
  Sprite,
  SpriteMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
} from 'three'
import { RAPIER, addFixed } from '../physics.js'
import { glow, label, neon, put, solidBox, solidPole, std } from '../propkit.js'
import { paintWaterNormal } from '../textures.js'
import { canvasTex, carpetTex, chevronSprite, glowTex, liveTex, paintFacade, paintPlazaTiles, posterTex, signTex, stripeTex } from './tex.js'

// The hub plaza: a pastel checker square ringed by townhouses, with the Next Chef
// Studios + registration booth to the north, the velvet-rope queue on its red
// carpet, a fountain, trees, benches, lamp posts with string lights and bunting.
export const PLAZA = { minX: -44, maxX: 44, minZ: -42, maxZ: 40 }
export const QUEUE = { x: 0, z0: -33.4, gap: 1.7, max: 15, door: { x: -9, z: -41 }, entrance: { x: 0, z: -3.6 }, boothZ: -36.4 }
export const FOUNTAIN = { x: 12, z: 8, r: 5.4 }
// Free-play stalls by the line (players may leave the carpet while their place is held).
export const PRACTICE_SPOT = { x: -16, z: -25 } // Practice Kitchen: any minigame, no penalty
export const CHALLENGE_SPOT = { x: 16, z: -26 } // Mini Challenges + their leaderboard
export const MARKET_SPOT = { x: -16, z: -12 } // Night Market: daily deals, ingredient of the day, recipe rumours
export const slotPos = (i) => ({ x: QUEUE.x, z: QUEUE.z0 + i * QUEUE.gap })

export const OBSTACLES = [] // circles (x, z, r) the wandering crowd steers around
const ob = (x, z, r) => OBSTACLES.push({ x, z, r })
const DEPTH = 10
const rnd = (a, b) => a + Math.random() * (b - a)

export function buildPlaza(scene, fx) {
  const root = new Group()
  scene.add(root)
  const updaters = []

  // --- ground ---------------------------------------------------------------------
  const tileTex = canvasTex(paintPlazaTiles(), { wrap: true, repeatX: 120 / 8, repeatY: 120 / 8 })
  const ground = new Mesh(new PlaneGeometry(120, 120), new MeshStandardMaterial({ map: tileTex, roughness: 0.55, metalness: 0.0 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  root.add(ground)
  addFixed(RAPIER.ColliderDesc.cuboid(70, 1, 70), { x: 0, y: -1, z: 0 }, null, { friction: 0.9 })

  // --- buildings ---------------------------------------------------------------------
  const SIDES = {
    north: (s) => ({ x: s, z: PLAZA.minZ - DEPTH / 2, rot: 0 }),
    south: (s) => ({ x: s, z: PLAZA.maxZ + DEPTH / 2, rot: Math.PI }),
    west: (s) => ({ x: PLAZA.minX - DEPTH / 2, z: s, rot: Math.PI / 2 }),
    east: (s) => ({ x: PLAZA.maxX + DEPTH / 2, z: s, rot: -Math.PI / 2 }),
  }
  function building(side, s, w, h, o) {
    const p = SIDES[side](s)
    const g = new Group()
    g.position.set(p.x, 0, p.z)
    g.rotation.y = p.rot
    root.add(g)
    const f = paintFacade(w, h, { wall: o.wall, trim: o.trim, ground: o.studio ? 0 : 5, shop: !o.studio, base: o.base, lit: o.lit })
    const front = new MeshStandardMaterial({ map: canvasTex(f.color), emissive: '#ffffff', emissiveMap: canvasTex(f.glow), emissiveIntensity: 0.8, roughness: 0.8 })
    const side_ = std(o.wall ?? '#f3e8d8', { roughness: 0.9 })
    const body = new Mesh(new BoxGeometry(w, h, DEPTH), [side_, side_, std('#cfc4bb'), side_, front, side_])
    body.position.y = h / 2
    body.castShadow = true
    body.receiveShadow = true
    g.add(body)
    const cornice = put(g, new BoxGeometry(w + 0.9, 0.7, DEPTH + 0.9), std(o.trim ?? '#ffffff'), 0, h + 0.1, 0)
    cornice.castShadow = true
    // relief: front pilasters + rooftop units
    for (const sx of [-1, 1]) {
      const pil = put(g, new BoxGeometry(0.9, h, 0.9), std(o.trim ?? '#ffffff', { roughness: 0.8 }), sx * (w / 2 - 0.45), h / 2, DEPTH / 2 + 0.3)
      pil.castShadow = true
      put(g, new BoxGeometry(1.2, 0.4, 1.2), std('#e8e0d4'), sx * (w / 2 - 0.45), 0.2, DEPTH / 2 + 0.3)
      put(g, new BoxGeometry(1.2, 0.4, 1.2), std('#e8e0d4'), sx * (w / 2 - 0.45), h - 0.2, DEPTH / 2 + 0.3)
    }
    for (let k = 0; k < 3; k++) {
      put(g, new BoxGeometry(rnd(1.2, 2.4), rnd(0.9, 1.8), rnd(1.2, 2)), std(['#a8a09a', '#8f8a85', '#b9b2aa'][k]), rnd(-w / 3, w / 3), h + 1.0, rnd(-3, 3))
    }
    put(g, new CylinderGeometry(0.4, 0.5, 2.4, 8), std('#9a5a44', { roughness: 0.95 }), w / 4, h + 1.5, -2)
    solidBox(Math.abs(Math.cos(p.rot)) > 0.5 ? w / 2 : DEPTH / 2, h / 2, Math.abs(Math.cos(p.rot)) > 0.5 ? DEPTH / 2 : w / 2, p.x, h / 2, p.z)
    if (!o.studio) {
      // awning
      const aw = w - 1.6
      const awning = new Mesh(new BoxGeometry(aw, 0.14, 2.8), new MeshStandardMaterial({ map: stripeTex(o.awning[0], o.awning[1], Math.round(aw / 1.2)), roughness: 0.9 }))
      awning.position.set(0, 4.7, DEPTH / 2 + 1.35)
      awning.rotation.x = 0.3
      awning.castShadow = true
      g.add(awning)
      const valance = new Mesh(new BoxGeometry(aw, 0.4, 0.06), new MeshStandardMaterial({ map: stripeTex(o.awning[0], o.awning[1], Math.round(aw / 1.2)), roughness: 0.9 }))
      valance.position.set(0, 4.15, DEPTH / 2 + 2.62)
      g.add(valance)
      // name sign
      const sw = Math.min(w - 3, 11)
      const sign = new Mesh(new PlaneGeometry(sw, sw / 4.2), new MeshStandardMaterial({ map: signTex(o.name, { bg: o.signBg, fg: o.signFg, border: o.signBorder ?? '#e1b64a', w: 1024, h: 244 }), roughness: 0.6, emissive: '#fff', emissiveIntensity: 0.12 }))
      sign.material.emissiveMap = sign.material.map
      sign.position.set(0, 6.4, DEPTH / 2 + 0.12)
      g.add(sign)
    }
    return g
  }

  const B = [
    ['north', -37, 14, 14, { name: 'THE COOKBOOK', wall: '#f2e4cf', awning: ['#2f7d4b', '#ffffff'], signBg: '#143d2a', signFg: '#f6e7b4' }],
    ['north', -22, 16, 15, { name: 'FLEURS', wall: '#e9eaf5', awning: ['#25356b', '#ffffff'], signBg: '#1b2859', signFg: '#ffc7dd' }],
    ['north', 22, 16, 15, { name: 'CHEF SHOP', wall: '#fbf1dd', awning: ['#1b2a5e', '#ffffff'], signBg: '#14214a', signFg: '#ffe27a' }],
    ['north', 37, 14, 17, { name: 'HALL OF FAME', wall: '#f1e0d7', awning: ['#c92b3a', '#ffffff'], signBg: '#4a0f1d', signFg: '#ffe9b0' }],
    ['west', -30, 20, 14, { name: 'THE GREEN ROOM', wall: '#e5efe4', awning: ['#2a7a56', '#ffffff'], signBg: '#103d2c', signFg: '#d6ffc9' }],
    ['west', -10, 20, 16, { name: 'CAFE LUMIERE', wall: '#f6ead9', awning: ['#d9822b', '#ffffff'], signBg: '#3b2111', signFg: '#ffd9a0' }],
    ['west', 10, 20, 14, { name: 'SPARKLE LAUNDRY', wall: '#e7edf7', awning: ['#3b6fd0', '#ffffff'], signBg: '#162c5c', signFg: '#cfe6ff' }],
    ['west', 30, 20, 15, { name: 'POPCORN CO.', wall: '#fff3d8', awning: ['#e4372c', '#ffffff'], signBg: '#6b1111', signFg: '#fff2b8' }],
    ['east', -30, 20, 15, { name: 'BOX OFFICE', wall: '#eee6f0', awning: ['#151515', '#ffffff'], signBg: '#0e0e12', signFg: '#ffffff', signBorder: '#999' }],
    ['east', -10, 20, 14, { name: 'ROTISSERIE', wall: '#f7e6df', awning: ['#c92b3a', '#ffffff'], signBg: '#4a1010', signFg: '#ffe0b0' }],
    ['east', 10, 20, 16, { name: 'KITCHEN FIRE', wall: '#f7ecde', awning: ['#e87a1e', '#ffffff'], signBg: '#401a05', signFg: '#ffcf70' }],
    ['east', 30, 20, 14, { name: "CHEF'S TABLE", wall: '#e8ecf3', awning: ['#243b7a', '#ffffff'], signBg: '#111d46', signFg: '#ffe9a0' }],
    ['south', -36.7, 14.6, 14, { name: 'PIZZA PALACE', wall: '#f6e5d4', awning: ['#c92b3a', '#ffffff'], signBg: '#4a1010', signFg: '#ffe0b0' }],
    ['south', -22, 14.6, 16, { name: 'SUSHI STOP', wall: '#e6eef6', awning: ['#2d4d91', '#ffffff'], signBg: '#102246', signFg: '#d8ecff' }],
    ['south', -7.3, 14.6, 14, { name: 'TACO TOWN', wall: '#fbf0d4', awning: ['#2f9a52', '#ffd23a'], signBg: '#0f3b22', signFg: '#ffe27a' }],
    ['south', 7.3, 14.6, 15, { name: 'THE BISTRO', wall: '#efe3e6', awning: ['#6a2236', '#ffffff'], signBg: '#2e0f19', signFg: '#ffd9e2' }],
    ['south', 22, 14.6, 14, { name: 'DONUT DEPOT', wall: '#f9e4ee', awning: ['#e0559a', '#ffffff'], signBg: '#5a1139', signFg: '#ffe0f0' }],
    ['south', 36.7, 14.6, 16, { name: 'SOUP & CO', wall: '#eaf1e0', awning: ['#7a9a2a', '#ffffff'], signBg: '#2a3a0c', signFg: '#f2ffc8' }],
  ]
  for (const [side, s, w, h, o] of B) building(side, s, w, h, o)

  // --- Next Chef Studios (north, centre) --------------------------------------------------
  const studio = building('north', 0, 28, 25, { studio: true, wall: '#f6efe3', trim: '#ffffff', lit: 0.45 })
  const sz = DEPTH / 2 // local front plane
  // Marquee
  const marqueeTex = signTex('NEXT CHEF', { w: 1024, h: 300, bg: '#0d1330', fg: '#ffe9a0', border: '#fff2c4', bulbs: true, size: 190, stroke: '#a67a1f' })
  const marquee = new Mesh(new BoxGeometry(17, 4.6, 1.2), [std('#0d1330'), std('#0d1330'), std('#0d1330'), std('#0d1330'), new MeshStandardMaterial({ map: marqueeTex, emissiveMap: marqueeTex, emissive: '#ffffff', emissiveIntensity: 1.1 }), std('#0d1330')])
  marquee.position.set(0, 12.5, sz + 0.7)
  marquee.castShadow = true
  studio.add(marquee)
  const studioSign = new Mesh(new PlaneGeometry(14, 2.1), new MeshStandardMaterial({ map: signTex('NEXT CHEF STUDIOS', { w: 1024, h: 154, bg: '#1b2859', fg: '#ffffff', border: '#e1b64a' }), roughness: 0.6 }))
  studioSign.position.set(0, 16.2, sz + 0.1)
  studio.add(studioSign)
  // red/white banners + navy flags up the facade
  for (const x of [-11.5, 11.5]) {
    const banner = new Mesh(new PlaneGeometry(2.6, 9), new MeshStandardMaterial({ map: stripeTex('#c8223a', '#ffffff', 6), roughness: 0.9, side: DoubleSide }))
    banner.material.map.repeat.set(1, 1)
    banner.rotation.z = Math.PI / 2
    banner.rotation.z = 0
    banner.position.set(x, 16.5, sz + 0.14)
    studio.add(banner)
  }
  // posters
  for (const [x, lines, bg, fg] of [
    [-5.8, ['WIN', 'YOUR', 'APRON'], '#fff4d6', '#c91f3a'],
    [5.8, ['TONIGHT', '-', 'THE', 'AUDITIONS'], '#fff4d6', '#9c1d2f'],
  ]) {
    const p = new Mesh(new PlaneGeometry(2.6, 3.9), new MeshStandardMaterial({ map: posterTex(lines, { bg, fg }), roughness: 0.7 }))
    p.position.set(x, 4.6, sz + 0.1)
    studio.add(p)
  }
  // Now calling board
  const callTexState = { n: 789 }
  const callTex = liveTex(512, 300, (g, w, h) => {
    g.fillStyle = '#10204f'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#e8c262'
    g.lineWidth = 10
    g.strokeRect(12, 12, w - 24, h - 24)
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = '700 62px Fredoka, "Arial Black", sans-serif'
    g.fillText('NOW', w / 2, 82)
    g.fillText('CALLING', w / 2, 150)
    g.fillStyle = '#ffe27a'
    g.font = '700 90px Fredoka, "Arial Black", sans-serif'
    g.fillText('# ' + callTexState.n, w / 2, 248)
  })
  const callBoard = new Mesh(new PlaneGeometry(6.4, 3.75), new MeshStandardMaterial({ map: callTex, emissive: '#fff', emissiveMap: callTex, emissiveIntensity: 0.55 }))
  callBoard.position.set(-10.2, 8.5, sz + 0.12)
  studio.add(callBoard)
  const callNo = {
    set(n) {
      callTexState.n = n
      const c = callTex.image
      const g = c.getContext('2d')
      const w = c.width
      const h = c.height
      g.fillStyle = '#10204f'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#e8c262'
      g.lineWidth = 10
      g.strokeRect(12, 12, w - 24, h - 24)
      g.textAlign = 'center'
      g.fillStyle = '#fff'
      g.font = '700 62px Fredoka, "Arial Black", sans-serif'
      g.fillText('NOW', w / 2, 82)
      g.fillText('CALLING', w / 2, 150)
      g.fillStyle = '#ffe27a'
      g.font = '700 90px Fredoka, "Arial Black", sans-serif'
      g.fillText('# ' + n, w / 2, 248)
      callTex.needsUpdate = true
    },
  }
  // "TOP CHEFS" billboard
  const topChefs = new Mesh(new BoxGeometry(11, 5.5, 0.6), [std('#0a0a0e'), std('#0a0a0e'), std('#0a0a0e'), std('#0a0a0e'), new MeshStandardMaterial({ map: liveTex(512, 256, (g, w, h) => {
    g.fillStyle = '#0c0c12'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffe9a0'
    g.font = 'italic 700 110px Fredoka, "Arial Black", sans-serif'
    g.textAlign = 'center'
    g.fillText('TOP', w / 2, 112)
    g.fillText('CHEFS', w / 2, 224)
  }), emissive: '#fff', emissiveIntensity: 0.18 }), std('#0a0a0e')])
  topChefs.position.set(35, 21.2, PLAZA.minZ - 1.5)
  root.add(topChefs)
  // door (stage door, left)
  const door = new Group()
  door.position.set(QUEUE.door.x, 0, PLAZA.minZ + 0.08)
  put(door, new BoxGeometry(3.6, 4.6, 0.3), std('#e8b83a', { metalness: 0.5, roughness: 0.35 }), 0, 2.3, 0)
  put(door, new BoxGeometry(3.0, 4.1, 0.34), new MeshStandardMaterial({ color: '#2b1511', emissive: '#ffb050', emissiveIntensity: 0.35, roughness: 0.5 }), 0, 2.15, 0.02)
  const enter = new Mesh(new PlaneGeometry(3.2, 0.8), new MeshStandardMaterial({ map: signTex('STUDIO', { w: 512, h: 128, bg: '#7a0d1c', fg: '#fff', border: '#e8b83a' }), emissive: '#fff', emissiveIntensity: 0.4 }))
  enter.material.emissiveMap = enter.material.map
  enter.position.set(0, 5.2, 0.15)
  door.add(enter)
  root.add(door)

  // --- registration booth ----------------------------------------------------------------
  const booth = new Group()
  booth.position.set(0, 0, QUEUE.boothZ)
  root.add(booth)
  put(booth, new BoxGeometry(8, 1.2, 1.8), std('#16255a'), 0, 0.6, 0)
  put(booth, new BoxGeometry(8.3, 0.22, 2.1), std('#ffffff', { roughness: 0.3 }), 0, 1.3, 0)
  put(booth, new BoxGeometry(8.1, 0.12, 1.9), std('#e8b83a', { metalness: 0.6, roughness: 0.3 }), 0, 0.18, 0)
  const regSign = new Mesh(new PlaneGeometry(6.6, 0.8), new MeshStandardMaterial({ map: signTex('REGISTRATION', { w: 1024, h: 130, bg: '#16255a', fg: '#ffe27a', border: '#16255a' }), emissive: '#fff', emissiveIntensity: 0.2 }))
  regSign.position.set(0, 0.62, 0.92)
  booth.add(regSign)
  put(booth, new BoxGeometry(8.4, 4.2, 0.3), std('#241a1a'), 0, 3.4, -1.1)
  for (const x of [-2.2, 2.2]) put(booth, new BoxGeometry(3.2, 2.2, 0.1), new MeshStandardMaterial({ color: '#8a96b8', roughness: 0.15, metalness: 0.2, emissive: '#c9873a', emissiveIntensity: 0.55 }), x, 3.4, -0.93)
  for (const x of [-4.1, 4.1]) put(booth, new BoxGeometry(0.2, 4.4, 0.2), std('#e8b83a', { metalness: 0.6, roughness: 0.3 }), x, 3.1, 0.85)
  put(booth, new BoxGeometry(9, 0.3, 3.6), std('#ffcc3a', { roughness: 0.7 }), 0, 5.4, -0.1)
  const awningTop = put(booth, new BoxGeometry(9, 0.2, 1.2), std('#ffcc3a'), 0, 5.2, 1.9)
  awningTop.rotation.x = 0.3
  const banner = new Mesh(new PlaneGeometry(8.2, 1.0), new MeshStandardMaterial({ map: signTex('ALL CHEFS WELCOME', { w: 1024, h: 128, bg: '#16255a', fg: '#ffe27a', border: '#16255a' }), emissive: '#fff', emissiveIntensity: 0.2 }))
  banner.position.set(0, 5.45, 1.88)
  booth.add(banner)
  put(booth, new BoxGeometry(0.9, 0.7, 0.1), std('#0c0c12'), 1.8, 1.7, -0.1) // monitor
  put(booth, new CylinderGeometry(0.3, 0.3, 0.15, 12), std('#ffc83a'), -0.5, 1.5, -0.2) // bell plate
  solidBox(4.15, 2.5, 1.3, 0, 2.5, QUEUE.boothZ - 0.4)

  // --- the queue: carpet, stanchions, ropes -------------------------------------------------
  const cTex = carpetTex()
  cTex.repeat.set(1, 12)
  const cLen = QUEUE.z0 + 0.0 - -3.2 - 30
  void cLen
  const carpetStart = -35.2
  const carpetEnd = -3.0
  const carpet = new Mesh(new PlaneGeometry(3.3, carpetEnd - carpetStart), new MeshStandardMaterial({ map: cTex, roughness: 0.95 }))
  carpet.rotation.x = -Math.PI / 2
  carpet.position.set(0, 0.025, (carpetStart + carpetEnd) / 2)
  carpet.receiveShadow = true
  root.add(carpet)
  const goldMat = new MeshStandardMaterial({ color: '#f1b92c', metalness: 0.85, roughness: 0.25, envMapIntensity: 1.2 })
  const ropeMat = new MeshStandardMaterial({ color: '#b3122a', roughness: 0.7 })
  const postGeo = new CylinderGeometry(0.07, 0.07, 1.0, 10)
  const baseGeo = new CylinderGeometry(0.28, 0.32, 0.1, 14)
  const knobGeo = new SphereGeometry(0.15, 12, 8)
  const postZs = []
  for (let z = carpetStart + 0.3; z <= carpetEnd - 3; z += 3.4) postZs.push(z)
  for (const sx of [-1.9, 1.9]) {
    postZs.forEach((z, i) => {
      put(root, baseGeo, goldMat, sx, 0.05, z)
      put(root, postGeo, goldMat, sx, 0.55, z)
      put(root, knobGeo, goldMat, sx, 1.1, z)
      if (i > 0) {
        const a = new Vector3(sx, 0.98, postZs[i - 1])
        const b = new Vector3(sx, 0.98, z)
        const mid = a.clone().lerp(b, 0.5)
        mid.y -= 0.28
        const curve = new CatmullRomCurve3([a, a.clone().lerp(mid, 0.5).setY(0.86), mid, mid.clone().lerp(b, 0.5).setY(0.86), b])
        const rope = new Mesh(new TubeGeometry(curve, 16, 0.045, 6), ropeMat)
        rope.castShadow = true
        root.add(rope)
      }
    })
    solidBox(0.15, 1, (postZs[postZs.length - 1] - postZs[0]) / 2, sx, 1, (postZs[0] + postZs[postZs.length - 1]) / 2)
  }
  // entrance: end posts with a flared mouth
  for (const sx of [-2.6, 2.6]) {
    const z = carpetEnd - 0.2
    put(root, baseGeo, goldMat, sx, 0.05, z)
    put(root, postGeo, goldMat, sx, 0.55, z)
    put(root, knobGeo, goldMat, sx, 1.1, z)
  }

  // --- "JOIN THE LINE" sign + trigger ring -----------------------------------------------------
  const joinGroup = new Group()
  joinGroup.position.set(QUEUE.entrance.x, 0, QUEUE.entrance.z)
  root.add(joinGroup)
  const joinText = label('JOIN THE LINE!', 1.9, { color: '#ffd83a', outline: '#2b1c00', font: '700 120px Fredoka, "Arial Black", sans-serif', outlineWidth: 22 })
  joinText.position.set(0, 6.3, 0)
  const chev = new Sprite(new SpriteMaterial({ map: chevronSprite(), transparent: true, depthWrite: false, fog: false }))
  chev.scale.set(3.4, 2.65, 1)
  chev.position.set(0, 3.2, 0)
  joinGroup.add(joinText, chev)
  const ring = new Mesh(new RingGeometry(2.0, 2.6, 48), glow('#ffd83a', 0.5))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(QUEUE.entrance.x, 0.05, QUEUE.entrance.z)
  root.add(ring)
  const ring2 = new Mesh(new RingGeometry(0.1, 2.0, 48), glow('#ffd83a', 0.12))
  ring2.rotation.x = -Math.PI / 2
  ring2.position.copy(ring.position)
  ring2.position.y = 0.04
  root.add(ring2)

  // --- pedestals (hammer / red thing / blue block) ----------------------------------------------
  function pedestal(x, z, color, trim, build, name) {
    const g = new Group()
    g.position.set(x, 0, z)
    root.add(g)
    put(g, new CylinderGeometry(1.4, 1.7, 1.6, 6), std(color, { roughness: 0.45 }), 0, 0.8, 0)
    put(g, new CylinderGeometry(1.5, 1.5, 0.18, 6), new MeshStandardMaterial({ color: trim, emissive: trim, emissiveIntensity: 0.8 }), 0, 1.7, 0)
    const plate = new Mesh(new PlaneGeometry(1.8, 0.5), new MeshStandardMaterial({ map: signTex(name, { w: 256, h: 70, bg: '#0e0e14', fg: '#fff', border: trim }), emissive: '#fff', emissiveIntensity: 0.3 }))
    plate.position.set(0, 0.9, 1.52)
    plate.rotation.x = -0.28
    g.add(plate)
    const item = new Group()
    item.position.y = 2.7
    build(item)
    g.add(item)
    updaters.push((dt, t) => {
      item.rotation.y = t * 0.8
      item.position.y = 2.7 + Math.sin(t * 2 + x) * 0.12
    })
    solidPole(1.5, 1.8, x, z)
    ob(x, z, 1.8)
  }
  pedestal(-9, -1.5, '#d9a40d', '#ffd23a', (it) => {
    put(it, new CylinderGeometry(0.1, 0.1, 2.2, 8), std('#6b3f1d'), 0, 0, 0).rotation.z = 0.5
    const head = put(it, new BoxGeometry(1.5, 0.9, 0.9), std('#d6232f', { roughness: 0.4 }), -0.55, 0.75, 0)
    head.rotation.z = 0.5
    put(it, new BoxGeometry(0.2, 0.95, 0.95), std('#ffd23a'), -0.9, 0.95, 0).rotation.z = 0.5
  }, 'BAN HAMMER')
  pedestal(-14, -1.5, '#c71f2d', '#ff5566', (it) => {
    put(it, new SphereGeometry(0.75, 20, 14), std('#e4323a', { roughness: 0.25 }), 0, 0, 0)
    put(it, new CylinderGeometry(0.5, 0.65, 0.5, 12), std('#fff'), 0.05, 0.85, 0)
    put(it, new CylinderGeometry(0.2, 0.2, 0.6, 12), std('#fff'), 0.4, -0.1, 0.55).rotation.x = 1.2
  }, 'BOXING GLOVE')
  pedestal(-19, -1.5, '#2a6bd6', '#6fc7ff', (it) => {
    put(it, new BoxGeometry(1.3, 1.3, 1.3), new MeshStandardMaterial({ color: '#3fa7ff', emissive: '#2a8bff', emissiveIntensity: 0.8, roughness: 0.2 }), 0, 0, 0).rotation.set(0.5, 0.5, 0)
  }, 'FREEZE CUBE')

  // --- fountain -------------------------------------------------------------------------------
  const fg = new Group()
  fg.position.set(FOUNTAIN.x, 0, FOUNTAIN.z)
  root.add(fg)
  const stone = std('#f4f1f6', { roughness: 0.4 })
  put(fg, new CylinderGeometry(5.4, 5.6, 0.9, 8), stone, 0, 0.45, 0)
  const waterMat = new MeshPhysicalMaterial({ color: '#46cdf6', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.88, clearcoat: 1, emissive: '#1b89c8', emissiveIntensity: 0.35 })
  const waterTex = canvasTex(paintWaterNormal(), { wrap: true, srgb: false, repeatX: 3, repeatY: 3 })
  waterMat.normalMap = waterTex
  waterMat.normalScale = new Vector2(0.35, 0.35)
  const water = put(fg, new CylinderGeometry(4.75, 4.75, 0.2, 8), waterMat, 0, 0.82, 0, false)
  put(fg, new TorusGeometry(4.95, 0.28, 8, 8), stone, 0, 0.95, 0).rotation.x = Math.PI / 2
  put(fg, new CylinderGeometry(0.65, 0.9, 1.7, 8), stone, 0, 1.6, 0)
  put(fg, new CylinderGeometry(2.0, 1.3, 0.5, 8), stone, 0, 2.3, 0)
  put(fg, new CylinderGeometry(1.75, 1.75, 0.12, 8), waterMat, 0, 2.58, 0, false)
  put(fg, new CylinderGeometry(0.35, 0.5, 1.2, 8), stone, 0, 3.15, 0)
  put(fg, new SphereGeometry(0.42, 12, 10), stone, 0, 3.85, 0)
  solidPole(5.5, 1.1, FOUNTAIN.x, FOUNTAIN.z)
  ob(FOUNTAIN.x, FOUNTAIN.z, 6)
  const top = new Vector3(FOUNTAIN.x, 4.2, FOUNTAIN.z)
  let spawnAcc = 0
  updaters.push((dt, t) => {
    waterTex.offset.set(t * 0.03, t * 0.02)
    spawnAcc += dt * 150
    while (spawnAcc > 1) {
      spawnAcc--
      const a = Math.random() * 6.28
      const s = rnd(0.5, 2.6)
      fx.spawn({ x: top.x, y: top.y, z: top.z, vx: Math.cos(a) * s, vy: rnd(6.2, 8.2), vz: Math.sin(a) * s, gravity: -14, life: 1.6, size: rnd(0.16, 0.26), size2: 0.12, color: '#d8f6ff', alpha: 0.85, ground: true })
    }
    if (Math.random() < dt * 6) {
      const a = Math.random() * 6.28
      const r = rnd(0.5, 3.5)
      fx.poof(top.x + Math.cos(a) * r, 0.95, top.z + Math.sin(a) * r, { count: 2, color: '#e7fbff', speed: 0.5, size: 0.7, life: 0.9 })
    }
    if (Math.random() < dt * 14) {
      const a = Math.random() * 6.28
      const r = rnd(1.0, 4.3)
      fx.spawn({ x: top.x + Math.cos(a) * r, y: 0.98, z: top.z + Math.sin(a) * r, vx: 0, vy: 0.08, vz: 0, life: 0.8, size: 0.2, size2: 0.9, color: '#ffffff', alpha: 0.5, additive: true, shape: 0 })
    }
  })

  // --- trees / planters ----------------------------------------------------------------------------
  const leafMats = ['#4fb25a', '#5cc169', '#3f9d52'].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true }))
  const trunkMat = std('#8a5a33', { roughness: 0.9 })
  const leafGeo = new IcosahedronGeometry(1, 0)
  function tree(x, z, s = 1) {
    const g = new Group()
    g.position.set(x, 0, z)
    root.add(g)
    put(g, new CylinderGeometry(2.1 * s, 2.3 * s, 0.4, 14), std('#fbf7fb'), 0, 0.2, 0)
    put(g, new CylinderGeometry(1.85 * s, 1.85 * s, 0.1, 14), std('#58b54d', { roughness: 1 }), 0, 0.42, 0)
    const trunk = put(g, new CylinderGeometry(0.2 * s, 0.34 * s, 3.4 * s, 7), trunkMat, 0, 2.1 * s, 0)
    trunk.rotation.z = rnd(-0.08, 0.08)
    ;[[0, 4.2, 0, 1.9], [0.9, 3.7, 0.4, 1.35], [-0.8, 4.0, -0.5, 1.4], [0.1, 5.4, 0.1, 1.2]].forEach(([lx, ly, lz, ls], i) => {
      const l = put(g, leafGeo, leafMats[i % 3], lx * s, ly * s, lz * s)
      l.scale.setScalar(ls * s)
      l.rotation.set(rnd(0, 3), rnd(0, 3), 0)
    })
    solidPole(0.45 * s, 4, x, z)
    ob(x, z, 2.3 * s)
  }
  ;[[-30, -22], [30, -22], [-34, 8], [36, 26], [-14, 26], [28, -6], [-28, 30], [0, 33], [-36, -6], [38, 6]].forEach(([x, z]) => tree(x, z, rnd(0.9, 1.15)))

  function coneTree(x, z) {
    put(root, new CylinderGeometry(0.6, 0.5, 0.9, 10), std('#ffffff'), x, 0.45, z)
    put(root, new ConeGeometry(1.1, 3.4, 8), new MeshStandardMaterial({ color: '#3f9a4c', roughness: 0.8, flatShading: true }), x, 2.5, z)
    solidPole(0.7, 1, x, z)
    ob(x, z, 1)
  }
  for (const [x, z] of [[-6, -39.5], [6, -39.5], [-6, -4], [6, -4], [-17, -39], [17, -39], [-42, -20], [42, -20], [-42, 20], [42, 20]]) coneTree(x, z)

  // --- benches ------------------------------------------------------------------------------------------
  function bench(x, z, rot) {
    const g = new Group()
    g.position.set(x, 0, z)
    g.rotation.y = rot
    root.add(g)
    const wood = std('#b97a45', { roughness: 0.8 })
    for (let i = 0; i < 4; i++) put(g, new BoxGeometry(2.6, 0.08, 0.14), wood, 0, 0.62, -0.28 + i * 0.19)
    for (let i = 0; i < 3; i++) put(g, new BoxGeometry(2.6, 0.1, 0.12), wood, 0, 0.95 + i * 0.16, -0.55).rotation.x = -0.15
    for (const sx of [-1.15, 1.15]) {
      put(g, new BoxGeometry(0.1, 0.62, 0.9), std('#1d1d22'), sx, 0.31, -0.1)
      put(g, new BoxGeometry(0.1, 0.9, 0.1), std('#1d1d22'), sx, 0.8, -0.55)
    }
    const c = Math.cos(rot)
    solidBox(Math.abs(c) > 0.5 ? 1.3 : 0.6, 0.5, Math.abs(c) > 0.5 ? 0.6 : 1.3, x, 0.5, z)
    ob(x, z, 1.5)
  }
  bench(-6, 17, Math.PI)
  bench(26, 14, Math.PI / 2)
  bench(-24, 2, 0)
  bench(0, 31, Math.PI)
  bench(14, -14, 0)

  // --- lamp posts, string lights, bunting ---------------------------------------------------------------------
  const lampTops = []
  function lamp(x, z) {
    put(root, new CylinderGeometry(0.34, 0.45, 0.5, 10), std('#1b1b21'), x, 0.25, z)
    put(root, new CylinderGeometry(0.11, 0.16, 7, 8), std('#1b1b21'), x, 3.5, z)
    put(root, new BoxGeometry(0.62, 0.9, 0.62), new MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffd890', emissiveIntensity: 1.3, roughness: 0.3 }), x, 7.3, z)
    put(root, new ConeGeometry(0.62, 0.45, 4), std('#1b1b21'), x, 8.0, z).rotation.y = Math.PI / 4
    const halo = new Sprite(new SpriteMaterial({ map: glowTex(), color: '#ffd890', transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.55 }))
    halo.scale.set(3.2, 3.2, 1)
    halo.position.set(x, 7.3, z)
    root.add(halo)
    solidPole(0.35, 7, x, z)
    ob(x, z, 0.5)
    lampTops.push(new Vector3(x, 7.1, z))
  }
  const lampPts = [[-22, -14], [22, -14], [-22, 14], [22, 14], [0, 27], [-38, 0], [38, 0], [0, -20]]
  lampPts.forEach(([x, z]) => lamp(x, z))
  const L = lampTops
  const lines = [[0, 7], [0, 6], [0, 2], [1, 3], [2, 3], [2, 4], [3, 4], [5, 2], [6, 3], [5, 0], [6, 1], [7, 0], [7, 1]]
  const bulbs = []
  const flagPts = []
  const wirePts = []
  for (const [ai, bi] of lines) {
    const a = L[ai]
    const b = L[bi]
    const len = a.distanceTo(b)
    const n = Math.max(6, Math.floor(len / 1.15))
    const sag = Math.min(2.4, len * 0.07)
    const pts = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = a.clone().lerp(b, t)
      p.y -= sag * 4 * t * (1 - t)
      pts.push(p)
      if (i > 0 && i < n) bulbs.push(p.clone())
    }
    const curve = new CatmullRomCurve3(pts)
    wirePts.push(new Mesh(new TubeGeometry(curve, n * 2, 0.025, 4), std('#222')))
    if ((ai + bi) % 2 === 0 || lines.indexOf([ai, bi]) < 0) {
      const dir = b.clone().sub(a)
      const yaw = Math.atan2(dir.x, dir.z)
      for (let i = 1; i < n; i += 2) flagPts.push({ p: pts[i].clone().add(new Vector3(0, -0.05, 0)), yaw })
    }
  }
  wirePts.forEach((w) => root.add(w))
  const bulbMesh = new InstancedMesh(new SphereGeometry(0.13, 8, 6), neon('#ffe9ae', 4), bulbs.length)
  const tmpM = new Matrix4()
  bulbs.forEach((p, i) => bulbMesh.setMatrixAt(i, tmpM.makeTranslation(p.x, p.y - 0.12, p.z)))
  bulbMesh.frustumCulled = false
  root.add(bulbMesh)
  const flagShape = new Shape()
  flagShape.moveTo(-0.38, 0)
  flagShape.lineTo(0.38, 0)
  flagShape.lineTo(0, -0.85)
  flagShape.closePath()
  const flags = new InstancedMesh(new ShapeGeometry(flagShape), new MeshStandardMaterial({ side: DoubleSide, roughness: 0.8 }), flagPts.length)
  const flagCols = ['#c8223a', '#1b2a5e', '#ffffff', '#e8b83a']
  const q = new Quaternion()
  const e = new Object3D()
  flagPts.forEach((f, i) => {
    e.position.copy(f.p)
    e.rotation.set(0, f.yaw, 0)
    e.updateMatrix()
    flags.setMatrixAt(i, e.matrix)
    flags.setColorAt(i, new Color(flagCols[i % 4]))
  })
  void q
  flags.frustumCulled = false
  flags.castShadow = false
  root.add(flags)

  // --- flower cart, balloon, misc ---------------------------------------------------------------------------------
  const cart = new Group()
  cart.position.set(24, 0, 24)
  cart.rotation.y = -0.6
  root.add(cart)
  put(cart, new BoxGeometry(3.2, 1.0, 1.8), std('#b97a45'), 0, 1.0, 0)
  for (const [x, z] of [[-1.4, -0.7], [1.4, -0.7], [-1.4, 0.7], [1.4, 0.7]]) put(cart, new CylinderGeometry(0.1, 0.1, 2.8, 6), std('#2a2a2a'), x, 2.2, z)
  const cartTop = put(cart, new BoxGeometry(3.8, 0.1, 2.4), new MeshStandardMaterial({ map: stripeTex('#2f7d4b', '#ffffff', 8) }), 0, 3.6, 0)
  cartTop.rotation.x = 0.1
  for (let i = 0; i < 22; i++) put(cart, new IcosahedronGeometry(0.2, 0), std(['#ff7fb0', '#ffb3d1', '#ff5f9a', '#fff'][i % 4]), rnd(-1.4, 1.4), 1.65, rnd(-0.7, 0.7))
  for (const x of [-1.4, 1.4]) put(cart, new CylinderGeometry(0.5, 0.5, 0.2, 14), std('#1a1a1a'), x, 0.5, 1.0).rotation.x = Math.PI / 2
  solidBox(1.7, 1, 1.0, 24, 1, 24, 0.6)
  ob(24, 24, 2.2)

  const balloon = new Group()
  balloon.position.set(-9, 0, 12)
  root.add(balloon)
  const bm = put(balloon, new SphereGeometry(0.55, 16, 12), new MeshStandardMaterial({ color: '#e22a36', roughness: 0.15, metalness: 0.1 }), 0, 4.4, 0)
  bm.scale.y = 1.15
  put(balloon, new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 3.8, 0), new Vector3(0.1, 2.2, 0.1), new Vector3(0, 0.9, 0)]), 8, 0.01, 4), std('#eee'), 0, 0, 0, false)
  updaters.push((dt, t) => {
    balloon.rotation.z = Math.sin(t * 0.9) * 0.06
    balloon.position.y = Math.sin(t * 1.1) * 0.12
  })

  // small gift boxes
  for (const [x, z, c] of [[14, 36, '#e85a8b'], [-12, 36.5, '#5ab0e8']]) {
    put(root, new BoxGeometry(1.0, 0.9, 1.0), std(c), x, 0.45, z)
    put(root, new BoxGeometry(1.04, 0.14, 0.2), std('#fff'), x, 0.9, z)
  }

  // --- pulsing + billboards --------------------------------------------------------------------------------------------
  updaters.push((dt, t) => {
    chev.position.y = 3.2 + Math.sin(t * 3.2) * 0.35
    ring.material.opacity = 0.35 + Math.sin(t * 3) * 0.2
    const s = 1 + Math.sin(t * 3) * 0.04
    ring.scale.set(s, s, 1)
    joinText.position.y = 6.3 + Math.sin(t * 2.2) * 0.12
  })

  // --- flower beds along the building bases, bins, menu boards, fountain medallion -----------------------------
  {
    const spots = []
    for (let x = -40; x <= 40; x += 5.2) if (Math.abs(x + 9) > 4 && Math.abs(x) > 7) spots.push([x, PLAZA.minZ + 1.0, 0], [x, PLAZA.maxZ - 1.0, 0])
    for (let z = -36; z <= 38; z += 5.2) spots.push([PLAZA.minX + 1.0, z, Math.PI / 2], [PLAZA.maxX - 1.0, z, Math.PI / 2])
    const boxes = new InstancedMesh(new BoxGeometry(2.6, 0.7, 0.9), std('#fbf7fb', { roughness: 0.5 }), spots.length)
    const soil = new InstancedMesh(new BoxGeometry(2.4, 0.08, 0.7), std('#4b3626', { roughness: 1 }), spots.length)
    const FL = 12
    const flowers = new InstancedMesh(new IcosahedronGeometry(0.17, 0), new MeshStandardMaterial({ roughness: 0.7, flatShading: true }), spots.length * FL)
    const leaves = new InstancedMesh(new IcosahedronGeometry(0.28, 0), new MeshStandardMaterial({ color: '#3f9d52', roughness: 0.9, flatShading: true }), spots.length * 4)
    const o = new Object3D()
    const pal = ['#ff6fa5', '#ffd23a', '#ff8a3d', '#c77dff', '#ffffff', '#ff4d6d']
    spots.forEach(([x, z, rot], i) => {
      o.position.set(x, 0.35, z)
      o.rotation.set(0, rot, 0)
      o.scale.set(1, 1, 1)
      o.updateMatrix()
      boxes.setMatrixAt(i, o.matrix)
      o.position.y = 0.72
      o.updateMatrix()
      soil.setMatrixAt(i, o.matrix)
      const cx = Math.cos(rot)
      const sx = Math.sin(rot)
      for (let k = 0; k < 4; k++) {
        const t = -1 + k * 0.67
        o.position.set(x + t * cx, 0.95, z - t * sx)
        o.rotation.set(rnd(0, 3), rnd(0, 3), 0)
        o.scale.setScalar(rnd(0.9, 1.4))
        o.updateMatrix()
        leaves.setMatrixAt(i * 4 + k, o.matrix)
      }
      const col = pal[i % pal.length]
      for (let k = 0; k < FL; k++) {
        const t = -1.1 + (k / (FL - 1)) * 2.2
        o.position.set(x + t * cx + rnd(-0.1, 0.1), 1.0 + rnd(0, 0.22), z - t * sx + rnd(-0.2, 0.2))
        o.rotation.set(rnd(0, 3), rnd(0, 3), 0)
        o.scale.setScalar(rnd(0.8, 1.3))
        o.updateMatrix()
        flowers.setMatrixAt(i * FL + k, o.matrix)
        flowers.setColorAt(i * FL + k, new Color(Math.random() < 0.7 ? col : pal[(i + k) % pal.length]))
      }
      solidBox(rot ? 0.45 : 1.3, 0.4, rot ? 1.3 : 0.45, x, 0.4, z)
    })
    for (const m of [boxes, soil, flowers, leaves]) {
      m.castShadow = true
      m.receiveShadow = true
      root.add(m)
    }
    // bins + A-frame menu boards
    for (const [x, z] of [[-15, 37], [15, 37], [-41, -14], [41, -14], [-41, 24], [41, 24], [-23, -39], [23, -39]]) {
      put(root, new CylinderGeometry(0.42, 0.36, 1.1, 12), std('#4a5560', { metalness: 0.4, roughness: 0.5 }), x, 0.55, z)
      put(root, new CylinderGeometry(0.46, 0.46, 0.12, 12), std('#2d343c'), x, 1.16, z)
      ob(x, z, 0.8)
    }
    for (const [x, z, r] of [[-32, -37.5, 0.3], [-20, -37.5, -0.3], [20, -37.5, 0.2], [-41.5, -8, 1.2], [41.5, 12, -1.3]]) {
      const bd = new Group()
      bd.position.set(x, 0, z)
      bd.rotation.y = r
      root.add(bd)
      for (const s2 of [-1, 1]) {
        const leg = put(bd, new BoxGeometry(0.9, 1.5, 0.07), std('#2a2018'), s2 * 0.0, 0.75, s2 * 0.32)
        leg.rotation.x = -s2 * 0.2
      }
      put(bd, new BoxGeometry(0.8, 1.1, 0.04), std('#101014'), 0, 0.85, 0.36).rotation.x = -0.2
      const mn = new Mesh(new PlaneGeometry(0.7, 0.9), new MeshStandardMaterial({ map: posterTex(['TODAY', 'SPECIAL'], { bg: '#161616', fg: '#ffe27a', frame: '#161616' }), roughness: 0.8 }))
      mn.position.set(0, 0.87, 0.385)
      mn.rotation.x = -0.2
      bd.add(mn)
    }
    // inlaid medallion around the fountain
    const mc = document.createElement('canvas')
    mc.width = mc.height = 512
    const mg = mc.getContext('2d')
    mg.translate(256, 256)
    for (let r = 250; r > 60; r -= 38) {
      mg.fillStyle = r % 76 === 0 ? 'rgba(214,170,214,0.55)' : 'rgba(255,240,250,0.55)'
      mg.beginPath()
      mg.arc(0, 0, r, 0, 6.28)
      mg.fill()
    }
    mg.strokeStyle = 'rgba(190,140,190,0.8)'
    mg.lineWidth = 6
    for (let i = 0; i < 16; i++) {
      mg.rotate(Math.PI / 8)
      mg.beginPath()
      mg.moveTo(80, 0)
      mg.lineTo(246, 0)
      mg.stroke()
    }
    const med = new Mesh(new PlaneGeometry(22, 22), new MeshStandardMaterial({ map: canvasTex(mc), transparent: true, roughness: 0.5, depthWrite: false }))
    med.rotation.x = -Math.PI / 2
    med.position.set(FOUNTAIN.x, 0.012, FOUNTAIN.z)
    med.material.polygonOffset = true
    med.material.polygonOffsetFactor = -1
    root.add(med)
  }

  // --- free-play stalls: Practice Kitchen + Mini Challenges (with a live leaderboard) -------------------------
  function stall(spot, title, bg, fg) {
    const g = new Group()
    g.position.set(spot.x, 0, spot.z)
    g.rotation.y = spot.x < 0 ? Math.PI / 2 : -Math.PI / 2 // facing the carpet
    root.add(g)
    put(g, new BoxGeometry(5, 1.1, 1.6), std('#f4efe6', { roughness: 0.5 }), 0, 0.55, 0)
    put(g, new BoxGeometry(5.2, 0.12, 1.8), std('#2b2b33', { roughness: 0.3 }), 0, 1.16, 0, false)
    put(g, new BoxGeometry(5.4, 0.25, 2.4), std(bg), 0, 3.7, -0.2)
    for (const x of [-2.4, 2.4]) put(g, new BoxGeometry(0.16, 3.6, 0.16), std('#e8b83a', { metalness: 0.6, roughness: 0.3 }), x, 1.85, -0.6)
    const sign = new Mesh(new PlaneGeometry(4.6, 1.0), new MeshStandardMaterial({ map: signTex(title, { w: 640, h: 140, bg, fg, border: '#e8b83a' }), emissive: '#fff', emissiveIntensity: 0.35 }))
    sign.material.emissiveMap = sign.material.map
    sign.position.set(0, 4.45, 0.95)
    g.add(sign)
    solidBox(2.5, 0.6, 0.8, spot.x, 0.6, spot.z)
    ob(spot.x, spot.z, 2.6)
    return g
  }
  const prac = stall(PRACTICE_SPOT, 'CHEF ACADEMY', '#1f8a4c', '#ffffff')
  put(prac, new CylinderGeometry(0.45, 0.4, 0.25, 16), std('#2a2a2e', { metalness: 0.6, roughness: 0.4 }), -1.4, 1.35, 0) // pan
  put(prac, new BoxGeometry(1.2, 0.08, 0.7), std('#c98a4a'), 0.2, 1.26, 0) // board
  put(prac, new CylinderGeometry(0.12, 0.12, 0.35, 10), std('#ffffff'), 1.6, 1.4, 0.1) // salt
  put(prac, new CylinderGeometry(0.4, 0.4, 0.04, 20), std('#ffffff'), 1.0, 1.24, -0.2) // plate
  const market = stall(MARKET_SPOT, 'NIGHT MARKET', '#2a1650', '#ffb0f0')
  for (const [x, c] of [[-1.6, '#ff5a5a'], [-0.5, '#ffd23a'], [0.6, '#4cd964'], [1.7, '#5aa6ff']]) put(market, new BoxGeometry(0.8, 0.5, 0.6), std(c), x, 1.47, 0) // produce crates
  for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) put(market, new SphereGeometry(0.16, 10, 8), neon('#ffd88a'), x, 3.45, 0.6, false) // string lights
  const chal = stall(CHALLENGE_SPOT, 'MINI CHALLENGES', '#6a2bd6', '#ffe27a')
  // the leaderboard behind the counter (redrawn by setBoards)
  const bc = document.createElement('canvas')
  bc.width = 512
  bc.height = 512
  const boardTex = new CanvasTexture(bc)
  const boardMesh = new Mesh(new PlaneGeometry(3.6, 3.6), new MeshStandardMaterial({ map: boardTex, emissive: '#fff', emissiveMap: boardTex, emissiveIntensity: 0.5 }))
  boardMesh.position.set(0, 3.3, -1.05)
  boardMesh.rotation.y = 0
  chal.add(boardMesh)
  put(chal, new BoxGeometry(3.9, 3.9, 0.15), std('#14141c'), 0, 3.3, -1.15)
  function setBoards(boards = {}, names = {}) {
    const g = bc.getContext('2d')
    g.fillStyle = '#14122a'
    g.fillRect(0, 0, 512, 512)
    g.textAlign = 'left'
    let y = 46
    for (const [id, title] of Object.entries(names)) {
      g.fillStyle = '#ffe27a'
      g.font = '700 38px Fredoka, "Arial Black", sans-serif'
      g.fillText(title, 22, y)
      y += 10
      const rows = (boards[id] || []).slice(0, 5)
      g.font = '600 30px Fredoka, Arial, sans-serif'
      if (!rows.length) {
        g.fillStyle = '#9aa0c8'
        g.fillText('Be the first!', 30, (y += 38))
      }
      rows.forEach((r, i) => {
        y += 38
        g.fillStyle = i === 0 ? '#ffd23a' : '#ffffff'
        g.fillText(`${i + 1}. ${String(r.name).slice(0, 14)}`, 30, y)
        g.textAlign = 'right'
        g.fillText(r.label ?? String(r.value), 490, y)
        g.textAlign = 'left'
      })
      y += 50
    }
    boardTex.needsUpdate = true
  }

  // --- sun-dust motes ----------------------------------------------------------------------------------------------------------
  let dust = 0
  updaters.push((dt, t, focus) => {
    dust += dt * 6
    while (dust > 1) {
      dust--
      fx.spawn({ x: focus.x + rnd(-24, 24), y: rnd(0.5, 6), z: focus.z + rnd(-24, 24), vx: rnd(-0.2, 0.2), vy: rnd(0.15, 0.45), vz: rnd(-0.2, 0.2), life: rnd(3, 5), size: rnd(0.12, 0.26), size2: 0.02, color: '#fff1c2', alpha: 0.65, shape: 2, additive: true, spin: rnd(-1, 1) })
    }
  })

  return {
    root,
    callNo,
    setBoards,
    // The join sign + ring only show while the player is free to join (not while queued or in a cutscene).
    setJoinVisible(v) {
      joinGroup.visible = v
      ring.visible = v
      ring2.visible = v
    },
    update(dt, t, focus) {
      for (const u of updaters) u(dt, t, focus)
    },
  }
}
