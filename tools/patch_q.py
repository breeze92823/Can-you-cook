import re

# ---- npcs.js: use the detailed chef --------------------------------------------------------------
p = 'src/hub/npcs.js'
s = open(p, encoding='utf8').read()
s = s.replace("import { addBackpack, addHat } from './accessories.js'", "import { addBackpack, addHat } from './accessories.js'\nimport { buildChef } from './chef.js'")
old = """    this.avatar = buildDefaultCharacter()
    const c = { skin: pick(SKINS), hair: pick(HAIRS), top: pick(TOPS), pants: pick(PANTS), ...look }
    dress(this.avatar, c)
"""
new = """    const coat = look.coat ?? Math.random() < 0.18
    const c = { skin: pick(SKINS), hair: pick(HAIRS), top: coat ? '#f6f6f6' : pick(TOPS), pants: pick(PANTS), coat, ...look }
    this.avatar = buildChef(c)
"""
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8').write(s)

# ---- main.js: player uses the detailed chef when the CDN avatar is not available ---------------------
p = 'src/main.js'
s = open(p, encoding='utf8').read()
s = s.replace("import { createHub } from './hub/hub.js'", "import { createHub } from './hub/hub.js'\nimport { buildChef } from './hub/chef.js'")
s = s.replace("setAvatar(buildDefaultCharacter()) // visible immediately; replaced once the rig loads",
              "const PLAYER_LOOK = { skin: '#f2c79a', hair: '#8a3b12', top: '#17181d', pants: '#17181d', style: 'short', mouth: 'smile', eye: '#5b3a1e', apron: false, coat: false, shoe: '#f2f2f2' }\nsetAvatar(buildChef(PLAYER_LOOK)) // visible immediately; replaced by a signed-in player's avatar")
old = "async function loadAvatar() {\n"
new = "async function loadAvatar() {\n  if (!bloxity.authState.user) return setAvatar(buildChef(PLAYER_LOOK)) // offline / guest: the detailed chef\n"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf8').write(s)

# ---- cooking.js: judges look -----------------------------------------------------------------------------
p = 'src/hub/cooking.js'
s = open(p, encoding='utf8').read()
s = s.replace("look: { top: '#15151a', pants: '#15151a', hair: '#1c1410', skin: '#c58c5f' }", "look: { top: '#15151a', pants: '#15151a', hair: '#1c1410', skin: '#c58c5f', coat: true, beard: true, style: 'fringe', apron: false, mouth: 'smirk' }")
s = s.replace("look: { top: '#f3f3f3', pants: '#222', hair: '#2a1a10', skin: '#8d5a3a' }", "look: { top: '#f3f3f3', pants: '#222', hair: '#2a1a10', skin: '#8d5a3a', coat: true, style: 'long', apron: false, mouth: 'smile' }")
s = s.replace("look: { top: '#1b2a5e', pants: '#222', hair: '#c9a15a', skin: '#f6d5b8' }", "look: { top: '#1b2a5e', pants: '#222', hair: '#c9a15a', skin: '#f6d5b8', coat: true, glasses: true, style: 'spiky', apron: false, mouth: 'smile' }")
open(p, 'w', encoding='utf8').write(s)

# ---- hub.js: receptionist -----------------------------------------------------------------------------------
p = 'src/hub/hub.js'
s = open(p, encoding='utf8').read()
s = s.replace("look: { hair: '#f0e4ee', top: '#16255a', skin: '#f6d5b8', noAcc: true }", "look: { hair: '#f0e4ee', top: '#16255a', skin: '#f6d5b8', noAcc: true, style: 'long', coat: false, apron: false, mouth: 'smile' }")
open(p, 'w', encoding='utf8').write(s)

# ---- lighting: less wash-out, crisper sun ---------------------------------------------------------------------
p = 'src/config.js'
s = open(p, encoding='utf8').read()
s = s.replace("sunIntensity: 1.9,", "sunIntensity: 2.7,")
s = s.replace("hemiIntensity: 1.0,", "hemiIntensity: 0.62,")
s = s.replace("envIntensity: 0.45,", "envIntensity: 0.55,")
s = s.replace("exposure: 0.95,\n  },\n  night", "exposure: 0.92,\n  },\n  night")
s = s.replace("shadowRange: 46,", "shadowRange: 40,")
open(p, 'w', encoding='utf8').write(s)
print('ok')
