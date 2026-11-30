// Game content tables (no logic that touches the scene): ingredients, recipes, cook-method fit,
// judges, kitchen events, the apron ladder, titles, level rewards, quests, the login calendar,
// the academy lessons and the weekly kitchen themes.
// The dish rules (INGREDIENTS / RECIPES / METHOD_FIT / dishBonus / TWISTS) are mirrored by hand in
// the backend's src/dish.ts: change both together.

// Pantry shelves (carbs, sauces, fruit, grains, baking, garnish, veg) + the COLD ROOM (protein).
// Keys match the crate ids in stages.js.
export const CRATES = {
  protein: [['Salmon', '🐟'], ['Lobster', '🦞'], ['Wagyu', '🐄'], ['Chicken', '🍗'], ['Shrimp', '🦐'], ['Octopus', '🐙']],
  carbs: [['Bread', '🍞'], ['Pasta', '🍝'], ['Potato', '🥔']],
  grains: [['Rice', '🍚'], ['Oats', '🌾'], ['Corn', '🌽']],
  baking: [['Flour', '🥣'], ['Egg', '🥚'], ['Butter', '🧈'], ['Chocolate', '🍫']],
  veg: [['Mushroom', '🍄'], ['Carrot', '🥕'], ['Tomato', '🍅'], ['Pepper', '🫑'], ['Truffle', '🟤']],
  fruit: [['Lemon', '🍋'], ['Apple', '🍎'], ['Berries', '🫐'], ['Coconut', '🥥'], ['Durian', '🍈']],
  sauces: [['Honey', '🍯'], ['Soy Sauce', '🫗'], ['Chili', '🌶️']],
  garnish: [['Herbs', '🌿'], ['Garlic', '🧄'], ['Olives', '🫒']],
}
export const CAT_OF = Object.fromEntries(Object.entries(CRATES).flatMap(([cat, list]) => list.map(([n]) => [n, cat])))
export const iconOf = (n) => Object.values(CRATES).flat().find((i) => i[0] === n)?.[1] ?? '🍽️'

export const MYSTERY = ['Mushroom', 'Lobster', 'Salmon', 'Wagyu', 'Rice', 'Carrot', 'Lemon', 'Honey', 'Shrimp', 'Octopus', 'Chocolate', 'Truffle', 'Coconut', 'Durian']

// Which cook methods suit each mystery ingredient (pan / oven / raw). A fit lifts the mystery
// category, a miss lowers it, and raw meat is a disaster.
export const METHOD_FIT = {
  Mushroom: ['pan', 'oven'], Lobster: ['pan', 'oven'], Salmon: ['pan', 'oven', 'raw'], Wagyu: ['pan'], Rice: ['pan'],
  Carrot: ['pan', 'oven', 'raw'], Lemon: ['raw', 'oven'], Honey: ['raw', 'oven'], Shrimp: ['pan'], Octopus: ['pan'],
  Chocolate: ['oven', 'raw'], Truffle: ['pan', 'raw'], Coconut: ['raw', 'oven'], Durian: ['raw'], Chicken: ['pan', 'oven'],
}
const RAW_DANGER = new Set(['Chicken', 'Wagyu', 'Shrimp', 'Octopus', 'Lobster', 'Rice'])
export const FIT_BONUS = 0.08
export const MISFIT = -0.06
export const RAW_PENALTY = -0.15

