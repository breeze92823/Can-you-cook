import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'

// Hats and backpacks for the rig (rig units: head top is ~1.5 above Neck1).
const mats = {}
const m = (key, color, extra) => (mats[key] ||= new MeshStandardMaterial({ color, roughness: 0.65, ...extra }))
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const o = new Mesh(geo, mat)
  o.position.set(x, y, z)
  o.castShadow = true
  return o
}

const G = {
  chefBase: new CylinderGeometry(0.78, 0.78, 0.9, 16),
  puff: new SphereGeometry(0.62, 12, 8),
  brim: new CylinderGeometry(1.0, 1.0, 0.1, 18),
  top: new CylinderGeometry(0.66, 0.7, 1.25, 16),
  beanie: new SphereGeometry(0.88, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  pom: new SphereGeometry(0.24, 8, 6),
  visor: new BoxGeometry(1.2, 0.08, 0.8),
  pack: new BoxGeometry(1.0, 1.5, 0.5),
}

export function makeHat(kind, color = '#e84d4d') {
  const g = new Group()
  g.name = 'cyc_hat'
  if (kind === 'chef' || kind === 'golden') {
    const mat = kind === 'golden' ? m('gold', '#ffc83a', { metalness: 0.8, roughness: 0.25, emissive: '#7a5500', emissiveIntensity: 0.35 }) : m('chef', '#ffffff')
    g.add(mesh(G.chefBase, mat, 0, 1.75, 0))
    for (const [x, z] of [[0, 0], [0.4, 0.15], [-0.4, 0.15], [0.2, -0.38], [-0.2, -0.38]]) g.add(mesh(G.puff, mat, x, 2.35 + (x === 0 && z === 0 ? 0.22 : 0), z))
  } else if (kind === 'tophat') {
    g.add(mesh(G.brim, m('top', '#1c1c24'), 0, 1.5, 0))
    g.add(mesh(G.top, m('top', '#1c1c24'), 0, 2.1, 0))
    g.add(mesh(new CylinderGeometry(0.71, 0.71, 0.2, 16), m('band', color), 0, 1.72, 0))
  } else if (kind === 'beanie') {
    const mat = m('bean' + color, color)
    g.add(mesh(G.beanie, mat, 0, 1.38, 0))
    g.add(mesh(G.pom, m('pom', '#ffffff'), 0, 2.28, 0))
  } else if (kind === 'cap') {
    const mat = m('cap' + color, color)
    const dome = mesh(G.beanie, mat, 0, 1.4, 0)
    dome.scale.set(0.98, 0.7, 0.98)
    g.add(dome, mesh(G.visor, mat, 0, 1.45, 0.9))
  }
  return g
}

export function addHat(root, kind, color) {
  const neck = root.nodes?.Neck1 ?? root.getObjectByName('Neck1')
  if (!neck) return null
  removeHat(root)
  if (!kind) return null
  const hat = makeHat(kind, color)
  neck.add(hat)
  return hat
}

export function removeHat(root) {
  const neck = root.nodes?.Neck1 ?? root.getObjectByName('Neck1')
  const old = neck?.getObjectByName('cyc_hat')
  if (old) neck.remove(old)
}

export function addBackpack(root, color = '#3aa655') {
  const spine = root.nodes?.Spine1 ?? root.getObjectByName('Spine1')
  if (!spine) return
  spine.add(mesh(G.pack, m('pack' + color, color), 0, 1.25, -0.8))
}

// The apron won at the audition (permanent): white first, then the apron-ladder colours
// (bronze / silver / gold / black). Sits on the front of the torso.
export function addApron(root, color = '#ffffff') {
  const spine = root.nodes?.Spine1 ?? root.getObjectByName('Spine1')
  if (!spine) return
  const old = spine.getObjectByName('cyc_apron')
  if (old && old.userData.color === color) return
  if (old) spine.remove(old)
  const g = new Group()
  g.name = 'cyc_apron'
  g.userData.color = color
  const metal = color !== '#ffffff' && color !== '#1a1a22'
  const main = m('apron' + color, color, { roughness: metal ? 0.45 : 0.8, metalness: metal ? 0.35 : 0 })
  g.add(mesh(new BoxGeometry(1.25, 1.7, 0.1), main, 0, 1.25, 0.42))
  g.add(mesh(new BoxGeometry(0.95, 0.5, 0.12), m('apronp' + color, color === '#ffffff' ? '#eeeeee' : color, { roughness: 0.9 }), 0, 0.9, 0.47))
  g.add(mesh(new BoxGeometry(0.16, 0.2, 0.12), main, -0.4, 2.15, 0.4))
  g.add(mesh(new BoxGeometry(0.16, 0.2, 0.12), main, 0.4, 2.15, 0.4))
  spine.add(g)
}

export function removeApron(root) {
  const spine = root.nodes?.Spine1 ?? root.getObjectByName('Spine1')
  const old = spine?.getObjectByName('cyc_apron')
  if (old) spine.remove(old)
}
