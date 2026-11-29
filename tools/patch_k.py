import re

p = 'src/hub/stages.js'
s = open(p, encoding='utf8').read()

# ---- 1. produce builder (top-level helper) ---------------------------------------------------------------
PRODUCE = r"""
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
  } else {
    mk(new CylinderGeometry(0.34, 0.26, 0.2, 14), '#f6f2e8', x + 0.55, y + 0.05, z, { roughness: 0.3 })
    for (let i = 0; i < 10; i++) mk(new SphereGeometry(0.07, 7, 6), i % 3 ? '#4a5a22' : '#2a2a1a', x + 0.55 + rnd(-0.22, 0.22), y + 0.17, z + rnd(-0.22, 0.22))
  }
}
"""
if 'function crateProduce' not in s:
    s = s.replace("// ===================================================================================================\n// KITCHEN", PRODUCE + "\n// ===================================================================================================\n// KITCHEN", 1)

# ---- 2. replace placeholder produce loop ---------------------------------------------------------------------
s, n = re.subn(r"      const pm = flat\(cols\[k\], 0\.5, \{ flatShading: true \}\)\n      for \(let q = 0; q < 8; q\+\+\) \{.*?\n      \}\n", "      crateProduce(g, i, k, px - 1.0, 1.46, cz)\n", s, count=1, flags=re.S)
assert n == 1, 'produce loop not replaced'

# ---- 3. station extras ---------------------------------------------------------------------------------------------
old = "  const stations = []\n  const copper"
assert old in s
s = s.replace(old, "  const stations = []\n  const flames = []\n  const copper", 1)
old = "      put(s, new CylinderGeometry(0.16, 0.2, 0.7, 10), std('#efe6d2', { roughness: 0.6 }), 2.8, 0.35, 1.3)\n"
assert old in s
STATION = old + """      for (let d = 0; d < 3; d++) {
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
"""
s = s.replace(old, STATION, 1)

# ---- 4. kitchen extras: windows, ivy, herbs, judge chairs / nameplates / uplights --------------------------------
old = "  // lighting\n  for (const jx of [-5, 0, 5]) {\n    const sp = new SpotLight"
assert old in s
EXTRA = r"""  // windows with light shafts on the front wall, hanging herbs + ivy along the pantry awning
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

"""
s = s.replace(old, EXTRA + old, 1)

# ---- 5. return value: flames + update/setCooking ------------------------------------------------------------------------
old = "  return { root: g, stations, crates, judgeZ: -D / 2 + 5, balcony: { x: bx, y: 3.5, z: 12 }, judgeTable: { x: ox, z: jz } }"
assert old in s
s = s.replace(old, """  let cookingOn = false
  return {
    root: g,
    stations,
    crates,
    judgeZ: -D / 2 + 5,
    balcony: { x: bx, y: 3.5, z: 12 },
    judgeTable: { x: ox, z: jz },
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
  }""", 1)

# floor: a touch more reflective for the kitchen
s = s.replace("color: '#cf6a40', roughness: 0.4, metalness: 0.03", "color: '#cf6a40', roughness: 0.3, metalness: 0.06", 1)
open(p, 'w', encoding='utf8').write(s)

# ---- hub.js: steam + flames while cooking ----------------------------------------------------------------------------------
p = 'src/hub/hub.js'
h = open(p, encoding='utf8').read()
old = "    if (cooking.active) cooking.update(dt, t)\n"
assert old in h
h = h.replace(old, """    if (cooking.active) {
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
""", 1)
open(p, 'w', encoding='utf8').write(h)

# ---- cooking.js: judges a little bigger -------------------------------------------------------------------------------------------
p = 'src/hub/cooking.js'
c = open(p, encoding='utf8').read()
c = c.replace("      n.group.position.y = 0.3\n", "      n.group.position.y = 0.3\n      n.group.scale.setScalar(1.08)\n", 1)
open(p, 'w', encoding='utf8').write(c)
print('kitchen patched')