// Hidden recipes: every ingredient in `needs` must be in the basket. The best match counts.
// A matching cook method pays the full bonus, any other method half.
export const RECIPES = [
  { id: 'citrus_salmon', name: 'Citrus Salmon', icon: '🐟', needs: ['Salmon', 'Lemon', 'Herbs'], method: 'pan', bonus: 0.08 },
  { id: 'surf_turf', name: 'Surf & Turf', icon: '🥩', needs: ['Lobster', 'Wagyu'], method: 'pan', bonus: 0.08 },
  { id: 'risotto', name: 'Mushroom Risotto', icon: '🍚', needs: ['Mushroom', 'Rice', 'Butter'], method: 'pan', bonus: 0.07 },
  { id: 'honey_chicken', name: 'Honey Glazed Chicken', icon: '🍗', needs: ['Chicken', 'Honey', 'Garlic'], method: 'oven', bonus: 0.07 },
  { id: 'garlic_lobster', name: 'Garlic Butter Lobster', icon: '🦞', needs: ['Lobster', 'Butter', 'Garlic'], method: 'pan', bonus: 0.08 },
  { id: 'teriyaki', name: 'Teriyaki Bowl', icon: '🍱', needs: ['Rice', 'Soy Sauce', 'Honey'], method: 'pan', bonus: 0.06 },
  { id: 'steak_frites', name: 'Wagyu Steak Frites', icon: '🍟', needs: ['Wagyu', 'Potato', 'Herbs'], method: 'pan', bonus: 0.08 },
  { id: 'carrot_cake', name: 'Carrot Cake', icon: '🍰', needs: ['Carrot', 'Flour', 'Egg'], method: 'oven', bonus: 0.07 },
  { id: 'apple_pie', name: 'Apple Pie', icon: '🥧', needs: ['Apple', 'Flour', 'Butter'], method: 'oven', bonus: 0.07 },
  { id: 'pancakes', name: 'Berry Pancakes', icon: '🥞', needs: ['Berries', 'Flour', 'Egg'], method: 'pan', bonus: 0.06 },
  { id: 'salad', name: 'Garden Salad', icon: '🥗', needs: ['Tomato', 'Pepper', 'Olives'], method: 'raw', bonus: 0.05 },
  { id: 'spicy_pasta', name: 'Spicy Arrabbiata', icon: '🍝', needs: ['Pasta', 'Chili', 'Garlic', 'Tomato'], method: 'pan', bonus: 0.09 },
  { id: 'chowder', name: 'Corn Chowder', icon: '🥣', needs: ['Corn', 'Potato', 'Butter'], method: 'pan', bonus: 0.06 },
  { id: 'overnight_oats', name: 'Lemon Honey Oats', icon: '🌾', needs: ['Oats', 'Honey', 'Lemon'], method: 'raw', bonus: 0.05 },
  { id: 'lava_cake', name: 'Choco Lava Cake', icon: '🍫', needs: ['Chocolate', 'Flour', 'Egg', 'Butter'], method: 'oven', bonus: 0.1 },
  { id: 'coconut_shrimp', name: 'Coconut Shrimp', icon: '🦐', needs: ['Shrimp', 'Coconut', 'Chili'], method: 'pan', bonus: 0.08 },
  { id: 'octopus_tapas', name: 'Octopus Tapas', icon: '🐙', needs: ['Octopus', 'Olives', 'Lemon'], method: 'pan', bonus: 0.08 },
  { id: 'truffle_pasta', name: 'Truffle Pasta', icon: '🍝', needs: ['Truffle', 'Pasta', 'Butter'], method: 'pan', bonus: 0.09 },
  { id: 'bruschetta', name: 'Bruschetta', icon: '🍞', needs: ['Bread', 'Tomato', 'Garlic', 'Herbs'], method: 'oven', bonus: 0.08 },
  { id: 'durian_smoothie', name: 'Durian Smoothie', icon: '🥤', needs: ['Durian', 'Berries', 'Honey'], method: 'raw', bonus: 0.07 },
  { id: 'shrimp_fried_rice', name: 'Shrimp Fried Rice', icon: '🍛', needs: ['Shrimp', 'Rice', 'Egg', 'Soy Sauce'], method: 'pan', bonus: 0.09 },
  { id: 'berry_tart', name: 'Berry Tart', icon: '🥧', needs: ['Berries', 'Flour', 'Butter'], method: 'oven', bonus: 0.07 },
]

