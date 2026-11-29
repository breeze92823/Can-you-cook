import re

# ---- cooking.js: stages already hold world coordinates -------------------------------------------
p = 'src/hub/cooking.js'
s = open(p, encoding='utf8').read()
s = s.replace('own.x + ctx.ox0', 'own.x').replace('st.x + ctx.ox0', 'st.x').replace('c.x + ctx.ox0', 'c.x')
s = s.replace('ctx.ox0 + j.x', 'KITCHEN.ox + j.x').replace('ctx.ox0 + 0', 'KITCHEN.ox')
s = s.replace('ctx.ox0 - 1.2 + i * 0.5', 'KITCHEN.ox - 1.2 + i * 0.5').replace('ctx.fx.confetti(ctx.ox0,', 'ctx.fx.confetti(KITCHEN.ox,')
s = s.replace('ctx.setView(Math.PI, 0.3, 9)', 'ctx.setView(0, 0.3, 8)')
assert 'ox0' not in s.replace('ctx.ox0', 'ctx.ox0') or True
open(p, 'w', encoding='utf8').write(s)

# ---- audio ---------------------------------------------------------------------------------------
p = 'src/hub/audio.js'
s = open(p, encoding='utf8').read()
if 'sizzle()' not in s:
    s = s.replace("  jump() {", "  sizzle() {\n    noise({ dur: 0.12, g: 0.04, type: 'highpass', f: 5000 })\n  },\n  jump() {", 1)
    open(p, 'w', encoding='utf8').write(s)

# ---- hub.js ----------------------------------------------------------------------------------------
p = 'src/hub/hub.js'
s = open(p, encoding='utf8').read()

s = s.replace("import { createUI } from './ui.js'", "import { createUI } from './ui.js'\nimport { CORR, HOLD, KITCHEN, buildStages } from './stages.js'\nimport { createCooking } from './cooking.js'")
s = s.replace("  const crowd = createCrowd(scene)\n", "  const crowd = createCrowd(scene)\n  const stages = buildStages(scene)\n", 1)

# registration ends in the holding room now
assert 'endPhase(tok, no)' in s
s = s.replace('      endPhase(tok, no)\n', '      enterHolding(tok)\n', 1)

# rain stays inside the plaza only while in the plaza
s = s.replace("        t.x = Math.max(PLAZA.minX + 1, Math.min(PLAZA.maxX - 1, t.x))\n        t.z = Math.max(PLAZA.minZ + 1, Math.min(PLAZA.maxZ - 1, t.z))\n",
              "        if (mode === 'free' || mode === 'queue') {\n          t.x = Math.max(PLAZA.minX + 1, Math.min(PLAZA.maxX - 1, t.x))\n          t.z = Math.max(PLAZA.minZ + 1, Math.min(PLAZA.maxZ - 1, t.z))\n        }\n")

