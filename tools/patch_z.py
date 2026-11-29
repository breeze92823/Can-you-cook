p = 'src/config.js'
s = open(p, encoding='utf8').read()
s = s.replace('  near: 0.1,\n  far: 1200,', '  near: 0.3, // a larger near plane + smaller far plane keeps depth precision high (no z-fighting)\n  far: 700,')
open(p, 'w', encoding='utf8').write(s)

p = 'src/hub/plaza.js'
s = open(p, encoding='utf8').read()
s = s.replace("  ring2.position.copy(ring.position)\n", "  ring2.position.copy(ring.position)\n  ring2.position.y = 0.04\n")
open(p, 'w', encoding='utf8').write(s)

p = 'src/hub/hub.js'
s = open(p, encoding='utf8').read()
FIX = """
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
"""
marker = "  // --- phases 2-5: holding room"
assert marker in s
s = s.replace(marker, FIX + marker, 1)
open(p, 'w', encoding='utf8').write(s)
print('z patched')
