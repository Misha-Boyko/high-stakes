const rand = (n) => Math.floor(Math.random() * n),
  pick = (a) => a[rand(a.length)],
  indices = (a) => a.map((_, i) => i)
const passCost = 50
const wheelEffects = [
  '+$200',
  '−$100',
  'Swap scores with the next player',
  'Extra pass',
  'Jackpot +$400',
]
const forfeits = [
  { label: 'SIP TAX', title: 'Sip Tax', text: 'Take three sips.' },
  {
    label: 'PRAISE',
    title: 'Compliment Circle',
    text: 'Compliment every guy without laughing or take two sips.',
  },
  {
    label: 'MIRROR',
    title: 'Mirror',
    text: 'Pick a guy. Until your next turn, if either of you drinks, both sip.',
  },
  {
    label: 'DOUBLE',
    title: 'Double Trouble',
    text: 'Take two sips. Pick someone to take two with you.',
  },
]
const penaltyFor = (text) => forfeits.find((card) => card.text === text) ?? null
const silentForfeits = [
  'Raise a silent toast with any drink.',
  'Take a sip of water in slow motion.',
  'Mime opening a fizzy drink that explodes.',
  'Pose for a terrible album cover.',
  'Invent a secret handshake together.',
  'Pretend your drink just winked at you.',
]
const silentChallenges = [
  'Mime a bad date in five seconds.',
  'Do a slow-motion victory dance.',
  'Act out your most-used emoji.',
  'Pretend your phone is a hot potato.',
  'Pose for an imaginary mugshot.',
  'Do your best villain stare.',
  'Mime getting stuck in an elevator.',
  'Try to make your rival smile in silence.',
  'Act out walking through a spiderweb.',
  'Take a bow like you won an Oscar.',
  'Mime opening a stubborn jar.',
  'Pretend you forgot how to sit down.',
  'Make a heart with one hand.',
  'Act like your chair is taking off.',
  'Mime losing a fight to a mosquito.',
  'Do a ten-second mirror game.',
]
const silentSpicyChallenges = [
  'Do ten seconds of your sexiest dance.',
  'Show your rival the face. You know the one.',
  'Mime putting on a condom in a hurry.',
  'Act out the worst hookup of your life.',
  'Do a striptease with one sock. Only the sock.',
  'Seduce the nearest chair without a word.',
  'Mime getting caught with your pants down.',
  'Eat an invisible banana far too slowly.',
  'Act out sneaking out after a one-night stand.',
  'Mime unhooking a bra. Fail twice.',
  'Do your walk of shame across the room.',
  'Give a lap dance to an empty chair.',
  'Mime a massage that gets out of hand.',
  'Twerk for five seconds.',
  'Undress your rival with your eyes.',
  'Mime sending a nude to the wrong person.',
]
const quietWheel = (r) => r.p.length === 2 && !r.practice
// The host picks 0 for clean, 1 for a mix or 2 for dirty. A mix flips a coin,
// so the larger clean packs never take over.
function drawSpicy(spice) {
  return spice === 1 ? rand(2) === 1 : spice === 2
}
// Decks hold positions, not text, to keep the room small. Each pack refills
// by itself. Every card is [text, spicy, ...].
function drawCard(r, name, cards) {
  const deck = Array.isArray(r[name]) ? r[name] : indices(cards)
  r[name] = deck.filter((k) => Number.isInteger(k) && k < cards.length)
  const spicy = drawSpicy(r.rules.spice)
  const inPack = (k) => cards[k][1] === spicy
  if (!r[name].some(inPack)) r[name].push(...indices(cards).filter(inPack))
  const drawn = pick(r[name].filter(inPack))
  r[name].splice(r[name].indexOf(drawn), 1)
  return cards[drawn]
}
// Humor changes the Dare and Wild prompts. The penalty slice has its own
// rotation in group games, and stays silent for two players.
function wheelPool(r, spicy) {
  if (quietWheel(r)) return spicy ? silentSpicyChallenges : silentChallenges
  return spicy ? spicyChallenges : challenges
}
function refreshWheel(r) {
  if (r.wheelSpice === 1) return
  const allowed = wheelPool(r, r.wheelSpice === 2)
  r.wheelKinds.forEach((kind, k) => {
    if ((kind === 'dare' || kind === 'wild') && !allowed.includes(r.wheel[k]))
      r.wheel[k] = drawPrompt(r, kind)
  })
}
function drawPrompt(r, kind, ordered = false) {
  const available = (text) => !r.wheel.includes(text)
  if (kind === 'forfeit') {
    if (quietWheel(r)) {
      const pool = silentForfeits.filter(available)
      return ordered ? pool[0] : pick(pool)
    }
    // Deal all four before refilling. A refill can't repeat the last card.
    if (!r.penaltyDeck?.length)
      r.penaltyDeck = forfeits.map((card) => card.text)
    const pool = r.penaltyDeck.filter(available)
    const prompt = ordered ? pool[0] : pick(pool)
    r.penaltyDeck.splice(r.penaltyDeck.indexOf(prompt), 1)
    return prompt
  }
  const pool = wheelPool(r, !ordered && drawSpicy(r.wheelSpice))
  // The two cards on display must stay distinct even across a deck refill.
  const usable = (text) => pool.includes(text) && available(text)
  r.challengeDeck ??= []
  if (!r.challengeDeck.some(usable))
    r.challengeDeck = [
      ...r.challengeDeck.filter((text) => !pool.includes(text)),
      ...pool,
    ]
  const fresh = r.challengeDeck.filter(usable)
  const text = ordered ? fresh[0] : pick(fresh)
  r.challengeDeck.splice(r.challengeDeck.indexOf(text), 1)
  return text
}
function setupWheel(r, migrating = false) {
  const old = migrating ? r.wheel : []
  const pool = quietWheel(r) ? silentChallenges : challenges
  const pending = old.filter((text) => pool.includes(text))
  // Migrate shrinking wheels deterministically so two polling phones see
  // the same board before the next write. Keep the old round's spin count.
  const layout = [...wheelEffects, 'dare', 'wild', 'forfeit']
  if (!migrating) {
    for (let i = layout.length - 1; i > 0; i--) {
      const j = rand(i + 1)
      ;[layout[i], layout[j]] = [layout[j], layout[i]]
    }
  }
  r.spinsLeft = migrating ? (r.end ? 0 : Math.min(old.length, 8)) : 8
  r.wheel = []
  r.wheelKinds = layout.map((item) => {
    const kind = wheelEffects.includes(item) ? null : item
    if (!kind) r.wheel.push(item)
    else if (kind !== 'forfeit' && pending.length) r.wheel.push(pending.shift())
    else r.wheel.push(drawPrompt(r, kind, migrating))
    return kind
  })
}
// Compare what people meant: capitals, accents, spaces, punctuation and simple
// plurals never matter. Someone who writes the whole phrase still matches.
const flat = (text) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
function answerKey(text, cue) {
  let word = flat(text)
  const given = flat(cue)
  if (word.length > given.length + 1) {
    if (cue.startsWith('_')) {
      if (word.endsWith(given)) word = word.slice(0, -given.length)
    } else if (word.startsWith(given)) word = word.slice(given.length)
  }
  if (/(ss|sh|ch|x|zz)es$/.test(word)) word = word.slice(0, -2)
  else if (word.length > 3 && /[^sui]s$/.test(word)) word = word.slice(0, -1)
  // Berry and berries, cookie and cookies.
  return word.replace(/ie$/, 'y')
}
function groupAnswers(r) {
  const groups = new Map()
  for (const [j, text] of Object.entries(r.answers)) {
    const id = answerKey(text, r.cue)
    if (!groups.has(id)) groups.set(id, { seats: [], words: [] })
    const group = groups.get(id)
    group.seats.push(Number(j))
    if (!group.words.some((w) => flat(w) === flat(text))) group.words.push(text)
  }
  r.result = {
    groups: [...groups.values()],
    missed: indices(r.p).filter((j) => r.answers[j] == null),
    merged: false,
  }
}
// Always pay from the balances before this round. The leader can then merge
// answers, or undo a merge, without paying anyone twice.
function payAnswers(r) {
  const { groups } = r.result
  for (const g of groups)
    g.pay = g.seats.length === 2 ? 300 : g.seats.length > 2 ? 100 : 0
  groups.sort((a, b) => b.pay - a.pay || b.seats.length - a.seats.length)
  r.over = false
  r.winner = null
  if (r.coop) {
    const matched = groups.some((g) => g.seats.length === 2)
    const { matches, streak, misses } = r.base.coop
    r.coop = {
      matches: matches + +matched,
      streak: matched ? streak + 1 : 0,
      misses: misses + +!matched,
    }
    r.brainBest = Math.max(r.base.best, r.coop.streak)
    r.score = r.p.map(() => r.coop.matches)
    r.over = r.coop.misses >= 3
    return
  }
  r.score = r.base.score.slice()
  for (const g of groups) for (const j of g.seats) r.score[j] += g.pay
  const high = Math.max(...r.score)
  if (high >= r.goal && r.score.filter((v) => v === high).length === 1) {
    r.over = true
    r.winner = r.score.indexOf(high)
  }
}
function settleAnswers(r) {
  if (r.end) return
  if (r.practice)
    for (const j of indices(r.p).slice(1))
      r.answers[j] =
        r.guesses[Math.floor(Math.random() ** 1.6 * r.guesses.length)]
  groupAnswers(r)
  payAnswers(r)
  r.end = true
}
function mergeAnswers(r, x) {
  if (r.g !== 4 || !r.end || !Array.isArray(x) || x.length !== 2) return
  const { groups } = r.result
  const [a, b] = x.map((seat) => groups.find((g) => g.seats.includes(seat)))
  if (!a || !b || a === b) return
  a.seats = [...a.seats, ...b.seats].sort((i, j) => i - j)
  a.words.push(...b.words)
  groups.splice(groups.indexOf(b), 1)
  r.result.merged = true
  payAnswers(r)
}
function dealScale(r) {
  let deck = (r.scaleDeck?.remaining ?? []).filter((j) => scaleCards[j])
  if (!deck.length) deck = indices(scaleCards)
  // Keep the last card out of the first draw after a refill, even through the lobby.
  const card = pick(
    deck.length > 1 ? deck.filter((j) => j !== r.scaleDeck?.last) : deck,
  )
  r.scaleDeck = { remaining: deck.filter((j) => j !== card), last: card }
  const [left, right, clue, example] = scaleCards[card]
  r.scale = [left, right]
  r.guesses = r.p.map(() => null)
  if (r.practice) {
    // The real player always guesses. A different guest reads the example each round.
    r.turn = 1 + ((r.round - 1) % (r.p.length - 1))
    r.clue = clue
    r.scaleTarget = example
  } else r.scaleTarget = rand(101)
}
function settleScale(r) {
  const target = r.scaleTarget
  const guesses = r.guesses
  let count = 0
  const awards = guesses.map((guess) => {
    if (guess == null) return 0
    count++
    const distance = Math.abs(guess - target)
    return distance <= 5 ? 3 : distance <= 15 ? 2 : distance <= 25 ? 1 : 0
  })
  if (!count) return
  // The speaker earns the average of the submitted guesses. In a pair,
  // both players therefore earn the same points for the shared score.
  awards[r.turn] = Math.round(awards.reduce((a, b) => a + b, 0) / count)
  r.score = r.score.map((score, j) => score + awards[j])
  r.result = { target, guesses, awards }
  r.end = true
}
function guessScale(r, i, guess) {
  if (
    i === r.turn ||
    r.guesses[i] != null ||
    !Number.isInteger(guess) ||
    guess < 0 ||
    guess > 100
  )
    return
  r.guesses[i] = guess
  if (r.practice) {
    for (let j = 1; j < r.p.length; j++)
      if (j !== r.turn)
        r.guesses[j] = Math.max(
          0,
          Math.min(100, r.scaleTarget + rand(36) - rand(36)),
        )
  }
  if (r.guesses.every((n, j) => j === r.turn || n != null)) settleScale(r)
}
const categoryNames = Object.keys(words)
const connected = (r) => r.p.filter((t) => !!t.key && !t.bot)
function practiceSeats(owner, count = 7) {
  const guests = ['Alex', 'Jake', 'Maya', 'David', 'Zoe', 'Sam', 'Max']
    .filter((name) => name.toLowerCase() !== owner.name.toLowerCase())
    .slice(0, count - 1)
  return [owner, ...guests.map((name) => ({ name }))]
}
function lobbyState(r, imposterLobby) {
  return {
    quickPair: r.quickPair,
    p: r.g === 0 ? connected(r) : r.p,
    code: r.code,
    used: r.used,
    deck: r.deck,
    challengeDeck: r.challengeDeck,
    cueDeck: r.cueDeck,
    lipsDeck: r.lipsDeck,
    scaleDeck: r.scaleDeck,
    brainBest: r.brainBest,
    rules: r.rules,
    g: -1,
    imposterLobby,
    msg: [],
  }
}
function imposterSettings(x) {
  return {
    ...(Number.isInteger(x?.players) ? { players: x.players } : {}),
    ...(typeof x?.passPlay === 'boolean' ? { passPlay: x.passPlay } : {}),
    ...x?.settings,
  }
}