// Judge's Twist (announced at the reveal, before the pantry): include an ingredient of this category.
export const TWISTS = {
  fruit: 'something FRUITY',
  veg: 'a VEGETABLE',
  garnish: 'a GARNISH',
  sauces: 'a SAUCE',
  grains: 'a GRAIN',
  baking: 'a BAKING staple',
}
export const TWIST_BONUS = 0.05
export const RUSH_BONUS = 0.04

// Everything the basket + method adds on top of the four grades. Same maths as the server.
export function dishBonus(items, method, mystery, twist) {
  const have = new Set(items)
  let recipe = null
  for (const r of RECIPES) {
    if (!r.needs.every((n) => have.has(n))) continue
    if (!recipe || r.needs.length > recipe.needs.length || (r.needs.length === recipe.needs.length && r.bonus > recipe.bonus)) recipe = r
  }
  const recipeBonus = recipe ? (recipe.method === method ? recipe.bonus : recipe.bonus / 2) : 0
  let fit = 0
  if (method === 'raw' && RAW_DANGER.has(mystery)) fit = RAW_PENALTY
  else if (METHOD_FIT[mystery]) fit = METHOD_FIT[mystery].includes(method) ? FIT_BONUS : MISFIT
  const cats = new Set(items.map((n) => CAT_OF[n]).filter(Boolean))
  const diversity = Math.min(0.05, cats.size * 0.012)
  const twistOk = !!twist && items.some((n) => CAT_OF[n] === twist)
  return { recipe, recipeBonus, fit, diversity, twistOk, twistBonus: twistOk ? TWIST_BONUS : 0 }
}

// --- judges: each one votes on what they care about ----------------------------------------------------------
export const JUDGE_FOCUS = ['technique', 'flavour', 'presentation']
export const JUDGE_LINES = [
  {
    // Chef Mateo: technique
    yes: ['Clean knife work on that {dish}. Yes!', 'Every step was precise. That is a yes.', 'You cooked the {myst} with real control. Yes!', 'Textbook technique. Yes from me.'],
    no: ['The knife work was rough. No.', 'Sloppy technique today. That is a no.', 'You rushed the {myst}. No.', 'The basics were not there. No.'],
    burnt: ['You burned the {myst}. I cannot say yes to that.'],
    raw: ['That {myst} is RAW. Absolutely not.'],
  },
  {
    // Chef Priya: flavour
    yes: ['That {dish} sings! Yes!', 'The {myst} really shines. Yes from me.', 'Bold, balanced flavours. Yes!', 'I would order this {dish} again. Yes!'],
    no: ['The flavours do not come together. No.', 'Where is the {myst}? I cannot taste it. No.', 'It needs more seasoning... sorry, no.', 'Bland, chef. That is a no.'],
    recipe: ['A proper {dish}! You know your flavours. Yes!'],
  },
  {
    // Chef Blake: presentation + speed
    yes: ['Gorgeous plating! Yes!', 'Fast AND beautiful. That is a yes.', 'That plate could go in a magazine. Yes!', 'You served with time to spare. Yes!'],
    no: ['The plate looks messy. No.', 'Too slow and too scruffy. No.', 'Presentation matters, chef. No.', 'It looks rushed. That is a no.'],
  },
]

// --- kitchen events (server-picked online; the offline run rolls the same pool) --------------------------------------
export const EVENT_INFO = {
  power: { title: 'POWER CUT!', sub: 'Lights out! Cook by your station lamp.' },
  fire: { title: 'GREASE FIRE!', sub: 'Follow the arrows to the extinguisher and put it out!' },
  rush: { title: 'RUSH ORDER!', sub: 'Serve within 30 seconds for a speed bonus!' },
  hotoven: { title: 'HOT STOVES!', sub: 'The heat is up - cooking runs faster for 30 s!' },
}
export const EVENT_POOL = ['power', 'fire', 'rush', 'hotoven']
export const RUSH_WINDOW = 30
export const HOT_WINDOW = 30

