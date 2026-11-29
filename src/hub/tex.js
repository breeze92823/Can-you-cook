import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { fontReady } from '../propkit.js'

// Canvas painters for the plaza: tiles, facades, signs, awnings. Painters that draw
// text are redrawn once the Fredoka web font has loaded.
const FONT = (px) => `700 ${px}px Fredoka, "Arial Black", sans-serif`
export const mkCanvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function canvasTex(c, { repeatX = 1, repeatY = 1, wrap = false, srgb = true } = {}) {
  const t = new CanvasTexture(c)
  if (wrap) t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = 8
  if (srgb) t.colorSpace = SRGBColorSpace
  return t
}

// A texture whose canvas is painted by draw(ctx, w, h), repainted when fonts arrive.
export function liveTex(w, h, draw, opts) {
  const c = mkCanvas(w, h)
  const run = () => draw(c.getContext('2d'), w, h)
  run()
  const t = canvasTex(c, opts)
  fontReady.then(() => {
    run()
    t.needsUpdate = true
  })
  return t
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

// Pale pink/white checker with soft bevels and grout. One canvas = 2x2 tiles.
export function paintPlazaTiles() {
  const c = mkCanvas(512, 512)
  const g = c.getContext('2d')
  const cols = ['#fbf4f7', '#e9dcec', '#e9dcec', '#fbf4f7']
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * 256
    const y = Math.floor(i / 2) * 256
    g.fillStyle = cols[i]
    g.fillRect(x, y, 256, 256)
    const gr = g.createLinearGradient(x, y, x + 256, y + 256)
    gr.addColorStop(0, 'rgba(255,255,255,0.35)')
    gr.addColorStop(1, 'rgba(120,90,140,0.10)')
    g.fillStyle = gr
    g.fillRect(x, y, 256, 256)
    for (let k = 0; k < 220; k++) {
      g.fillStyle = `rgba(110,80,130,${Math.random() * 0.05})`
      g.fillRect(x + Math.random() * 256, y + Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3)
    }
  }
  g.strokeStyle = 'rgba(150,120,165,0.45)'
  g.lineWidth = 3
  for (let i = 0; i <= 2; i++) {
    g.beginPath()
    g.moveTo(i * 256, 0)
    g.lineTo(i * 256, 512)
    g.moveTo(0, i * 256)
    g.lineTo(512, i * 256)
    g.stroke()
  }
  return c
}

