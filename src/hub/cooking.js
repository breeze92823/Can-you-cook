import { KITCHEN } from './stages.js'

// Phase 4 (mystery ingredient -> pantry dash -> cook: chop / cook / season / plate)
// and phase 5 (wait on the balcony -> the three judges taste -> verdict).
export const CRATES = {
  protein: [['Salmon', '🐟'], ['Lobster', '🦞'], ['Wagyu', '🐄'], ['Chicken', '🍗']],
  grains: [['Rice', '🍚'], ['Bread', '🍞'], ['Pasta', '🍝']],
  veg: [['Mushroom', '🍄'], ['Carrot', '🥕'], ['Tomato', '🍅'], ['Pepper', '🫑']],
  fruit: [['Lemon', '🍋'], ['Apple', '🍎'], ['Berries', '🫐']],
  sauces: [['Honey', '🍯'], ['Soy Sauce', '🫗'], ['Chili', '🌶️']],
  garnish: [['Herbs', '🌿'], ['Garlic', '🧄'], ['Olives', '🫒']],
}
const MYSTERY = ['Mushroom', 'Lobster', 'Salmon', 'Wagyu', 'Rice', 'Carrot', 'Lemon', 'Honey']
const STEPS = ['Chop', 'Cook', 'Season', 'Plate', 'Serve']
const PANTRY_T = 15 // seconds of Pantry Dash
const COOK_T = 180 // seconds of cooking
const PASS_MIN = 0.5 // a real player must clear this to pass (on top of the top-half rule)
const TIPS = {
  chop: ['Chop', 'Your chopping was uneven - tap CHOP right when the needle is in the green.', 'chop'],
  cook: ['Cook', 'The cook was off - take it out in the golden zone, or keep the stir in the green.', 'pan'],
  season: ['Season', 'The seasoning was off - stop SHAKE inside the green zone, then press DONE.', 'season'],
  plate: ['Plate', 'The plating was messy - tap PLACE! just as the ring closes on the plate.', 'plate'],
}
const GRADE = (g) => (g >= 0.9 ? 'PERFECT' : g >= 0.6 ? 'GOOD' : 'OK')
const STEP_HINT = ['Step 1: chop your ingredients at the board', 'Step 2: cook it - pick the pan, pot or oven (or plate it raw)', 'Step 3: season it - a pinch of salt!', 'Step 4: plate it up at the plate', 'Serve it!']
const STEP_ACT = ['Chop here', 'Cook it', 'Season', 'Plate up']
const JUDGES = [
  { name: 'Chef Mateo', hair: '#1c1410', look: { top: '#15151a', pants: '#15151a', hair: '#1c1410', skin: '#c58c5f', coat: true, beard: true, style: 'fringe', apron: false, mouth: 'smirk' }, x: -5 },
  { name: 'Chef Priya', hair: '#222', look: { top: '#f3f3f3', pants: '#222', hair: '#2a1a10', skin: '#8d5a3a', coat: true, style: 'long', apron: false, mouth: 'smile' }, x: 0 },
  { name: 'Chef Blake', hair: '#c9a15a', look: { top: '#1b2a5e', pants: '#222', hair: '#c9a15a', skin: '#f6d5b8', coat: true, glasses: true, style: 'spiky', apron: false, mouth: 'smile' }, x: 5 },
]
const YES = ['This tastes like home. Yes!', 'Beautifully balanced. That is a yes from me.', 'I would eat this every day. Yes!', 'Confident cooking. Yes!']
const NO = ['It needs more seasoning... sorry, no.', 'The texture is off. That is a no.', 'Not quite there today. No.', 'Too rough around the edges. No.']
const fmt = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const iconOf = (n) => Object.values(CRATES).flat().find((i) => i[0] === n)?.[1] ?? '🍽️'

