import { Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three'
import { KITCHEN } from './stages.js'
import { setMood, setSizzle, setUrgency } from './audio.js'
import { CAT_OF, CRATES, EVENT_INFO, EVENT_POOL, HOT_WINDOW, JUDGE_LINES, MYSTERY, RECIPES, RUSH_BONUS, RUSH_WINDOW, TIERS, TWISTS, dishBonus, iconOf } from './content.js'
import './kitchen.css'

// Phase 4 (mystery ingredient -> pantry dash -> cook: chop / cook / season / plate)
// and phase 5 (wait on the balcony -> the three judges taste -> verdict).
export { CRATES }
const STEPS = ['Chop', 'Cook', 'Season', 'Plate', 'Serve']
const PANTRY_T = 15 // seconds of Pantry Dash
const COOK_T = 180 // seconds of cooking
const WAIT_T = 60 // balcony wait (keep in step with the backend T.wait)
const TIPS = {
  chop: ['Chop', 'Your chopping was uneven - tap CHOP right when the needle is in the green.', 'chop'],
  cook: ['Cook', 'The cook was off - take it out in the golden zone, or keep the stir in the green.', 'pan'],
  season: ['Season', 'The seasoning was off - stop SHAKE inside the green zone, then press DONE.', 'season'],
  plate: ['Plate', 'The plating was messy - tap PLACE! just as the ring closes on the plate.', 'plate'],
}
const GRADE = (g) => (g >= 0.9 ? 'PERFECT' : g >= 0.6 ? 'GOOD' : 'OK')
const STEP_HINT = ['Step 1: chop your ingredients at the board', 'Step 2: cook it - pan or oven (bonus sauce at the pot)', 'Step 3: season it - salt and pepper!', 'Step 4: plate it up at the plate', 'Step 5: carry your plate to THE PASS and serve it!']
const STEP_ACT = ['Chop here', 'Cook it', 'Season', 'Plate up', 'Serve it']
const JUDGES = [
  { name: 'Chef Mateo', look: { top: '#15151a', pants: '#15151a', hair: '#1c1410', skin: '#c58c5f', coat: true, beard: true, style: 'fringe', apron: false, mouth: 'smirk' }, x: -5 },
  { name: 'Chef Priya', look: { top: '#f3f3f3', pants: '#222', hair: '#2a1a10', skin: '#8d5a3a', coat: true, style: 'long', apron: false, mouth: 'smile' }, x: 0 },
  { name: 'Chef Blake', look: { top: '#1b2a5e', pants: '#222', hair: '#c9a15a', skin: '#f6d5b8', coat: true, glasses: true, style: 'spiky', apron: false, mouth: 'smile' }, x: 5 },
]
const fmt = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const rnd = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const CAT_COL = { protein: '#e0705a', carbs: '#e8c372', grains: '#f2ead0', baking: '#f6d860', veg: '#4fb25a', fruit: '#f2a33a', sauces: '#b3262e', garnish: '#5cc169' }

export function createCooking(ctx) {
  const { ui, sfx, fx, stages } = ctx
  const tierOf = () => TIERS[clamp(S.tier ?? 0, 0, TIERS.length - 1)]
  // Green-zone width: comeback assist widens, a higher apron tier / academy lesson narrows.
  const AS = () => (1 + 0.15 * (ctx.assist?.() ?? 0)) * (S.practice ? S.lessonZone : tierOf().zone)
  // Needle speed: apron tier / lesson, and HOT STOVES while that event runs.
  const SP = () => (S.practice ? S.lessonSpeed : tierOf().speed) * (S.hotT > 0 ? 1.35 : 1)
  const K = stages.kitchen
  let own = K.stations[1]
  const online = () => !!ctx.net?.online
  let myIdx = 1
  let offEvent = null
  const until = async (cond, tok, ms = 60000) => {
    const t0 = Date.now()
    while (!cond() && Date.now() - t0 < ms) await wait(100, tok)
  }
  const S = {
    active: false,
    phase: 'idle',
    tok: 0,
    t: 0,
    basket: [],
    mystery: null,
    step: 0,
    q: { chop: 0.2, cook: 0.2, season: 0.2, plate: 0.2 },
    penalty: 0,
    fire: null,
    cookT: 0,
    waitT: 0,
    mg: null,
    practice: null,
    lessonSpeed: 1,
    lessonZone: 1,
    perfects: 0,
    combo: 0,
    bestCombo: 0,
    cookTotal: COOK_T,
    timeFrac: 0.5,
    nextMystery: null,
    method: 'raw',
    twist: '',
    tier: 0,
    hotT: 0,
    rushT: 0,
    rushOk: false,
    plan: [],
    lastSec: -1,
  }
  const CANCEL = new Error('cancel')
  const wait = (ms, tok) => new Promise((r) => setTimeout(r, ms)).then(() => {
    if (tok !== S.tok) throw CANCEL
  })
  let raf = 0
  let lastRaf = 0
  let ownMarker = null
  let judgeNpcs = []

  // --- grade feedback: combo, pop text, sound, a little shake ---------------------------------------------------
  function feedback(q, at) {
    if (q >= 0.9) {
      S.combo++
      S.bestCombo = Math.max(S.bestCombo, S.combo)
      sfx.perfect(S.combo)
      ui.pop(S.combo > 1 ? `PERFECT! x${S.combo}` : 'PERFECT!', 'perf')
      ctx.shake?.(0.05 + Math.min(0.1, S.combo * 0.015))
      if (at) fx.sparkle(at.x, at.y + 0.3, at.z, { count: 10 + S.combo * 2, color: '#ffe27a' })
    } else if (q >= 0.6) {
      S.combo = 0
      sfx.good()
      ui.pop('GOOD', 'good')
    } else {
      if (S.combo >= 3) ui.toast(`Combo broken at x${S.combo}`, 'bad')
      S.combo = 0
      sfx.miss()
      ui.pop('MISS', 'miss')
    }
  }

  // --- 3D station props for the open minigame (food on the board, the pan, plate emoji) ------------------------------
  const prop = { group: null, tick: null }
  function clearProp() {
    if (prop.group) K.root.remove(prop.group)
    prop.group = null
    prop.tick = null
    setSizzle(0)
  }
  function stationProp(build) {
    clearProp()
    if (S.practice || !own.parts) return null
    prop.group = new Group()
    K.root.add(prop.group)
    build(prop.group)
    return prop.group
  }

  // --- minigame plumbing ------------------------------------------------------------------------
  function closeMg() {
    cancelAnimationFrame(raf)
    S.mg = null
    ui.mg(null)
    clearProp()
    ctx.act?.(null)
  }
  function openMg(title, html, tick, { closable = true, act = null } = {}) {
    closeMg()
    const m = ui.mg(title, html)
    if (closable || S.practice) {
      const x = document.createElement('button')
      x.className = 'mgx'
      x.textContent = '✕'
      x.onclick = () => closeMg()
      m.querySelector('.mgp').appendChild(x)
    }
    const knife = ctx.equip?.('knife')
    if (knife) m.querySelector('.mgp').style.setProperty('--needle', knife.color)
    if (act) ctx.act?.(act)
    S.mg = { tick }
    lastRaf = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, (now - lastRaf) / 1000)
      lastRaf = now
      if (S.mg?.tick && !S.fire) S.mg.tick(dt)
      prop.tick?.(dt)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return m
  }
  const $m = (sel) => document.querySelector('#mg ' + sel)
  // Keyboard twins of the minigame buttons: Space = the main tap (CHOP / TAKE IT OUT / STIR / PLACE /
  // SHAKE), F = DONE. Every one of them is also a tap target.
  window.addEventListener(
    'keydown',
    (e) => {
      if (!S.mg || e.repeat || S.fire) return
      const id = e.code === 'Space' ? ($m('#shake') ? '#shake' : '#go') : e.code === 'KeyF' ? '#done' : null
      const b = id && $m(id)
      if (!b) return
      e.preventDefault()
      e.stopImmediatePropagation() // no jump while a minigame is open
      b.click()
    },
    true,
  )

  // --- basket -------------------------------------------------------------------------------------
  function drawBasket() {
    const slots = []
    for (let i = 0; i < 6; i++) slots.push(S.basket[i] ? { name: S.basket[i].name, icon: S.basket[i].icon, star: i === 0 } : null)
    ui.basket(slots)
  }

  // --- 3D markers + guide arrow ----------------------------------------------------------------------
  let stepMarkers = []
  let navMarkers = []
  const clearMarkers = (list) => {
    list.forEach((m) => m.remove())
    list.length = 0
  }
  const markAt = (list, text, p, y) => {
    const m = ctx.marker(text, p.x, y ?? p.y + 1.4, p.z)
    list.push(m)
    return m
  }
  function showStepMarkers() {
    clearMarkers(stepMarkers)
    if (S.phase !== 'cook' || S.practice) return
    const P = own.parts
    if (!P) return
    if (S.step === 0) markAt(stepMarkers, '1 CHOP HERE', P.board)
    else if (S.step === 1) {
      markAt(stepMarkers, '2 COOK', P.pan, 3.6)
      markAt(stepMarkers, '2 BAKE', P.oven, 1.7)
    } else if (S.step === 2) markAt(stepMarkers, '3 SEASON', P.season)
    else if (S.step === 3) markAt(stepMarkers, '4 PLATE UP', P.plate)
    else if (S.step === 4 && S.carrying) markAt(stepMarkers, '5 SERVE', K.pass, K.pass.y + 1.6)
  }
  const guide = new Group()
  {
    const cone = new Mesh(new ConeGeometry(0.32, 0.85, 4), new MeshBasicMaterial({ color: '#ffd23a', fog: false }))
    cone.rotation.x = Math.PI / 2 // tip along +Z
    const tail = new Mesh(new CylinderGeometry(0.09, 0.09, 0.6, 6), new MeshBasicMaterial({ color: '#ffd23a', fog: false }))
    tail.rotation.x = Math.PI / 2
    tail.position.z = -0.6
    guide.add(cone, tail)
    guide.visible = false
    K.root.add(guide)
  }
  function guideTarget(p) {
    if (S.fire) {
      if (S.fire.stage === 'grab') return S.fire.ext
      return { x: own.x, z: own.z + 1.8 }
    }
    if (S.phase === 'cook' && S.carrying) return { x: K.pass.x, z: K.pass.z + 1.4 }
    if (S.phase === 'pantry') {
      const near = K.crates.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < 5)
      if (!near) return Math.hypot(p.x - K.pantry.x, p.z - K.pantry.z) < Math.hypot(p.x - K.coldRoom.x, p.z - K.coldRoom.z) ? K.pantry : K.coldRoom
    }
    return null
  }
  function updateGuide(p, t) {
    const tg = guideTarget(p)
    const dx = tg ? tg.x - p.x : 0
    const dz = tg ? tg.z - p.z : 0
    const d = Math.hypot(dx, dz)
    guide.visible = !!tg && d > 2.2
    if (!guide.visible) return
    const k = 1.7 + Math.sin(t * 6) * 0.2
    guide.position.set(p.x + (dx / d) * k, p.y + 0.25, p.z + (dz / d) * k)
    guide.rotation.y = Math.atan2(dx, dz)
  }

  // --- the plated dish (carried to the pass, then shown to the judges) -----------------------------------
  let plateMesh = null
  function makePlate() {
    const g = new Group()
    const pc = ctx.equip?.('plate')
    const plate = new Mesh(new CylinderGeometry(0.42, 0.36, 0.05, 20), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }))
    g.add(plate)
    if (pc) {
      const rim = new Mesh(new CylinderGeometry(0.44, 0.42, 0.03, 24), new MeshStandardMaterial({ color: pc.color, metalness: pc.id === 'plate_gold' ? 0.8 : 0.1, roughness: 0.3 }))
      rim.position.y = -0.02
      g.add(rim)
    }
    // Real ingredient emoji in a ring (the mystery ingredient in the middle, bigger).
    S.basket.forEach((b, i) => {
      const sp = ctx.sprite?.(b.icon, i === 0 ? 0.34 : 0.22)
      if (!sp) return
      const a = (i / Math.max(1, S.basket.length - 1)) * Math.PI * 2
      const r = i === 0 ? 0 : 0.24
      sp.position.set(Math.cos(a) * r, i === 0 ? 0.2 : 0.12, Math.sin(a) * r)
      g.add(sp)
    })
    return g
  }
  function dropPlate() {
    if (plateMesh) K.root.remove(plateMesh)
    plateMesh = null
  }

  // --- pantry ----------------------------------------------------------------------------------------
  function autoFill() {
    closeMg()
    const all = Object.entries(CRATES).flatMap(([cat, list]) => list.map(([n]) => ({ n, cat })))
    let filled = 0
    while (S.basket.length < 6) {
      const c = pick(all)
      if (S.basket.some((b) => b.name === c.n)) continue
      S.basket.push({ name: c.n, icon: iconOf(c.n), cat: c.cat })
      filled++
    }
    drawBasket()
    sfx.ovenDoor() // the pantry doors slam shut
    if (filled) ui.toast(`Pantry closed! ${filled} random item${filled > 1 ? 's' : ''} added`, '')
  }
  function openCrate(crate) {
    const items = CRATES[crate.id] || []
    const title = crate.name.charAt(0) + crate.name.slice(1).toLowerCase()
    const render = () => {
      const picked = S.basket.length - 1
      const tw = S.twist === crate.id ? ' · ⭐ TWIST SHELF' : ''
      const html = `<div class="mgh">${title} ${picked}/5 picked${crate.cold ? ' · COLD ROOM' : ''}${tw}</div><div class="mgrow">${items.map(([n, ic]) => `<button class="ing ${S.basket.some((b) => b.name === n) ? 'on' : ''}" data-n="${n}"><span class="ii">${ic}</span>${n}<small>${S.basket.some((b) => b.name === n) ? 'In your basket' : ''}</small></button>`).join('')}</div>`
      const m = openMg(crate.name, html, null)
      m.querySelectorAll('.ing').forEach((b) => {
        b.onclick = () => {
          const n = b.dataset.n
          const idx = S.basket.findIndex((x) => x.name === n)
          if (idx > 0) S.basket.splice(idx, 1)
          else if (idx < 0) {
            if (S.basket.length >= 6) return ui.toast('Basket is full! Tap an item in your basket here to swap it out', 'bad')
            S.basket.push({ name: n, icon: iconOf(n), cat: crate.id })
            const p = ctx.playerPos()
            ctx.floater(iconOf(n), p.x, p.y + 2.4, p.z, 0.9, 0.9) // the item flies into the basket
          } else return ui.toast('The mystery ingredient has to stay!', 'bad')
          sfx.pop()
          drawBasket()
          render()
        }
      })
    }
    render()
  }

  // --- chop: one timing tap per ingredient in the basket ------------------------------------------------
  function chopGame() {
    const list = S.basket.length ? S.basket.slice() : [{ name: 'Carrot', icon: '🥕' }]
    const n = list.length
    let x = 0
    let dir = 1
    let hits = 0
    let sum = 0
    const as = AS()
    let food = null
    const P = own.parts
    stationProp((g) => {
      food = ctx.sprite?.(list[0].icon, 0.5)
      if (food) {
        food.position.set(P.board.x, P.board.y + 0.35, P.board.z)
        g.add(food)
      }
    })
    const hint = () => `Chop the ${list[hits].icon} ${list[hits].name} - tap CHOP when the needle is in the green! (${hits + 1}/${n})`
    const html = `<div class="mgh" id="hint">${hint()}</div><div class="mgbar"><div class="z" style="left:${50 - 10 * as}%;width:${20 * as}%;background:#4cd964"></div><div class="nd" id="nd"></div></div><div class="mgrow"><div class="mgres o" id="res">0 / ${n} chopped</div><button class="go" id="go">CHOP!</button></div>`
    openMg('CHOP', html, (dt) => {
      x += dir * dt * (1.1 + hits * 0.12) * SP()
      if (x > 1) (x = 1), (dir = -1)
      if (x < 0) (x = 0), (dir = 1)
      $m('#nd').style.left = x * 100 + '%'
    }, { act: 'chop' })
    $m('#go').onclick = () => {
      if (hits >= n) return
      const good = Math.abs(x - 0.5) < 0.1 * as
      const q = good ? 1 : Math.abs(x - 0.5) < 0.22 * as ? 0.6 : 0.25
      sum += q
      sfx.chop(hits)
      const knife = ctx.equip?.('knife')
      const at = P ? { x: P.board.x, y: P.board.y, z: P.board.z } : { x: own.x - 0.1, y: 2, z: own.z - 0.5 }
      fx.poof(at.x, at.y + 0.2, at.z, { count: 6, color: CAT_COL[list[hits].cat] || '#ffffff', size: 0.35, life: 0.45 })
      if (knife) fx.sparkle(at.x, at.y + 0.3, at.z, { count: 6, color: knife.color, size: 0.3, life: 0.4 })
      feedback(q, at)
      hits++
      $m('#res').textContent = `${good ? 'PERFECT!' : q >= 0.6 ? 'GOOD' : 'MISS'} ${hits} / ${n}`
      if (food) {
        if (hits < n) food.material.map = ctx.sprite(list[hits].icon, 0.5).material.map
        food.scale.setScalar(0.5 * (0.6 + 0.4 * Math.random()))
      }
      if (hits >= n) {
        S.q.chop = sum / n
        closeMg()
        advance()
      } else $m('#hint').textContent = hint()
    }
  }

  // --- cook: pan or oven (the main cook), then an optional bonus sauce at the pot ---------------------------
  function cookMenu() {
    const fitHint = S.mystery ? `<div class="mgh" style="font-size:calc(var(--u)*1.9);opacity:.85">Tip: pick a method that suits the ${iconOf(S.mystery)} ${S.mystery} - the judges notice.</div>` : ''
    const html = `<div class="mgh">Choose how to cook it</div>${fitHint}<div class="mgrow"><button class="ing" data-m="pan"><span class="ii">🍳</span>Pan</button><button class="ing" data-m="oven"><span class="ii">♨️</span>Bake</button><button class="ing" data-m="raw"><span class="ii">🥗</span>Raw</button></div>`
    const m = openMg('COOK', html, null)
    m.querySelectorAll('.ing').forEach((b) => {
      b.onclick = () => {
        sfx.click()
        const k = b.dataset.m
        S.method = k
        if (k === 'raw') {
          S.q.cook = 0.35
          S.cookOutcome = 'raw'
          closeMg()
          offerSauce()
        } else donenessGame(k === 'oven' ? 'BAKE' : 'PAN FRY', k === 'oven' ? 0.16 : 0.26)
      }
    })
  }
  const RAW_C = new Color('#e89a8a')
  const GOLD_C = new Color('#d9a13a')
  const BURNT_C = new Color('#2a1a10')
  function donenessGame(title, speed) {
    const as = AS()
    const lo = 0.62
    const hi = 0.62 + 0.22 * as
    const pc = (lo + hi) / 2
    const pw = (hi - lo) * 0.2 // half width of the PERFECT zone inside the golden one
    const list = (S.basket.length ? S.basket : [{ name: 'Mushroom', icon: '🍄' }]).slice()
    let added = 0
    let v = 0
    let dinged = false
    let tickAcc = 0
    const where = title === 'BAKE' ? 'oven' : 'pan'
    const pan = ctx.equip?.('pan')
    const P = own.parts
    let food = null
    stationProp((g) => {
      const at = where === 'oven' ? P.oven : P.pan
      food = new Mesh(new CylinderGeometry(0.26, 0.24, 0.08, 16), new MeshStandardMaterial({ color: RAW_C.clone(), roughness: 0.6 }))
      food.position.set(at.x, at.y + (where === 'oven' ? 0.25 : 0.1), at.z)
      food.visible = false
      g.add(food)
    })
    prop.tick = (dt) => {
      if (!food || added < list.length) return
      const at = where === 'oven' ? P.oven : P.pan
      const k = clamp(v / hi)
      food.material.color.copy(RAW_C).lerp(GOLD_C, k)
      if (v > hi) food.material.color.copy(GOLD_C).lerp(BURNT_C, clamp((v - hi) / (1.02 - hi)))
      // flames under the pan (colour of the equipped pan), smoke once it is burning
      if (where === 'pan' && Math.random() < dt * 18) {
        const col = pan?.id === 'pan_rainbow' ? pick(['#ff5a5a', '#ffd23a', '#4cd964', '#5aa6ff', '#c45aff']) : pan ? pan.color : pick(['#ff6a00', '#ffb02e'])
        fx.spawn({ x: at.x + rnd(-0.2, 0.2), y: at.y - 0.12, z: at.z + rnd(-0.2, 0.2), vx: 0, vy: rnd(0.6, 1.2), vz: 0, life: rnd(0.25, 0.45), size: rnd(0.25, 0.45) * (pan ? 1.4 : 1), size2: 0.05, color: col, additive: true, alpha: 0.9 })
      }
      if (where === 'oven' && Math.random() < dt * 6) fx.spawn({ x: at.x + rnd(-0.4, 0.4), y: at.y + 0.5, z: at.z + 0.3, vx: 0, vy: rnd(0.3, 0.6), vz: 0.2, life: 0.8, size: 0.5, size2: 0.9, color: '#ffb46a', additive: true, alpha: 0.25 })
      if (v > lo * 0.8 && Math.random() < dt * (v > hi ? 22 : 6)) fx.spawn({ x: at.x + rnd(-0.15, 0.15), y: at.y + 0.2, z: at.z + rnd(-0.15, 0.15), vx: rnd(-0.1, 0.1), vy: rnd(0.8, 1.4), vz: rnd(-0.1, 0.1), life: rnd(0.9, 1.5), size: 0.3, size2: 1.1, color: v > hi ? '#3a3a3a' : '#ffffff', alpha: v > hi ? 0.55 : 0.3 })
    }
    const html = `<div class="mgh" id="hint">Tap ADD to put each ingredient in the ${where}</div><div class="k-adds" id="adds">${list.map((b, i) => `<span id="ad${i}">${b.icon}</span>`).join('')}</div><div class="mgrow"><div class="mgres o" id="res">Raw...</div></div><div class="mgbar"><div class="z" style="left:${lo * 100}%;width:${(hi - lo) * 100}%;background:#ffd23a"></div><div class="z k-perf" style="left:${(pc - pw) * 100}%;width:${pw * 200}%"></div><div class="z" style="left:${hi * 100}%;width:${(1 - hi) * 100}%;background:#ff5a5a"></div><div class="nd" id="nd"></div></div><div class="k-zl"><span>Raw</span><span>GOLDEN!</span><span>PERFECT</span><span>Burnt</span></div><div class="k-ding" id="ding">DING! Take it off the heat before it burns!</div><div class="mgrow"><button class="go" id="go">ADD ${list[0].icon}</button></div>`
    openMg(title, html, (dt) => {
      if (added < list.length) return
      v += dt * speed * SP()
      $m('#nd').style.left = Math.min(1, v) * 100 + '%'
      const perfect = Math.abs(v - pc) <= pw
      $m('#res').textContent = v < 0.35 ? 'Raw...' : v < lo ? 'Getting there...' : perfect ? 'PERFECT!' : v <= hi ? 'GOLDEN!' : 'BURNT!'
      if (!dinged && v >= lo) {
        dinged = true
        sfx.ding()
        $m('#ding').classList.add('on')
      }
      if (v > hi) $m('#ding').classList.remove('on')
      if (where === 'pan') setSizzle(0.3 + clamp(v / hi) * 0.7)
      else if ((tickAcc += dt) > 0.5) {
        tickAcc = 0
        sfx.ovenTick()
      }
      if (v >= 1.02) done(0.1, 'burnt')
    }, { closable: false, act: where === 'pan' ? 'stir' : null })
    const done = (q, outcome) => {
      S.q.cook = q
      S.cookOutcome = outcome
      if (outcome === 'burnt') S.burnt = true
      if (where === 'oven') sfx.ovenDoor()
      sfx.ding()
      feedback(q >= 0.75 ? (q >= 1 ? 1 : 0.7) : q, P ? (where === 'oven' ? P.oven : P.pan) : null)
      closeMg()
      offerSauce()
    }
    $m('#go').onclick = () => {
      if (added < list.length) {
        $m('#ad' + added)?.classList.add('in')
        added++
        sfx.pop()
        if (food) food.visible = true
        const at = P ? (where === 'oven' ? P.oven : P.pan) : { x: own.x + 0.3, y: 2.1, z: own.z + 0.5 }
        fx.poof(at.x, at.y + 0.2, at.z, { count: 4, color: '#ffe2a0', size: 0.35, life: 0.4 })
        if (added < list.length) $m('#go').textContent = `ADD ${list[added].icon}`
        else {
          $m('#go').textContent = 'TAKE IT OUT!'
          $m('#hint').textContent = title === 'BAKE' ? "It's in the oven... take it out when it's golden!" : 'Sizzling... take it off when it is golden!'
        }
        return
      }
      if (Math.abs(v - pc) <= pw) done(1, 'perfect')
      else if (v >= lo && v <= hi) done(0.75 - (Math.abs(v - pc) / (hi - lo)) * 0.2, 'golden')
      else if (v < lo) done(0.25 + v * 0.5, 'raw')
      else done(0.15, 'burnt')
    }
  }
  // After the main cook: an optional sauce at the pot that can lift the cook grade a little.
  function offerSauce() {
    if (S.practice) return advance()
    if (own.parts) markAt(stepMarkers, 'BONUS SAUCE', own.parts.pot)
    const html = `<div class="mgh">Bonus: stir a sauce at the pot to lift your cook grade - or skip it.</div><div class="mgrow"><button class="go" id="go">🍲 MAKE SAUCE</button><button class="go or" id="done">SKIP</button></div>`
    openMg('SAUCE (BONUS)', html, null, { closable: false })
    $m('#go').onclick = () => {
      sfx.click()
      stirGame(true)
    }
    $m('#done').onclick = () => {
      sfx.click()
      closeMg()
      advance()
    }
  }
  function stirGame(bonus = false) {
    const as = AS()
    const lo = 0.5 - 0.14 * as
    const hiS = 0.5 + 0.14 * as
    let v = 0.15
    let thick = 0
    let green = 0
    let t = 0
    let turn = 0
    let nextTurn = rnd(2.5, 4)
    let missed = 0
    let spoon = 0
    let lastAng = null
    let finished = false
    const P = own.parts
    stationProp(() => {})
    prop.tick = (dt) => {
      if (P && Math.random() < dt * 5) fx.spawn({ x: P.pot.x + rnd(-0.2, 0.2), y: P.pot.y + 0.1, z: P.pot.z + rnd(-0.2, 0.2), vx: 0, vy: rnd(0.4, 0.8), vz: 0, life: 1.2, size: 0.25, size2: 0.9, color: '#ffffff', alpha: 0.3 })
    }
    const html = `<div class="mgh" id="hint">Stir in circles on the pot (or tap STIR!) - keep the dial in the green</div><div class="k-stir"><div class="k-pot" id="pot"><div class="k-spoon" id="spoon"></div></div><div class="k-side"><div class="mgres o" id="res">Stir faster!</div><div class="mgbar"><div class="z" style="left:${lo * 100}%;width:${(hiS - lo) * 100}%;background:#4cd964"></div><div class="z" style="left:88%;width:12%;background:#ff5a5a"></div><div class="nd" id="nd"></div></div><div class="k-thick"><i id="th"></i><span id="thl">Thickening... 0%</span></div></div></div><div class="mgrow"><button class="go" id="go">STIR!</button><button class="go or k-turn" id="done">TURN IT! (F)</button></div>`
    openMg(bonus ? 'SAUCE (BONUS)' : 'SAUCE', html, (dt) => {
      if (finished) return
      t += dt
      v = Math.max(0, v - dt * 0.22 * SP())
      const inGreen = v > lo && v < hiS
      if (inGreen) {
        green += dt
        thick += (dt * 100) / 7
      } else if (v >= lo * 0.6) thick += dt * 3
      spoon += v * dt * 9
      $m('#spoon').style.transform = `rotate(${spoon}rad)`
      $m('#nd').style.left = Math.min(1, v) * 100 + '%'
      $m('#res').textContent = turn > 0 ? 'TURN IT!' : v < lo ? 'Stir faster!' : inGreen ? 'Perfect stir!' : 'Too fast - ease off!'
      if (turn > 0) {
        turn -= dt
        if (turn <= 0) {
          missed++
          thick = Math.max(0, thick - 12)
          sfx.error()
          S.combo = 0
          $m('#done').classList.remove('on')
          $m('#hint').textContent = 'It stuck a little! Keep stirring...'
          nextTurn = t + rnd(3, 5)
        }
      } else if (t >= nextTurn) {
        turn = 1.7 / Math.max(1, SP() * 0.9)
        $m('#done').classList.add('on')
        $m('#hint').textContent = 'TURN IT! - quick, before it sticks!'
        sfx.pop()
      }
      $m('#th').style.width = Math.min(100, thick) + '%'
      $m('#thl').textContent = `Thickening... ${Math.min(100, Math.floor(thick))}%`
      if (thick >= 100 || t > 22) {
        finished = true
        const quality = clamp(0.3 + 0.7 * (green / Math.max(1, t)) * 1.25 - missed * 0.12)
        if (bonus) {
          S.sauce = quality
          S.q.cook = clamp(S.q.cook + 0.15 * quality)
        } else S.q.cook = quality
        if (quality >= 0.9) ctx.stat('perfectStir')
        if (bonus) ui.toast(`Sauce: ${GRADE(quality)}! Cook grade +${Math.round(0.15 * quality * 100)}%`, quality >= 0.6 ? 'good' : '')
        sfx.pour()
        feedback(quality, P?.pot)
        closeMg()
        advance()
      }
    }, { closable: false, act: 'stir' })
    const pot = $m('#pot')
    const angle = (e) => {
      const r = pot.getBoundingClientRect()
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2))
    }
    pot.addEventListener('pointerdown', (e) => {
      lastAng = angle(e)
      try {
        pot.setPointerCapture(e.pointerId)
      } catch {}
    })
    pot.addEventListener('pointermove', (e) => {
      if (lastAng === null) return
      const a = angle(e)
      let d = a - lastAng
      d = Math.atan2(Math.sin(d), Math.cos(d))
      lastAng = a
      v = Math.min(1.05, v + Math.abs(d) * 0.06)
    })
    const up = () => (lastAng = null)
    pot.addEventListener('pointerup', up)
    pot.addEventListener('pointercancel', up)
    $m('#go').onclick = () => {
      v = Math.min(1.05, v + 0.11)
      sfx.pop()
    }
    $m('#done').onclick = () => {
      if (turn <= 0) return
      turn = 0
      nextTurn = t + rnd(3, 5)
      $m('#done').classList.remove('on')
      $m('#hint').textContent = 'Nice turn! Keep the dial in the green'
      sfx.ding()
    }
  }

  // --- season ------------------------------------------------------------------------------------------------
  function seasonGame() {
    const as = AS()
    const sLo = 0.585 - 0.135 * as
    const sHi = 0.585 + 0.135 * as
    let v = 0
    const html = `<div class="mgh">Tap SHAKE (or Space) to add salt &amp; pepper - stop in the green, then DONE (F)</div><div class="mgrow"><div class="mgres o" id="res">Needs more</div></div><div class="mgbar"><div class="z" id="fill" style="left:0;width:0;background:#b8b8c8"></div><div class="z" style="left:${sLo * 100}%;width:${(sHi - sLo) * 100}%;background:#4cd964;opacity:.9"></div><div class="z" style="left:88%;width:9%;background:#ff5a5a"></div></div><div class="mgrow"><button class="go" id="shake">SHAKE!</button><button class="go or" id="done">DONE</button></div>`
    openMg('SEASON', html, () => {
      $m('#fill').style.width = Math.min(1, v) * 100 + '%'
      $m('#res').textContent = v < 0.25 ? 'Needs more' : v < sLo ? 'Almost...' : v < sHi ? 'Just right!' : 'Too salty!'
    }, { closable: false, act: 'shake' })
    const P = own.parts
    $m('#shake').onclick = () => {
      v = Math.min(1.05, v + 0.07 / Math.max(0.8, SP() * 0.9))
      sfx.grind()
      const at = P ? P.season : { x: own.x - 1.9, y: 2.3, z: own.z - 0.8 }
      fx.sparkle(at.x, at.y, at.z, { count: 4, color: pick(['#ffffff', '#3a3a3a']), size: 0.22, life: 0.5 })
    }
    $m('#done').onclick = () => {
      S.q.season = v >= sLo && v <= sHi ? 1 : v < sLo ? 0.3 + v : 0.25
      sfx.ding()
      feedback(S.q.season, P?.season)
      closeMg()
      advance()
    }
  }

  // --- plate -------------------------------------------------------------------------------------------------------
  function plateGame() {
    const list = S.basket.slice()
    let i = 0
    let ring = 2.2
    let sum = 0
    const P = own.parts
    let plate3d = null
    stationProp((g) => {
      plate3d = new Group()
      const pc = ctx.equip?.('plate')
      plate3d.add(new Mesh(new CylinderGeometry(0.36, 0.3, 0.04, 20), new MeshStandardMaterial({ color: pc?.color || '#ffffff', roughness: 0.3 })))
      plate3d.position.set(P.plate.x, P.plate.y + 0.05, P.plate.z)
      g.add(plate3d)
    })
    const html = `<div class="mgh" id="hint"></div><div class="mgrow" style="position:relative;height:calc(var(--u)*22)"><div id="plate" style="position:relative;width:calc(var(--u)*20);height:calc(var(--u)*20);border-radius:50%;background:radial-gradient(#fff,#e9e9ef);box-shadow:0 0 0 calc(var(--u)*.6) ${ctx.equip?.('plate')?.color || '#cfd3e6'}"><div id="rg" style="position:absolute;inset:0;border-radius:50%;border:calc(var(--u)*.6) solid #ffd23a"></div></div><div class="mgres o" id="res"></div></div><div class="mgrow"><button class="go" id="go">PLACE!</button></div>`
    openMg('PLATE UP', html, (dt) => {
      if (i >= list.length) return
      ring -= dt * 1.0 * SP()
      $m('#rg').style.transform = `scale(${Math.max(0.3, ring)})`
      $m('#hint').textContent = `Place the ${list[i].name} - tap when the ring closes!`
      if (ring < 0.35) place(0.3, true)
    }, { closable: false })
    const place = (q, miss) => {
      sum += q
      const el = document.createElement('div')
      el.textContent = list[i].icon
      const a = (i / list.length) * 6.28
      el.style.cssText = `position:absolute;left:${50 + Math.cos(a) * 24}%;top:${50 + Math.sin(a) * 24}%;transform:translate(-50%,-50%);font-size:calc(var(--u)*5)`
      $m('#plate').appendChild(el)
      $m('#res').textContent = miss ? 'MISS' : q > 0.9 ? 'PERFECT!' : 'GOOD'
      if (plate3d) {
        const sp = ctx.sprite?.(list[i].icon, 0.2)
        if (sp) {
          sp.position.set(Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2)
          plate3d.add(sp)
        }
      }
      sfx.pop()
      feedback(q, P?.plate)
      i++
      ring = 2.2
      if (i >= list.length) {
        S.q.plate = sum / list.length
        setTimeout(() => {
          closeMg()
          advance()
        }, 500)
      }
    }
    $m('#go').onclick = () => {
      if (i >= list.length) return
      const e = Math.abs(ring - 1)
      place(e < 0.15 ? 1 : e < 0.35 ? 0.7 : 0.3, false)
    }
  }

  // --- grades to the server: once per step, in order, never faster than the server accepts -------------------
  const MIN_STEP_MS = { chop: 3000, cook: 2500, season: 1500, plate: 6000 } // keep in step with the backend
  let gradeChain = Promise.resolve()
  let lastGradeAt = 0
  function sendGrade(step, q) {
    if (!online()) return
    const tok = S.tok
    gradeChain = gradeChain.then(async () => {
      const need = MIN_STEP_MS[step] * (ctx.net.scale() || 1) + 250
      const since = lastGradeAt ? Date.now() - lastGradeAt : ctx.net.sinceStart() * 1000
      if (since < need) await new Promise((r) => setTimeout(r, need - since))
      if (tok !== S.tok || !online()) return
      ctx.net.send('grade', { step, q })
      lastGradeAt = Date.now()
    })
  }
  // The basket + cook method (the server scores recipes and method fit from them).
  const sendDish = () => online() && ctx.net.send('dish', { items: S.basket.map((b) => b.name), method: S.method })
  function sendServe() {
    if (!online()) return
    const tok = S.tok
    gradeChain = gradeChain.then(() => {
      if (tok !== S.tok) return
      sendDish()
      ctx.net.send('serve')
    })
  }

  // --- steps -------------------------------------------------------------------------------------------------------------
  function advance() {
    if (S.practice) return finishPractice()
    const key = ['chop', 'cook', 'season', 'plate'][S.step]
    if (key) {
      const g = S.q[key]
      const pay = Math.round(4 + g * 8) + (g >= 0.9 ? 6 : 0)
      const got = ctx.addCoins(pay)
      ctx.xp(4 + Math.round(g * 10))
      ctx.pb(key, g)
      sendGrade(key, g)
      if (g >= 0.9) {
        S.perfects++
        ctx.stat('perfects')
      }
      ui.toast(`${GRADE(g)}! +${got} Wins`, g >= 0.6 ? 'good' : '')
    }
    S.step++
    ui.steps(STEPS, S.step)
    ui.stage(true, null, null, STEP_HINT[Math.min(S.step, 4)])
    if (S.step >= 4) startCarry()
    else showStepMarkers()
  }

  function startCarry() {
    S.carrying = true
    dropPlate()
    plateMesh = makePlate()
    K.root.add(plateMesh)
    ui.banner('PLATED!', 'Carry your dish to THE PASS and serve it!', 'green', 2400)
    sfx.ding()
    showStepMarkers()
  }
  function serveAtPass() {
    if (!S.carrying) return
    S.carrying = false
    if (plateMesh) plateMesh.position.set(K.pass.x, K.pass.y + 0.05, K.pass.z)
    fx.sparkle(K.pass.x, K.pass.y + 0.4, K.pass.z, { count: 16 })
    clearMarkers(stepMarkers)
    S.step = 5
    ui.steps(STEPS, 5)
    serve()
  }

  async function serve() {
    const tok = S.tok
    if (S.burnt && !S.practice) ctx.stat('burnedOn')
    S.timeFrac = clamp(S.cookT / S.cookTotal)
    if (S.rushT > 0) {
      S.rushOk = true
      ui.toast('RUSH ORDER served in time! Speed bonus!', 'good')
    }
    if (S.timeFrac >= 0.3) ctx.stat('fastServe')
    sendServe()
    ui.banner('SERVED!', 'Your dish is ready for the judges.', 'green', 2200)
    sfx.fanfare()
    sfx.applause(1.4)
    await wait(2300, tok).catch(() => {})
    if (tok === S.tok) handsUp()
  }

  // --- events -------------------------------------------------------------------------------------------------------------
  const lampEl = document.createElement('div')
  lampEl.id = 'k-dark'
  {
    const hud = document.getElementById('hud')
    hud.insertBefore(lampEl, hud.firstChild)
  }
  let lampLight = null
  function powerCut() {
    ui.banner(EVENT_INFO.power.title, EVENT_INFO.power.sub, 'red', 3200)
    sfx.chaos()
    sfx.ooh()
    S.power = 9
    lampEl.classList.add('on')
    lampLight = new PointLight('#ffc46a', 40, 7, 2)
    lampLight.position.set(own.x, 3.4, own.z + 0.4)
    K.root.add(lampLight)
  }
  function powerBack(silent = false) {
    S.power = 0
    lampEl.classList.remove('on')
    if (lampLight) K.root.remove(lampLight)
    lampLight = null
    if (silent || !S.active) return
    ui.banner("POWER'S BACK!", '', 'green', 2000)
    sfx.ding()
  }
  function updateLamp() {
    if (!S.power) return
    const w = window.innerWidth
    const h = window.innerHeight
    const p = ctx.project?.(own.x, 1.9, own.z) || { x: w / 2, y: h * 0.6 }
    const r = Math.min(w, h) * 0.2
    lampEl.style.background = `radial-gradient(circle at ${p.x}px ${p.y}px, rgba(255,190,90,0.10) 0, rgba(0,0,0,0) ${r * 0.7}px, rgba(0,0,0,0.9) ${r * 1.6}px)`
  }

  let fireMarker = null
  const setFireMarker = (text, p, y) => {
    fireMarker?.remove()
    fireMarker = p ? ctx.marker(text, p.x, y, p.z) : null
  }
  function greaseFire() {
    ui.banner(EVENT_INFO.fire.title, EVENT_INFO.fire.sub, 'red', 3600)
    sfx.chaos()
    sfx.ooh()
    ctx.shake?.(0.15)
    const p = ctx.playerPos()
    const ext = K.extinguishers.slice().sort((a, b) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z))[0]
    S.fire = { t: 16 * (online() ? ctx.net.scale() || 1 : 1), stage: 'grab', left: 6, ext }
    setFireMarker('EXTINGUISHER', ext, 2.2)
    document.getElementById('mg').classList.add('k-hold')
  }
  function fireDone(scorched) {
    if (!S.fire) return
    S.fire.ext.mesh.visible = true
    S.fire = null
    setFireMarker(null)
    document.getElementById('mg').classList.remove('k-hold')
    if (scorched) {
      S.penalty += 0.1
      ui.toast('The fire scorched your dish!', 'bad')
    }
  }
  function fireAction() {
    const f = S.fire
    if (f.stage === 'grab') {
      f.stage = 'spray'
      f.ext.mesh.visible = false
      sfx.pop()
      ui.toast('Got it! Back to your station - spray the fire!', 'good')
      setFireMarker('SPRAY HERE', own, 3.6)
      return
    }
    f.left--
    sfx.splat()
    fx.poof(own.x, 2.2, own.z, { count: 10, color: '#ffffff', size: 1.1 })
    if (f.left <= 0) {
      ctx.net?.send('fireOut')
      fireDone(false)
      ctx.stat('fireOut')
      ui.toast('Fire out! Nice work!', 'good')
      sfx.ding()
      sfx.applause(2)
    }
  }
  function firePrompt(p) {
    const f = S.fire
    if (!f) return null
    if (f.stage === 'grab') return Math.hypot(p.x - f.ext.x, p.z - f.ext.z) < 2.6 ? { name: 'Extinguisher', action: 'Grab it' } : null
    return Math.hypot(p.x - own.x, p.z - (own.z + 1.8)) < 3.6 ? { name: 'Grease fire', action: `Spray! (${f.left})` } : null
  }
  function rushOrder() {
    S.rushT = RUSH_WINDOW * (online() ? ctx.net.scale() || 1 : 1)
    ui.banner(EVENT_INFO.rush.title, EVENT_INFO.rush.sub, 'orange', 3000)
    sfx.whistle()
  }
  function hotStoves() {
    S.hotT = HOT_WINDOW * (online() ? ctx.net.scale() || 1 : 1)
    ui.banner(EVENT_INFO.hotoven.title, EVENT_INFO.hotoven.sub, 'red', 3000)
    sfx.chaos()
    ctx.shake?.(0.08)
  }
  function runEvent(kind) {
    if (!S.active || S.phase !== 'cook') return
    if (kind === 'power') powerCut()
    else if (kind === 'fire') greaseFire()
    else if (kind === 'rush') rushOrder()
    else if (kind === 'hotoven') hotStoves()
  }

  // --- flow ------------------------------------------------------------------------------------------------------------------
  async function start() {
    const tok = ++S.tok
    S.active = true
    S.basket = []
    S.step = 0
    S.penalty = 0
    S.burnt = false
    S.cookOutcome = ''
    S.method = 'raw'
    S.sauce = 0
    S.carrying = false
    S.power = 0
    S.hotT = S.rushT = 0
    S.rushOk = false
    S.combo = S.bestCombo = 0
    S.lastSec = -1
    S.tier = ctx.tier?.() ?? 0
    S.q = { chop: 0.2, cook: 0.2, season: 0.2, plate: 0.2 }
    if (online()) {
      try {
        await until(() => ctx.net.mystery() && ctx.net.mine(), tok)
      } catch (e) {
        if (e === CANCEL) return
        throw e
      }
      myIdx = Math.max(0, ctx.net.mine().station)
      own = K.stations[myIdx]
      offEvent?.()
      offEvent = ctx.net.on('event', (ev) => runEvent(ev.kind))
      S.twist = ctx.net.twist() || ''
      S.plan = []
    } else {
      myIdx = 1
      own = K.stations[1]
      // Offline: two different events at random times, and a Judge's Twist half of the time.
      const pool = EVENT_POOL.slice().sort(() => Math.random() - 0.5)
      S.plan = [{ kind: pool[0], at: rnd(35, 60) }, { kind: pool[1], at: rnd(85, 125) }]
      S.twist = Math.random() < 0.5 ? pick(Object.keys(TWISTS)) : ''
    }
    const m = online() ? ctx.net.mystery() : S.nextMystery || pick(MYSTERY)
    S.nextMystery = null
    S.perfects = 0
    S.mystery = m
    S.basket.push({ name: m, icon: iconOf(m), star: true, cat: CAT_OF[m] })
    JUDGES.forEach((j) => {
      const n = ctx.crowd.spawn({ name: null, x: KITCHEN.ox + j.x, z: K.judgeTable.z - 1.5, yaw: 0, look: { ...j.look, noAcc: true } })
      n.group.position.y = 0.3
      n.group.scale.setScalar(1.08)
      judgeNpcs.push(n)
    })
    ownMarker = ctx.marker('YOUR STATION ' + (myIdx + 1), own.x, 4.6, own.z)
    try {
      S.phase = 'reveal'
      setMood('tense')
      drawBasket()
      const t = tierOf()
      ui.banner('MYSTERY INGREDIENT: ' + m.toUpperCase(), `${t.name} audition · You MUST cook with it!`, 'orange', 4200)
      sfx.drumroll(1.2)
      setTimeout(() => tok === S.tok && sfx.fanfare(), 1250)
      ctx.onReveal?.(m)
      if (S.twist) {
        setTimeout(() => {
          if (tok !== S.tok) return
          ui.banner("JUDGE'S TWIST!", `Include ${TWISTS[S.twist]} for a bonus!`, 'blue', 3400)
          sfx.whistle()
        }, 2600)
      }
      if (online()) await until(() => ['pantry', 'cook'].includes(ctx.net.phase()), tok)
      else await wait(S.twist ? 5600 : 4400, tok)
      S.phase = 'pantry'
      S.t = PANTRY_T
      ui.stage(true, 'PANTRY DASH', fmt(PANTRY_T), S.twist ? `Grab up to 5 - include ${TWISTS[S.twist]}!` : 'Grab up to 5 ingredients!')
      clearMarkers(navMarkers)
      markAt(navMarkers, 'PANTRY', K.pantry, 4.4)
      markAt(navMarkers, 'COLD ROOM', K.coldRoom, 4.4)
      ui.steps([], 0)
      sfx.whistle()
      ctx.releasePlayer()
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  function startCook() {
    closeMg()
    ctx.teleport(own.x, 0.5, own.z + 1.8, Math.PI)
    S.phase = 'cook'
    S.cookTotal = (COOK_T + 10 * (ctx.assist?.() ?? 0)) * (online() ? ctx.net.scale() : 1)
    S.cookT = S.cookTotal
    S.step = 0
    S.carrying = false
    gradeChain = Promise.resolve()
    lastGradeAt = 0
    clearMarkers(navMarkers)
    showStepMarkers()
    ui.stage(true, 'COOK!', fmt(S.cookT), STEP_HINT[0])
    ui.steps(STEPS, 0)
    ui.banner('COOK!', 'Chop, cook, season and plate - go go go!', 'orange', 2600)
    sfx.confetti()
    sfx.whistle()
    sendDish()
  }

  async function handsUp() {
    const tok = S.tok
    sendServe()
    S.phase = 'handsup'
    S.carrying = false
    closeMg()
    ui.dark(0)
    powerBack(true)
    fireDone(false)
    clearMarkers(stepMarkers)
    guide.visible = false
    S.hotT = S.rushT = 0
    setUrgency(0)
    ui.urgent(false)
    ui.stage(false)
    ui.basket(null)
    ui.banner('HANDS UP!', 'Utensils down. The judges will call you up.', 'blue', 2600)
    sfx.whistle()
    setMood('suspense')
    ctx.lockPlayer()
    try {
      await wait(2800, tok)
      await ctx.fadeTo(async () => {
        ctx.teleport(K.balcony.x, K.balcony.y, K.balcony.z, Math.PI)
        ctx.setView(0, 0.3, 8)
      })
      ctx.releasePlayer()
      ui.banner('HANDS UP!', 'Wait on the balcony - play Veggie Catch while the judges get ready!', 'blue', 4000)
      S.phase = 'wait'
      S.waitT = WAIT_T
      ui.holdShow(true)
      ui.$('bigtimer').style.display = 'none'
      ui.$('b-skiptime').style.display = 'none'
      ui.actShow(true)
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  function skipWait() {
    return S.phase === 'wait'
  }

  // Three judged categories (+ the dish bonuses). Mirrors the server's categories().
  function cats() {
    const q = S.q
    const d = dishBonus(S.basket.map((b) => b.name), S.method, S.mystery, S.twist)
    const mystery = clamp((q.cook + q.plate) / 2 + d.fit)
    const technique = clamp((q.chop + q.cook + q.season + q.plate) / 4)
    const presentation = clamp(q.plate * 0.65 + S.timeFrac * 0.35)
    const extra = d.diversity + d.recipeBonus + d.twistBonus + (S.rushOk ? RUSH_BONUS : 0)
    const total = clamp(mystery * 0.3 + technique * 0.45 + presentation * 0.25 + extra - S.penalty)
    const info = { recipe: d.recipe?.id || '', recipeBonus: d.recipeBonus, fit: d.fit, twistOk: d.twistOk, rush: S.rushOk }
    if (!S.basket.some((b) => b.name === S.mystery)) return { mystery: 0, technique, presentation, total: 0, ...info }
    return { mystery, technique, presentation, total, ...info }
  }

  async function judging() {
    const tok = S.tok
    S.phase = 'judging'
    ui.holdShow(false)
    ui.actShow(false)
    ctx.closeSide?.()
    try {
      await ctx.fadeTo(async () => {
        ctx.teleport(KITCHEN.ox, 0.4, K.judgeTable.z + 3.6, Math.PI)
        ctx.setView(0, 0.2, 6.5)
        ctx.lockPlayer()
      })
      if (!plateMesh) {
        plateMesh = makePlate()
        K.root.add(plateMesh)
      }
      plateMesh.position.set(KITCHEN.ox, 1.6, K.judgeTable.z + 0.45)
      plateMesh.scale.setScalar(1.6)
      ui.banner('JUDGING', 'Your dish is presented first!', 'blue', 2200)
      let srv = null
      if (online()) srv = await ctx.net.waitResults()
      if (tok !== S.tok) return
      const c = srv ? { ...cats(), ...srv.cats } : cats()
      const s = c.total
      S.score = s
      S.steam = s
      await wait(600, tok)
      const photo = ctx.snapshot?.() || null // a photo of your plate in front of the judges
      S.basket.forEach((b, i) => ctx.floater(b.icon, KITCHEN.ox - 1.2 + i * 0.5, 3.2, K.judgeTable.z + 1.2, 0.9, 3))
      await wait(1800, tok)
      const pass = srv ? srv.pass : s >= tierOf().passMin
      const closeCall = srv ? srv.closeCall : !pass && s >= tierOf().passMin - 0.08
      // Each judge votes on their own focus: technique / flavour (mystery + recipe) / presentation.
      const recipe = c.recipe ? RECIPES.find((r) => r.id === c.recipe) || null : null
      const focus = [c.technique, clamp(c.mystery + (c.recipeBonus || 0) * 3), c.presentation]
      const oks = focus.map((f) => f + rnd(-0.06, 0.06) >= 0.55)
      const fixOrder = [0, 1, 2].sort((a, b) => (pass ? focus[b] - focus[a] : focus[a] - focus[b]))
      for (const k of fixOrder) {
        const yesN = oks.filter(Boolean).length
        if (pass && yesN < 2 && !oks[k]) oks[k] = true
        if (!pass && yesN > 1 && oks[k]) oks[k] = false
      }
      const dish = recipe ? recipe.name : `${S.mystery} dish`
      const fill = (l) => l.replace(/\{dish\}/g, dish).replace(/\{myst\}/g, (S.mystery || 'dish').toLowerCase())
      let yes = 0
      const votes = []
      for (let ji = 0; ji < JUDGES.length; ji++) {
        const j = JUDGES[ji]
        const ok = oks[ji]
        if (ok) yes++
        votes.push(ok)
        const L = JUDGE_LINES[ji]
        let pool = ok ? L.yes : L.no
        if (!ok && ji === 0 && S.cookOutcome === 'burnt' && L.burnt) pool = L.burnt
        if (!ok && ji === 0 && c.fit < -0.1 && L.raw) pool = L.raw
        if (ok && ji === 1 && recipe && L.recipe) pool = L.recipe
        const line = fill(pick(pool))
        ctx.focusJudge?.(judgeNpcs[ji])
        ui.subtitle(j.name, '')
        await wait(500, tok)
        for (let i = 1; i <= line.length; i += 2) {
          ui.subtitle(j.name, line.slice(0, i + 1))
          if (i % 4 === 1) sfx.voice(ji)
          await wait(28, tok)
        }
        ui.subtitle(j.name, line)
        sfx.drumroll(0.6)
        await wait(700, tok)
        const jn = judgeNpcs[ji]
        ctx.floater(ok ? '\u{1F44D}' : '\u{1F44E}', jn.x, 3.4, jn.z, 1.6, 1.8)
        if (ok) {
          sfx.ding()
          fx.sparkle(jn.x, 3, jn.z, { count: 14 })
        } else sfx.error()
        ui.pop(ok ? 'YES!' : 'NO', ok ? 'good' : 'miss')
        await wait(1500, tok)
      }
      ctx.focusJudge?.(null)
      ui.subtitle('', '')
      // The big moment: a held beat + drumroll before the verdict.
      ui.banner('THE VERDICT...', `${yes} of 3 judges said yes`, 'blue', 0)
      setMood('suspense')
      sfx.drumroll(1.8)
      await wait(2100, tok)
      const t = tierOf()
      const veteran = !!ctx.hasTier?.(S.tier) // already holds this apron: an Encore run
      const res = pass
        ? veteran
          ? ['TOP HALF AGAIN!', 'The judges still love your cooking, chef!', 'green']
          : [`${t.short} APRON!`, t.id === 0 ? "You're in the top half - you're a Next Chef!" : `You earned the ${t.name}!`, 'green']
        : closeCall
          ? ['SO CLOSE!', `Just under the line - one more try for the ${t.name}.`, 'orange']
          : ['NOT TODAY', 'The judges say no. Back in line, chef!', 'red']
      ui.banner(res[0], res[1], res[2], 0)
      ctx.shake?.(pass ? 0.12 : 0.04)
      const payout = srv ? srv.payout : pass ? 100 + Math.round(s * 120) : 15 + Math.round(s * 45) + (closeCall ? 25 : 0)
      const bonus = ctx.auditionBonus ? ctx.auditionBonus(pass, payout) : null
      const got = ctx.addCoins(payout) + (bonus ? bonus.coins : 0)
      if (pass) {
        setMood('triumph')
        ctx.fx.confetti(KITCHEN.ox, 3, K.judgeTable.z + 3.6, 160)
        sfx.fanfare()
        sfx.confetti()
        sfx.cheer()
      } else {
        sfx.trombone()
      }
      ctx.stat('cooked')
      await wait(1800, tok)
      ui.banner(res[0], '+' + got + ' Wins', res[2], 0)
      sfx.coin()
      await wait(2600, tok)
      ui.banner('', '', 'orange', 1)
      S.phase = 'done'
      S.steam = 0
      const keys = ['chop', 'cook', 'season', 'plate']
      const qq = srv ? srv.q : S.q
      const weak = keys.slice().sort((a, b) => qq[a] - qq[b])[0]
      const board = [{ name: 'You', score: s, you: true }]
      const myst = (S.mystery || 'dish').toLowerCase()
      let tip = TIPS[weak]
      if (weak === 'cook' && S.cookOutcome === 'raw') tip = ['Cook', `Your ${myst} was raw - take it out in the golden zone.`, 'pan']
      else if (weak === 'cook' && S.cookOutcome === 'burnt') tip = ['Cook', `Your ${myst} burned - take it out in the golden zone, before the red.`, 'pan']
      if (c.fit < 0 && weak !== 'chop') tip = ['Cook', `The ${myst} did not suit "${S.method}". Try ${c.fit < -0.1 ? 'cooking it' : 'another method'} next time.`, 'pan']
      ctx.finish({
        bonus, pass, closeCall, yes, votes, score: s, cats: c, q: { ...qq }, perfects: srv ? srv.perfects : S.perfects, coins: got, res, tip, weak,
        board: srv ? srv.board : board, rank: srv?.rank, of: srv?.of, passCount: srv?.passCount,
        recipe, method: S.method, fit: c.fit, twist: S.twist, twistOk: !!c.twistOk, rush: !!c.rush, tier: S.tier, basket: S.basket.map((b) => b.name), bestCombo: S.bestCombo, photo, mystery: S.mystery,
      })
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  // --- practice / academy: any minigame, no lobby, no penalty ------------------------------------
  const PRACTICE = {
    chop: () => chopGame(),
    pan: () => donenessGame('PAN FRY', 0.26),
    stir: () => stirGame(false),
    season: () => seasonGame(),
    plate: () => plateGame(),
  }
  // opts: { speed, zone, onDone(g) } (academy lessons); plain practice uses the defaults.
  let practiceDoneCb = null
  function practice(kind, opts = {}) {
    if (S.active || !PRACTICE[kind]) return false
    S.practice = kind
    S.lessonSpeed = opts.speed ?? 1
    S.lessonZone = opts.zone ?? 1
    practiceDoneCb = opts.onDone || null
    S.combo = 0
    S.q = { chop: 0.2, cook: 0.2, season: 0.2, plate: 0.2 }
    S.basket = [['Mushroom', '\u{1F344}'], ['Rice', '\u{1F35A}'], ['Salmon', '\u{1F41F}'], ['Lobster', '\u{1F99E}']].map(([name, icon]) => ({ name, icon, cat: CAT_OF[name] }))
    PRACTICE[kind]()
    return true
  }
  function finishPractice() {
    const kind = S.practice
    S.practice = null
    const key = { chop: 'chop', pan: 'cook', stir: 'cook', season: 'season', plate: 'plate' }[kind]
    const cb = practiceDoneCb
    practiceDoneCb = null
    if (cb) cb(S.q[key])
    else ctx.practiceDone?.(kind, S.q[key])
  }
  function rollMystery() {
    S.nextMystery = pick(MYSTERY)
    return S.nextMystery
  }

  function stop() {
    S.tok++
    S.practice = null
    practiceDoneCb = null
    offEvent?.()
    offEvent = null
    S.active = false
    S.phase = 'idle'
    S.steam = 0
    closeMg()
    ui.stage(false)
    ui.basket(null)
    ui.dark(0)
    ui.actShow(false)
    ui.subtitle('', '')
    ui.banner('', '', 'orange', 1)
    ui.urgent(false)
    setUrgency(0)
    ctx.focusJudge?.(null)
    powerBack(true)
    fireDone(false)
    S.carrying = false
    dropPlate()
    clearMarkers(stepMarkers)
    clearMarkers(navMarkers)
    guide.visible = false
    ownMarker?.remove()
    ownMarker = null
    for (const n of judgeNpcs) ctx.crowd.remove(n)
    judgeNpcs = []
  }

  // --- per frame ------------------------------------------------------------------------------------------------------------------
  function update(dt, t) {
    if (!S.active) return
    const p = ctx.playerPos()
    ownMarker?.update(t)
    for (const m of stepMarkers) m.update(t)
    for (const m of navMarkers) m.update(t)
    fireMarker?.update(t)
    updateGuide(p, t)
    if (S.carrying && plateMesh) plateMesh.position.set(p.x, p.y + 2.45, p.z)
    if (S.power > 0) {
      S.power -= dt
      if (S.power <= 0) powerBack()
      else updateLamp()
    }
    // steam over the plate at the judges' table: more steam for a better dish
    if (S.steam && plateMesh && Math.random() < dt * (4 + S.steam * 16)) {
      const q = plateMesh.position
      fx.spawn({ x: q.x + rnd(-0.3, 0.3), y: q.y + 0.3, z: q.z + rnd(-0.3, 0.3), vx: rnd(-0.05, 0.05), vy: rnd(0.4, 0.8), vz: 0, life: rnd(1.4, 2.2), size: 0.25, size2: 0.9, color: '#ffffff', alpha: 0.25 + S.steam * 0.2 })
    }
    if (S.phase === 'pantry') {
      if (online()) {
        S.t = ctx.net.remaining()
        ui.stage(true, 'PANTRY DASH', fmt(S.t))
        if (ctx.net.phase() === 'cook') {
          autoFill()
          startCook()
        }
      } else {
        S.t -= dt
        ui.stage(true, 'PANTRY DASH', fmt(S.t))
        if (S.t <= 0 || (S.basket.length >= 6 && !S.mg)) {
          if (S.basket.length >= 6 && S.t > 1.5) S.t = 1.2
          else {
            autoFill()
            startCook()
          }
        }
      }
      const sec = Math.ceil(S.t)
      if (sec <= 5 && sec > 0 && sec !== S.lastSec) {
        S.lastSec = sec
        sfx.tick(true)
      }
    } else if (S.phase === 'cook') {
      if (online()) S.cookT = S.cookTotal - ctx.net.sinceStart()
      else S.cookT -= dt
      ui.stage(true, S.hotT > 0 ? 'HOT STOVES!' : S.rushT > 0 ? `RUSH ${Math.ceil(S.rushT)}s` : 'COOK!', fmt(S.cookT))
      const el = S.cookTotal - S.cookT
      if (!online()) {
        for (const ev of S.plan) {
          if (!ev.done && el > ev.at) {
            ev.done = true
            runEvent(ev.kind)
          }
        }
      }
      if (S.hotT > 0) {
        S.hotT -= dt
        if (S.hotT <= 0) ui.toast('The stoves cooled down', '')
      }
      if (S.rushT > 0) {
        S.rushT -= dt
        if (S.rushT <= 0 && !S.rushOk) ui.toast('Rush order missed', 'bad')
      }
      // The final 30 seconds: music speeds up, the clock pulses red, a big 10..1 countdown.
      const left = S.cookT / (online() ? ctx.net.scale() || 1 : 1)
      const urgent = left <= 30 && S.step < 5
      setUrgency(urgent ? clamp(1 - left / 30) * 0.7 + 0.3 : 0)
      ui.urgent(urgent)
      const sec = Math.ceil(left)
      if (urgent && sec !== S.lastSec) {
        S.lastSec = sec
        if (sec <= 10 && sec > 0) {
          ui.count(sec)
          sfx.tick(true)
        } else if (sec % 5 === 0) sfx.heartbeat()
      }
      if (S.fire) {
        S.fire.t -= dt
        for (let i = 0; i < 3; i++) fx.spawn({ x: own.x + rnd(-0.8, 0.8), y: 1.9, z: own.z + rnd(-0.5, 0.5), vx: rnd(-0.3, 0.3), vy: rnd(1.5, 3.5), vz: rnd(-0.3, 0.3), life: rnd(0.5, 1), size: rnd(0.5, 1.1), size2: 0.1, color: ['#ff6a00', '#ffb02e', '#ff3d00'][i % 3], additive: true, alpha: 0.9 })
        if (S.fire.t <= 0) fireDone(true)
      }
      if (S.cookT <= 0) {
        closeMg()
        handsUp()
      }
    } else if (S.phase === 'wait') {
      if (online()) {
        const ph = ctx.net.phase()
        if (ph === 'wait') S.waitT = ctx.net.remaining()
        ui.$('hold-label').textContent = 'Judging In ' + fmt(S.waitT)
        if (ph === 'judging' || ph === 'done') judging()
      } else {
        S.waitT -= dt
        ui.$('hold-label').textContent = 'Judging In ' + fmt(S.waitT)
        if (S.waitT <= 0) judging()
      }
    }
  }

  function prompt() {
    if (!S.active) return null
    const p = ctx.playerPos()
    if (S.phase === 'cook' && S.fire) return firePrompt(p)
    if (S.mg) return null
    if (S.phase === 'pantry') {
      for (const c of K.crates) if (Math.hypot(p.x - c.x, p.z - c.z) < 3.2) return { name: c.name, action: 'Browse' }
    } else if (S.phase === 'cook' && S.step < 4) {
      if (Math.hypot(p.x - own.x, p.z - (own.z + 1.5)) < 4.2) return { name: STEPS[S.step], action: STEP_ACT[S.step] }
    } else if (S.phase === 'cook' && S.carrying) {
      if (Math.hypot(p.x - K.pass.x, p.z - (K.pass.z + 1.2)) < 3) return { name: 'THE PASS', action: STEP_ACT[4] }
    }
    return null
  }

  function interact() {
    if (!S.active) return
    const p = ctx.playerPos()
    if (S.phase === 'cook' && S.fire) {
      if (firePrompt(p)) fireAction()
      return
    }
    if (S.mg) return
    if (S.phase === 'pantry') {
      const c = K.crates.find((c) => Math.hypot(p.x - c.x, p.z - c.z) < 3.2)
      if (c) openCrate(c)
    } else if (S.phase === 'cook' && prompt()) {
      sfx.click()
      if (S.carrying) serveAtPass()
      else [chopGame, cookMenu, seasonGame, plateGame][S.step]()
    }
  }

  return {
    start,
    stop,
    practice,
    rollMystery,
    MYSTERY,
    update,
    interact,
    prompt,
    skipWait,
    get active() {
      return S.active
    },
    get phase() {
      return S.phase
    },
    get practicing() {
      return !!S.practice
    },
    closeMg,
  }
}