// A building front: wall, pilasters, windows (some lit), sills + flower boxes, cornice.
// w,h in metres, 32 px per metre. Returns { color, emissive } canvases.
export function paintFacade(w, h, o = {}) {
  const ppm = 32
  const W = Math.round(w * ppm)
  const H = Math.round(h * ppm)
  const color = mkCanvas(W, H)
  const glow = mkCanvas(W, H)
  const g = color.getContext('2d')
  const e = glow.getContext('2d')
  e.fillStyle = '#000'
  e.fillRect(0, 0, W, H)
  const wall = o.wall ?? '#f3e8d8'
  const trim = o.trim ?? '#ffffff'
  g.fillStyle = wall
  g.fillRect(0, 0, W, H)
  // subtle plaster + brick-line shading
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(90,60,40,${Math.random() * 0.035})`
    g.fillRect(Math.random() * W, Math.random() * H, 3 + Math.random() * 14, 1 + Math.random() * 2)
  }
  const groundH = (o.ground ?? 5) * ppm
  const sh = ppm * 0.25
  // floor bands
  const floors = Math.max(1, Math.floor((h - (o.ground ?? 5) - 1) / 4))
  const floorH = (H - groundH - 1.2 * ppm) / floors
  // pilasters
  for (const x of [0, W - 1.2 * ppm]) {
    g.fillStyle = trim
    g.fillRect(x, 0, 1.2 * ppm, H)
    g.fillStyle = 'rgba(0,0,0,0.08)'
    g.fillRect(x + (x === 0 ? 1.2 * ppm - 4 : 0), 0, 4, H)
  }
  // cornice
  g.fillStyle = trim
  g.fillRect(0, 0, W, 1.0 * ppm)
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, 1.0 * ppm, W, 5)
  // upper windows
  const cols = Math.max(1, Math.floor((w - 3) / 3.6))
  const cw = (W - 2.4 * ppm) / cols
  for (let f = 0; f < floors; f++) {
    const fy = 1.4 * ppm + f * floorH
    for (let c = 0; c < cols; c++) {
      const cx = 1.2 * ppm + c * cw + cw / 2
      const ww = 1.7 * ppm
      const wh = Math.min(2.6 * ppm, floorH - 1.3 * ppm)
      const wx = cx - ww / 2
      const wy = fy + 0.3 * ppm
      // shutters
      g.fillStyle = o.shutter ?? '#26335e'
      g.fillRect(wx - 0.45 * ppm, wy, 0.4 * ppm, wh)
      g.fillRect(wx + ww + 0.05 * ppm, wy, 0.4 * ppm, wh)
      // frame
      g.fillStyle = trim
      rr(g, wx - 5, wy - 5, ww + 10, wh + 10, 10)
      g.fill()
      // pane
      const lit = Math.random() < (o.lit ?? 0.28)
      const pg = g.createLinearGradient(0, wy, 0, wy + wh)
      if (lit) {
        pg.addColorStop(0, '#ffe7a0')
        pg.addColorStop(1, '#ffc667')
      } else {
        pg.addColorStop(0, '#6f9bd0')
        pg.addColorStop(1, '#c9defa')
      }
      g.fillStyle = pg
      rr(g, wx, wy, ww, wh, 8)
      g.fill()
      if (lit) {
        e.fillStyle = '#ffb347'
        rr(e, wx, wy, ww, wh, 8)
        e.fill()
      }
      // muntins
      g.strokeStyle = trim
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(wx + ww / 2, wy)
      g.lineTo(wx + ww / 2, wy + wh)
      g.moveTo(wx, wy + wh * 0.45)
      g.lineTo(wx + ww, wy + wh * 0.45)
      g.stroke()
      // sill + flower box
      g.fillStyle = trim
      g.fillRect(wx - 8, wy + wh + 4, ww + 16, 7)
      if (Math.random() < 0.55) {
        g.fillStyle = '#2d3d73'
        g.fillRect(wx - 4, wy + wh + 11, ww + 8, 0.34 * ppm)
        for (let k = 0; k < 7; k++) {
          g.fillStyle = ['#ff7fb0', '#ffb3d1', '#b66bff', '#6dbb5e'][k % 4]
          g.beginPath()
          g.arc(wx + 2 + (k * (ww - 4)) / 6, wy + wh + 8, 6 + Math.random() * 4, 0, 6.28)
          g.fill()
        }
      }
    }
    // floor band
    g.fillStyle = trim
    g.fillRect(0, fy + floorH - 0.5 * ppm, W, 0.22 * ppm)
  }
  // ground floor: storefront glass or plain wall
  if (o.shop !== false && o.ground !== 0) {
    const gy = H - groundH
    g.fillStyle = trim
    g.fillRect(0, gy - 0.25 * ppm, W, 0.45 * ppm)
    g.fillStyle = o.base ?? '#2a355f'
    g.fillRect(1.2 * ppm, gy + 1.6 * ppm, W - 2.4 * ppm, groundH - 1.6 * ppm)
    const panes = Math.max(2, Math.floor((w - 3) / 3.2))
    const pw = (W - 2.4 * ppm) / panes
    for (let i = 0; i < panes; i++) {
      const px = 1.2 * ppm + i * pw + 0.25 * ppm
      const pg = g.createLinearGradient(0, gy + 0.9 * ppm, 0, H)
      pg.addColorStop(0, '#16223f')
      pg.addColorStop(1, '#3a4d80')
      g.fillStyle = trim
      g.fillRect(px - 5, gy + 1.0 * ppm - 5, pw - 0.5 * ppm + 10, groundH - 1.0 * ppm - 0.35 * ppm + 10)
      g.fillStyle = pg
      g.fillRect(px, gy + 1.0 * ppm, pw - 0.5 * ppm, groundH - 1.0 * ppm - 0.35 * ppm)
      // warm interior glow + reflection streak
      const wg = g.createLinearGradient(0, gy + 2.2 * ppm, 0, H)
      wg.addColorStop(0, 'rgba(255,200,120,0)')
      wg.addColorStop(1, 'rgba(255,200,120,0.5)')
      g.fillStyle = wg
      g.fillRect(px, gy + 2.2 * ppm, pw - 0.5 * ppm, groundH - 2.55 * ppm)
      g.fillStyle = 'rgba(255,255,255,0.14)'
      g.beginPath()
      g.moveTo(px + pw * 0.2, gy + 1.0 * ppm)
      g.lineTo(px + pw * 0.45, gy + 1.0 * ppm)
      g.lineTo(px + pw * 0.15, H - 0.4 * ppm)
      g.lineTo(px - 2, H - 0.4 * ppm)
      g.fill()
      e.fillStyle = 'rgba(255,170,80,0.55)'
      e.fillRect(px, gy + 2.2 * ppm, pw - 0.5 * ppm, groundH - 2.55 * ppm)
    }
  }
  // base moulding
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, H - 8, W, 8)
  // soft vertical ambient occlusion at corners
  const ao = g.createLinearGradient(0, 0, W, 0)
  ao.addColorStop(0, 'rgba(0,0,0,0.10)')
  ao.addColorStop(0.06, 'rgba(0,0,0,0)')
  ao.addColorStop(0.94, 'rgba(0,0,0,0)')
  ao.addColorStop(1, 'rgba(0,0,0,0.10)')
  g.fillStyle = ao
  g.fillRect(0, 0, W, H)
  void sh
  return { color, glow }
}

// Sign board: rounded plate, border, optional bulbs, centred text.
export function signTex(text, { w = 1024, h = 256, bg = '#14214a', fg = '#ffe27a', border = '#d9a93a', bulbs = false, size = null, sub = null, stroke = null } = {}) {
  const draw = (g) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = bg
    rr(g, 0, 0, w, h, h * 0.12)
    g.fill()
    g.strokeStyle = border
    g.lineWidth = h * 0.035
    rr(g, h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12, h * 0.08)
    g.stroke()
    if (bulbs) {
      g.fillStyle = '#fff6c8'
      const n = Math.round(w / 46)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * (w / n)
        for (const y of [h * 0.1, h * 0.9]) {
          g.beginPath()
          g.arc(x, y, h * 0.028, 0, 6.28)
          g.fill()
        }
      }
    }
    let px = size ?? h * 0.5
    g.font = FONT(px)
    while (g.measureText(text).width > w * 0.86 && px > 10) {
      px -= 4
      g.font = FONT(px)
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const cy = sub ? h * 0.42 : h * 0.52
    if (stroke) {
      g.lineJoin = 'round'
      g.lineWidth = px * 0.12
      g.strokeStyle = stroke
      g.strokeText(text, w / 2, cy)
    }
    g.fillStyle = fg
    g.fillText(text, w / 2, cy)
    if (sub) {
      g.font = FONT(h * 0.17)
      g.fillStyle = border
      g.fillText(sub, w / 2, h * 0.78)
    }
  }
  return liveTex(w, h, draw)
}

// Poster: tall framed card with stacked words.
export function posterTex(lines, { bg = '#fff6df', fg = '#c91f3a', frame = '#e9b84a', w = 256, h = 384 } = {}) {
  return liveTex(w, h, (g) => {
    g.fillStyle = frame
    g.fillRect(0, 0, w, h)
    g.fillStyle = bg
    g.fillRect(14, 14, w - 28, h - 28)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const step = (h - 60) / lines.length
    lines.forEach((l, i) => {
      let px = step * 0.78
      g.font = FONT(px)
      while (g.measureText(l).width > w - 60) {
        px -= 3
        g.font = FONT(px)
      }
      g.fillStyle = fg
      g.fillText(l, w / 2, 30 + step * (i + 0.5))
    })
  })
}

export function stripeTex(a, b, n = 8) {
  const c = mkCanvas(256, 64)
  const g = c.getContext('2d')
  const w = 256 / n
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a
    g.fillRect(i * w, 0, w + 1, 64)
  }
  const sh = g.createLinearGradient(0, 0, 0, 64)
  sh.addColorStop(0, 'rgba(255,255,255,0.18)')
  sh.addColorStop(1, 'rgba(0,0,0,0.18)')
  g.fillStyle = sh
  g.fillRect(0, 0, 256, 64)
  return canvasTex(c, { wrap: true })
}

export function carpetTex() {
  const c = mkCanvas(128, 256)
  const g = c.getContext('2d')
  g.fillStyle = '#b3182c'
  g.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,120,130' : '60,0,10'},${Math.random() * 0.12})`
    g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2)
  }
  g.strokeStyle = '#e8b33a'
  g.lineWidth = 6
  g.strokeRect(5, 0, 118, 256)
  return canvasTex(c, { wrap: true })
}

export function chevronSprite() {
  const c = mkCanvas(256, 200)
  const g = c.getContext('2d')
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(14, 30)
  g.lineTo(84, 30)
  g.lineTo(128, 100)
  g.lineTo(172, 30)
  g.lineTo(242, 30)
  g.lineTo(128, 186)
  g.closePath()
  g.fillStyle = '#ffd52e'
  g.strokeStyle = '#142046'
  g.lineWidth = 18
  g.stroke()
  g.fill()
  return canvasTex(c)
}

export function glowTex() {
  const c = mkCanvas(64, 64)
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.35, 'rgba(255,255,255,0.35)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  return canvasTex(c)
}
