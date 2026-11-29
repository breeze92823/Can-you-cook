p = 'src/hub/stages.js'
s = open(p, encoding='utf8').read()
old = "  return { root: g, stations, judgeZ: -D / 2 + 5 }\n}"
new = r"""  // --- pantry (right wall): six category tables ---------------------------------------------
  const CATS = [['PROTEIN', '#d9534f'], ['GRAINS', '#e8c372'], ['VEG', '#4fb25a'], ['FRUIT', '#f2a33a'], ['SAUCES', '#b3262e'], ['GARNISH', '#5cc169']]
  const crates = []
  CATS.forEach(([name, col], i) => {
    const z = -13 + i * 5.4
    const x = ox + 22.5
    put(g, new BoxGeometry(3.4, 1.0, 3.8), flat('#14402a', 0.7), x, 0.5, z)
    put(g, new BoxGeometry(3.0, 0.5, 3.2), flat('#b98250', 0.8), x, 1.2, z)
    for (let k = 0; k < 9; k++) put(g, new IcosahedronGeometry(0.28, 0), flat(col, 0.6, { flatShading: true }), x - 1 + (k % 3) * 0.9, 1.6, z - 1.1 + Math.floor(k / 3) * 1.0, false)
    const sg = new Mesh(new PlaneGeometry(3.2, 0.9), new MeshStandardMaterial({ map: signTex(name, { w: 512, h: 144, bg: '#0a0a0a', fg: '#ffffff', border: '#444', size: 80 }), emissive: '#fff', emissiveIntensity: 0.35 }))
    sg.material.emissiveMap = sg.material.map
    sg.position.set(x - 1.75, 3.0, z)
    sg.rotation.y = -Math.PI / 2
    g.add(sg)
    solidBox(1.7, 0.6, 1.9, x, 0.6, z)
    crates.push({ id: name.toLowerCase(), name, x: x - 2.4, z })
  })
  // --- balcony (left): raised walkway with red chairs, ramp up at the front ------------------------
  const bx = ox - 25.2
  put(g, new BoxGeometry(5.4, 0.4, 28), flat('#7a3a1e', 0.5), bx, 3.3, 0)
  solidBox(2.7, 0.2, 14, bx, 3.3, 0)
  put(g, new BoxGeometry(0.15, 1.0, 28), flat('#e3b13c', 0.4, { metalness: 0.5 }), bx + 2.6, 4.2, 0, false)
  solidBox(0.1, 0.8, 14, bx + 2.7, 4.3, 0)
  for (let z = -13; z <= 13; z += 2.6) put(g, new BoxGeometry(0.2, 3.3, 0.2), flat('#7a3a1e'), bx + 2.6, 1.65, z, false)
  for (let z = -13; z <= 13; z += 1.6) {
    put(g, new BoxGeometry(0.9, 0.12, 0.9), flat('#b3121e'), bx - 1.0, 3.9, z, false)
    put(g, new BoxGeometry(0.12, 0.9, 0.9), flat('#b3121e'), bx - 1.4, 4.35, z, false)
  }
  const bsign = new Mesh(new PlaneGeometry(9, 1.8), new MeshStandardMaterial({ map: signTex('THE BALCONY', { w: 1024, h: 205, bg: '#0a0a0a', fg: '#e3b13c', border: '#e3b13c', size: 120 }), emissive: '#fff', emissiveIntensity: 0.3 }))
  bsign.material.emissiveMap = bsign.material.map
  bsign.position.set(ox - W / 2 + 0.32, 7.0, 6)
  bsign.rotation.y = Math.PI / 2
  g.add(bsign)
  const ramp = put(g, new BoxGeometry(4, 0.25, 7.83), flat('#7a3a1e', 0.5), bx, 1.75, 17.5)
  ramp.rotation.x = 0.4636
  addFixed(RAPIER.ColliderDesc.cuboid(2, 0.125, 3.915), { x: bx, y: 1.75, z: 17.5 }, { x: Math.sin(0.4636 / 2), y: 0, z: 0, w: Math.cos(0.4636 / 2) }, { friction: 0.9 })
  return { root: g, stations, crates, judgeZ: -D / 2 + 5, balcony: { x: bx, y: 3.5, z: 12 }, judgeTable: { x: ox, z: -D / 2 + 3.2 } }
}"""
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8').write(s)
print('ok')