// --- apron ladder: each audition runs at your next tier; pass it to earn that apron ----------------------------------
export const TIERS = [
  { id: 0, name: 'White Apron', short: 'WHITE', color: '#ffffff', zone: 1, speed: 1, passMin: 0.5, reward: 150 },
  { id: 1, name: 'Bronze Apron', short: 'BRONZE', color: '#cd7f32', zone: 0.92, speed: 1.08, passMin: 0.55, reward: 250 },
  { id: 2, name: 'Silver Apron', short: 'SILVER', color: '#c8ccd6', zone: 0.85, speed: 1.16, passMin: 0.6, reward: 400 },
  { id: 3, name: 'Gold Apron', short: 'GOLD', color: '#ffc83a', zone: 0.78, speed: 1.24, passMin: 0.65, reward: 600 },
  { id: 4, name: 'Black Apron', short: 'BLACK', color: '#1a1a22', zone: 0.72, speed: 1.32, passMin: 0.7, reward: 1000 },
]
export const MAX_TIER = TIERS.length - 1

// --- chef titles (level + apron) --------------------------------------------------------------------------------
export const TITLES = [
  { id: 'dishwasher', name: 'Dishwasher', lv: 1, tier: -1 },
  { id: 'line_cook', name: 'Line Cook', lv: 3, tier: -1 },
  { id: 'commis', name: 'Commis Chef', lv: 5, tier: 0 },
  { id: 'sous', name: 'Sous Chef', lv: 10, tier: 1 },
  { id: 'chef_de_partie', name: 'Chef de Partie', lv: 15, tier: 2 },
  { id: 'head_chef', name: 'Head Chef', lv: 20, tier: 3 },
  { id: 'michelin', name: 'Michelin Star', lv: 30, tier: 4 },
]
export function titleFor(level, tier) {
  let t = TITLES[0]
  for (const x of TITLES) if (level >= x.lv && tier >= x.tier) t = x
  return t
}

// --- level rewards: a gift every level, bigger ones on milestones --------------------------------------------------
export const LEVEL_GIFTS = { 2: { coins: 40 }, 3: { item: 'hat_bandana' }, 4: { coins: 60 }, 5: { item: 'knife_steel' }, 6: { coins: 80 }, 7: { item: 'trail_sparkle' }, 8: { coins: 100 }, 10: { item: 'plate_blue' }, 12: { coins: 150 }, 15: { item: 'pan_copper' }, 20: { coins: 400 } }
export const levelGift = (lv) => LEVEL_GIFTS[lv] || { coins: 20 + lv * 5 }

