import re

# ---- postfx: colour grading + vignette after tone mapping ------------------------------------------
p = 'src/postfx.js'
s = open(p, encoding='utf8').read()
if 'GradeShader' not in s:
    s = s.replace("import { UnrealBloomPass }", "import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'\nimport { UnrealBloomPass }")
    s = s.replace("export function createPostFx", """const GradeShader = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.1 }, saturation: { value: 1.14 }, vignette: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform float vignette; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - smoothstep(0.35, 0.85, d) * vignette;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
}

export function createPostFx""", 1)
    s = s.replace("    composer.addPass(new OutputPass())\n", "    composer.addPass(new OutputPass())\n    composer.addPass(new ShaderPass(GradeShader))\n", 1)
    open(p, 'w', encoding='utf8').write(s)

# ---- plaza: relief, roofs, street furniture, flower beds, fountain medallion ---------------------------------
p = 'src/hub/plaza.js'
s = open(p, encoding='utf8').read()
old = "    const cs = Math.cos(p.rot)\n    void cs\n"
assert old in s
s = s.replace(old, """    // relief: front pilasters + rooftop units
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
""")
old = "  // --- sun-dust motes"
extra = r"""  // --- flower beds along the building bases, bins, menu boards, fountain medallion -----------------------------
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

  // --- sun-dust motes"""
assert old in s
s = s.replace(old, extra, 1)
open(p, 'w', encoding='utf8').write(s)

# ---- kitchen: station props + judge spotlights ----------------------------------------------------------------------
p = 'src/hub/stages.js'
s = open(p, encoding='utf8').read()
s = s.replace("  PointLight,\n", "  PointLight,\n  SpotLight,\n", 1) if 'SpotLight,' not in s else s
old = "      put(s, new CylinderGeometry(0.03, 0.03, H - 5, 5), std('#222'), 0, 7.5 + 1, 0, false)"
assert old in s
s = s.replace(old, """      put(s, new BoxGeometry(1.25, 0.07, 0.75), flat('#c98a4b', 0.6), 0.5, 1.83, -0.5, false)
      put(s, new BoxGeometry(0.5, 0.03, 0.2), flat('#7a4b22', 0.6), 0.7, 1.89, -0.5, false)
      put(s, new CylinderGeometry(0.36, 0.33, 0.45, 14), flat('#aab0bb', 0.25, { metalness: 0.85 }), -1.2, 2.08, 0.3)
      put(s, new CylinderGeometry(0.37, 0.37, 0.05, 14), flat('#c3c8d2', 0.2, { metalness: 0.85 }), -1.2, 2.33, 0.3)
      put(s, new CylinderGeometry(0.4, 0.38, 0.1, 16), flat('#15151a', 0.35, { metalness: 0.5 }), 1.2, 1.9, 0.3)
      put(s, new BoxGeometry(0.7, 0.05, 0.1), flat('#15151a', 0.35), 1.8, 1.9, 0.3)
      put(s, new CylinderGeometry(0.17, 0.17, 0.42, 10), flat('#e9e2d2', 0.5), 2.1, 2.0, -0.7)
      for (let u = 0; u < 4; u++) put(s, new CylinderGeometry(0.02, 0.02, 0.62, 5), flat(['#c98a4b', '#aab0bb', '#7a4b22', '#aab0bb'][u], 0.4), 2.05 + u * 0.04, 2.35, -0.7).rotation.z = (u - 1.5) * 0.12
      for (let b = 0; b < 3; b++) put(s, new CylinderGeometry(0.07, 0.08, 0.34, 8), flat(['#d9a521', '#e6e6e6', '#b3262e'][b], 0.25), -2.0 + b * 0.22, 2.0, -0.7)
      for (let pl = 0; pl < 4; pl++) put(s, new CylinderGeometry(0.28, 0.26, 0.03, 16), flat('#ffffff', 0.25), -1.1, 1.82 + pl * 0.03, -0.6, false)
      put(s, new CylinderGeometry(0.03, 0.03, H - 5, 5), std('#222'), 0, 7.5 + 1, 0, false)""", 1)
old = "  return { root: g, stations, crates,"
assert old in s
s = s.replace(old, """  for (const jx of [-5, 0, 5]) {
    const sp = new SpotLight('#fff1d4', 520, 34, 0.45, 0.7, 2)
    sp.position.set(ox + jx * 0.6, 11, -D / 2 + 11)
    sp.target.position.set(ox + jx, 1.6, -D / 2 + 4.6)
    g.add(sp, sp.target)
  }
  const fill = new PointLight('#ffd9a0', 160, 40, 2)
  fill.position.set(ox, 8, -4)
  g.add(fill)
  return { root: g, stations, crates,""", 1)
open(p, 'w', encoding='utf8').write(s)
print('env patched')