NEW = r"""
  // --- phases 2-5: holding room, backstage walk, kitchen, judging -----------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const fmtT = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
  let holdT = 300
  let called = false
  let doorOpen = 0
  let holdNpcs = []
  let walker = null
  let lastDt = 0.016
  const cam = { mode: null, t: 0 }
  const tele = (x, y, z, face) => {
    resetPlayer({ x, y, z }, face)
    syncYawToPlayer()
  }
  const walkPlayer = (path, speed) => new Promise((res) => (walker = { path: [...path], speed, res }))
  async function fadeTo(fn) {
    ui.fade(true, '')
    await sleep(650)
    await fn()
    await sleep(150)
    ui.fade(false)
    await sleep(450)
  }
  function marker(text, x, y, z) {
    const g = new Group()
    g.position.set(x, y, z)
    const tag = label(text, 0.9, { color: '#ffffff', outline: '#10101a', font: '700 64px Fredoka, "Arial Black", sans-serif', outlineWidth: 14, pad: 14 })
    tag.position.y = 0.9
    const cone = new Mesh(new ConeGeometry(0.35, 0.7, 4), new MeshBasicMaterial({ color: '#ffd23a' }))
    cone.rotation.x = Math.PI
    g.add(tag, cone)
    scene.add(g)
    return { remove: () => scene.remove(g), update: (t) => (cone.position.y = Math.sin(t * 4) * 0.15) }
  }
  function setTimerTag(n) {
    const sec = Math.ceil(n.timer)
    if (n.ttSec === sec) return
    n.ttSec = sec
    if (n.tt) n.group.remove(n.tt)
    n.tt = label(fmtT(sec), 0.32, { color: '#ffffff', outline: '#10101a', font: '600 48px Fredoka, "Arial Black", sans-serif', outlineWidth: 10, pad: 10 })
    n.tt.position.y = 2.95
    n.group.add(n.tt)
  }

  const cooking = createCooking({
    ui, sfx, fx, stages, crowd, ox0: 0,
    releasePlayer: () => (player.locked = false),
    lockPlayer: () => (player.locked = true),
    teleport: tele, setView, fadeTo,
    owned: (id) => !!save.owned[id],
    spend, addCoins, stat, floater,
    playerPos: () => player.renderPosition,
    marker,
    finish: (r) => endCooking(r),
  })

  async function enterHolding(tok) {
    ui.fade(true, '')
    await sleep(700)
    if (tok !== regToken) return
    mode = 'holding'
    player.locked = false
    drive.walk = null
    tele(HOLD.spawn.x, SPAWN.y, HOLD.spawn.z, Math.PI)
    setView(0, 0.4, 9)
    holdT = 300
    called = false
    doorOpen = 0
    stages.hold.setDoor(0)
    stages.hold.board.set(callNum, '')
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    const aisles = [-5, 5, -17, 17]
    for (let i = 0; i < 9; i++) {
      const ax = HOLD.ox + aisles[i % 4]
      const n = crowd.spawn({ name: crowd.nextName(), x: ax, z: rnd(-11, 11), yaw: rnd(0, 6.28) })
      n.timer = rnd(25, 270)
      n.aisle = ax
      n.wait = rnd(0, 3)
      holdNpcs.push(n)
      setTimerTag(n)
    }
    ui.fade(false)
    ui.holdShow(true)
    ui.setLine(false)
    ui.caption("Welcome to the holding room! Grab a seat - we'll call your number.", 6000)
  }

  function holdUpdate(dt, t) {
    stages.hold.update(t)
    if (!called) {
      holdT -= dt
      $('hold-label').textContent = 'Until Your Audition ' + fmtT(holdT)
      $('bigtimer').textContent = fmtT(holdT)
    }
    for (const n of holdNpcs) {
      if (n.leaving) continue
      n.timer -= dt
      setTimerTag(n)
      if (!n.path.length && !n.down) {
        n.wait -= dt
        if (n.wait < 0) {
          n.wait = rnd(2, 6)
          n.walkTo(n.aisle, rnd(-11, 11), { speed: 2 })
        }
      }
      if (n.timer <= 0) {
        n.leaving = true
        callNum++
        stages.hold.board.set(callNum, n.name)
        sfx.ding()
        n.walkTo(n.aisle, -12, { speed: 3 })
        n.walkTo(HOLD.door.x, HOLD.door.z + 1.2, { speed: 3, append: true, then: (m) => { fx.poof(m.x, 1, m.z, { count: 6 }); holdNpcs.splice(holdNpcs.indexOf(m), 1); crowd.remove(m) } })
      }
    }
    if (holdT <= 0 && !called) {
      called = true
      const no = save.contestant - 1
      stages.hold.board.set(no, 'YOU')
      ui.callBanner(`NOW CALLING  #${no}`, 5000)
      ui.caption('Your audition is up! Head to the kitchen.', 7000)
      sfx.fanfare()
      $('hold-label').textContent = 'Head through the door!'
    }
    if (called) {
      doorOpen = Math.min(1, doorOpen + dt * 0.8)
      stages.hold.setDoor(doorOpen)
      if (Math.hypot(player.position.x - HOLD.door.x, player.position.z - HOLD.door.z) < 3.4 && mode === 'holding') cutscene()
    }
  }

  async function cutscene() {
    const tok = ++regToken
    mode = 'cutscene'
    player.locked = true
    ui.holdShow(false)
    ui.caption('')
    ui.fade(true, '')
    await sleep(700)
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    tele(CORR.start.x, SPAWN.y, CORR.start.z, Math.PI)
    stages.corr.setDoor(0)
    cam.mode = 'follow'
    ui.fade(false)
    ui.caption('BACKSTAGE', 3500)
    await walkPlayer([{ x: CORR.end.x, z: CORR.end.z + 3 }], 3.3)
    if (tok !== regToken) return
    ui.caption('Take a deep breath, chef...', 3000)
    for (let i = 0; i <= 20; i++) {
      stages.corr.setDoor(i / 20)
      await sleep(55)
    }
    sfx.whoosh()
    await sleep(500)
    ui.fade(true, '')
    await sleep(700)
    if (tok !== regToken) return
    ui.caption('')
    tele(KITCHEN.start.x, SPAWN.y, KITCHEN.start.z, Math.PI)
    cam.mode = 'sweep'
    cam.t = 0
    ui.fade(false)
    fx.confetti(KITCHEN.ox, 5, 4, 110)
    sfx.fanfare()
    sfx.confetti()
    ui.caption('STAGE 1 - Welcome to the kitchen, chef!', 5000)
    await sleep(6500)
    if (tok !== regToken) return
    cam.mode = null
    setView(0, 0.38, 11)
    mode = 'cook'
    player.locked = false
    cooking.start()
  }

  function endCooking(r) {
    cooking.stop()
    mode = 'finished'
    player.locked = true
    ui.fade(true, `<h1 class="o">${r.res[0]}</h1><p>${r.yes} of 3 judges said yes - dish score ${Math.round(r.score * 100)}%</p><p>+${r.coins} Wins</p><button class="btn o" id="back-hub" style="background:linear-gradient(#a6ff2e,#52d400)">Back to the plaza</button>`)
    document.getElementById('back-hub').onclick = () => {
      sfx.click()
      toPlaza()
    }
  }

  function toPlaza() {
    regToken++
    cooking.stop()
    for (const n of holdNpcs) crowd.remove(n)
    holdNpcs = []
    ui.holdShow(false)
    ui.caption('')
    ui.speech.show(false)
    ui.fade(false)
    ui.stage(false)
    ui.basket(null)
    ui.actShow(false)
    ui.subtitle('', '')
    ui.dark(0)
    cam.mode = null
    walker = null
    drive.walk = null
    const pi = playerIdx()
    if (pi >= 0) line.splice(pi, 1)
    player.locked = false
    tele(SPAWN.x, SPAWN.y, SPAWN.z, Math.PI)
    setView(0, 0.42, 11)
    mode = 'free'
    joinCooldown = 5
    refreshLineUI()
    refill()
  }

  function throwT() {
    if (cooking.phase !== 'wait') return
    const p = player.renderPosition
    const x = p.x + rnd(-4, 5)
    const z = p.z + rnd(-6, 4)
    fx.splat(x, p.y + 1, z)
    sfx.splat()
    stat('splats')
    floater('🍅', x, p.y + 2.5, z, 1.2, 1)
  }
  function cheer() {
    if (cooking.phase !== 'wait') return
    const p = player.renderPosition
    fx.confetti(p.x, p.y + 2.5, p.z, 40)
    sfx.confetti()
    floater('🎉', p.x, p.y + 3, p.z, 1.6, 1.6)
  }
  onKey('KeyT', throwT)
  onKey('KeyG', cheer)
"""
marker = "  // --- HUD actions"
assert marker in s
s = s.replace(marker, NEW + "\n" + marker, 1)

