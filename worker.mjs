const rand = (n) => Math.floor(Math.random() * n),
  pick = (a) => a[rand(a.length)],
  indices = (a) => a.map((_, i) => i)
const passCost = 1
const wheelStart = 1
const wheelEffects = [
  '+2 pts',
  '−1 pt',
  'Swap scores with the next player',
  'Extra pass',
  'Jackpot +4 pts',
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
  for (const g of groups) g.pay = g.seats.length === 2 ? 1 : 0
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
  for (const j of indices(r.p).reverse())
    recordTurn(
      r,
      j,
      r.answers[j] ? 'Wrote “' + r.answers[j] + '”' : 'Missed the timer',
    )
  recordTurn(r, null, r.cue)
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
  // Only the speaker can start the clock. Practice shows the clue immediately.
  r.voteSeconds = 30
  r.voteDeadline = r.practice ? Date.now() + r.voteSeconds * 1000 : null
  if (r.practice) {
    // The real player always guesses. A different guest reads the example each round.
    r.turn = 1 + ((r.round - 1) % (r.p.length - 1))
    r.clue = clue
    r.scaleTarget = example
  } else r.scaleTarget = rand(101)
}
function settleScale(r, timedOut = false) {
  const target = r.scaleTarget
  const guesses = r.guesses
  let count = 0
  const awards = guesses.map((guess) => {
    if (guess == null) return 0
    count++
    const distance = Math.abs(guess - target)
    return distance <= 3 ? 3 : 0
  })
  if (!count && !timedOut) return
  r.voteDeadline = null
  // The speaker earns the average of the submitted guesses. In a pair,
  // both players therefore earn the same points for the shared score.
  if (count) awards[r.turn] = awards.reduce((a, b) => a + b, 0) / count
  // Sixtieths represent every possible average of 1–6 guesses. Sum in
  // those units so fractions accumulate without losing a point.
  r.score = r.score.map((score, j) => Math.round((score + awards[j]) * 60) / 60)
  r.result = { target, guesses, awards }
  for (const j of indices(r.p)) {
    if (j !== r.turn)
      recordTurn(
        r,
        j,
        guesses[j] == null
          ? 'No guess'
          : 'Guessed ' + guesses[j] + ' · +' + awards[j],
      )
  }
  recordTurn(
    r,
    r.turn,
    r.scale.join(' ↔ ') +
      ' · Target ' +
      target +
      ' · Average +' +
      Number(awards[r.turn].toFixed(2)),
  )
  r.end = true
}
function guessScale(r, i, guess) {
  if (
    !r.voteDeadline ||
    Date.now() >= r.voteDeadline ||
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
          Math.min(100, r.scaleTarget + rand(10) - rand(10)),
        )
  }
  if (r.guesses.every((n, j) => j === r.turn || n != null)) settleScale(r)
}
const categoryNames = Object.keys(words)
const connected = (r) => r.p.filter((t) => !!t.key && !t.bot)
const roster = (r) => connected(r).concat(r.waitlist ?? [])
// Identify a particular admission, never a seat number or a phone's secret key.
// Existing rooms predate seat IDs. Their unique names last until the next join.
const memberId = (player) => player.id ?? 'original:' + player.name
const newMember = (name, key) => ({
  name,
  key,
  id: crypto.randomUUID(),
  seen: Date.now(),
})
function practiceSeats(owner, count = 7) {
  const guests = ['Alex', 'Jake', 'Maya', 'David', 'Zoe', 'Sam', 'Max']
    .filter((name) => name.toLowerCase() !== owner.name.toLowerCase())
    .slice(0, count - 1)
  return [owner, ...guests.map((name) => ({ name }))]
}
function lobbyState(r, imposterLobby) {
  return {
    quickPair: r.quickPair,
    pairGame: r.pairGame,
    removed: r.removed,
    p: roster(r),
    code: r.code,
    used: r.used,
    deck: r.deck,
    followDeck: r.followDeck,
    challengeDeck: r.challengeDeck,
    cueDeck: r.cueDeck,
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
    timerVersion: 1,
    voteSeconds: [0, 15, 30, 60].includes(v.voteSeconds) ? v.voteSeconds : 30,
    voteRounds: [5, 10, 15, 20].includes(v.voteRounds) ? v.voteRounds : 10,
    driller: [2, 3, 4].includes(v.driller) ? v.driller : 3,
    talkSeconds: [10, 20, 40].includes(v.talkSeconds) ? v.talkSeconds : 20,
    followRounds: [5, 10, 15].includes(v.followRounds) ? v.followRounds : 5,
    followSeconds: [10, 15, 30, 60].includes(v.followSeconds)
      ? v.followSeconds
      : 30,
    passes: [0, 1, 2].includes(v.passes) ? v.passes : 1,
    credits: [6, 10, 14].includes(v.credits) ? v.credits : 6,
    contracts: v.contracts === true,
    writeSeconds: [10, 20, 30, 45, 60].includes(v.writeSeconds)
      ? v.writeSeconds
      : 30,
    spice: [0, 1, 2].includes(v.spice)
      ? v.spice
      : r.sharedWheel || r.quickPair
        ? 0
        : 1,
    brainShot: v.brainShot === true,
    goal: [3, 5, 8].includes(v.goal) ? v.goal : 5,
  }
}
function deal(r) {
  // Only a fresh deal can change who receives cards or how they are viewed.
  // The host can safely prepare different rules while this hand is in play.
  r.passPlay = r.rules.passPlay
  const previous = new Map(
    r.p.map((player, j) => [player.key || 'local:' + player.name, r.score[j]]),
  )
  r.p = connected(r)
  if (r.practice) r.p = practiceSeats(r.p[0], r.passPlay ? r.rules.players : 7)
  else if (r.passPlay) {
    while (r.p.length < r.rules.players) {
      let id = r.p.length + 1
      while (r.p.some((t) => t.name.toLowerCase() === 'player ' + id)) id++
      r.p.push({ name: 'Player ' + id, offline: true })
    }
  }
  r.score = r.p.map(
    (player) => previous.get(player.key || 'local:' + player.name) ?? 0,
  )
  for (const j of Object.keys(r.priorPrompts))
    if (!r.p[j]) delete r.priorPrompts[j]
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
// Admit the whole queue in the same revision as the next deal. No index
// belonging to a live card, guess, message or payout moves in the process.
function admitWaiting(r) {
  if (!r.waitlist?.length) return
  const oldCount = connected(r).length
  if (r.g === 0)
    for (const j of indices(r.p).slice(oldCount)) delete r.priorPrompts[j]
  const wasPair = r.p.length === 2
  r.p = roster(r)
  delete r.waitlist
  r.score = r.p.map((_, j) =>
    r.g === 0 && j >= oldCount
      ? 0
      : (r.score[j] ?? (r.g === 2 ? wheelStart : 0)),
  )
  if (r.g === 4 && r.coop) {
    // A pair counts matches together. Larger groups start with individual balances.
    delete r.coop
    r.score.fill(0)
  }
  if (r.g === 2 && wasPair) {
    // Replace the two-phone quiet deck with the party challenges.
    r.wheelSpice = rulesFor(r).spice
    setupWheel(r)
  }
}
function start(r, g, settings = {}) {
  admitWaiting(r)
  r.activity = []
  r.rules = rulesFor(r, settings)
  let ids = indices(r.p)
  r.session = crypto.randomUUID()
  r.g = g
  r.round = 0
  r.score = ids.map(() => 0)
  r.msg = []

  r.priorPrompts = {}
  r.firstRound = 1
  r.finished = false
  if (g === 1) {
    r.drinks = {}
    r.over = false
  }
  if (g === 6) {
    // The guide is a game role. Seat zero keeps the room controls.
    r.guide = ids.includes(settings?.guideSeat)
      ? settings.guideSeat
      : pick(r.practice ? ids.slice(1) : ids)
    r.over = false
  }
  // Two people cannot compete to match each other, so they play as a team.
  if (g === 4 && ids.length === 2) r.coop = { matches: 0, streak: 0, misses: 0 }
  if (g === 2) r.score.fill(wheelStart)
  next(r)
}
function next(r) {
  let ids = indices(r.p),
    n = ids.length
  const first =
    r.practice || r.round === 0
      ? 0
      : r.g === 2
        ? r.turn
        : r.g === 5
          ? (r.turn + 1) % n
          : r.round % n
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
  if (r.g === 7) setupAgent(r)
  if (r.g === 6) {
    r.turn = r.guide
    r.voteRounds = r.rules.followRounds
    r.voteSeconds = r.rules.followSeconds
    r.q = drawCard(r, 'followDeck', qs)[0].split('|')
    if (r.practice) for (const j of ids.slice(1)) r.votes[j] = rand(2)
    // The leader can think for as long as they like. In solo the guest already picked.
    r.voteDeadline =
      r.votes[r.guide] == null ? null : Date.now() + r.voteSeconds * 1000
  }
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
      r.priorPrompts = {}
      r.firstRound = r.round
      if (r.coop) r.coop = { matches: 0, streak: 0, misses: 0 }
    }
    r.over = false
    r.winner = null
    r.brainBest ??= 0
    r.base = { score: r.score.slice(), coop: r.coop, best: r.brainBest }
    r.brainShot = r.rules.brainShot
    r.goal = r.rules.goal
    r.voteSeconds = r.rules.writeSeconds
    r.voteDeadline = Date.now() + r.voteSeconds * 1000
    r.answers = {}
    const [cue, , guesses] = drawCard(r, 'cueDeck', cues)
    r.cue = cue
    if (r.practice) r.guesses = guesses
  }
  if (r.g == 2) {
    r.wheelSips = ids.map(() => 0)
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
}
function settleFollow(r) {
  const pick = r.votes[r.guide] ?? null
  const matches = indices(r.p).filter(
    (j) => j !== r.guide && pick != null && r.votes[j] === pick,
  )
  for (const j of matches) r.score[j]++
  if (matches.length) r.score[r.guide]++
  r.result = { pick, matches }
  r.end = true
  r.over = r.round >= r.voteRounds
  r.voteDeadline = null
  recordTurn(
    r,
    r.guide,
    pick == null
      ? 'Missed the timer'
      : 'Picked ' +
          'AB'[pick] +
          ' · ' +
          r.q[pick] +
          ' · ' +
          (matches.length
            ? 'Matched by ' + matches.map((j) => r.p[j].name).join(', ')
            : 'No matches'),
  )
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
  const outcome = w < 0 ? 'No minority' : w ? 'B wins' : 'A wins'
  recordTurn(
    r,
    null,
    `A · ${red} — ${r.q[0]}\nB · ${blue} — ${r.q[1]}\n${outcome}`,
  )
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
// Rooms open during the points rollout keep the board, turn and score order.
function upgradePoints(r) {
  r.priorPrompts = {}
  if (r.g === 2) {
    const names = {
      '+$200': '+2 pts',
      '−$100': '−1 pt',
      'Jackpot +$400': 'Jackpot +4 pts',
    }
    const label = (item) => names[item] ?? item
    if (r.wheel) r.wheel = r.wheel.map(label)
    if (r.spin) {
      r.spin.s = label(r.spin.s)
      r.spin.before = r.spin.before?.map(label)
    }
    if (r.lastPass) r.lastPass.cost = passCost
    r.score = r.score.map((n) => Math.round(n / 100))
  }
  if (r.g === 4 && !r.coop) {
    const pairs = (score) => score.map((n) => Math.floor(n / 300))
    r.score = pairs(r.score)
    if (r.base) r.base.score = pairs(r.base.score)
    for (const group of r.result?.groups ?? [])
      group.pay = Number(group.seats.length === 2)
    r.goal = rulesFor(r).goal
  }
}
// Recompute the current round from its public outcome. Polling and correcting
// word groups cannot count an instruction twice. Never infer consumption.
function roundPrompts(r, j) {
  let sips = 0,
    shots = 0
  const result = r.result
  if (r.g === 2) sips = r.wheelSips?.[j] ?? 0
  else if (r.end && result) {
    if (r.g === 0 && result.side)
      sips = +(result.spies.includes(j) !== (result.side === 'spies'))
    if (r.g === 1) {
      sips = +(result.w >= 0 && r.votes[j] != null && r.votes[j] !== result.w)
      const offer = r.drinks[j]
      if (offer?.round === r.round) {
        if (offer.cost === 5) shots++
        else sips++
      }
    }
    if (r.g === 3) sips = +result.hits.includes(j)
    if (r.g === 4) {
      const group = result.groups.find((g) => g.seats.includes(j))
      if (group && group.seats.length !== 2) {
        if (r.brainShot) shots = 1
        else sips = 1
      }
    }
    if (r.g === 5)
      sips = +(
        (r.turn === j
          ? result.guesses.some((n) => n != null)
          : result.guesses[j] != null) && result.awards[j] === 0
      )
    if (r.g === 7) sips = +(result.pay[j] <= 0)
    if (r.g === 6 && result.pick != null && r.votes[j] != null)
      sips = +(r.guide === j
        ? !result.matches.length
        : !result.matches.includes(j))
  }
  return { sips, shots }
}
function promptTotal(r, j) {
  const now = roundPrompts(r, j)
  const before = r.priorPrompts?.[j]
  const jobs =
    r.g === 7
      ? r.history.reduce((total, job) => total + jobSips(r, job, j), 0)
      : 0
  return {
    sips: (before?.sips ?? 0) + now.sips + jobs,
    shots: (before?.shots ?? 0) + now.shots,
  }
}
function tallyPoints(score) {
  const points = score < 0 ? -2 * score : score
  return { shots: Math.floor(points / 10), sips: Math.floor((points % 10) / 2) }
}
function scoreImposter(r, side) {
  if (!r.end || r.g !== 0 || r.result.side || !['crew', 'spies'].includes(side))
    return
  r.result.side = side
  for (const j of indices(r.p)) {
    if (r.spies.includes(j) === (side === 'spies')) r.score[j]++
  }
  recordTurn(
    r,
    null,
    (side === 'spies' ? 'Imposters' : 'Crew') + ' won · +1 pt each',
  )
}
function sentDrinks(r, i) {
  const sent = []
  for (const [to, offer] of Object.entries(r.drinks))
    if (offer.round === r.round && offer.from === i)
      sent.push({ to: Number(to), cost: offer.cost })
  return sent
}
// Publish current points and round assignments only. Voters, the sender,
// acknowledgements and final drink conversions stay out of the standings.
function majorityRanks(r) {
  let rank = 0
  return r.score
    .map((points, seat) => ({ seat, points }))
    .sort((a, b) => b.points - a.points)
    .map(({ seat, points }, j, rows) => {
      if (!j || points !== rows[j - 1].points) rank = j + 1
      const offer = r.drinks[seat]
      const drink = offer?.round === r.round ? offer.cost : undefined
      return { seat, rank, points, drink }
    })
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
  const who = seats.map((j) => r.p[j].name).join(', ')
  const label =
    cost === 5 ? 'Shot' : seats.length === 1 ? 'Sip' : 'One sip each'
  recordTurn(r, null, label + ' for ' + who + ' · Optional', {
    id: crypto.randomUUID(),
    at: Date.now(),
    to: seats,
    cost,
  })
}
// Public history travels with the game, separate from the current round's
// action counter. Record only resolved public facts, never raw commands.
function recordTurn(r, seat, text, drink) {
  r.activity ??= []
  r.activity.unshift({
    round: r.round,
    name: seat == null ? null : r.p[seat].name,
    text,
    drink,
  })
  if (r.activity.length > 100) r.activity.length = 100
}
function move(r, i, a, x) {
  let ids = indices(r.p),
    n = ids.length,
    name = r.p[i].name
  if (r.end) return
  if (r.g === 0) return
  if (r.g === 5) {
    if (a === 'lockClue' && i === r.turn && r.voteDeadline == null)
      r.voteDeadline = Date.now() + r.voteSeconds * 1000
    if (a === 'guess') guessScale(r, i, x)
    return
  }
  if (a === 'vote' && r.g === 6 && r.votes[i] == null && [0, 1].includes(x)) {
    if (i === r.guide) r.voteDeadline = Date.now() + r.voteSeconds * 1000
    else if (r.votes[r.guide] == null) return
    r.votes[i] = x
    if (Object.keys(r.votes).length === n) settleFollow(r)
    return
  }
  if (a === 'vote' && r.g === 1 && r.votes[i] == null && [0, 1].includes(x)) {
    r.votes[i] = x
    if (r.practice || Object.keys(r.votes).length === n) settleVote(r)
    return
  }
  if (r.g === 4) {
    if (a !== 'answer' || r.answers[i] != null || typeof x !== 'string') return
    const word = [
      ...x
        .replace(/[.。．]/g, '')
        .trim()
        .replace(/\s+/g, ' '),
    ]
      .slice(0, 20)
      .join('')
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
      r.log.unshift(name + ' passed · −1 pt')
      recordTurn(r, i, 'Passed to ' + r.p[(i + 1) % n].name + ' · −1 pt')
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
      // Conditional challenges and partner choices happen out loud.
      // Only count a fixed instruction for the spinner here.
      const sips =
        s === '−1 pt'
          ? 1
          : penalty?.label === 'SIP TAX'
            ? 3
            : penalty?.label === 'DOUBLE'
              ? 2
              : 0
      r.wheelSips ??= ids.map(() => 0)
      r.wheelSips[i] += sips
      let result = penalty ? penalty.title + ' · Optional · ' + s : s
      if (kind) r.wheel[k] = drawPrompt(r, kind)
      else if (s === 'Swap scores with the next player')
        [r.score[i], r.score[j]] = [r.score[j], r.score[i]]
      else if (s === 'Extra pass') {
        if (r.spinsLeft >= n) r.passes[i]++
        else {
          r.spin.cashedIn = true
          r.score[i] += 1
          result = 'Extra pass cashed in · +1 pt'
        }
      } else r.score[i] += { '+2 pts': 2, '−1 pt': -1, 'Jackpot +4 pts': 4 }[s]
      r.log.unshift(name + ' · ' + result)
      recordTurn(
        r,
        i,
        s === 'Swap scores with the next player'
          ? 'Swapped balances with ' + r.p[j].name
          : result,
      )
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
    let action
    if (a == 'peek' || a == 'show') {
      if (a === 'peek') r.known[i][u] = r.b[u]
      else r.public[u] = r.b[u]
      action = a === 'peek' ? 'Private peek' : 'Revealed ' + r.p[u].name
    } else {
      for (let row of [r.b, r.public, ...r.known]) {
        if (a == 'swap') [row[u], row[v]] = [row[v], row[u]]
        else row.unshift(...row.splice(a == 'double' ? -2 : -1))
      }
      action =
        a == 'swap'
          ? 'Swapped ' + r.p[u].name + ' & ' + r.p[v].name
          : 'Rotated +' + (a == 'double' ? 2 : 1)
    }
    const line = name + ' · ' + action
    const detail = a === 'show' ? (r.b[u] ? ' · Loaded' : ' · Clear') : ''
    const description =
      a === 'double' || a === 'rotate'
        ? 'Rotated right ' + (a === 'double' ? 2 : 1)
        : action
    recordTurn(
      r,
      i,
      description + detail + ' · −' + cost + (cost === 1 ? ' pt' : ' pts'),
    )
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
function message(r, to, i, body) {
  r.msg.push({ to, i, body, at: Date.now(), id: crypto.randomUUID() })
  r.msg = r.msg.slice(-150)
}
function rosterView(r, i) {
  const people = roster(r)
  return {
    memberIds: i === 0 ? people.map(memberId) : undefined,
    waitingNames: r.waitlist?.map((t) => t.name) ?? [],
    away: people.map(
      (t, j) => j !== i && !!t.seen && Date.now() - t.seen > 45000,
    ),
  }
}
// Only the roster and round progress belong on a waiting phone. Never pass
// the waiting index into view(), where it could coincide with a local card.
function waitingView(r, index) {
  const names = connected(r).map((t) => t.name)
  const me = names.length + index
  const { code, session, g, round, end, over } = r
  return {
    code,
    session,
    g,
    round,
    end,
    over,
    names,
    me,
    waiting: true,
    ...rosterView(r, me),
  }
}
function view(r, i) {
  let {
    p,
    removed,
    waitlist,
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
    followDeck,
    challengeDeck,
    penaltyDeck,
    wheelSpice,
    cueDeck,
    scaleDeck,
    scaleTarget,
    answers,
    drinks,
    priorPrompts,
    wheelSips,
    guesses,
    base,
    used,
    pending,
    solo,
    ...s
  } = r
  s.names = p.map((t) => t.name)
  s.me = r.sharedWheel && i === 0 ? r.turn : i
  s.leader = 0
  if (!r.practice && !r.sharedWheel) Object.assign(s, rosterView(r, i))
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
  if ([1, 2, 4, 5, 6, 7].includes(r.g)) s.serverTime = Date.now()
  if (r.g === 2) {
    s.passCost = passCost
    s.penalty = penaltyFor(r.wheel[r.wheelKinds.indexOf('forfeit')])
    // The wheel has already drawn a replacement when viewers get the spin.
    // Keep the card that actually landed attached to that spin.
    if (r.spin) s.spin = { ...r.spin, penalty: penaltyFor(r.spin.s) }
  }
  if (r.g >= 0 && i >= 0 && r.end) {
    s.roundDrinks = roundPrompts(r, s.me)
    s.playDrinks = promptTotal(r, s.me)
    if (r.finished || (r.g === 1 && r.over))
      s.tally = tallyPoints(r.score[s.me])
    if (r.sharedWheel || (r.g === 0 && r.passPlay && i === 0)) {
      s.sharedTallies = indices(p).map((j) => ({
        now: roundPrompts(r, j),
        earlier: promptTotal(r, j),
        tally: r.finished ? tallyPoints(r.score[j]) : undefined,
      }))
    }
  }
  if (r.g === 1) {
    s.leaderboard = majorityRanks(r)
    s.score = r.score.map((v, j) => (j === i ? v : null))
    if (i >= 0) {
      const offer = drinks[i]
      if (offer && !offer.cleared) s.incomingDrink = offer
      if (!r.over && r.end) {
        s.sentDrinks = sentDrinks(r, i)
        s.sentDrink = s.sentDrinks[0] ?? null // Older clients show one receipt.
        if (s.sentDrink?.cost !== 5 && r.score[i] > 0)
          s.drinkTargets = indices(p).filter((j) => j !== i && !drinks[j])
      }
    }
  }
  s.total = Object.keys(votes || {}).length
  if (r.g === 7) agentView(r, i, s)
  if (r.g === 5) {
    s.clueLocked = r.end || r.voteDeadline != null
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
  'kick',
  'leaveQueue',
  'poll',
  'chat',
  'start',
  'rules',
  'pause',
  'resume',
  'passCard',
  'reveal',
  'next',
  'finishMajority',
  'scoreImposter',
  'finishGame',
  'replayGame',
  'replayMajority',
  'lobby',
  'vote',
  'giveDrink',
  'clearDrink',
  'answer',
  'lockClue',
  'guess',
  'agent',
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
    // Opening a shared link does not claim a seat. Joining with a name does.
    if (a === 'pair') {
      if (typeof code !== 'string' || !/^p[a-f0-9]{32}$/.test(code))
        return fail('Invalid invitation')
      const room = {
        code,
        quickPair: true,
        pairGame: x?.g === 2 ? 2 : 3,
        p: [newMember(name, key)],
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
        p: [newMember(name, key)],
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
      if (r.removed?.includes(key))
        return Response.json({
          removed: true,
          error: 'The party leader removed you from this room.',
        })
      if (
        r.practice &&
        (i !== 0 || ['tv', 'join', 'chat', 'lobby', 'start'].includes(a))
      )
        return fail('This test is private.')
      if (
        r.sharedWheel &&
        (i !== 0 ||
          ![
            'poll',
            'spin',
            'pass',
            'next',
            'rules',
            'pause',
            'resume',
            'finishGame',
            'replayGame',
          ].includes(a))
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
      // Older rooms stored the previous ten-second defaults as if the host
      // had chosen them. Upgrade once and respect later host changes.
      if (r.rules && !r.rules.timerVersion) {
        if (r.rules.writeSeconds === 10) r.rules.writeSeconds = 30
        if (r.rules.followSeconds === 10) r.rules.followSeconds = 30
        r.rules.timerVersion = 1
        if (r.g === 6 && !r.end && r.votes[r.guide] == null)
          r.voteSeconds = r.rules.followSeconds ?? 30
      }
      // Older rooms started the clock before the leader chose.
      if (r.g === 6 && !r.end && r.votes[r.guide] == null) r.voteDeadline = null
      // Keep active rounds from before the timer update playable after a refresh.
      if (r.g === 5 && !r.end && !r.voteSeconds && (i >= 0 || a === 'tv')) {
        r.voteSeconds = 30
        r.voteDeadline =
          r.practice || r.guesses.some((n) => n != null)
            ? Date.now() + r.voteSeconds * 1000
            : null
        if (!(await saveRoom(db, r, row.rev))) continue
        row.rev++
      }
      if (r.g >= 0 && !r.priorPrompts) upgradePoints(r)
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
        r.p.push(newMember(name, key))
        start(r, r.pairGame === 2 ? 2 : 3)
        if (await saveRoom(db, r, row.rev)) return Response.json(view(r, 1))
        continue
      }
      // Move any open pre-update practice phase straight to the private roles.
      if (r.g === 7 && r.phase === 'warmup' && (i >= 0 || a === 'tv')) {
        delete r.warmTasks
        delete r.warm
        agentPhase(r, 'role')
        if (!(await saveRoom(db, r, row.rev))) continue
        row.rev++
      }
      // The first request after the deadline settles the vote exactly once.
      if (
        [1, 4, 5, 6, 7].includes(r.g) &&
        r.pausedAt == null &&
        !r.end &&
        r.voteDeadline &&
        Date.now() >= r.voteDeadline &&
        (i >= 0 || a === 'tv')
      ) {
        if (r.g === 7) agentAdvance(r)
        else if (r.g === 4) settleAnswers(r)
        else if (r.g === 5) settleScale(r, true)
        else if (r.g === 6) settleFollow(r)
        else settleVote(r)
        if (!(await saveRoom(db, r, row.rev))) continue
        if (
          [
            'poll',
            'tv',
            'vote',
            'answer',
            'guess',
            'lockClue',
            'agent',
          ].includes(a)
        )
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
      const queued = r.waitlist?.findIndex((t) => t.key === key) ?? -1
      if (queued >= 0) {
        if (a === 'leaveQueue') {
          r.waitlist.splice(queued, 1)
          if (!(await saveRoom(db, r, row.rev))) continue
          return Response.json({ left: true })
        }
        if (a !== 'join' && a !== 'poll') return fail('You’re in next round.')
        const player = r.waitlist[queued]
        if (Date.now() - player.seen >= 20000) {
          player.seen = Date.now()
          if (!(await saveRoom(db, r, row.rev))) continue
        }
        return Response.json(waitingView(r, queued))
      }
      if (a === 'leaveQueue') return fail('The next round already started.')
      if (a == 'join' && i < 0) {
        const people = roster(r)
        if (people.length >= 7)
          return fail('Room full. All seven places are taken.')
        if (people.some((t) => t.name.toLowerCase() == name.toLowerCase()))
          return fail('Pick a different nickname')
        if (r.g >= 0) {
          r.waitlist ??= []
          const index = r.waitlist.push(newMember(name, key)) - 1
          if (!(await saveRoom(db, r, row.rev))) continue
          return Response.json(waitingView(r, index))
        }
        i = r.p.push(newMember(name, key)) - 1
      }
      if (i < 0) return fail('Join this room first')
      // Coalesce presence updates. Polls never advance a turn or displace a
      // player who put their phone down. The same revision guard covers kicks.
      if (
        !r.practice &&
        !r.sharedWheel &&
        Date.now() - (r.p[i].seen || 0) >= 20000
      ) {
        r.p[i].seen = Date.now()
        if (a === 'poll' && !(await saveRoom(db, r, row.rev))) continue
      }
      if (a === 'poll') return Response.json(view(r, i))
      if (a === 'pause' || a === 'resume') {
        if (i !== 0) return fail('Only the party leader can do that.')
        if (r.g < 0 || r.end || session !== r.session || round !== r.round)
          return Response.json(view(r, i))
        const now = Date.now()
        if (a === 'pause' && r.pausedAt == null) {
          r.pausedAt = now
        } else if (a === 'resume' && r.pausedAt != null && x === r.pausedAt) {
          // Shift the original clock, including a job's lead-in or a live spin.
          const delay = Math.max(0, now - r.pausedAt)
          if (r.voteDeadline != null) r.voteDeadline += delay
          if (r.g === 2 && r.spin?.at) r.spin.at += delay
          delete r.pausedAt
        } else return Response.json(view(r, i))
        if (await saveRoom(db, r, row.rev)) return Response.json(view(r, i))
        continue
      }
      // Even a tap from a phone that hasn't seen the pause yet cannot play.
      if (r.pausedAt != null) return Response.json(view(r, i))
      if (a === 'kick') {
        if (i !== 0 || r.practice)
          return fail('Only the party leader can do that.')
        // A stale lobby confirmation must not end a game started in another tab.
        if (session !== r.session || round !== r.round)
          return fail('The round changed. Check the player list again.')
        const guest = roster(r).find((t) => memberId(t) === x?.id)
        if (!guest || guest === r.p[0])
          return fail('Pick a guest still in the room.')
        r.removed = [...(r.removed ?? []), guest.key]
        if (r.waitlist?.includes(guest)) {
          r.waitlist = r.waitlist.filter((t) => t !== guest)
          if (await saveRoom(db, r, row.rev)) return Response.json(view(r, i))
          continue
        }
        // All games index private state by seat. Clear the hand and
        // conversations before reusing a seat for another person.
        const lobby = lobbyState(r, r.g === 0 || r.imposterLobby)
        lobby.p = lobby.p.filter((t) => t !== guest)
        if (await saveRoom(db, lobby, row.rev))
          return Response.json(view(lobby, i))
        continue
      }
      if (session && session !== r.session && a !== 'poll')
        return fail('Game changed. Reopen the room.')
      if (round && r.round !== round && a !== 'poll' && a !== 'chat')
        return Response.json(view(r, i))
      if (a === 'guestMove') {
        // Retrying the same turn, even from another tab, must not play
        // the next seat. A poll never plays a move.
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
          'scoreImposter',
          'finishGame',
          'replayGame',
          'replayMajority',
          'lobby',
          'merge',
          'unmerge',
        ].includes(a) &&
        i !== 0
      )
        return fail('Only the party leader can do that.')
      if (r.finished && !['replayGame', 'lobby', 'chat'].includes(a))
        return Response.json(view(r, i))
      if (i == 0) {
        if (a === 'finishGame' || a === 'replayGame') {
          if (
            r.g < 0 ||
            r.g === 1 ||
            !r.end ||
            (r.g === 0 && !r.result.side) ||
            session !== r.session ||
            round !== r.round
          )
            return fail('Finish this round first.')
          if (a === 'finishGame') {
            r.finished = true
            r.completedRounds = r.round - (r.firstRound ?? 1) + 1
          } else if (r.finished) {
            delete r.completedRounds
            start(r, r.g)
          }
        }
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
        if (a === 'scoreImposter') {
          if (session !== r.session || round !== r.round)
            return fail('The round changed.')
          scoreImposter(r, x)
        }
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
          recordTurn(
            r,
            null,
            'Word · ' +
              r.word +
              ' — ' +
              (r.spies.length === 1 ? 'Imposter' : 'Imposters') +
              ' · ' +
              r.spies.map((j) => r.p[j].name).join(', '),
          )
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
            if (x.g === 7 && r.p.length < 4)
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
          if (r.g === 6 && r.over) start(r, 6)
          else if (r.g === 1 && r.round >= r.voteRounds) {
            finishMajority(r)
          } else {
            r.priorPrompts = Object.fromEntries(
              indices(r.p).map((j) => [j, promptTotal(r, j)]),
            )
            admitWaiting(r)
            if (r.g === 0) r.rules = rulesFor(r, imposterSettings(x))
            else if (x?.settings) r.rules = rulesFor(r, x.settings)
            if (
              r.g === 0 &&
              !r.practice &&
              !r.rules.passPlay &&
              connected(r).length < 3
            )
              r = lobbyState(r, true)
            else next(r)
          }
        }
      }
      if (a === 'agent') agentMove(r, i, x)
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
        if (r.g === 7 && !r.end)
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
          'lockClue',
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
