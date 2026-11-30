import './hud.css'
import './extras.css'
import { sfx } from './audio.js'
import { setLockBlocked } from '../input.js'

// The HUD (plain DOM over the canvas): side tiles, top buttons, coin bar, queue
// controls, E-prompt, dialogue, toasts, modal panels and a fade layer.
const html = /* html */ `
<div id="hud">
  <button class="tile sq" id="t-shop"><span class="ico">🏪</span><span class="lbl o">Shop</span></button>
  <button class="tile sq" id="t-rewards"><span class="ico">🎁</span><span class="bang">!</span><span class="lbl o">Rewards</span></button>
  <button class="tile sq" id="t-awards"><span class="ico">🏆</span><span class="lbl o">Awards</span></button>
  <button class="tile sq" id="t-quests"><span class="ico">📜</span><span class="bang hide">!</span><span class="lbl o">Quests</span></button>
  <button class="tile sq" id="t-recipes"><span class="ico">📖</span><span class="lbl o">Recipes</span></button>

  <button class="tile" id="t-judge"><span class="ico">🧑‍⚖️</span><span class="lbl o rainbow">Be a Judge</span><span class="price o" id="p-judge"><i class="coin"></i><b>350</b></span></button>
  <button class="tile" id="t-chaos"><span class="ico">🔥</span><span class="lbl o rainbow">Start Chaos</span><span class="price o" id="p-chaos"><i class="coin"></i><b>450</b></span></button>

  <div id="col-r">
    <button class="tile" id="t-scare"><span class="ico">💀</span><span class="lbl o" style="color:#7dff6a">Scare All</span></button>
    <button class="tile" id="t-emoji"><span class="ico">😀</span><span class="lbl o" style="color:#ffd23a">Emoji</span></button>
    <button class="tile" id="t-shuffle"><span class="ico">🔀</span><span class="lbl o">Shuffle Line</span></button>
    <button class="tile" id="t-tomato"><span class="ico">🍅</span><span class="lbl o">Tomato Rain</span></button>
  </div>

  <div id="top">
    <button class="btn o" id="b-reset"><span class="bi">🔄</span>Reset Avatar</button>
    <button class="btn o" id="b-skipend"><span class="bi">⏩</span>Skip To End</button>
    <button class="btn o" id="b-practice" style="background:linear-gradient(#5adf8a,#1fa24e)"><span class="bi">\u{1F373}</span>Practice</button>
  </div>

  <div id="coins"><i class="coin"></i><span class="cn o" id="coin-n">0</span></div>
  <div id="xp"><span class="lv o" id="xp-lv">Chef Lv 1</span><div class="bar"><i id="xp-bar"></i></div><span class="ttl o" id="xp-title"></span></div>
  <div id="vote"><div class="vt o">Guess the mystery ingredient!</div><div class="vo" id="vote-opts"></div><div class="vs">A right guess pays a bonus at the reveal</div></div>

  <div id="lineui">
    <div class="pos o" id="line-pos">Position In Line: #1</div>
    <button id="b-skipline" class="o">Skip Line<span class="price" id="skip-price"><i class="coin"></i><b>50</b></span></button>
    <button id="b-leave">Leave Line</button>
  </div>

  <div id="prompt"><div class="key">E</div><div class="plate"><span class="pa" id="pr-a">Tap to</span><div class="pb o"><span id="pr-act">Player ⚙</span><span class="pn" id="pr-name"></span></div></div></div>
  <div id="toasts"></div>
  <div id="speech"><div class="line" id="sp-line"></div><div class="opts" id="sp-opts"></div></div>
  <div id="rate"><span class="thumb">👍</span><div class="rt"><b class="o">ENJOYING THE GAME?</b><span>Hit the Like button on the game page - it really helps!</span></div><button class="ok o" id="rate-ok">OK!</button><button class="x" id="rate-x">✕</button></div>
  <div id="holdui"><div class="hl o" id="hold-label">Until Your Audition 5:00</div><button id="b-skiptime" class="o">Skip Time<span class="price"><i class="coin"></i><b>150</b></span></button></div>
  <div id="bigtimer" class="o">5:00</div>
  <div id="caption" class="o"></div>
  <div id="callban" class="o"></div>
  <div id="stagebar"><div class="pill o"><span id="sb-t">PANTRY DASH</span><span id="sb-time">1:00</span></div><div class="sub o" id="sb-sub"></div><div class="steps" id="sb-steps"></div></div>
  <div id="banner"><div class="bt o" id="bn-t"></div><div class="bs o" id="bn-s"></div></div>
  <div id="basket"></div>
  <div id="actbtns"><button class="btn o" id="b-throw" style="background:linear-gradient(#ff7a7a,#e0343a)">🍅 THROW (T)</button><button class="btn o" id="b-cheer" style="background:linear-gradient(#5aa6ff,#2b64d6)">🎉 CHEER (G)</button></div>
  <div id="mg"></div>
  <div id="pops"></div>
  <div id="count" class="o"></div>
  <div id="side"></div>
  <div id="lvup" class="o"><div class="a" id="lvup-a"></div><div class="b" id="lvup-b"></div></div>
  <div id="dark"></div>
  <div id="subtitle"><div class="who o" id="sub-who"></div><div class="txt o" id="sub-txt"></div></div>
  <div id="chaosv"></div>
  <div id="modal"></div>
  <div id="fade"><div class="ft"></div></div>
  <button id="mute" title="Sound">🔊</button>
</div>`

