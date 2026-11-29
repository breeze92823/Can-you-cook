p = 'src/hub/hub.js'
s = open(p, encoding='utf8').read()
s = s.replace("    setView(0, 0.14, 4.6)\n    ui.speech.show(true)\n", "    setView(0, 0.14, 4.6)\n    ui.speech.show(true)\n    showLine(false)\n", 1)
s = s.replace("      ui.speech.show(false)\n      stat('registered')", "      ui.speech.show(false)\n      showLine(true)\n      stat('registered')", 1)
s = s.replace("  async function registration() {", "  const showLine = (v) => line.forEach((e) => e.npc && (e.npc.group.visible = v))\n  async function registration() {", 1)
s = s.replace("    regToken++\n    cooking.stop()\n    for (const n of holdNpcs)", "    regToken++\n    showLine(true)\n    cooking.stop()\n    for (const n of holdNpcs)", 1)
open(p, 'w', encoding='utf8').write(s)
print('ok')