// --- shop (Wins only, never premium currency) ----------------------------------------------------------------------
// slot: hat | knife | pan | plate | trail | perk. `lv` = needs that chef level to buy.
export const SHOP = [
  { id: 'hat_chef', slot: 'hat', name: 'Chef Hat', icon: '👨‍🍳', price: 150, desc: 'A crisp white toque.', hat: 'chef' },
  { id: 'hat_beanie', slot: 'hat', name: 'Red Beanie', icon: '🧢', price: 120, desc: 'Cosy and stylish.', hat: 'beanie' },
  { id: 'hat_bandana', slot: 'hat', name: 'Kitchen Cap', icon: '🧢', price: 180, desc: 'A line cook classic.', hat: 'cap', color: '#2b64d6', lv: 3 },
  { id: 'hat_top', slot: 'hat', name: 'Top Hat', icon: '🎩', price: 220, desc: 'Very fancy chefs only.', hat: 'tophat' },
  { id: 'hat_gold', slot: 'hat', name: 'Golden Toque', icon: '👑', price: 600, desc: 'The shiniest hat in town.', hat: 'golden', lv: 8 },
  { id: 'knife_steel', slot: 'knife', name: 'Steel Knife', icon: '🔪', price: 200, desc: 'Silver needle + sparks on every chop.', color: '#d8e0ea', lv: 5 },
  { id: 'knife_gold', slot: 'knife', name: 'Golden Knife', icon: '🗡️', price: 750, desc: 'Gold needle + golden chop bursts.', color: '#ffd23a', lv: 12 },
  { id: 'pan_copper', slot: 'pan', name: 'Copper Pan', icon: '🍳', price: 350, desc: 'A copper pan with bigger flames.', color: '#d9824a', lv: 6 },
  { id: 'pan_rainbow', slot: 'pan', name: 'Rainbow Wok', icon: '🌈', price: 900, desc: 'Rainbow flames while you cook.', color: '#ff5ad2', lv: 15 },
  { id: 'plate_blue', slot: 'plate', name: 'Blue China', icon: '🍽️', price: 250, desc: 'Fine blue-rimmed plate for the judges.', color: '#3a6ee0', lv: 4 },
  { id: 'plate_gold', slot: 'plate', name: 'Gold Charger', icon: '🥇', price: 800, desc: 'A golden plate. Judges notice.', color: '#e3b13c', lv: 14 },
  { id: 'trail_sparkle', slot: 'trail', name: 'Sparkle Trail', icon: '✨', price: 300, desc: 'Sparkles follow you around.', color: '#ffe27a', lv: 4 },
  { id: 'trail_fire', slot: 'trail', name: 'Flame Trail', icon: '🔥', price: 650, desc: 'Leave a trail of fire.', color: '#ff6a00', lv: 10 },
  { id: 'trail_hearts', slot: 'trail', name: 'Heart Trail', icon: '💖', price: 500, desc: 'Spread the love.', color: '#ff5a9a', lv: 7 },
  { id: 'skip', slot: 'perk', name: 'Line Skipper', icon: '⏩', price: 400, desc: 'Skip Line is free forever.' },
  { id: 'x2', slot: 'perk', name: '2x Wins', icon: '💰', price: 500, desc: 'Double every Win you earn.' },
]
export const SLOTS = ['hat', 'knife', 'pan', 'plate', 'trail']

// --- daily quests: three a day from this pool (same three for everyone that day) ------------------------------------
export const QUESTS = [
  { id: 'q_audition', desc: 'Finish an audition', stat: 'auditions', goal: 1, reward: 60 },
  { id: 'q_audition3', desc: 'Finish 3 auditions', stat: 'auditions', goal: 3, reward: 150 },
  { id: 'q_perfect3', desc: 'Get 3 Perfect grades', stat: 'perfects', goal: 3, reward: 80 },
  { id: 'q_pass', desc: 'Pass an audition (top half)', stat: 'aprons', goal: 1, reward: 120 },
  { id: 'q_recipe', desc: 'Cook a recipe', stat: 'recipes', goal: 1, reward: 90 },
  { id: 'q_lesson', desc: 'Earn 3 academy stars', stat: 'lessonStars', goal: 3, reward: 70 },
  { id: 'q_practice', desc: 'Finish 4 practice rounds', stat: 'practice', goal: 4, reward: 50 },
  { id: 'q_challenge', desc: 'Play 3 mini challenges', stat: 'challenges', goal: 3, reward: 50 },
  { id: 'q_fire', desc: 'Put out a grease fire', stat: 'fireOut', goal: 1, reward: 60 },
  { id: 'q_fast', desc: 'Serve with 30% of the clock left', stat: 'fastServe', goal: 1, reward: 80 },
  { id: 'q_coins', desc: 'Pick up 10 plaza coins', stat: 'coins', goal: 10, reward: 40 },
  { id: 'q_quiz', desc: 'Answer 5 taste-test questions', stat: 'quiz', goal: 5, reward: 50 },
  { id: 'q_catch', desc: 'Catch 40 veggies', stat: 'caught', goal: 40, reward: 50 },
  { id: 'q_daily_dish', desc: 'Cook with the Ingredient of the Day', stat: 'dailyDish', goal: 1, reward: 100 },
]
export const QUEST_ALL_BONUS = 100
// Deterministic per local date so the day's picks never change on reload.
export function dayHash(d = new Date()) {
  const s = d.toDateString()
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export function questsFor(d = new Date()) {
  let h = dayHash(d)
  const pool = QUESTS.slice()
  const out = []
  while (out.length < 3 && pool.length) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
    out.push(pool.splice(h % pool.length, 1)[0])
  }
  return out
}
// The Ingredient of the Day: cook with it (anywhere in the basket) for the daily-dish quest.
export function ingredientOfDay(d = new Date()) {
  const all = Object.values(CRATES).flat()
  return all[(dayHash(d) >>> 3) % all.length][0]
}