export function createCooking(ctx) {
  const { ui, sfx, fx, stages } = ctx
  const AS = () => 1 + 0.15 * (ctx.assist?.() ?? 0) // comeback assist after fails: wider green zones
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
    events: { power: false, fire: false },
    waitT: 0,
    mg: null,
    practice: null,
    perfects: 0,
    cookTotal: COOK_T,
    timeFrac: 0.5,
    nextMystery: null,
  }
  const CANCEL = new Error('cancel')
  const wait = (ms, tok) => new Promise((r) => setTimeout(r, ms)).then(() => {
    if (tok !== S.tok) throw CANCEL
  })
  let raf = 0
  let lastRaf = 0
  let ownMarker = null
  let others = []
  let judgeNpcs = []

  // --- minigame plumbing ------------------------------------------------------------------------
  function closeMg() {
    cancelAnimationFrame(raf)
    S.mg = null
    ui.mg(null)
  }
  function openMg(title, html, tick, { closable = true } = {}) {
    closeMg()
    const m = ui.mg(title, html)
    if (closable || S.practice) {
      const x = document.createElement('button')
      x.className = 'mgx'
      x.textContent = '✕'
      x.onclick = () => closeMg()
      m.querySelector('.mgp').appendChild(x)
    }
    S.mg = { tick }
    lastRaf = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, (now - lastRaf) / 1000)
      lastRaf = now
      if (S.mg?.tick) S.mg.tick(dt)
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
      if (!S.mg || e.repeat) return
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

  // --- pantry ----------------------------------------------------------------------------------------
  // At 0:00 the pantry closes: empty basket slots are filled with random pantry items.
  function autoFill() {
    closeMg()
    const all = Object.entries(CRATES).flatMap(([cat, list]) => list.map(([n]) => ({ n, cat })))
    let filled = 0
    while (S.basket.length < 6) {
      const c = all[Math.floor(Math.random() * all.length)]
      if (S.basket.some((b) => b.name === c.n)) continue
      S.basket.push({ name: c.n, icon: iconOf(c.n), cat: c.cat })
      filled++
    }
    drawBasket()
    if (filled) ui.toast(`Pantry closed! ${filled} random item${filled > 1 ? 's' : ''} added`, '')
  }
  function openCrate(crate) {
    const items = CRATES[crate.id]
    const render = () => {
      const picked = S.basket.length - 1
      const html = `<div class="mgh">${picked} / 5 picked</div><div class="mgrow">${items.map(([n, ic]) => `<button class="ing ${S.basket.some((b) => b.name === n) ? 'on' : ''}" data-n="${n}"><span class="ii">${ic}</span>${n}<small>${S.basket.some((b) => b.name === n) ? 'In your basket' : ''}</small></button>`).join('')}</div>`
      const m = openMg(crate.name, html, null)
      m.querySelectorAll('.ing').forEach((b) => {
        b.onclick = () => {
          const n = b.dataset.n
          const idx = S.basket.findIndex((x) => x.name === n)
          if (idx > 0) S.basket.splice(idx, 1)
          else if (idx < 0) {
            if (S.basket.length >= 6) return ui.toast('Basket is full!', 'bad')
            S.basket.push({ name: n, icon: iconOf(n), cat: crate.id })
          } else return ui.toast('The mystery ingredient has to stay!', 'bad')
          sfx.pop()
          drawBasket()
          render()
        }
      })
    }
    render()
  }

  // --- chop ---------------------------------------------------------------------------------------------
  function chopGame() {
    let x = 0
    let dir = 1
    let hits = 0
    let sum = 0
    const as = AS()
    const html = `<div class="mgh">Tap CHOP when the needle is in the green!</div><div class="mgbar"><div class="z" style="left:${50 - 10 * as}%;width:${20 * as}%;background:#4cd964"></div><div class="nd" id="nd"></div></div><div class="mgrow"><div class="mgres o" id="res">0 / 5 chops</div><button class="go" id="go">CHOP!</button></div>`
    openMg('CHOP', html, (dt) => {
      x += dir * dt * (1.1 + hits * 0.15)
      if (x > 1) (x = 1), (dir = -1)
      if (x < 0) (x = 0), (dir = 1)
      $m('#nd').style.left = x * 100 + '%'
    })
    $m('#go').onclick = () => {
      const good = Math.abs(x - 0.5) < 0.1 * as
      sum += good ? 1 : Math.max(0.25, 1 - Math.abs(x - 0.5) * 2)
      hits++
      sfx.bonk()
      fx.poof(own.x, 2, own.z, { count: 4, color: '#ffffff', size: 0.4, life: 0.4 })
      $m('#res').textContent = good ? `PERFECT! ${hits} / 5` : `${hits} / 5 chops`
      if (hits >= 5) {
        S.q.chop = sum / 5
        closeMg()
        advance()
      }
    }
  }

  // --- cook -----------------------------------------------------------------------------------------------
  function cookMenu() {
    const html = `<div class="mgh">Choose how to cook it</div><div class="mgrow"><button class="ing" data-m="pan"><span class="ii">🍳</span>Pan</button><button class="ing" data-m="pot"><span class="ii">🍲</span>Pot</button><button class="ing" data-m="oven"><span class="ii">♨️</span>Oven</button><button class="ing" data-m="raw"><span class="ii">🥗</span>Raw</button></div>`
    const m = openMg('COOK', html, null)
    m.querySelectorAll('.ing').forEach((b) => {
      b.onclick = () => {
        sfx.click()
        const k = b.dataset.m
        if (k === 'raw') {
          S.q.cook = 0.35
          closeMg()
          advance()
        } else if (k === 'pot') stirGame()
        else donenessGame(k === 'oven' ? 'BAKE' : 'PAN FRY', k === 'oven' ? 0.16 : 0.26)
      }
    })
  }
  function donenessGame(title, speed) {
    const as = AS()
    const hi = 0.62 + 0.22 * as
    let v = 0
    const html = `<div class="mgh" id="hint">${title === 'BAKE' ? "It's in the oven... take it out when it's golden!" : 'Sizzling... take it off when it is golden!'}</div><div class="mgrow"><div class="mgres o" id="res">Raw...</div></div><div class="mgbar"><div class="z" style="left:62%;width:${(hi - 0.62) * 100 - 2}%;background:#ffd23a"></div><div class="z" style="left:88%;width:9%;background:#ff5a5a"></div><div class="nd" id="nd"></div></div><div class="mgrow"><button class="go" id="go">TAKE IT OUT!</button></div>`
    openMg(title, html, (dt) => {
      v += dt * speed
      $m('#nd').style.left = Math.min(1, v) * 100 + '%'
      const r = $m('#res')
      r.textContent = v < 0.35 ? 'Raw...' : v < 0.62 ? 'Getting there...' : v < hi ? 'GOLDEN!' : 'BURNING!'
      if (Math.random() < dt * 4) sfx.sizzle?.()
      if (v >= 1.02) done(0.1)
    }, { closable: false })
    const done = (q) => {
      S.q.cook = q
      if (v > hi) S.burnt = true
      sfx.ding()
      closeMg()
      advance()
    }
    $m('#go').onclick = () => done(v >= 0.62 && v <= hi ? 1 - (Math.abs(v - (0.62 + hi) / 2) * 1.5) / as : v < 0.62 ? 0.25 + v * 0.5 : 0.15)
  }
  function stirGame() {
    const as = AS()
    const lo = 0.55 - 0.15 * as
    const hiS = 0.55 + 0.15 * as
    let v = 0.1
    let held = 0
    let t = 0
    const html = `<div class="mgh">Tap STIR! - keep it in the green</div><div class="mgrow"><div class="mgres o" id="res">Stir faster!</div></div><div class="mgbar"><div class="z" style="left:${lo * 100}%;width:${(hiS - lo) * 100}%;background:#4cd964"></div><div class="z" style="left:88%;width:9%;background:#ff5a5a"></div><div class="nd" id="nd"></div></div><div class="mgrow"><button class="go" id="go">STIR!</button></div>`
    openMg('SAUCE', html, (dt) => {
      t += dt
      v = Math.max(0, v - dt * 0.2)
      if (v > lo && v < hiS) held += dt
      $m('#nd').style.left = Math.min(1, v) * 100 + '%'
      $m('#res').textContent = v < lo ? 'Stir faster!' : v < hiS ? 'Perfect stir!' : 'Too fast!'
      if (held >= 4 || t > 14) {
        S.q.cook = clamp(held / 4) * 0.9 + 0.1
        if (S.q.cook >= 0.9) ctx.stat('perfectStir')
        sfx.ding()
        closeMg()
        advance()
      }
    }, { closable: false })
    $m('#go').onclick = () => {
      v = Math.min(1.05, v + 0.11)
      sfx.pop()
    }
  }

  // --- season ------------------------------------------------------------------------------------------------
  function seasonGame() {
    const as = AS()
    const sLo = 0.585 - 0.135 * as
    const sHi = 0.585 + 0.135 * as
    let v = 0
    const html = `<div class="mgh">Tap SHAKE (or Space) to add salt - stop in the green, then DONE</div><div class="mgrow"><div class="mgres o" id="res">Needs more</div></div><div class="mgbar"><div class="z" id="fill" style="left:0;width:0;background:#b8b8c8"></div><div class="z" style="left:${sLo * 100}%;width:${(sHi - sLo) * 100}%;background:#4cd964;opacity:.9"></div><div class="z" style="left:88%;width:9%;background:#ff5a5a"></div></div><div class="mgrow"><button class="go" id="shake">SHAKE!</button><button class="go or" id="done">DONE</button></div>`
    openMg('SEASON', html, () => {
      $m('#fill').style.width = Math.min(1, v) * 100 + '%'
      $m('#res').textContent = v < 0.25 ? 'Needs more' : v < sLo ? 'Almost...' : v < sHi ? 'Just right!' : 'Too salty!'
    }, { closable: false })
    $m('#shake').onclick = () => {
      v = Math.min(1.05, v + 0.07)
      sfx.step()
      fx.sparkle(own.x, 2.3, own.z, { count: 3, color: '#ffffff', size: 0.25, life: 0.5 })
    }
    $m('#done').onclick = () => {
      S.q.season = v >= sLo && v <= sHi ? 1 : v < sLo ? 0.3 + v : 0.25
      sfx.ding()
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
    const html = `<div class="mgh" id="hint"></div><div class="mgrow" style="position:relative;height:calc(var(--u)*22)"><div id="plate" style="position:relative;width:calc(var(--u)*20);height:calc(var(--u)*20);border-radius:50%;background:radial-gradient(#fff,#e9e9ef);box-shadow:0 0 0 calc(var(--u)*.6) #cfd3e6"><div id="rg" style="position:absolute;inset:0;border-radius:50%;border:calc(var(--u)*.6) solid #ffd23a"></div></div><div class="mgres o" id="res"></div></div><div class="mgrow"><button class="go" id="go">PLACE!</button></div>`
    openMg('PLATE UP', html, (dt) => {
      if (i >= list.length) return
      ring -= dt * 1.0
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
      sfx.pop()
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
      ctx.net?.send('grade', { step: key, q: g })
      if (g >= 0.9) {
        S.perfects++
        ctx.stat('perfects')
      }
      ui.toast(`${GRADE(g)}! +${got} Wins`, g >= 0.6 ? 'good' : '')
    }
    S.step++
    ui.steps(STEPS, S.step)
    ui.stage(true, null, null, STEP_HINT[Math.min(S.step, 4)])
    if (S.step >= 4) serve()
  }

  async function serve() {
    const tok = S.tok
    if (S.burnt && !S.practice) ctx.stat('burnedOn')
    S.timeFrac = clamp(S.cookT / S.cookTotal)
    ctx.net?.send('serve')
    ui.banner('SERVED!', 'Your dish is ready for the judges.', 'green', 2200)
    sfx.fanfare()
    await wait(2300, tok).catch(() => {})
    if (tok === S.tok) handsUp()
  }

  // --- events -------------------------------------------------------------------------------------------------------------
  function powerCut() {
    ui.banner('POWER CUT!', 'Lights out! Cook by your station lamp.', 'red', 3200)
    ui.dark(0.8)
    sfx.chaos()
    setTimeout(() => {
      if (!S.active) return
      ui.dark(0)
      ui.banner("POWER'S BACK!", '', 'green', 2000)
      sfx.ding()
    }, 9000)
  }
  function greaseFire() {
    ui.banner('GREASE FIRE!', 'Follow the arrows to the extinguisher and put it out!', 'red', 3600)
    sfx.chaos()
    const b = document.createElement('button')
    b.className = 'go or'
    b.style.cssText = 'position:absolute;left:50%;top:calc(var(--u)*50);transform:translateX(-50%);pointer-events:auto;z-index:6'
    let left = 6
    b.textContent = `🧯 EXTINGUISH (${left})`
    b.onclick = () => {
      left--
      sfx.splat()
      fx.poof(own.x, 2.2, own.z, { count: 8, color: '#ffffff', size: 1.1 })
      b.textContent = `🧯 EXTINGUISH (${left})`
      if (left <= 0) {
        ctx.net?.send('fireOut')
        b.remove()
        S.fire = null
        ui.toast('Fire out! Nice work!', 'good')
        sfx.ding()
      }
    }
    document.getElementById('hud').appendChild(b)
    S.fire = { b, t: 14 }
  }

  // --- flow ------------------------------------------------------------------------------------------------------------------
  async function start() {
    const tok = ++S.tok
    S.active = true
    S.basket = []
    S.step = 0
    S.penalty = 0
    S.burnt = false
    S.events = { power: false, fire: false }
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
      offEvent = ctx.net.on('event', (ev) => {
        if (!S.active || S.phase !== 'cook') return
        if (ev.kind === 'power') powerCut()
        else if (ev.kind === 'fire') greaseFire()
      })
    } else {
      myIdx = 1
      own = K.stations[1]
    }
    const m = online() ? ctx.net.mystery() : S.nextMystery || MYSTERY[Math.floor(Math.random() * MYSTERY.length)]
    S.nextMystery = null
    S.perfects = 0
    S.mystery = m
    S.basket.push({ name: m, icon: iconOf(m), star: true })
    // other contestants at their stations + the judges
    const realStations = new Set(online() ? [myIdx, ...ctx.net.others().map((o) => o.station)] : [myIdx])
    // No rival bots: only real players cook (empty stations stay empty).
    void realStations
    JUDGES.forEach((j) => {
      const n = ctx.crowd.spawn({ name: null, x: KITCHEN.ox + j.x, z: K.judgeTable.z - 1.5, yaw: 0, look: { ...j.look, noAcc: true } })
      n.group.position.y = 0.3
      n.group.scale.setScalar(1.08)
      judgeNpcs.push(n)
    })
    ownMarker = ctx.marker('YOUR STATION ' + (myIdx + 1), own.x, 4.6, own.z)
    try {
      S.phase = 'reveal'
      drawBasket()
      ui.banner('MYSTERY INGREDIENT: ' + m.toUpperCase(), "You MUST cook with it - it's already in your basket!", 'orange', 4200)
      sfx.fanfare()
      ctx.onReveal?.(m)
      if (online()) await until(() => ['pantry', 'cook'].includes(ctx.net.phase()), tok)
      else await wait(4400, tok)
      S.phase = 'pantry'
      S.t = PANTRY_T
      ui.stage(true, 'PANTRY DASH', fmt(PANTRY_T), 'Grab up to 5 ingredients!')
      ui.steps([], 0)
      ctx.releasePlayer()
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  function startCook() {
    closeMg()
    // The pantry closes: everyone is sent back to their own station.
    ctx.teleport(own.x, 0.5, own.z + 1.8, Math.PI)
    S.phase = 'cook'
    S.cookTotal = (COOK_T + 10 * (ctx.assist?.() ?? 0)) * (online() ? ctx.net.scale() : 1)
    S.cookT = S.cookTotal
    S.step = 0
    ui.stage(true, 'COOK!', fmt(S.cookT), STEP_HINT[0])
    ui.steps(STEPS, 0)
    ui.banner('COOK!', 'Chop, cook, season and plate - go go go!', 'orange', 2600)
    sfx.confetti()
  }

  async function handsUp() {
    const tok = S.tok
    ctx.net?.send('serve')
    S.phase = 'handsup'
    closeMg()
    ui.dark(0)
    S.fire?.b.remove()
    S.fire = null
    ui.stage(false)
    ui.basket(null)
    ui.banner('HANDS UP!', 'Utensils down. The judges will call you up.', 'blue', 2600)
    ctx.lockPlayer()
    try {
      await wait(2800, tok)
      await ctx.fadeTo(async () => {
        ctx.teleport(K.balcony.x, K.balcony.y, K.balcony.z, Math.PI)
        ctx.setView(0, 0.3, 8)
      })
      ctx.releasePlayer()
      ui.banner('HANDS UP!', 'Wait on the balcony for the judges', 'blue', 4000)
      S.phase = 'wait'
      S.waitT = 120
      ui.holdShow(true)
      ui.$('bigtimer').style.display = 'none'
      ui.$('b-skiptime').style.display = 'none' // the balcony wait keeps its full length: no skip
      ui.actShow(true)
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  // The balcony wait keeps its full length (no Skip Time there): the button is hidden.
  function skipWait() {
    return S.phase === 'wait'
  }

  // Three judged categories: mystery ingredient, technique, presentation + speed.
  function cats() {
    const q = S.q
    const mystery = clamp((q.cook + q.plate) / 2)
    const technique = clamp((q.chop + q.cook + q.season + q.plate) / 4)
    const presentation = clamp(q.plate * 0.65 + S.timeFrac * 0.35)
    const diversity = Math.min(0.05, new Set(S.basket.map((b) => b.cat).filter(Boolean)).size * 0.012)
    const total = clamp(mystery * 0.3 + technique * 0.45 + presentation * 0.25 + diversity - S.penalty)
    return { mystery, technique, presentation, total }
  }

  async function judging() {
    const tok = S.tok
    S.phase = 'judging'
    ui.holdShow(false)
    ui.actShow(false)
    try {
      await ctx.fadeTo(async () => {
        ctx.teleport(KITCHEN.ox, 0.4, K.judgeTable.z + 3.6, Math.PI)
        ctx.setView(0, 0.2, 6.5)
        ctx.lockPlayer()
      })
      ui.banner('JUDGING', 'Present your dish!', 'blue', 2200)
      let srv = null
      if (online()) srv = await ctx.net.waitResults()
      if (tok !== S.tok) return
      const c = srv ? srv.cats : cats()
      const s = c.total
      S.score = s
      S.basket.forEach((b, i) => ctx.floater(b.icon, KITCHEN.ox - 1.2 + i * 0.5, 3.2, K.judgeTable.z + 1.2, 0.9, 3))
      await wait(2400, tok)
      // Top-half rule: real players rank above NPC contestants, and must clear the minimum score.
      const pass = srv ? srv.pass : s >= PASS_MIN
      const closeCall = srv ? srv.closeCall : !pass && s >= PASS_MIN - 0.08
      const focus = [c.mystery, c.technique, c.presentation]
      const oks = focus.map((f) => f + rnd(-0.08, 0.08) >= 0.5)
      const fixOrder = [0, 1, 2].sort((a, b) => (pass ? focus[b] - focus[a] : focus[a] - focus[b]))
      for (const k of fixOrder) {
        const yesN = oks.filter(Boolean).length
        if (pass && yesN < 2 && !oks[k]) oks[k] = true
        if (!pass && yesN > 1 && oks[k]) oks[k] = false
      }
      let yes = 0
      for (const j of JUDGES) {
        const ji = JUDGES.indexOf(j)
        const ok = oks[ji]
        if (ok) yes++
        const line = (ok ? YES : NO)[Math.floor(Math.random() * 4)]
        ui.subtitle(j.name, '')
        for (let i = 1; i <= line.length; i += 2) {
          ui.subtitle(j.name, line.slice(0, i + 1))
          if (i % 4 === 1) sfx.type()
          await wait(28, tok)
        }
        ui.subtitle(j.name, line)
        const jn = judgeNpcs[ji]
        ctx.floater(ok ? '\u{1F44D}' : '\u{1F44E}', jn.x, 3.4, jn.z, 1.4, 1.8)
        if (ok) sfx.ding()
        else sfx.error()
        await wait(2100, tok)
      }
      ui.subtitle('', '')
      const res = pass
        ? ['WHITE APRON!', "You're in the top half - you're a Next Chef!", 'green']
        : closeCall
          ? ['SO CLOSE!', 'Just under the line - one more try and the apron is yours.', 'orange']
          : ['NOT TODAY', 'The judges say no. Back in line, chef!', 'red']
      ui.banner(res[0], res[1], res[2], 0)
      const payout = srv ? srv.payout : pass ? 100 + Math.round(s * 120) : 15 + Math.round(s * 45) + (closeCall ? 25 : 0)
      const got = ctx.addCoins(payout)
      if (pass) {
        ctx.fx.confetti(KITCHEN.ox, 3, K.judgeTable.z + 3.6, 140)
        sfx.fanfare()
        sfx.confetti()
      }
      ctx.stat('cooked')
      await wait(1800, tok)
      ui.banner(res[0], '+' + got + ' Wins', res[2], 0)
      await wait(3200, tok)
      ui.banner('', '', 'orange', 1)
      S.phase = 'done'
      // weakest step -> the judge tip + the "Practise this" shortcut
      const keys = ['chop', 'cook', 'season', 'plate']
      const qq = srv ? srv.q : S.q
      const weak = keys.slice().sort((a, b) => qq[a] - qq[b])[0]
      const board = [{ name: 'You', score: s, you: true }]
      ctx.finish({ pass, closeCall, yes, score: s, cats: c, q: { ...qq }, perfects: srv ? srv.perfects : S.perfects, coins: got, res, tip: TIPS[weak], weak, board: srv ? srv.board : board, rank: srv?.rank, of: srv?.of, passCount: srv?.passCount })
    } catch (e) {
      if (e !== CANCEL) throw e
    }
  }

  // --- practice (plaza / holding room): any minigame, no lobby, no penalty ------------------------------------
  const PRACTICE = {
    chop: () => chopGame(),
    pan: () => donenessGame('PAN FRY', 0.26),
    stir: () => stirGame(),
    season: () => seasonGame(),
    plate: () => plateGame(),
  }
  function practice(kind) {
    if (S.active || !PRACTICE[kind]) return false
    S.practice = kind
    S.q = { chop: 0.2, cook: 0.2, season: 0.2, plate: 0.2 }
    S.basket = [['Mushroom', '\u{1F344}'], ['Rice', '\u{1F35A}'], ['Salmon', '\u{1F41F}'], ['Lobster', '\u{1F99E}']].map(([name, icon]) => ({ name, icon }))
    PRACTICE[kind]()
    return true
  }
  function finishPractice() {
    const kind = S.practice
    S.practice = null
    const key = { chop: 'chop', pan: 'cook', stir: 'cook', season: 'season', plate: 'plate' }[kind]
    ctx.practiceDone?.(kind, S.q[key])
  }
  function rollMystery() {
    S.nextMystery = MYSTERY[Math.floor(Math.random() * MYSTERY.length)]
    return S.nextMystery
  }

  function stop() {
    S.tok++
    S.practice = null
    S.waitDone = false
    offEvent?.()
    offEvent = null
    S.active = false
    S.phase = 'idle'
    closeMg()
    ui.stage(false)
    ui.basket(null)
    ui.dark(0)
    ui.actShow(false)
    ui.subtitle('', '')
    ui.banner('', '', 'orange', 1)
    S.fire?.b.remove()
    S.fire = null
    ownMarker?.remove()
    ownMarker = null
    for (const n of [...others, ...judgeNpcs]) ctx.crowd.remove(n)
    others = []
    judgeNpcs = []
  }

  // --- per frame ------------------------------------------------------------------------------------------------------------------
  function update(dt, t) {
    if (!S.active) return
    const p = ctx.playerPos()
    ownMarker?.update(t)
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
    } else if (S.phase === 'cook') {
      if (online()) S.cookT = S.cookTotal - ctx.net.sinceStart()
      else S.cookT -= dt
      ui.stage(true, 'COOK!', fmt(S.cookT))
      const el = S.cookTotal - S.cookT
      // Offline the kitchen events run on a local clock; online the server sends them to everyone at once.
      if (!online() && !S.events.power && el > 45 && S.step >= 1) (S.events.power = true), powerCut()
      if (!online() && !S.events.fire && el > 100 && S.step >= 2) (S.events.fire = true), greaseFire()
      if (S.fire) {
        S.fire.t -= dt
        for (let i = 0; i < 3; i++) fx.spawn({ x: own.x + rnd(-0.8, 0.8), y: 1.9, z: own.z + rnd(-0.5, 0.5), vx: rnd(-0.3, 0.3), vy: rnd(1.5, 3.5), vz: rnd(-0.3, 0.3), life: rnd(0.5, 1), size: rnd(0.5, 1.1), size2: 0.1, color: ['#ff6a00', '#ffb02e', '#ff3d00'][i % 3], additive: true, alpha: 0.9 })
        if (S.fire.t <= 0) {
          S.fire.b.remove()
          S.fire = null
          S.penalty += 0.1
          ui.toast('The fire scorched your dish!', 'bad')
        }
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
    void p
  }

  function prompt() {
    if (!S.active || S.mg) return null
    const p = ctx.playerPos()
    if (S.phase === 'pantry') {
      for (const c of K.crates) if (Math.hypot(p.x - (c.x), p.z - c.z) < 3.2) return { name: c.name, action: 'Browse' }
    } else if (S.phase === 'cook' && S.step < 4) {
      if (Math.hypot(p.x - (own.x), p.z - (own.z + 1.5)) < 4.2) return { name: STEPS[S.step], action: STEP_ACT[S.step] }
    }
    return null
  }

  function interact() {
    if (!S.active || S.mg) return
    const p = ctx.playerPos()
    if (S.phase === 'pantry') {
      const c = K.crates.find((c) => Math.hypot(p.x - (c.x), p.z - c.z) < 3.2)
      if (c) openCrate(c)
    } else if (S.phase === 'cook' && prompt()) {
      sfx.click()
      ;[chopGame, cookMenu, seasonGame, plateGame][S.step]()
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
    closeMg,
  }
}