export function createUI() {
  const wrap = document.createElement('div')
  wrap.innerHTML = html
  document.body.appendChild(wrap.firstElementChild)
  const $ = (id) => document.getElementById(id)
  const ui = { $ }

  // every HUD button clicks
  document.querySelectorAll('#hud button').forEach((b) => b.addEventListener('click', () => sfx.click()))

  let shownCoins = 0
  let targetCoins = 0
  ui.setCoins = (n, instant = false) => {
    const diff = n - targetCoins
    targetCoins = n
    if (instant) shownCoins = n
    else if (diff > 0) {
      const p = document.createElement('div')
      p.className = 'plus o'
      p.textContent = '+' + diff
      $('hud').appendChild(p)
      setTimeout(() => p.remove(), 1200)
    }
    if (instant) $('coin-n').textContent = n
  }
  ui.tick = (dt) => {
    if (shownCoins !== targetCoins) {
      shownCoins += Math.sign(targetCoins - shownCoins) * Math.max(1, Math.ceil(Math.abs(targetCoins - shownCoins) * Math.min(1, dt * 8)))
      if (Math.abs(targetCoins - shownCoins) < 1) shownCoins = targetCoins
      $('coin-n').textContent = shownCoins
    }
  }
  ui.toast = (msg, kind = '') => {
    const t = document.createElement('div')
    t.className = 'toast o ' + kind
    t.textContent = msg
    $('toasts').appendChild(t)
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove()
    setTimeout(() => t.remove(), 3300)
  }
  ui.setLine = (show, pos, price) => {
    $('lineui').classList.toggle('show', show)
    if (show) {
      $('line-pos').textContent = 'Position In Line: #' + pos
      const sp = $('skip-price')
      sp.style.display = price > 0 ? 'flex' : 'none'
      sp.querySelector('b').textContent = price
    }
  }
  ui.setPrompt = (show, name, action = 'Player ⚙', hint = 'Press E') => {
    $('prompt').classList.toggle('show', show)
    if (show) {
      $('pr-act').textContent = action
      $('pr-name').textContent = name || ''
      $('pr-a').textContent = hint
    }
  }
  ui.setPrice = (id, price) => {
    const el = $('p-' + id)
    el.style.display = price == null ? 'none' : 'flex'
    if (price != null) el.querySelector('b').textContent = price
  }
  ui.setBang = (on) => $('t-rewards').querySelector('.bang').classList.toggle('hide', !on)

  // dialogue
  ui.speech = {
    show(on) {
      $('speech').classList.toggle('show', on)
      if (!on) {
        $('sp-line').textContent = ''
        $('sp-opts').innerHTML = ''
      }
    },
    text(t) {
      $('sp-line').textContent = t
    },
    options(list, onPick) {
      const o = $('sp-opts')
      o.innerHTML = ''
      list.forEach((txt, i) => {
        const b = document.createElement('button')
        b.className = 'opt'
        b.textContent = `${i + 1}.) ${txt}`
        b.onclick = () => onPick(i)
        o.appendChild(b)
      })
    },
    clearOptions() {
      $('sp-opts').innerHTML = ''
    },
  }

  // modal panels
  ui.panel = (title, body, { onClose } = {}) => {
    const m = $('modal')
    m.innerHTML = ''
    const p = document.createElement('div')
    p.className = 'panel'
    p.innerHTML = `<h2 class="o">${title}</h2><button class="x">✕</button><div class="body"></div>`
    p.querySelector('.body').appendChild(body)
    m.appendChild(p)
    m.classList.add('show')
    sfx.open()
    const close = () => {
      m.classList.remove('show')
      m.innerHTML = ''
      sfx.close()
      onClose?.()
    }
    p.querySelector('.x').onclick = close
    m.onclick = (e) => {
      if (e.target === m) close()
    }
    return { close, el: p }
  }
  ui.panelOpen = () => $('modal').classList.contains('show')
  ui.closePanel = () => {
    $('modal').classList.remove('show')
    $('modal').innerHTML = ''
  }

  ui.fade = (on, html = '') => {
    $('fade').classList.toggle('on', on)
    $('fade').querySelector('.ft').innerHTML = html
  }
  ui.holdShow = (on, label) => {
    $('holdui').classList.toggle('show', on)
    $('bigtimer').style.display = on ? 'block' : 'none'
    if (label) $('hold-label').dataset.label = label
  }
  let capTimer = 0
  ui.caption = (t, ms = 5000) => {
    $('caption').textContent = t
    $('caption').style.opacity = t ? 1 : 0
    clearTimeout(capTimer)
    if (t && ms) capTimer = setTimeout(() => ($('caption').style.opacity = 0), ms)
  }
  let callTimer = 0
  ui.callBanner = (t, ms = 4500) => {
    $('callban').textContent = t
    $('callban').classList.add('show')
    clearTimeout(callTimer)
    callTimer = setTimeout(() => $('callban').classList.remove('show'), ms)
  }
  ui.stage = (on, title, time, sub) => {
    $('stagebar').classList.toggle('show', on)
    if (!on) return
    if (title != null) $('sb-t').textContent = title
    if (time != null) $('sb-time').textContent = time
    if (sub != null) $('sb-sub').textContent = sub
  }
  ui.steps = (names, active) => {
    $('sb-steps').innerHTML = names.map((n, i) => '<span class="st o ' + (i < active ? 'done' : i === active ? 'on' : '') + '">' + (i < active ? '\u2713 ' : '') + n + '</span>').join('')
  }
  let banTimer = 0
  ui.banner = (title, sub = '', color = 'orange', ms = 3500) => {
    const b = $('banner')
    b.className = 'show ' + color
    $('bn-t').textContent = title
    $('bn-s').textContent = sub
    clearTimeout(banTimer)
    if (ms) banTimer = setTimeout(() => (b.className = ''), ms)
  }
  ui.basket = (slots) => {
    const b = $('basket')
    b.style.display = slots ? 'flex' : 'none'
    if (!slots) return
    b.innerHTML = slots.map((s) => (s ? '<div class="slot ' + (s.star ? 'star' : '') + '"><span class="si">' + s.icon + '</span><span class="sn o">' + s.name + '</span>' + (s.star ? '<i>\u2605</i>' : '') + '</div>' : '<div class="slot empty">+</div>')).join('')
  }
  ui.actShow = (on) => $('actbtns').classList.toggle('show', on)
  ui.dark = (a) => ($('dark').style.opacity = a)
  ui.subtitle = (who, txt) => {
    $('subtitle').classList.toggle('show', !!txt)
    $('sub-who').textContent = who || ''
    $('sub-txt').textContent = txt || ''
  }
  ui.mg = (title, html) => {
    const m = $('mg')
    setLockBlocked(!!title)
    if (!title) {
      m.innerHTML = ''
      m.classList.remove('show')
      return null
    }
    m.innerHTML = '<div class="mgp"><div class="mgt o">' + title + '</div>' + html + '</div>'
    m.classList.add('show')
    return m
  }
  // Big centre pop text for grade feedback (PERFECT! x3 / GOOD / MISS / YES!).
  ui.pop = (text, kind = '') => {
    const el = document.createElement('div')
    el.className = 'pop o ' + kind
    el.textContent = text
    $('pops').appendChild(el)
    while ($('pops').children.length > 2) $('pops').firstChild.remove()
    setTimeout(() => el.remove(), 900)
  }
  // Final-seconds countdown in the middle of the screen.
  ui.count = (n) => {
    const c = $('count')
    c.textContent = n
    c.classList.remove('go')
    void c.offsetWidth
    c.classList.add('go')
  }
  ui.splash = (top, sub) => {
    $('lvup-a').textContent = top
    $('lvup-b').textContent = sub || ''
    const el = $('lvup')
    el.classList.remove('go')
    void el.offsetWidth
    el.classList.add('go')
  }
  ui.urgent = (on) => $('stagebar').classList.toggle('urgent', !!on)
  ui.setTitle = (t, color) => {
    $('xp-title').textContent = t || ''
    $('xp-title').style.color = color || ''
  }
  ui.setQuestBang = (on) => $('t-quests').querySelector('.bang').classList.toggle('hide', !on)
  // A small side card (holding room / balcony games) that does not block the 3D view.
  ui.side = (html) => {
    const el = $('side')
    el.classList.toggle('show', !!html)
    el.innerHTML = html || ''
    return el
  }
  ui.setXp = (level, frac) => {
    $('xp-lv').textContent = 'Chef Lv ' + level
    $('xp-bar').style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'
  }
  // Holding-room mystery-ingredient vote: a small card of options.
  ui.vote = (on, options = [], onPick) => {
    $('vote').classList.toggle('show', on)
    const o = $('vote-opts')
    o.innerHTML = ''
    if (!on) return
    for (const n of options) {
      const b = document.createElement('button')
      b.textContent = n
      b.onclick = () => {
        o.querySelectorAll('button').forEach((x) => x.classList.remove('on'))
        b.classList.add('on')
        onPick?.(n)
      }
      o.appendChild(b)
    }
  }
  ui.chaos = (on) => $('chaosv').classList.toggle('on', on)
  ui.rate = (on) => $('rate').classList.toggle('show', on)
  $('rate-ok').onclick = $('rate-x').onclick = () => ui.rate(false)
  return ui
}