// --- 7-day login calendar --------------------------------------------------------------------------------------------
export const LOGIN_DAYS = [50, 75, 100, 150, 200, 250, 500]

// --- Chef Academy: three lessons per minigame, each faster than the last --------------------------------------------
export const LESSONS = [
  { kind: 'chop', name: 'Knife Skills', icon: '🔪' },
  { kind: 'pan', name: 'Pan Mastery', icon: '🍳' },
  { kind: 'stir', name: 'Sauce School', icon: '🥣' },
  { kind: 'season', name: 'Seasoning', icon: '🧂' },
  { kind: 'plate', name: 'Plating Art', icon: '🍽️' },
]
export const LESSON_LEVELS = [
  { lv: 1, speed: 1, zone: 1.1 },
  { lv: 2, speed: 1.2, zone: 0.95 },
  { lv: 3, speed: 1.45, zone: 0.8 },
]
export const starsFor = (g) => (g >= 0.95 ? 3 : g >= 0.8 ? 2 : g >= 0.6 ? 1 : 0)
export const STAR_REWARD = 15
export const SENSEI_TIPS = [
  'Watch the needle, not the button. Tap a hair early - your thumb is slower than your eyes!',
  'In the pan, wait for the DING, then count one beat. Golden is right after the ding.',
  'Stir in big, steady circles. Fast is not better - green is better.',
  'Seasoning: three or four shakes less than you think, then finish slowly.',
  'Plating: tap as the ring touches the plate edge, not after.',
  'Recipes matter! The judges love a dish that goes together. Try lemon with fish.',
  'Raw chicken? Never. Match the cook method to the mystery ingredient.',
]

// --- holding-room taste test: guess the ingredient from three clues -------------------------------------------------
export const QUIZ = [
  ['Lemon', 'sour · yellow · citrus'], ['Honey', 'sweet · sticky · bees'], ['Chili', 'red · hot · spicy'], ['Garlic', 'pungent · cloves · vampires hate it'],
  ['Salmon', 'pink · fish · omega-3'], ['Mushroom', 'earthy · fungus · grows in the dark'], ['Rice', 'tiny grains · steamed · staple'], ['Butter', 'creamy · yellow · melts'],
  ['Chocolate', 'cocoa · sweet · melts in your hand'], ['Coconut', 'hairy shell · milk inside · tropical'], ['Durian', 'spiky · smelly · king of fruits'], ['Truffle', 'rare · earthy · dug up by pigs'],
  ['Octopus', 'eight arms · sea · ink'], ['Carrot', 'orange · crunchy · rabbits'], ['Olives', 'green or black · oil · Mediterranean'], ['Soy Sauce', 'salty · dark · umami'],
  ['Corn', 'yellow kernels · cob · popcorn'], ['Potato', 'starchy · fries · mash'], ['Egg', 'shell · yolk · breakfast'], ['Berries', 'small · purple · antioxidants'],
]

// --- weekly kitchen themes (look only: same rules) ---------------------------------------------------------------------
export const THEMES = [
  { id: 'classic', name: 'Classic Kitchen', tint: null, fx: null },
  { id: 'beach', name: 'Beach BBQ Week', tint: '#ffd9a0', fx: { color: '#ffffff', kind: 'bubbles' } },
  { id: 'snow', name: 'Snowy Cabin Week', tint: '#cfe6ff', fx: { color: '#ffffff', kind: 'snow' } },
  { id: 'space', name: 'Space Station Week', tint: '#b9a8ff', fx: { color: '#bfe0ff', kind: 'stars' } },
]
export function themeOfWeek(d = new Date()) {
  const week = Math.floor(d.getTime() / (7 * 86400000))
  return THEMES[week % THEMES.length]
}
