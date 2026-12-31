const rand = (n) => Math.floor(Math.random() * n),
  pick = (a) => a[rand(a.length)],
  indices = (a) => a.map((_, i) => i)
const wheelEffects = [
  'Safe',
  'Take a sip',
  'Next player sips',
  'Extra pass',
  'Everyone else sips',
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
// Clean cards come first in qs. When either file grows, keep the remaining
// cards in each pack and add the new ones, even for a room mid-playlist.
const followClean = qs.filter(([, spicy]) => !spicy).length
function drawFollow(r) {
  // Rooms created before we tracked pack sizes had 107 clean and 80 dirty.
  const [clean, total] = r.followSize ?? [107, 187]
  if (r.followDeck && (clean !== followClean || total !== qs.length)) {
    const remaining = new Set(r.followDeck)
    r.followDeck = indices(qs).filter((i) => {
      if (i < followClean) return i >= clean || remaining.has(i)
      const oldIndex = clean + (i - followClean)
      return oldIndex >= total || remaining.has(oldIndex)
    })
  }
  r.followSize = [followClean, qs.length]
  return drawCard(r, 'followDeck', qs)[0].split('|')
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
function sortGroups(r) {
  r.result.groups.sort(
    (a, b) =>
      Number(b.seats.length === 2) - Number(a.seats.length === 2) ||
      b.seats.length - a.seats.length,
  )
  r.over = r.round >= r.voteRounds
}
function settleAnswers(r) {
  if (r.end) return
  if (r.practice)
    for (const j of indices(r.p).slice(1))
      r.answers[j] =
        r.guesses[Math.floor(Math.random() ** 1.6 * r.guesses.length)]
  groupAnswers(r)
  sortGroups(r)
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
  sortGroups(r)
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
  if (!timedOut && !guesses.some((n) => n != null)) return
  r.voteDeadline = null
  r.result = { target, guesses, matches: scaleMatches(target, guesses) }
  for (const j of indices(r.p)) {
    if (j !== r.turn)
      recordTurn(
        r,
        j,
        guesses[j] == null ? 'No guess' : 'Guessed ' + guesses[j],
      )
  }
  recordTurn(r, r.turn, r.scale.join(' ↔ ') + ' · Target ' + target)
  r.end = true
}
function scaleMatches(target, guesses) {
  return indices(guesses).filter(
    (j) => guesses[j] != null && Math.abs(guesses[j] - target) <= 3,
  )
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
function practiceSeats(owner, count = maxPlayers) {
  const guests = ['Alex', 'Jake', 'Maya', 'David', 'Zoe', 'Sam', 'Max', 'Riley']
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
    followSize: r.followSize,
    challengeDeck: r.challengeDeck,
    cueDeck: r.cueDeck,
    scaleDeck: r.scaleDeck,
    lipsDeck: r.lipsDeck,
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
  const fallback = humans >= 3 ? humans : maxPlayers
  const players = Number.isInteger(v.players)
    ? Math.max(humans, 3, Math.min(maxPlayers, v.players))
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
            (passPlay ? players : r.practice ? maxPlayers : humans) - 1,
          ),
        )
      : 1,
    timerVersion: 1,
    voteSeconds: [0, 15, 30, 60].includes(v.voteSeconds) ? v.voteSeconds : 30,
    voteRounds: [5, 10, 15, 20].includes(v.voteRounds) ? v.voteRounds : 10,
    crewList: allowedPicks(v.crewList),
    crewPick: (r.practice ? allPicks : allowedPicks(v.crewList)).includes(
      v.crewPick,
    )
      ? v.crewPick
      : -1,
    crewDrinks: v.crewDrinks !== false,
    crewMix: v.crewMix === true,
    crewOrder: v.crewOrder === true,
    crewBeers: v.crewBeers !== false,
    boards: [1, 2, 3].includes(v.boards) ? v.boards : 2,
    lipsDrinks: v.lipsDrinks !== false,
    lipsBombShot: v.lipsBombShot === true,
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
  r.p = connected(r)
  if (r.practice)
    r.p = practiceSeats(r.p[0], r.passPlay ? r.rules.players : maxPlayers)
  else if (r.passPlay) {
    while (r.p.length < r.rules.players) {
      let id = r.p.length + 1
      while (r.p.some((t) => t.name.toLowerCase() === 'player ' + id)) id++
      r.p.push({ name: 'Player ' + id, offline: true })
    }
  }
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
// belonging to a live card, guess or message moves in the process.
function admitWaiting(r) {
  if (!r.waitlist?.length) return
  const wasPair = r.p.length === 2
  r.p = roster(r)
  delete r.waitlist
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
  r.msg = []

  r.over = false
  if (g === 6) {
    // The guide is a game role. Seat zero keeps the room controls.
    r.guide = ids.includes(settings?.guideSeat)
      ? settings.guideSeat
      : pick(r.practice ? ids.slice(1) : ids)
  }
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
  if (r.g === 8) setupLips(r)
  if (r.g === 6) {
    if (r.round > 1) r.guide = (r.guide + 1) % n
    r.turn = r.guide
    r.voteRounds = r.rules.followRounds
    r.voteSeconds = r.rules.followSeconds
    r.q = drawFollow(r)
    if (r.practice && r.guide !== 0) r.votes[r.guide] = rand(2)
    // The leader can think for as long as they like. In solo the guest already picked.
    r.voteDeadline =
      r.votes[r.guide] == null ? null : Date.now() + r.voteSeconds * 1000
  }
  if (r.g == 1) {
    r.voteRounds = r.rules.voteRounds
    r.voteSeconds = r.rules.voteSeconds
    r.voteDeadline = r.voteSeconds ? Date.now() + r.voteSeconds * 1000 : null
    r.q = drawCard(r, 'deck', qs)[0].split('|')
  }
  if (r.g === 4) {
    r.brainShot = r.rules.brainShot
    r.voteRounds = r.rules.goal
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
    // Timers travel with the chamber when the cylinder moves. The actual
    // contents live only in r.b, never in the public or private timer rows.
    r.known = ids.map(() => ids.map(() => null))
    r.public = ids.map(() => null)
    r.curse = ids.map((i) => pick(ids.filter((j) => j !== i)))
  }
}
function settleFollow(r) {
  const pick = r.votes[r.guide]
  const guesses = indices(r.p).filter(
    (j) => j !== r.guide && r.votes[j] != null,
  )
  const losers = pick == null ? [] : guesses.filter((j) => r.votes[j] !== pick)
  if (pick != null && losers.length === guesses.length) losers.push(r.guide)
  r.result = { losers }
  r.end = true
  r.over = r.round >= r.voteRounds
  r.voteDeadline = null
  const names = losers.map((j) => r.p[j].name)
  recordTurn(
    r,
    null,
    names.length
      ? names.join(', ') + (names.length === 1 ? ' · 1 sip' : ' · 1 sip each')
      : 'No sips',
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
  r.over = r.round >= r.voteRounds
}
// Remove retired balances and offers from rooms that were already open.
function upgradeRoom(r) {
  // Previous Follow the Leader logs named the leader and the players who matched.
  // Only the current round still has votes to rebuild its sip list.
  if (r.g === 6 && r.end && !r.result?.losers) settleFollow(r)
  if (!('score' in r)) return
  for (const field of [
    'score',
    'priorPrompts',
    'drinks',
    'wheelSips',
    'coop',
    'brainBest',
    'base',
    'winner',
    'firstRound',
    'finished',
    'completedRounds',
    'goal',
    'stake',
  ])
    delete r[field]
  if (r.result) {
    for (const key of ['pay', 'award', 'awards', 'loss']) delete r.result[key]
    if (r.g === 5)
      r.result.matches = scaleMatches(r.result.target, r.result.guesses)
  }
  if (r.g === 4) {
    r.voteRounds = rulesFor(r).goal
    if (r.end) {
      for (const group of r.result.groups) delete group.pay
      sortGroups(r)
    }
  }
  if (r.g === 2 && r.wheel) {
    const old = [
      '+2 pts',
      '−1 pt',
      'Swap scores with the next player',
      'Extra pass',
      'Jackpot +4 pts',
    ]
    const replace = (text) => wheelEffects[old.indexOf(text)] ?? text
    r.wheel = r.wheel.map(replace)
    if (r.spin) {
      r.spin.before = r.spin.before.map(replace)
      r.spin.s = replace(r.spin.s)
      r.spin.legacy = true
    }
    if (r.lastPass) delete r.lastPass.cost
  }
  r.activity = (r.activity ?? []).filter(
    (entry) =>
      !entry.drink && !/\bpts?\b|Average \+|Swapped balances/.test(entry.text),
  )
}
function spinSips(r, j) {
  if (!r.spin || r.lastPass || r.spin.legacy) return 0
  const { player, s } = r.spin
  if (s === 'Everyone else sips') return +(player !== j)
  if (s === 'Next player sips') return +((player + 1) % r.p.length === j)
  if (player !== j) return 0
  const card = penaltyFor(s)
  return card?.label === 'SIP TAX'
    ? 3
    : card?.label === 'DOUBLE'
      ? 2
      : +(s === 'Take a sip')
}
// Recompute the current round from its public outcome. Polling and correcting
// word groups cannot count an instruction twice. Never infer consumption.
function roundPrompts(r, j) {
  let sips = 0,
    shots = 0
  const result = r.result
  if (r.g === 2) sips = spinSips(r, j)
  else if (r.end && result) {
    if (r.g === 0 && result.side)
      sips = +(result.spies.includes(j) !== (result.side === 'spies'))
    if (r.g === 1) {
      sips = +(result.w >= 0 && r.votes[j] != null && r.votes[j] !== result.w)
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
      sips = +(r.turn === j
        ? result.guesses.some((n) => n != null) && !result.matches.length
        : result.guesses[j] != null && !result.matches.includes(j))
    if (r.g === 6) sips = +result.losers.includes(j)
  }
  return { sips, shots }
}
function scoreImposter(r, side) {
  if (!r.end || r.g !== 0 || r.result.side || !['crew', 'spies'].includes(side))
    return
  r.result.side = side
  recordTurn(r, null, (side === 'spies' ? 'Imposters' : 'Crew') + ' won')
}
// Public history travels with the game, separate from the current round's
// action counter. Record only resolved public facts, never raw commands.
function recordTurn(r, seat, text) {
  r.activity ??= []
  r.activity.unshift({
    round: r.round,
    name: seat == null ? null : r.p[seat].name,
    text,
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
    if (r.practice) for (const j of ids.slice(1)) r.votes[j] ??= rand(2)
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
    if (a == 'pass' && r.passes[i] > 0) {
      r.passes[i]--
      r.lastPass = { name }
      r.log.unshift(name + ' passed')
      recordTurn(r, i, 'Passed to ' + r.p[(i + 1) % n].name)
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
      }
      r.spinsLeft--
      const kind = r.wheelKinds[k]
      const penalty = kind === 'forfeit' && penaltyFor(s)
      let result = penalty ? penalty.title + ' · Optional · ' + s : s
      if (kind) r.wheel[k] = drawPrompt(r, kind)
      else if (s === 'Extra pass') {
        if (r.spinsLeft >= (r.practice ? 1 : n)) r.passes[i]++
        else {
          r.spin.safe = true
          result = 'Safe'
        }
      } else if (s === 'Next player sips')
        result = r.p[j].name + ' · 1 optional sip'
      r.log.unshift(name + ' · ' + result)
      recordTurn(r, i, result)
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
      const row = a === 'peek' ? r.known[i] : r.public
      row[u] = Date.now() + 3000
      action = a === 'peek' ? 'Private peek' : 'Revealed ' + r.p[u].name
    } else if (a === 'swap') {
      ;[r.b[u], r.b[v]] = [r.b[v], r.b[u]]
      // Moving a mark or hiding only the selected pair would identify targets.
      r.public.fill(null)
      for (const row of r.known) row.fill(null)
      action = 'Secret swap'
    } else {
      for (const row of [r.b, r.public, ...r.known])
        row.unshift(...row.splice(a === 'double' ? -2 : -1))
      action = a === 'double' ? 'Rotated +2' : 'Rotated +1'
    }
    const line = name + ' · ' + action
    const description =
      a === 'double' || a === 'rotate'
        ? 'Rotated right ' + (a === 'double' ? 2 : 1)
        : action
    recordTurn(
      r,
      i,
      description + ' · −' + cost + (cost === 1 ? ' pt' : ' pts'),
    )
    if (r.practice && i === 0) {
      r.ownMove = { line }
      if (a === 'peek' || a === 'show') {
        r.ownMove.until = a === 'peek' ? r.known[i][u] : r.public[u]
        r.ownMove.value = r.b[u]
      }
    } else delete r.ownMove
    r.log.unshift(line)
    r.credit[i] -= cost
    if (r.credit.filter((c) => !c).length >= (n === 2 ? 1 : 3)) {
      r.end = true
      r.result = {
        hits: ids.filter((j) => r.b[j]),
        contracts: r.contracts ? r.curse : null,
      }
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
  // Practice players can remember only chambers they have already seen.
  const known = r.public.map((v, j) =>
    v != null || r.known[i][j] != null ? r.b[j] : null,
  )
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
function rouletteView(r, i, s) {
  const now = Date.now()
  s.serverTime = now
  // Older rooms stored boolean results. Never send them as fresh reveals.
  const active = (until) =>
    r.pausedAt == null && typeof until === 'number' && until > now
      ? until
      : null
  const content = (until, j) => (until == null ? null : r.b[j])
  s.publicUntil = r.public.map(active)
  s.public = s.publicUntil.map(content)
  if (i >= 0) {
    s.privateUntil = r.known[i].map(active)
    s.private = s.privateUntil.map(content)
    if (r.contracts) s.target = r.curse[i]
  }
  // Older rooms recorded the swapped names and public results.
  const redact = (line) => line.replace(/ · Swapped .+$/, ' · Secret swap')
  s.log = r.log.map(redact)
  if (r.practice && i === 0 && r.ownMove)
    s.ownMove = active(r.ownMove.until)
      ? r.ownMove
      : { line: redact(r.ownMove.line) }
  if (r.activity)
    s.activity = r.activity.map((entry) => ({
      ...entry,
      text: entry.text.startsWith('Swapped ')
        ? 'Secret swap · −4 pts'
        : entry.text.replace(/ · (Loaded|Clear)(?= · −1 pt$)/, ''),
    }))
}
function resumeRoulette(r, delay) {
  for (const row of [r.public, ...r.known]) {
    for (let j = 0; j < row.length; j++)
      if (row[j] > r.pausedAt) row[j] += delay
  }
  if (r.ownMove?.until > r.pausedAt) r.ownMove.until += delay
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
    public: publicTimers,
    ownMove,
    votes,
    deck,
    followDeck,
    followSize,
    challengeDeck,
    penaltyDeck,
    wheelSpice,
    cueDeck,
    scaleDeck,
    lipsDeck,
    scaleTarget,
    answers,
    guesses,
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
  }
  if (r.g === 3) rouletteView(r, i, s)
  // Hide old winner announcements without changing the saved history.
  if (r.g === 6)
    s.activity = (r.activity ?? []).filter((row) => row.name == null)
  if ([1, 2, 4, 5, 6, 7, 8].includes(r.g)) s.serverTime = Date.now()
  if (r.g === 2) {
    s.penalty = penaltyFor(r.wheel[r.wheelKinds.indexOf('forfeit')])
    // The wheel has already drawn a replacement when viewers get the spin.
    // Keep the card that actually landed attached to that spin.
    if (r.spin) s.spin = { ...r.spin, penalty: penaltyFor(r.spin.s) }
  }
  if (i >= 0 && (r.end || r.g === 2)) {
    const prompt = roundPrompts(r, i)
    if (r.g === 2 && r.sharedWheel && r.spin && !r.lastPass) {
      const target = indices(p).find((j) => spinSips(r, j) > 0)
      if (target != null)
        s.roundDrinks = { sips: spinSips(r, target), forSeat: target }
    } else if (r.g === 0 && r.passPlay && r.result?.side) {
      s.roundDrinks = {
        sips: 1,
        forSide: r.result.side === 'crew' ? 'Imposters' : 'Crew',
      }
    } else if (prompt.sips || prompt.shots) s.roundDrinks = prompt
  }
  s.total = Object.keys(votes || {}).length
  if (r.g === 7) agentView(r, i, s)
  if (r.g === 8) lipsView(r, i, s)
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
  'scoreImposter',
  'replayGame',
  'lobby',
  'vote',
  'answer',
  'lockClue',
  'guess',
  'agent',
  'lips',
  'live',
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
    if (req.method === 'GET' && new URL(req.url).pathname === '/client-version')
      return new Response(clientVersion, {
        headers: { 'cache-control': 'no-store' },
      })
    if (
      req.method === 'GET' &&
      ['/lexicon.txt', '/lexicon-license.txt'].includes(
        new URL(req.url).pathname,
      )
    ) {
      const words = new URL(req.url).pathname === '/lexicon.txt'
      return new Response(words ? lexicon : lexiconLicense, {
        headers: {
          'content-type': 'text/plain;charset=utf-8',
          'cache-control': 'public,max-age=86400',
          link: '</lexicon-license.txt>; rel="license"',
        },
      })
    }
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
    if (typeof code === 'string' && code.includes('~'))
      return fail('Invalid room')
    if (a === 'live') return Response.json(await agentLive(db, input))
    if (
      a === 'duo' ||
      (['pair', 'practice', 'start'].includes(a) && [1, 2].includes(x?.g))
    )
      return fail('This game has retired. Choose another game.')
    // Opening a shared link does not claim a seat. Joining with a name does.
    if (a === 'pair') {
      if (typeof code !== 'string' || !/^p[a-f0-9]{32}$/.test(code))
        return fail('Invalid invitation')
      const room = {
        code,
        quickPair: true,
        pairGame: 3,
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
        if (![0, 3, 4, 5, 6, 7, 8].includes(x?.g))
          return fail('Pick a game first.')
        r.practice = true
        r.p = practiceSeats(r.p[0], [7, 8].includes(x.g) ? 6 : maxPlayers)
        if (x.g === 7 && x.tour === true)
          r.tour = (x.flat ? phoneGames : partyPicks).length
        start(r, x.g, x.g === 0 ? imposterSettings(x) : x.settings)
        if (x.g === 7 && x.quick === true && r.rules.crewPick === r.k)
          crewStart(r)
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
      // Keep room members together when they follow a saved link from an older build.
      if ([1, 2].includes(r.g) || (r.quickPair && r.pairGame === 2)) {
        if (r.practice || r.sharedWheel || r.quickPair)
          return fail('Game retired. Choose another game.')
        if (i >= 0 || a === 'tv' || a === 'join') {
          r = lobbyState(r, false)
          if (!(await saveRoom(db, r, row.rev))) continue
          row.rev++
        }
      }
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
      upgradeRoom(r)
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
      if (r.g === 2 && !r.wheelKinds) setupWheel(r, true)
      if (r.g === 2 && !quietWheel(r) && !r.penaltyDeck) {
        // Older rooms keep the same positions and turns.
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
        start(r, 3)
        if (await saveRoom(db, r, row.rev)) return Response.json(view(r, 1))
        continue
      }
      // A saved playlist may still contain a retired race.
      if (
        r.g === 7 &&
        (!r.crewVersion ||
          !crewGames.includes(r.k) ||
          !r.lineup?.every((k) => crewGames.includes(k))) &&
        (i >= 0 || a === 'tv')
      ) {
        if (r.practice) return fail('Practice room expired. Start a new race.')
        r = lobbyState(r, false)
        if (!(await saveRoom(db, r, row.rev))) continue
        row.rev++
      }
      // The first request after the deadline settles the vote exactly once.
      if (
        [1, 4, 5, 6, 7, 8].includes(r.g) &&
        r.pausedAt == null &&
        !r.end &&
        r.voteDeadline &&
        (Date.now() >= r.voteDeadline ||
          (r.g === 7 && Date.now() >= (r.knockoutClose ?? Infinity))) &&
        (i >= 0 || a === 'tv')
      ) {
        if (r.g === 7) agentAdvance(r)
        else if (r.g === 8) lipsAdvance(r)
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
        if (people.length >= maxPlayers)
          return fail(`Room full. All ${maxPlayers} places are taken.`)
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
          if (r.knockoutClose != null) r.knockoutClose += delay
          if (r.g === 3) resumeRoulette(r, delay)
          if (r.g === 8) lipsResume(r, delay)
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
      if (
        [
          'start',
          'rules',
          'passCard',
          'reveal',
          'next',
          'scoreImposter',
          'replayGame',
          'lobby',
          'merge',
          'unmerge',
        ].includes(a) &&
        i !== 0
      )
        return fail('Only the party leader can do that.')
      if (i == 0) {
        if (
          a === 'replayGame' &&
          r.end &&
          r.over &&
          session === r.session &&
          round === r.round
        ) {
          admitWaiting(r)
          const settings =
            r.g === 6 ? { guideSeat: (r.guide + 1) % r.p.length } : {}
          start(r, r.g, settings)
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
          sortGroups(r)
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
          [0, 3, 4, 5, 6, 7, 8].includes(x?.g)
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
            if (r.p.length < 2) return fail('Invite a friend to start.')
            start(r, x.g, settings)
          }
        }
        if (a === 'next' && r.end && !r.over) {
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
          else {
            next(r)
            if (
              r.practice &&
              r.g === 7 &&
              r.crewRounds === 1 &&
              r.rules.crewPick === r.k
            )
              crewStart(r)
          }
        }
      }
      if (a === 'agent') agentMove(r, i, x)
      if (a === 'lips') {
        const wrong = lipsMove(r, i, x)
        if (wrong) return fail(wrong)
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
        if ([7, 8].includes(r.g) && !r.end)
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