function rulesFor(r, input = {}) {
  const prior = r.rules || {}
  const v = { ...prior, ...input }
  const humans = connected(r).length
  const passPlay = v.passPlay === true
  const fallback = humans >= 3 ? humans : 7
  const players = Number.isInteger(v.players)
    ? Math.max(humans, 3, Math.min(7, v.players))
    : fallback
  const pool = categoryNames.filter(
    (c) => Array.isArray(v.categories) && v.categories.includes(c),
  )
  return {
    passPlay,
    players,
    categories: pool.length ? pool : categoryNames,
    hint: v.hint !== false,
    imposters: Number.isInteger(v.imposters)
      ? Math.max(
          1,
          Math.min(
            v.imposters,
            (passPlay ? players : r.practice ? 7 : humans) - 1,
          ),
        )
      : 1,
    voteSeconds: [0, 15, 30, 60].includes(v.voteSeconds) ? v.voteSeconds : 30,
    voteRounds: [5, 10, 15, 20].includes(v.voteRounds) ? v.voteRounds : 10,
    passes: [0, 1, 2].includes(v.passes) ? v.passes : 1,
    credits: [6, 10, 14].includes(v.credits) ? v.credits : 6,
    contracts: v.contracts === true,
    writeSeconds: [20, 30, 45, 60].includes(v.writeSeconds)
      ? v.writeSeconds
      : 30,
    spice: [0, 1, 2].includes(v.spice)
      ? v.spice
      : r.sharedWheel || r.quickPair
        ? 0
        : 1,
    goal: [1000, 1500, 2500].includes(v.goal) ? v.goal : 1500,
    talkSeconds: [10, 15, 30].includes(v.talkSeconds) ? v.talkSeconds : 15,
    boards: [1, 2, 3].includes(v.boards) ? v.boards : 2,
    mole: v.mole === 0 ? 0 : 1,
    minigames: Array.isArray(v.minigames)
      ? indices(arcadeSeconds)
          .filter((k) => v.minigames.includes(k))
          .sort((a, b) => v.minigames.indexOf(a) - v.minigames.indexOf(b))
      : [],
    agentDrinks: [0, 1, 2].includes(v.agentDrinks) ? v.agentDrinks : 1,
  }
}
function deal(r) {
  // Only a fresh deal can change who receives cards or how they are viewed.
  // The host can safely prepare different rules while this hand is in play.
  r.passPlay = r.rules.passPlay
  r.p = connected(r)
  if (r.practice) r.p = practiceSeats(r.p[0], r.passPlay ? r.rules.players : 7)
  else if (r.passPlay) {
    while (r.p.length < r.rules.players) {
      let id = r.p.length + 1
      while (r.p.some((t) => t.name.toLowerCase() === 'player ' + id)) id++
      r.p.push({ name: 'Player ' + id, offline: true })
    }
  }
  r.score = r.p.map(() => 0)
  r.turn = 0
  const pool = r.rules.categories
  let fresh = pool.filter((c) => words[c].some((w) => !r.used.includes(w)))
  if (!fresh.length) {
    r.used = r.used.filter((w) => !pool.some((c) => words[c].includes(w)))
    fresh = pool
  }
  const other = fresh.filter((c) => c !== r.cat)
  r.cat = pick(other.length ? other : fresh)
  r.word = pick(words[r.cat].filter((w) => !r.used.includes(w)))
  r.used.push(r.word)
  const seats = indices(r.p)
  r.first = pick(seats)
  r.spies = []
  while (r.spies.length < r.rules.imposters)
    r.spies.push(seats.splice(rand(seats.length), 1)[0])
  r.cursor = 0
  r.hintEnabled = r.rules.hint
}
function start(r, g, settings = {}) {
  r.rules = rulesFor(r, settings)
  let ids = indices(r.p)
  r.session = crypto.randomUUID()
  delete r.wishes
  r.g = g
  r.round = 0
  r.score = ids.map(() => 0)
  r.msg = []

  if (g === 1) {
    r.drinks = {}
    r.over = false
  }
  // Two people cannot compete to match each other, so they play as a team.
  if (g === 4 && ids.length === 2) r.coop = { matches: 0, streak: 0, misses: 0 }
  if (g === 2) r.score.fill(500)
  next(r)
}
function next(r) {
  let ids = indices(r.p),
    n = ids.length
  const first =
    r.practice || r.round === 0 ? 0 : r.g === 2 ? r.turn : r.round % n
  Object.assign(r, {
    round: r.round + 1,
    turn: first,
    end: false,
    votes: {},
    log: [],
    result: null,
  })
  r.rules = rulesFor(r)
  r.contracts = r.g === 3 && r.rules.contracts
  if (r.g === 0) deal(r)
  if (r.g === 5) dealScale(r)
  if (r.g === 6) setupAgent(r)
  if (r.g === 7) setupLips(r)
  if (r.g == 1) {
    // Unseen offers survive a fast host. Cleared offers block a second
    // assignment until the next round, then leave the room state.
    for (const [seat, offer] of Object.entries(r.drinks))
      if (offer.cleared || r.practice) delete r.drinks[seat]
    r.voteRounds = r.rules.voteRounds
    r.voteSeconds = r.rules.voteSeconds
    r.voteDeadline = r.voteSeconds ? Date.now() + r.voteSeconds * 1000 : null
    r.q = drawCard(r, 'deck', qs)[0].split('|')
  }
  if (r.g === 4) {
    if (r.over) {
      r.score.fill(0)
      if (r.coop) r.coop = { matches: 0, streak: 0, misses: 0 }
    }
    r.over = false
    r.winner = null
    r.brainBest ??= 0
    r.base = { score: r.score.slice(), coop: r.coop, best: r.brainBest }
    r.goal = r.rules.goal
    r.voteSeconds = r.rules.writeSeconds
    r.voteDeadline = Date.now() + r.voteSeconds * 1000
    r.answers = {}
    const [cue, , guesses] = drawCard(r, 'cueDeck', cues)
    r.cue = cue
    if (r.practice) r.guesses = guesses
  }
  if (r.g == 2) {
    r.spin = null
    r.lastPass = null
    r.spinsLeft = 8
    // A rule change must not affect replacement prompts mid-spin.
    r.wheelSpice = r.rules.spice
    if (r.round === 1) setupWheel(r)
    else refreshWheel(r)
    r.passes = ids.map(() => r.rules.passes)
  }
  if (r.g == 3) {
    delete r.ownMove
    r.limit = r.rules.credits
    r.credit = ids.map(() => r.limit)
    r.b = ids.map(() => false)
    r.b[rand(n)] = true
    if (n > 2) r.b[pick(ids.filter((i) => !r.b[i]))] = true
    r.known = ids.map(() => ids.map(() => null))
    r.public = ids.map(() => null)
    r.curse = ids.map((i) => pick(ids.filter((j) => j !== i)))
  }
  r.before = r.score.slice()
}
function settleVote(r) {
  if (r.end) return
  if (r.practice) {
    const leaning = 0.35 + Math.random() * 0.3
    for (const j of indices(r.p).slice(1))
      r.votes[j] = +(Math.random() < leaning)
  }
  const votes = Object.values(r.votes)
  const n = votes.length
  const blue = votes.reduce((sum, v) => sum + v, 0)
  const red = n - blue
  const minority = Math.min(red, blue)
  const w = minority && red !== blue ? Number(blue < red) : -1
  r.result = { counts: [red, blue], w, missed: r.p.length - n }
  r.end = true
  payMinority(r)
}
function payMinority(r) {
  const { w } = r.result
  r.result.award = w < 0 ? 0 : 2
  r.result.loss = w < 0 ? 0 : 1
  for (const [j, v] of Object.entries(r.votes))
    r.score[j] += v === w ? r.result.award : -r.result.loss
}
function finishMajority(r) {
  // If the leader stops between questions, count only completed votes.
  r.completedRounds = r.end ? r.round : r.round - 1
  r.end = r.over = true
  r.voteDeadline = null
}
function sentDrinks(r, i) {
  const sent = []
  for (const [to, offer] of Object.entries(r.drinks))
    if (offer.round === r.round && offer.from === i)
      sent.push({ to: Number(to), cost: offer.cost })
  return sent
}
function giveDrink(r, i, x) {
  if (r.over) return 'The final tally is in.'
  if (!r.end) return 'Wait for the results.'
  const { to, cost } = x ?? {}
  const seats = Array.isArray(to) ? to : [to]
  if (
    !seats.length ||
    seats.length >= r.p.length ||
    new Set(seats).size !== seats.length ||
    seats.some((j) => !Number.isInteger(j) || !r.p[j] || j === i)
  )
    return 'Choose different friends.'
  if (![1, 5].includes(cost) || r.score[i] < cost * seats.length)
    return 'Check your points.'
  const sent = sentDrinks(r, i)
  if (sent[0]?.cost === 5 || (cost === 5 && (sent.length || seats.length > 1)))
    return 'Choose sips or one shot per round.'
  // Recheck the whole selection on each room revision before spending.
  if (seats.some((j) => r.drinks[j]))
    return 'Someone was already picked. No points spent.'
  r.score[i] -= cost * seats.length
  for (const j of seats) r.drinks[j] = { from: i, cost, round: r.round }
}
function move(r, i, a, x) {
  let ids = indices(r.p),
    n = ids.length,
    name = r.p[i].name
  if (r.end) return
  if (r.g === 0) return
  if (r.g === 5) {
    if (a === 'guess') guessScale(r, i, x)
    return
  }
  if (a === 'vote' && r.g === 1 && r.votes[i] == null && [0, 1].includes(x)) {
    r.votes[i] = x
    if (r.practice || Object.keys(r.votes).length === n) settleVote(r)
    return
  }
  if (r.g === 4) {
    if (a !== 'answer' || r.answers[i] != null || typeof x !== 'string') return
    const word = [...x.trim().replace(/\s+/g, ' ')].slice(0, 20).join('')
    if (!flat(word)) return
    r.answers[i] = word
    if (r.practice || Object.keys(r.answers).length === n) settleAnswers(r)
    return
  }
  if (i !== r.turn) return
  if (r.g == 2) {
    if (a == 'pass' && r.passes[i] > 0 && r.score[i] >= passCost) {
      r.passes[i]--
      r.score[i] -= passCost
      r.lastPass = { name, cost: passCost }
      r.log.unshift(name + ' passed · −$' + passCost)
    } else if (a == 'spin') {
      const k = rand(r.wheel.length),
        before = r.wheel.slice(),
        s = before[k],
        j = (i + 1) % n
      r.lastPass = null
      r.spin = {
        k,
        from: r.spin?.k ?? 0,
        before,
        s,
        name,
        id: crypto.randomUUID(),
        player: i,
        at: Date.now(),
        cashedIn: false,
      }
      r.spinsLeft--
      const kind = r.wheelKinds[k]
      const penalty = kind === 'forfeit' && penaltyFor(s)
      let result = penalty ? penalty.title + ' · Optional · ' + s : s
      if (kind) r.wheel[k] = drawPrompt(r, kind)
      else if (s === 'Swap scores with the next player')
        [r.score[i], r.score[j]] = [r.score[j], r.score[i]]
      else if (s === 'Extra pass') {
        if (r.spinsLeft >= n) r.passes[i]++
        else {
          r.spin.cashedIn = true
          r.score[i] += 100
          result = 'Extra pass cashed in · +$100'
        }
      } else
        r.score[i] += { '+$200': 200, '−$100': -100, 'Jackpot +$400': 400 }[s]
      r.log.unshift(name + ' · ' + result)
      r.end = r.spinsLeft === 0
    } else return
    r.turn = (i + 1) % n
    if (r.practice) {
      if (a === 'pass') move(r, r.turn, 'spin')
      r.turn = 0
    }
  }
  if (r.g == 3) {
    const cost = { peek: 2, show: 1, rotate: 2, double: 3, swap: 4 }[a]
    if (!Number.isInteger(cost) || cost > r.credit[i]) return
    const targets = x ?? []
    const required = a === 'swap' ? 2 : a === 'peek' || a === 'show' ? 1 : 0
    if (
      !Array.isArray(targets) ||
      targets.length !== required ||
      targets.some((j) => !ids.includes(j)) ||
      (required === 2 && targets[0] === targets[1])
    )
      return
    const [u, v] = targets
    let line = name + ' · '
    if (a == 'peek' || a == 'show') {
      if (a === 'peek') r.known[i][u] = r.b[u]
      else r.public[u] = r.b[u]
      line += a === 'peek' ? 'Private peek' : 'Revealed ' + r.p[u].name
    } else {
      for (let row of [r.b, r.public, ...r.known]) {
        if (a == 'swap') [row[u], row[v]] = [row[v], row[u]]
        else row.unshift(...row.splice(a == 'double' ? -2 : -1))
      }
      line +=
        a == 'swap'
          ? 'Swapped ' + r.p[u].name + ' & ' + r.p[v].name
          : 'Rotated +' + (a == 'double' ? 2 : 1)
    }
    if (r.practice && i === 0) {
      r.ownMove = { line }
      if (a === 'peek' || a === 'show') r.ownMove.value = r.b[u]
    } else delete r.ownMove
    r.log.unshift(line)
    r.credit[i] -= cost
    if (r.credit.filter((c) => !c).length >= (n === 2 ? 1 : 3)) {
      r.end = true
      r.result = {
        hits: ids.filter((j) => r.b[j]),
        contracts: r.contracts ? r.curse : null,
      }
      ids.forEach(
        (j) =>
          (r.score[j] += +!r.b[j] + (r.contracts && r.b[r.curse[j]] ? 1 : 0)),
      )
    } else
      do {
        r.turn = (r.turn + 1) % n
      } while (!r.credit[r.turn])
  }
}
// Resolve just the highlighted seat. Never run a whole lap in one request.
function playGuest(r) {
  const seats = indices(r.p)
  const i = r.turn,
    cash = r.credit[i],
    n = seats.length
  const known = r.public.map((v, j) => v ?? r.known[i][j])
  const hidden = seats.filter((j) => known[j] == null)
  const safe = seats.filter((j) => known[j] === false && i !== j)
  const target = r.contracts ? r.curse[i] : null
  const left = known[(i + n - 1) % n]
  if (cash === 1) {
    move(r, i, 'show', [pick(hidden.length ? hidden : seats)])
  } else if (known[i] == null) {
    move(r, i, 'peek', [i])
  } else if (known[i]) {
    if (cash >= 4 && (safe.length || hidden.length)) {
      const pool = safe.length ? safe : hidden
      move(r, i, 'swap', [i, pool.includes(target) ? target : pick(pool)])
    } else if (cash >= 3 && left && known[(i + n - 2) % n] !== true) {
      move(r, i, 'double')
    } else move(r, i, 'rotate')
  } else if (hidden.length) {
    move(r, i, 'show', [hidden.includes(target) ? target : pick(hidden)])
  } else if (cash >= 4 && target != null && !known[target]) {
    move(r, i, 'swap', [target, known.indexOf(true)])
  } else if (left === false) move(r, i, 'rotate')
  else move(r, i, 'show', [known.indexOf(true)])
}
// Ranks before and after this round. Majority Loses keeps balances private and
// holds back the order until the votes are in.
function standings(r) {
  // Majority Loses keeps every tally private, even the order.
  // Pairs play Wavelength as a team, so they have nothing to rank.
  if (r.g < 2 || r.coop || r.sharedWheel) return null
  if (r.g === 5 && r.p.length === 2) return null
  const before = r.before ?? r.score
  const rank = (list, j) => 1 + list.filter((v) => v > list[j]).length
  return r.p.map((_, j) => ({
    rank: rank(r.score, j),
    was: rank(before, j),
    score: r.score[j],
  }))
}
function message(r, to, i, body) {
  r.msg.push({ to, i, body, at: Date.now(), id: crypto.randomUUID() })
  r.msg = r.msg.slice(-150)
}
function view(r, i) {
  let {
    p,
    msg,
    word,
    spy,
    spies,
    cat,
    rules,
    clues,
    curse,
    b,
    known,
    votes,
    deck,
    challengeDeck,
    penaltyDeck,
    wheelSpice,
    cueDeck,
    scaleDeck,
    scaleTarget,
    answers,
    drinks,
    guesses,
    base,
    before,
    used,
    pending,
    solo,
    ...s
  } = r
  s.names = p.map((t) => t.name)
  s.me = r.sharedWheel && i === 0 ? r.turn : i
  s.leader = 0
  s.standings = standings(r)
  if (r.g === -1) s.wishes = p.map((_, j) => r.wishes?.[j] ?? null)
  if (i === 0) s.rules = rulesFor(r)
  if (r.g === 0 || r.g === -1) s.humans = connected(r).length
  if (r.g === 0) s.count = (spies || [spy]).length
  if (i >= 0) {
    s.messages = msg.filter((m) => m.to.includes(i))
    s.voted = votes?.[i] ?? null
    if (r.g === 0 && !r.end) {
      const seat = r.passPlay ? (i === 0 ? r.cursor : -1) : i
      if (seat >= 0 && seat < p.length) {
        const bluff = (spies || [spy]).includes(seat)
        s.secret = bluff ? 'Imposter' : word
        if (bluff && r.hintEnabled !== false) s.hint = cat
      }
    }
    if (r.g === 3) {
      s.private = known[i]
      if (r.contracts) s.target = curse[i]
    }
  }
  if (r.g === 6) agentView(r, i, s)
  if (r.g === 7) lipsView(r, i, s)
  if ([1, 2, 4, 6, 7].includes(r.g)) s.serverTime = Date.now()
  if (r.g === 2) {
    s.passCost = passCost
    s.penalty = penaltyFor(r.wheel[r.wheelKinds.indexOf('forfeit')])
    // The wheel has already drawn a replacement when viewers get the spin.
    // Keep the card that actually landed attached to that spin.
    if (r.spin) s.spin = { ...r.spin, penalty: penaltyFor(r.spin.s) }
  }
  if (r.g === 1) {
    s.score = r.score.map((v, j) => (j === i ? v : null))
    if (i >= 0) {
      const offer = drinks[i]
      if (offer && !offer.cleared) s.incomingDrink = offer
      if (r.over) {
        // Double the size of a deficit once, then use the same conversion.
        const points = r.score[i] < 0 ? -2 * r.score[i] : r.score[i]
        s.tally = {
          shots: Math.floor(points / 10),
          sips: Math.floor((points % 10) / 2),
        }
      } else if (r.end) {
        s.sentDrinks = sentDrinks(r, i)
        s.sentDrink = s.sentDrinks[0] ?? null // Older clients show one receipt.
        if (s.sentDrink?.cost !== 5 && r.score[i] > 0)
          s.drinkTargets = indices(p).filter((j) => j !== i && !drinks[j])
      }
    }
  }
  s.total = Object.keys(votes || {}).length
  if (r.g === 5) {
    if (r.end || i === r.turn) s.target = scaleTarget
    if (i >= 0) s.guess = guesses[i]
    s.total = guesses.filter((guess) => guess != null).length
  }
  if (r.g === 4) {
    // Show who has finished, never what they wrote, until the reveal.
    s.locked = Object.keys(answers).map(Number)
    s.total = s.locked.length
    if (i >= 0) s.answered = answers[i] ?? null
  }
  return s
}
// Game errors stay 200 because phones read the message from the body. Only
// requests the app never sends get an error status.
const fail = (m, status = 200) => Response.json({ error: m }, { status })
const maxBody = 16384
const actions = new Set([
  'pair',
  'create',
  'duo',
  'practice',
  'tv',
  'join',
  'poll',
  'chat',
  'start',
  'rules',
  'passCard',
  'reveal',
  'next',
  'finishMajority',
  'replayMajority',
  'lobby',
  'vote',
  'giveDrink',
  'clearDrink',
  'answer',
  'agent',
  'live',
  'lips',
  'wish',
  'react',
  'guess',
  'merge',
  'unmerge',
  'peek',
  'show',
  'rotate',
  'double',
  'swap',
  'guestMove',
  'spin',
  'pass',
])
async function saveRoom(db, r, rev) {
  const res = await db
    .prepare(
      'UPDATE rooms SET rev=rev+1,data=?,touched=? WHERE code=? AND rev=?',
    )
    .bind(JSON.stringify(r), Date.now(), r.code, rev)
    .run()
  return !!res.meta.changes
}
export default {
  async fetch(req, env) {
    if (req.method === 'GET' && new URL(req.url).pathname === '/lexicon.txt')
      return new Response(lexicon, {
        headers: {
          'content-type': 'text/plain;charset=utf-8',
          'cache-control': 'public,max-age=86400',
        },
      })
    if (req.method === 'GET')
      return new Response(page, {
        headers: {
          'content-type': 'text/html;charset=utf-8',
          'cache-control': 'no-store',
        },
      })
    if (
      req.method != 'POST' ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return fail('Invalid request', 400)
    if (Number(req.headers.get('content-length')) > maxBody)
      return fail('Request too large', 413)
    const text = await req.text()
    if (text.length > maxBody) return fail('Request too large', 413)
    let input
    try {
      input = JSON.parse(text)
    } catch {
      return fail('Invalid request', 400)
    }
    if (!input || typeof input !== 'object' || Array.isArray(input))
      return fail('Invalid request', 400)
    let { a, x, code, key, name, session, round } = input,
      db = env.DB
    if (typeof key != 'string' || key.length < 24)
      return fail('Reload to reconnect')
    name =
      String(name || 'Guest')
        .trim()
        .slice(0, 15) || 'Guest'
    if (['solo', 'bot', 'add', 'remove'].includes(a))
      return fail('Practice rooms are no longer available.')
    if (!actions.has(a)) return fail('Unknown action', 400)
    // Live movement is stored beside a room, never opened as one.
    if (String(code).includes('~'))
      return fail('Room expired or code not found')
    if (a === 'live') return Response.json(await agentLive(db, code, key, x))
    // Opening a shared link does not claim a seat. Joining with a name does.
    if (a === 'pair') {
      if (typeof code !== 'string' || !/^p[a-f0-9]{32}$/.test(code))
        return fail('Invalid invitation')
      const room = {
        code,
        quickPair: true,
        pairGame: x?.g === 2 ? 2 : 3,
        p: [{ name, key }],
        g: -1,
        used: [],
        msg: [],
      }
      await db.batch([
        db
          .prepare('DELETE FROM rooms WHERE touched < ?')
          .bind(Date.now() - 86400000),
        db
          .prepare('INSERT OR IGNORE INTO rooms VALUES(?,?,?,?)')
          .bind(code, 0, JSON.stringify(room), Date.now()),
      ])
    }
    if (a === 'create' || a === 'duo' || a === 'practice') {
      let r = {
        code: '',
        p: [{ name, key }],
        imposterLobby: a === 'create' && x?.imposter === true,
        g: -1,
        used: [],
        msg: [],
      }
      if (a === 'practice') {
        if (![0, 1, 2, 3, 4, 5, 6, 7].includes(x?.g))
          return fail('Pick a game first.')
        r.practice = true
        r.p = practiceSeats(r.p[0], x.g === 2 ? 2 : 7)
        start(r, x.g, x.g === 0 ? imposterSettings(x) : x.settings)
      }
      if (a === 'duo') {
        r.sharedWheel = true
        r.p = [
          { name: 'Player 1', key },
          { name: 'Player 2', offline: true },
        ]
        start(r, 2, x?.settings)
      }
      await db
        .prepare('DELETE FROM rooms WHERE touched < ?')
        .bind(Date.now() - 86400000)
        .run()
      // Another room may already have this code. Draw again, never overwrite.
      for (let tries = 0; tries < 5; tries++) {
        r.code = Array.from({ length: 5 }, () =>
          pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ23456789']),
        ).join('')
        const res = await db
          .prepare('INSERT OR IGNORE INTO rooms VALUES(?,?,?,?)')
          .bind(r.code, 0, JSON.stringify(r), Date.now())
          .run()
        if (res.meta.changes) return Response.json(view(r, 0))
      }
      return fail('Could not open a room. Try again.')
    }
    for (let tries = 0; tries < 12; tries++) {
      let row = await db
        .prepare('SELECT * FROM rooms WHERE code=?')
        .bind(String(code))
        .first()
      if (!row || row.touched < Date.now() - 86400000)
        return fail('Room expired or code not found')
      let r = JSON.parse(row.data),
        i = r.p.findIndex((t) => t.key === key)
      if (
        r.practice &&
        (i !== 0 || ['tv', 'join', 'chat', 'lobby', 'start'].includes(a))
      )
        return fail('This test is private.')
      if (
        r.sharedWheel &&
        (i !== 0 || !['poll', 'spin', 'pass', 'next', 'rules'].includes(a))
      )
        return fail('This game is played on one phone.')
      if (r.solo && r.g !== 0)
        return fail(
          'Practice room expired. Choose a game to play with friends.',
        )
      if (r.p.some((t) => t.bot)) {
        r = lobbyState({ ...r, p: connected(r) }, false)
        i = r.p.findIndex((t) => t.key === key)
      }
      // A pre-points room can still be in progress. Keep the question
      // and votes, without treating old dollar balances as drink points.
      if (r.g === 1 && !r.drinks) {
        delete r.stake
        r.drinks = {}
        r.score.fill(0)
        if (r.end) payMinority(r)
      }
      if (r.g === 1) r.voteRounds ??= rulesFor(r).voteRounds
      if (r.g === 2 && !r.wheelKinds) setupWheel(r, true)
      if (r.g === 2 && !quietWheel(r) && !r.penaltyDeck) {
        // Older rooms keep the same positions, balances and turns.
        const slot = r.wheelKinds.indexOf('forfeit')
        if (slot >= 0) r.wheel[slot] = drawPrompt(r, 'forfeit', true)
      }
      if (r.quickPair && (a === 'tv' || (i < 0 && a !== 'pair')))
        return fail('Use the two-player link to join.')
      if (r.quickPair && a === 'pair') {
        if (i >= 0) return Response.json(view(r, i))
        if (r.p.length >= 2 || r.g !== -1)
          return fail('Both seats are taken. Ask for a new link.')
        if (r.p[0].name.toLowerCase() === name.toLowerCase())
          return fail('Choose a different nickname.')
        r.p.push({ key, name })
        start(r, r.pairGame === 2 ? 2 : 3)
        if (await saveRoom(db, r, row.rev)) return Response.json(view(r, 1))
        continue
      }
      // The first request after the deadline settles the vote exactly once.
      if (
        [1, 4, 6, 7].includes(r.g) &&
        !r.end &&
        r.voteDeadline &&
        Date.now() >= r.voteDeadline &&
        (i >= 0 || a === 'tv')
      ) {
        if (r.g === 6) agentAdvance(r)
        else if (r.g === 7) lipsAdvance(r)
        else if (r.g === 4) settleAnswers(r)
        else settleVote(r)
        if (!(await saveRoom(db, r, row.rev))) continue
        if (['poll', 'tv', 'vote', 'answer', 'agent'].includes(a))
          return Response.json(view(r, a === 'tv' ? -1 : i))
        row.rev++
      }
      // Convert legacy one-phone Imposter rooms to live Pass & Play rooms.
      if (r.g === 0) {
        if (!r.spies) {
          r.spies = [r.spy]
          r.cursor = 0
          r.hintEnabled = true
          r.msg = []
          if (r.end)
            r.result = { spies: r.spies, word: r.word, category: r.cat }
        }
        r.passPlay ??= r.solo === true
        if (r.solo) {
          r.rules = rulesFor(r, { passPlay: true, players: r.p.length })
          r.solo = false
        }
      }
      if (a === 'tv') return Response.json(view(r, -1))
      if (a == 'join' && i < 0) {
        if (r.g != -1 || r.p.length >= 7)
          return fail(
            'Ask the host to open a multiplayer lobby with a free seat',
          )
        if (r.p.some((t) => t.name.toLowerCase() == name.toLowerCase()))
          return fail('Pick a different nickname')
        i = r.p.push({ name, key }) - 1
      }
      if (i < 0) return fail('Join this room first')
      if (a === 'poll') return Response.json(view(r, i))
      if (session && session !== r.session && a !== 'poll')
        return fail('Game changed. Reopen the room.')
      if (round && r.round !== round && !['poll', 'chat', 'react'].includes(a))
        return Response.json(view(r, i))
      if (a === 'guestMove') {
        // Retrying the same turn, even from another tab, must not play
        // the next seat. A poll is always read-only.
        if (
          !r.practice ||
          r.g !== 3 ||
          i !== 0 ||
          r.end ||
          r.turn === 0 ||
          session !== r.session ||
          round !== r.round ||
          input.moveIndex !== r.log.length
        )
          return Response.json(view(r, i))
        playGuest(r)
        if (await saveRoom(db, r, row.rev)) return Response.json(view(r, i))
        continue
      }
      if (a === 'giveDrink' || a === 'clearDrink') {
        if (r.g !== 1 || session !== r.session || round !== r.round)
          return fail('This round has ended.')
        if (a === 'giveDrink') {
          const error = giveDrink(r, i, x)
          if (error) return fail(error)
        } else if (r.drinks[i]?.round === x && Number.isInteger(x)) {
          // Acknowledgement leaves the seat reserved until the next round.
          if (x === r.round) r.drinks[i].cleared = true
          else delete r.drinks[i]
        }
      }
      if (
        [
          'start',
          'rules',
          'passCard',
          'reveal',
          'next',
          'finishMajority',
          'replayMajority',
          'lobby',
          'merge',
          'unmerge',
        ].includes(a) &&
        i !== 0
      )
        return fail('Only the party leader can do that.')
      if (i == 0) {
        if (a === 'finishMajority' || a === 'replayMajority') {
          if (r.g !== 1 || session !== r.session || round !== r.round)
            return fail('This game has changed.')
          if (a === 'finishMajority' && !r.over && (r.end || r.round > 1))
            finishMajority(r)
          if (a === 'replayMajority' && r.over) {
            delete r.completedRounds
            start(r, 1)
          }
        }
        if (a === 'rules') r.rules = rulesFor(r, x)
        if (
          a === 'reveal' &&
          r.g === 5 &&
          !r.end &&
          (i === r.turn || r.guesses[i] != null)
        )
          settleScale(r)
        if (a === 'merge') mergeAnswers(r, x)
        if (a === 'unmerge' && r.g === 4 && r.end) {
          groupAnswers(r)
          payAnswers(r)
        }
        if (
          a === 'passCard' &&
          r.passPlay &&
          r.g === 0 &&
          !r.end &&
          x === r.cursor &&
          x < r.p.length
        )
          r.cursor++
        if (
          a === 'reveal' &&
          r.g === 0 &&
          !r.end &&
          (r.practice || !r.passPlay || r.cursor === r.p.length)
        ) {
          r.end = true
          r.result = { spies: r.spies, word: r.word, category: r.cat }
        }
        if (a === 'lobby') {
          if (x?.imposter && x.settings) r.rules = rulesFor(r, x.settings)
          r = lobbyState(r, x?.imposter === true)
        }
        if (
          a === 'start' &&
          r.g === -1 &&
          [0, 1, 2, 3, 4, 5, 6, 7].includes(x?.g)
        ) {
          const settings =
            x.g === 0
              ? imposterSettings(x)
              : (x.settings ?? {
                  credits: x.long ? 14 : 6,
                  contracts: x.contracts,
                })
          if (x.g === 0) {
            if (!rulesFor(r, settings).passPlay && connected(r).length < 3)
              return fail(
                'Invite at least three people or enable pass and play.',
              )
            start(r, 0, settings)
          } else {
            if (x.g === 6 && r.p.length < 4)
              return fail('At least four players are needed.')
            if (r.p.length < (x.g === 1 ? 3 : 2))
              return fail(
                x.g === 1
                  ? 'At least three players are needed.'
                  : 'Invite a friend to start.',
              )
            start(r, x.g, settings)
          }
        }
        if (a === 'next' && r.end && !(r.g === 1 && r.over)) {
          if (r.g === 1 && r.round >= r.voteRounds) {
            finishMajority(r)
          } else if (r.g === 0) {
            r.rules = rulesFor(r, imposterSettings(x))
            if (!r.practice && !r.rules.passPlay && connected(r).length < 3)
              r = lobbyState(r, true)
            else next(r)
          } else {
            if (x?.settings) r.rules = rulesFor(r, x.settings)
            next(r)
          }
        }
      }
      if (
        a === 'wish' &&
        r.g === -1 &&
        !r.imposterLobby &&
        [-1, 0, 1, 2, 3, 4, 5, 6, 7].includes(x)
      )
        r.wishes = { ...r.wishes, [i]: r.wishes?.[i] === x ? null : x }
      if (a === 'agent') agentMove(r, i, x)
      if (a === 'lips') {
        const wrong = lipsMove(r, i, x)
        if (wrong) return fail(wrong)
      }
      if (a === 'react') {
        const mine = r.reacts?.filter((m) => m.i === i).at(-1)
        // Drop extra taps before they cost a write.
        if (
          r.g < 0 ||
          ![0, 1, 2, 3, 4].includes(x) ||
          (mine && Date.now() - mine.at < 400)
        )
          return Response.json(view(r, i))
        r.reacts = [
          ...(r.reacts ?? []),
          { id: crypto.randomUUID(), i, e: x, at: Date.now() },
        ].slice(-10)
      }
      if (
        a == 'chat' &&
        typeof x?.body == 'string' &&
        x.body.trim() &&
        Array.isArray(x.to)
      ) {
        let to = indices(r.p).filter((j) => i === j || x.to.includes(j))
        if (to.length < 2 || r.g < 1)
          return fail('Open a game and pick a conversation first.')
        if (r.g === 4 && !r.end) return fail('Chat opens after the reveal.')
        if ([6, 7].includes(r.g) && !r.end)
          return fail('Say it out loud. Chat opens after the reveal.')
        if (x.session && r.session !== x.session)
          return fail('That game has ended.')
        let body = x.body.trim().slice(0, 220)
        message(r, to, i, body)
      }
      if (
        [
          'vote',
          'answer',
          'guess',
          'peek',
          'show',
          'rotate',
          'double',
          'swap',
          'spin',
          'pass',
        ].includes(a) &&
        r.g >= 0
      ) {
        // A delayed tap must not spend again if a full circuit has passed
        // and this player is already up again (especially in solo games).
        if (
          r.g === 3 &&
          input.moveIndex != null &&
          input.moveIndex !== r.log.length
        )
          return Response.json(view(r, i))
        move(r, r.sharedWheel ? r.turn : i, a, x)
      }
      if (await saveRoom(db, r, row.rev)) return Response.json(view(r, i))
    }
    return fail('Busy room. Try again.')
  },
}