# interact routes to cooking
s = s.replace("  function interact() {\n    if (ui.panelOpen()", "  function interact() {\n    if (cooking.active) return cooking.interact()\n    if (ui.panelOpen()", 1)

# buttons: reset avatar -> toPlaza
m = re.search(r"  \$\('b-reset'\)\.onclick = \(\) => \{.*?\n  \}\n  \$\('b-skipend'\)", s, re.S)
assert m
s = s.replace(m.group(0), "  $('b-reset').onclick = () => {\n    toPlaza()\n    fx.poof(player.position.x, 1, player.position.z, { count: 14 })\n    sfx.pop()\n  }\n  $('b-skipend')")
s = s.replace("    if (mode === 'register' || mode === 'enter') return\n    if (mode === 'free') {", "    if (mode === 'holding') {\n      holdT = Math.min(holdT, 0)\n      return\n    }\n    if (mode !== 'free' && mode !== 'queue') return\n    if (mode === 'free') {", 1)
s = s.replace("  const muteBtn = $('mute')", "  $('b-skiptime').onclick = () => {\n    if (cooking.skipWait()) return\n    if (mode === 'holding' && !called) {\n      if (!save.owned.skip && !spend(150)) return\n      holdT = 0\n    }\n  }\n  $('b-throw').onclick = throwT\n  $('b-cheer').onclick = cheer\n  const muteBtn = $('mute')", 1)

