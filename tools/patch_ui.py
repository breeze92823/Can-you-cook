import io
p = 'src/hub/ui.js'
s = open(p, encoding='utf8').read()
if 'id="holdui"' not in s:
    s = s.replace('  <div id="chaosv"></div>', '''  <div id="holdui"><div class="hl o" id="hold-label">Until Your Audition 5:00</div><button id="b-skiptime" class="o">Skip Time<span class="price"><i class="coin"></i><b>150</b></span></button></div>
  <div id="bigtimer" class="o">5:00</div>
  <div id="caption" class="o"></div>
  <div id="callban" class="o"></div>
  <div id="stagebar"><div class="pill o"><span id="sb-t">PANTRY DASH</span><span id="sb-time">1:00</span></div><div class="sub o" id="sb-sub"></div><div class="steps" id="sb-steps"></div></div>
  <div id="banner"><div class="bt o" id="bn-t"></div><div class="bs o" id="bn-s"></div></div>
  <div id="basket"></div>
  <div id="actbtns"><button class="btn o" id="b-throw" style="background:linear-gradient(#ff7a7a,#e0343a)">🍅 THROW (T)</button><button class="btn o" id="b-cheer" style="background:linear-gradient(#5aa6ff,#2b64d6)">🎉 CHEER (G)</button></div>
  <div id="mg"></div>
  <div id="dark"></div>
  <div id="subtitle"><div class="who o" id="sub-who"></div><div class="txt o" id="sub-txt"></div></div>
  <div id="chaosv"></div>''')
    s = s.replace("  ui.chaos = (on)", '''  ui.holdShow = (on, label) => {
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
    $('sb-steps').innerHTML = names.map((n, i) => '<span class="st o ' + (i < active ? 'done' : i === active ? 'on' : '') + '">' + (i < active ? '\\u2713 ' : '') + n + '</span>').join('')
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
    b.innerHTML = slots.map((s) => (s ? '<div class="slot ' + (s.star ? 'star' : '') + '"><span class="si">' + s.icon + '</span><span class="sn o">' + s.name + '</span>' + (s.star ? '<i>\\u2605</i>' : '') + '</div>' : '<div class="slot empty">+</div>')).join('')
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
    if (!title) {
      m.innerHTML = ''
      m.classList.remove('show')
      return null
    }
    m.innerHTML = '<div class="mgp"><div class="mgt o">' + title + '</div>' + html + '</div>'
    m.classList.add('show')
    return m
  }
  ui.chaos = (on)''')
    open(p, 'w', encoding='utf8').write(s)

c = open('src/hub/hud.css', encoding='utf8').read()
if '#holdui' not in c:
    c += open('tools/extra.css', encoding='utf8').read()
    open('src/hub/hud.css', 'w', encoding='utf8').write(c)
print('patched')
