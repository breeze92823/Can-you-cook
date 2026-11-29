import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial } from 'three'

// Pooled CPU particles drawn as two Points clouds (normal + additive). One shader
// handles soft dots (0), spinning confetti squares (1) and 4-point sparkles (2).
const CAP = 3500
const tmp = new Color()

const vert = /* glsl */ `
  attribute vec3 aColor; attribute float aSize; attribute float aAlpha; attribute float aShape; attribute float aRot;
  varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vRot;
  uniform float uScale;
  void main() {
    vColor = aColor; vAlpha = aAlpha; vShape = aShape; vRot = aRot;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  }`
const frag = /* glsl */ `
  varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vRot;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    vec2 r = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
    float a;
    if (vShape < 0.5) {
      a = 1.0 - smoothstep(0.1, 0.5, length(uv));
    } else if (vShape < 1.5) {
      a = step(abs(r.x), 0.42) * step(abs(r.y), 0.24);
    } else {
      float k = 1.0 - smoothstep(0.0, 0.5, length(r));
      float cross = max(exp(-abs(r.x) * 34.0) * (1.0 - abs(r.y) * 2.0), exp(-abs(r.y) * 34.0) * (1.0 - abs(r.x) * 2.0));
      a = max(cross, k * k);
    }
    gl_FragColor = vec4(vColor, a * vAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

class Layer {
  constructor(additive) {
    this.geo = new BufferGeometry()
    this.pos = new Float32Array(CAP * 3)
    this.col = new Float32Array(CAP * 3)
    this.size = new Float32Array(CAP)
    this.alpha = new Float32Array(CAP)
    this.shape = new Float32Array(CAP)
    this.rot = new Float32Array(CAP)
    const dyn = (arr, n) => new BufferAttribute(arr, n).setUsage(35048)
    this.geo.setAttribute('position', dyn(this.pos, 3))
    this.geo.setAttribute('aColor', dyn(this.col, 3))
    this.geo.setAttribute('aSize', dyn(this.size, 1))
    this.geo.setAttribute('aAlpha', dyn(this.alpha, 1))
    this.geo.setAttribute('aShape', dyn(this.shape, 1))
    this.geo.setAttribute('aRot', dyn(this.rot, 1))
    this.material = new ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      fog: false,
    })
    this.points = new Points(this.geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = additive ? 11 : 10
    this.life = new Float32Array(CAP)
    this.max = new Float32Array(CAP)
    this.vel = new Float32Array(CAP * 3)
    this.grav = new Float32Array(CAP)
    this.drag = new Float32Array(CAP)
    this.s0 = new Float32Array(CAP)
    this.s1 = new Float32Array(CAP)
    this.a0 = new Float32Array(CAP)
    this.spin = new Float32Array(CAP)
    this.ground = new Uint8Array(CAP)
    this.ptr = 0
  }

  spawn(o) {
    let i = this.ptr
    for (let k = 0; k < 40 && this.life[i] > 0; k++) i = (i + 1) % CAP
    this.ptr = (i + 1) % CAP
    const c = tmp.set(o.color ?? '#ffffff')
    this.pos[i * 3] = o.x
    this.pos[i * 3 + 1] = o.y
    this.pos[i * 3 + 2] = o.z
    this.col[i * 3] = c.r
    this.col[i * 3 + 1] = c.g
    this.col[i * 3 + 2] = c.b
    this.vel[i * 3] = o.vx ?? 0
    this.vel[i * 3 + 1] = o.vy ?? 0
    this.vel[i * 3 + 2] = o.vz ?? 0
    this.life[i] = this.max[i] = o.life ?? 1
    this.grav[i] = o.gravity ?? 0
    this.drag[i] = o.drag ?? 0
    this.s0[i] = o.size ?? 0.3
    this.s1[i] = o.size2 ?? o.size ?? 0.3
    this.a0[i] = o.alpha ?? 1
    this.shape[i] = o.shape ?? 0
    this.rot[i] = o.rot ?? Math.random() * 6.28
    this.spin[i] = o.spin ?? 0
    this.ground[i] = o.ground ? 1 : 0
  }

  update(dt) {
    const { pos, vel, life, max, size, alpha, rot } = this
    for (let i = 0; i < CAP; i++) {
      if (life[i] <= 0) {
        if (size[i] !== 0) size[i] = 0
        continue
      }
      life[i] -= dt
      const k = i * 3
      const dr = Math.exp(-this.drag[i] * dt)
      vel[k] *= dr
      vel[k + 1] = vel[k + 1] * dr + this.grav[i] * dt
      vel[k + 2] *= dr
      pos[k] += vel[k] * dt
      pos[k + 1] += vel[k + 1] * dt
      pos[k + 2] += vel[k + 2] * dt
      if (this.ground[i] && pos[k + 1] < this.ground[i] * 0 + 0.05) life[i] = 0
      const t = 1 - Math.max(0, life[i]) / max[i]
      size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t
      alpha[i] = this.a0[i] * Math.min(1, (1 - t) * 3.5) * Math.min(1, t * 30 + 0.2)
      rot[i] += this.spin[i] * dt
    }
    for (const n of ['position', 'aSize', 'aAlpha', 'aRot', 'aColor', 'aShape']) this.geo.attributes[n].needsUpdate = true
  }
}

export function createParticles(scene, renderer) {
  const normal = new Layer(false)
  const add = new Layer(true)
  scene.add(normal.points, add.points)
  const rand = (a, b) => a + Math.random() * (b - a)

  const api = {
    spawn(o) {
      ;(o.additive ? add : normal).spawn(o)
    },
    // Radial puff: dust / poof clouds.
    poof(x, y, z, { count = 14, color = '#ffffff', speed = 2.4, size = 0.9, life = 0.7, additive = false } = {}) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.28
        const up = rand(0.2, 1.4)
        api.spawn({ x, y, z, vx: Math.cos(a) * speed * rand(0.4, 1), vy: up * speed * 0.6, vz: Math.sin(a) * speed * rand(0.4, 1), life: life * rand(0.7, 1.2), size: size * 0.5, size2: size * 1.5, alpha: 0.7, color, drag: 2.2, additive })
      }
    },
    sparkle(x, y, z, { count = 10, color = '#ffe27a', speed = 3, life = 0.9, size = 0.5 } = {}) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.28
        const e = rand(-0.4, 1)
        api.spawn({ x, y, z, vx: Math.cos(a) * speed * rand(0.3, 1), vy: e * speed, vz: Math.sin(a) * speed * rand(0.3, 1), gravity: -4, life: life * rand(0.6, 1.2), size, size2: 0.05, color, shape: 2, additive: true, spin: rand(-4, 4), drag: 1.2 })
      }
    },
    confetti(x, y, z, count = 60) {
      const cols = ['#ff4d6d', '#ffd23a', '#3ad1ff', '#7dff6a', '#c77dff', '#ff9f1c']
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.28
        const s = rand(2, 7)
        api.spawn({ x, y, z, vx: Math.cos(a) * s, vy: rand(4, 9), vz: Math.sin(a) * s, gravity: -9, drag: 1.1, life: rand(1.6, 2.8), size: rand(0.22, 0.38), size2: rand(0.18, 0.3), color: cols[i % cols.length], shape: 1, spin: rand(-12, 12), alpha: 1 })
      }
    },
    splat(x, y, z, color = '#d3202a') {
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * 6.28
        const s = rand(1.5, 5)
        api.spawn({ x, y, z, vx: Math.cos(a) * s, vy: rand(1.5, 5), vz: Math.sin(a) * s, gravity: -16, life: rand(0.35, 0.7), size: rand(0.14, 0.3), size2: 0.08, color, alpha: 0.95 })
      }
      api.poof(x, y + 0.1, z, { count: 5, color: '#ff8a8a', speed: 1.4, size: 0.7, life: 0.45 })
    },
    update(dt, camera) {
      const h = renderer.domElement.height
      const scale = (h * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
      normal.material.uniforms.uScale.value = add.material.uniforms.uScale.value = scale
      normal.update(dt)
      add.update(dt)
    },
  }
  return api
}