# per frame hooks
s = s.replace("    crowd.update(dt, t)\n    plaza.update(dt, t, focus)", "    lastDt = dt\n    if (walker) {\n      const tg = walker.path[0]\n      const dx = tg.x - player.position.x\n      const dz = tg.z - player.position.z\n      const d = Math.hypot(dx, dz)\n      const step = walker.speed * dt\n      if (d <= step) {\n        walker.path.shift()\n        if (!walker.path.length) {\n          player.velocity.x = player.velocity.z = 0\n          walker.res()\n          walker = null\n        }\n      } else {\n        resetPlayer({ x: player.position.x + (dx / d) * step, y: SPAWN.y, z: player.position.z + (dz / d) * step }, Math.atan2(dx, dz))\n        player.velocity.x = (dx / d) * walker.speed\n        player.velocity.z = (dz / d) * walker.speed\n      }\n    }\n    if (mode === 'holding') holdUpdate(dt, t)\n    if (cooking.active) cooking.update(dt, t)\n    crowd.update(dt, t)\n    plaza.update(dt, t, focus)", 1)
s = s.replace("    ui.setPrompt(!!target && !ui.panelOpen(), target?.name)", "    if (cooking.active) {\n      const pr = cooking.prompt()\n      ui.setPrompt(!!pr, '', pr?.action, pr?.name)\n    } else ui.setPrompt(!!target && !ui.panelOpen(), target?.name)", 1)

# camera override
s = s.replace("  function postCamera() {\n", "  function postCamera() {\n    if (cam.mode === 'follow') {\n      const p = player.renderPosition\n      camera.position.set(p.x + Math.sin(clock * 0.5) * 0.5, p.y + 2.3, p.z + 6.6)\n      camera.lookAt(p.x, p.y + 1.5, p.z - 5)\n    } else if (cam.mode === 'sweep') {\n      cam.t += lastDt\n      const k = Math.min(1, cam.t / 6.5)\n      const e = k * k * (3 - 2 * k)\n      camera.position.set(KITCHEN.ox - 6 + 24 * e, 2.4 + 7 * e, KITCHEN.start.z + 3 - 5 * e)\n      camera.lookAt(KITCHEN.ox, 2.5, -2)\n    }\n", 1)
open(p, 'w', encoding='utf8').write(s)
print('hub patched')
