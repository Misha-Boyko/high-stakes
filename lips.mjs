// Loose Lips. Two crews share a board of sixteen words and race to find their
// own five. One player on each crew sees the secret colors and types a word
// plus a number. The rest tap the words they think it means.
//
// Nobody waits for the other crew. Each has a clock of its own and goes from
// clue to guessing and back until a board is done. A board takes about two
// minutes, and the first crew to win enough boards takes the match. With two
// or three players everyone is on one crew, racing the house.
//
// The build puts this file in front of worker.mjs, which supplies rand, pick
// and indices.
const lipsSeconds = {
  first: 30,
  clue: 20,
  guess: 15,
  // A pick without a majority still locks after this long.
  fuse: 4,
  // The same for a crew with one guesser, who has nobody to ask.
  alone: 1.6,
  board: 150,
  rest: 12,
  // How often the house finds a word when there's no other crew.
  house: 24,
}
const lipsKinds = { own: 5, neutral: 5, bomb: 1 }
const lipsPass = -1
const lipsSips = { board: 2, bomb: 3, bonus: 1, slow: 1 }
const lipsPack = lipsLines.map((line) => {
  const [word, tags] = line.split('|')
  return { word, tags: tags.toUpperCase().split(' ') }
})
const lipsTags = Object.fromEntries(lipsPack.map((w) => [w.word, w.tags]))
const lipsBomb = 3
const lipsAfter = (n) => Date.now() + n * 1000
const lipsBetween = (a, b) => a + Math.random() * (b - a)

const lipsCrew = (r, t) => r.order.filter((j) => r.team[j] === t)
// Anybody who has seen the colors can't guess on this board.
const lipsGuessers = (r, t) =>
  lipsCrew(r, t).filter((j) => !r.knows.includes(j))
const lipsHidden = (r, kind) =>
  indices(r.cards).filter((k) => r.colors[k] === kind && r.opened[k] == null)
const lipsHouse = (r) => !lipsCrew(r, 1).length

function setupLips(r) {
  const seats = indices(r.p)
  r.order = shuffledCrew(seats.slice())
  const flip = rand(2)
  r.team = []
  r.order.forEach((j, k) => (r.team[j] = seats.length < 4 ? 0 : (k + flip) % 2))
  if (r.practice) {
    // Solo, you guess first and give the clues on the second board.
    const mate = r.order.find((j) => j && r.team[j] === r.team[0])
    r.order = [mate, 0, ...r.order.filter((j) => j && j !== mate)]
  }
  r.over = false
  r.wins = [0, 0]
  r.board = 0
  r.feed = []
  r.goal = r.rules.boards
  lipsBoard(r)
}
function lipsBoard(r) {
  r.board++
  r.phase = 'board'
  r.last = null
  r.said = [[], []]
  // Words come back only after the whole pack has been used.
  if (!(r.lipsDeck?.length >= 16)) r.lipsDeck = shuffledCrew(indices(lipsPack))
  r.cards = r.lipsDeck.splice(0, 16).map((k) => lipsPack[k].word)
  const { own, neutral, bomb } = lipsKinds
  r.colors = shuffledCrew(
    [own, own, neutral, bomb].flatMap((n, kind) => Array(n).fill(kind)),
  )
  r.opened = r.cards.map(() => null)
  r.tab = r.p.map(() => 0)
  r.giver = [0, 1].map((t) => {
    const crew = lipsCrew(r, t)
    return crew.length ? crew[(r.board - 1) % crew.length] : null
  })
  r.knows = r.giver.filter((j) => j != null)
  r.crews = [0, 1].map(() => ({ n: 0, misses: 0, queue: null }))
  for (const t of [0, 1])
    if (r.giver[t] != null) lipsAsk(r, t, lipsSeconds.first)
  r.until = lipsAfter(lipsSeconds.board)
  r.house = lipsHouse(r) ? lipsAfter(lipsSeconds.house * 1.6) : null
  lipsClock(r)
}
// The room wakes up at the earliest thing due on either side.
function lipsClock(r) {
  if (r.end) return (r.voteDeadline = null)
  const due = [r.until]
  if (r.phase === 'board') {
    if (r.house) due.push(r.house)
    for (const c of r.crews)
      due.push(...[c.until, c.fuse, c.bot].filter((at) => at != null))
  }
  r.voteDeadline = Math.min(...due)
}
function lipsNote(r, kind, t, more) {
  const id = (r.feed.at(-1)?.id ?? 0) + 1
  r.feed = [...r.feed, { id, kind, t, ...more }].slice(-6)
}
const lipsBot = (r, j) => r.practice && j !== 0

function lipsAsk(r, t, seconds = lipsSeconds.clue) {
  const c = r.crews[t]
  Object.assign(c, {
    state: 'clue',
    n: c.n + 1,
    clue: null,
    got: 0,
    votes: {},
    lead: null,
    fuse: null,
    bot: null,
    secs: seconds,
    until: lipsAfter(seconds),
  })
  if (lipsBot(r, r.giver[t])) c.bot = lipsAfter(lipsBetween(7, 12))
  // A clue written while the crew was guessing goes out at once.
  const ready = c.queue
  c.queue = null
  if (ready) lipsSay(r, t, ready)
}
function lipsSay(r, t, clue) {
  const c = r.crews[t]
  c.state = 'guess'
  c.clue = clue
  c.misses = 0
  r.said[t].push(clue.word)
  lipsGuess(r, t)
  c.bot = r.practice ? lipsAfter(lipsBetween(4, 6)) : null
}
// Every right word buys the crew a fresh clock.
function lipsGuess(r, t) {
  const c = r.crews[t]
  c.votes = {}
  c.lead = c.fuse = null
  c.secs = lipsSeconds.guess
  c.until = lipsAfter(c.secs)
}
// A clue is one word, and can't share a word with the board.
const lipsClean = (text) =>
  String(text).trim().normalize('NFC').toUpperCase().slice(0, 20)
function lipsWrong(r, word) {
  if (!/^\p{L}[\p{L}'’-]+$/u.test(word)) return 'One word, letters only.'
  const clash = r.cards.find(
    (card, k) =>
      r.opened[k] == null && (word.includes(card) || card.includes(word)),
  )
  return clash ? clash + ' is on the board. Say something else.' : ''
}

// Count the crew's picks. A majority locks a word at once, and a pick that
// nobody argues with locks when its fuse runs out.
function lipsCount(r, t) {
  const c = r.crews[t]
  const crew = lipsGuessers(r, t)
  const tally = {}
  for (const v of Object.values(c.votes)) tally[v] = (tally[v] ?? 0) + 1
  const most = Math.max(0, ...Object.values(tally))
  const top = Object.keys(tally).filter((v) => tally[v] === most)
  const lead = top.length === 1 ? Number(top[0]) : null
  if (lead != null && crew.length > 1 && most > crew.length / 2)
    return lipsLock(r, t, lead)
  if (lead !== c.lead) {
    c.lead = lead
    const wait = crew.length > 1 ? lipsSeconds.fuse : lipsSeconds.alone
    c.fuse = lead == null ? null : lipsAfter(wait)
  }
}
function lipsLock(r, t, cell) {
  const c = r.crews[t]
  const rival = 1 - t
  if (cell === lipsPass) {
    lipsNote(r, 'pass', t)
    return lipsAsk(r, t)
  }
  const color = r.colors[cell]
  const bonus = c.got >= c.clue.count
  r.opened[cell] = t
  lipsNote(
    r,
    color === t
      ? bonus
        ? 'bonus'
        : 'right'
      : ['', '', 'nobody', 'bomb'][color] || 'rival',
    t,
    { cell },
  )
  // The other crew may have been about to take the same word.
  const other = r.crews[rival]
  if (other.votes && Object.values(other.votes).includes(cell)) {
    for (const j in other.votes)
      if (other.votes[j] === cell) delete other.votes[j]
    lipsCount(r, rival)
    if (r.phase !== 'board') return
  }
  if (color === lipsBomb) return lipsWin(r, rival, 'bomb')
  if (color === t) {
    c.got++
    if (!lipsHidden(r, t).length) return lipsWin(r, t, 'found')
    if (!bonus) {
      lipsGuess(r, t)
      if (r.practice) c.bot = lipsAfter(lipsBetween(3, 5))
      return
    }
    // The extra guess paid off, so the other crew drinks.
    lipsPour(r, rival, lipsSips.bonus)
  } else {
    if (color === rival && !lipsHidden(r, rival).length)
      return lipsWin(r, rival, 'gift')
    if (bonus) lipsPour(r, t, lipsSips.bonus)
  }
  lipsAsk(r, t)
}
function lipsPour(r, t, sips) {
  for (const j of lipsCrew(r, t)) r.tab[j] += sips * Number(r.rules.lipsDrinks)
}
function lipsWin(r, winner, why) {
  r.phase = 'rest'
  r.until = lipsAfter(lipsSeconds.rest)
  if (winner >= 0) {
    r.wins[winner]++
    lipsPour(r, 1 - winner, why === 'bomb' ? lipsSips.bomb : lipsSips.board)
  }
  r.last = { winner, why }
  if (why === 'bomb' && r.rules.lipsDrinks && r.rules.lipsBombShot) {
    // The optional shot replaces the entire board charge for this crew.
    r.last.bombShot = true
    for (const j of lipsCrew(r, 1 - winner)) r.tab[j] = 0
  }
  const team = winner === 0 ? 'Gold' : lipsHouse(r) ? 'House' : 'Blue'
  recordTurn(
    r,
    null,
    'Board ' +
      r.board +
      ' · ' +
      (winner < 0
        ? 'Tie'
        : team + ' wins' + (why === 'bomb' ? ' on the bomb' : '')) +
      ' · ' +
      r.wins.join('–'),
  )
  if (winner < 0 || r.wins[winner] < r.goal) return
  r.result = { winner }
  r.over = true
  r.end = true
}

// Do everything that's due.
function lipsAdvance(r) {
  for (let k = 0; k < 40 && !r.end; k++) {
    lipsClock(r)
    const now = Date.now()
    if (r.voteDeadline > now) break
    if (r.phase === 'rest') {
      lipsBoard(r)
      continue
    }
    if (r.until <= now) {
      // Out of time. Whoever has fewer words left takes the board.
      const [a, b] = [0, 1].map((t) => lipsHidden(r, t).length)
      lipsWin(r, a === b ? -1 : +(b < a), 'time')
      continue
    }
    if (r.house && r.house <= now) {
      const cell = pick(lipsHidden(r, 1))
      r.opened[cell] = 1
      lipsNote(r, 'house', 1, { cell })
      r.house = lipsAfter(lipsSeconds.house)
      const c = r.crews[0]
      for (const j in c.votes) if (c.votes[j] === cell) delete c.votes[j]
      if (c.state === 'guess') lipsCount(r, 0)
      if (r.phase === 'board' && !lipsHidden(r, 1).length)
        lipsWin(r, 1, 'found')
      continue
    }
    for (const t of [0, 1]) {
      const c = r.crews[t]
      if (r.phase !== 'board' || !c.state) continue
      if (c.fuse != null && c.fuse <= now) lipsLock(r, t, c.lead)
      else if (c.until <= now) lipsLate(r, t)
      else if (c.bot != null && c.bot <= now) lipsBotMove(r, t)
    }
  }
  lipsClock(r)
}
function lipsLate(r, t) {
  const c = r.crews[t]
  // Time's up, but the crew had made up its mind.
  if (c.state === 'guess' && c.lead != null) return lipsLock(r, t, c.lead)
  lipsNote(r, 'late', t, { state: c.state })
  if (c.state === 'clue') {
    c.misses++
    r.tab[r.giver[t]] += lipsSips.slow * Number(r.rules.lipsDrinks)
    // Two in a row means a dead phone. Somebody else gives the clues.
    const crew = lipsGuessers(r, t)
    if (c.misses > 1 && crew.length > 1) {
      c.misses = 0
      r.giver[t] = crew[0]
      r.knows.push(crew[0])
    }
  }
  lipsAsk(r, t)
}

function lipsMove(r, i, x) {
  if (r.g !== 8 || r.end || !x || x.board !== r.board) return
  if (r.phase === 'rest') {
    if (x.deal === true && i === 0) lipsBoard(r)
    return
  }
  const t = r.team[i]
  const c = r.crews[t]
  if (typeof x.word === 'string') {
    if (i !== r.giver[t] || x.n !== c.n) return
    const word = lipsClean(x.word)
    const wrong = lipsWrong(r, word)
    if (wrong) return wrong
    if (r.said[t].includes(word)) return 'That clue has been used.'
    if (!Number.isInteger(x.count) || x.count < 1 || x.count > 4)
      return 'Pick a number from 1 to 4.'
    if (c.state === 'clue') lipsSay(r, t, { word, count: x.count })
    else c.queue = { word, count: x.count }
  } else if ('vote' in x) {
    // A tap meant for the last clue must not count for this one.
    if (c.state !== 'guess' || x.n !== c.n || x.got !== c.got) return
    if (!lipsGuessers(r, t).includes(i)) return
    const v = x.vote
    if (v === null) delete c.votes[i]
    else if (Number.isInteger(v) && (v === lipsPass || r.opened[v] === null))
      c.votes[i] = v
    else return
    // Solo, the guests listen to you.
    if (r.practice && v !== null) c.bot = lipsAfter(lipsBetween(0.7, 1.2))
    lipsCount(r, t)
  }
  lipsClock(r)
}

// The guests in solo practice. They know which everyday words go together.
function lipsBotMove(r, t) {
  const c = r.crews[t]
  c.bot = null
  if (c.state === 'clue') return lipsSay(r, t, lipsBotClue(r, t))
  const crew = lipsGuessers(r, t)
  const mine = crew.includes(0) ? c.votes[0] : undefined
  // Give a human a fair chance to go first.
  if (crew.includes(0) && mine == null && c.until > lipsAfter(5)) {
    c.bot = c.until - 4500
    return
  }
  c.plan ??= {}
  const key = c.n + '.' + c.got
  if (c.plan.key !== key) c.plan = { key, v: lipsBotPick(r, t) }
  if (c.plan.v !== lipsPass && r.opened[c.plan.v] != null)
    c.plan.v = lipsBotPick(r, t)
  const v = mine ?? c.plan.v
  const next = crew.find((j) => lipsBot(r, j) && c.votes[j] !== v)
  if (next == null) return
  c.votes[next] = v
  c.bot = lipsAfter(lipsBetween(0.7, 1.5))
  lipsCount(r, t)
}
function lipsBotClue(r, t) {
  const own = lipsHidden(r, t)
  const has = (k, tag) => lipsTags[r.cards[k]].includes(tag)
  const fair = (tag) => !lipsWrong(r, tag) && !r.said[t].includes(tag)
  const others = indices(r.cards).filter(
    (k) => r.opened[k] == null && r.colors[k] !== t,
  )
  const ideas = [...new Set(own.flatMap((k) => lipsTags[r.cards[k]]))]
    .filter(fair)
    .map((word) => {
      const count = own.filter((k) => has(k, word)).length
      const risk = others.filter((k) => has(k, word)).length
      return { word, count: Math.min(4, count), worth: count - 2 * risk }
    })
  if (!ideas.length) return { word: 'WHATEVER', count: 1 }
  const best = Math.max(...ideas.map((idea) => idea.worth))
  const { word, count } = pick(ideas.filter((idea) => idea.worth === best))
  return { word, count }
}
function lipsBotPick(r, t) {
  const c = r.crews[t]
  const shut = indices(r.cards).filter((k) => r.opened[k] == null)
  const fits = shut.filter((k) => lipsTags[r.cards[k]].includes(c.clue.word))
  if (c.got >= c.clue.count && !(fits.length && Math.random() < 0.5))
    return lipsPass
  // Now and then somebody has a strange idea.
  if (fits.length && Math.random() < 0.85) return pick(fits)
  // They can't follow every clue you type, so they get lucky instead.
  const human = r.giver[t] === 0
  if (human && Math.random() < 0.75) return pick(lipsHidden(r, t))
  return (
    pick(shut.filter((k) => r.colors[k] !== lipsBomb || rand(4) === 0)) ??
    lipsPass
  )
}

// Only a clue giver gets the colors, until the board is over.
function lipsView(r, i, s) {
  for (const name of ['colors', 'knows', 'order', 'said', 'house', 'lipsDeck'])
    delete s[name]
  const giver = i >= 0 && r.giver.includes(i)
  if (giver || r.phase === 'rest') s.colors = r.colors
  s.shown = r.cards.map((_, k) => (r.opened[k] == null ? null : r.colors[k]))
  s.canGuess = i >= 0 && lipsGuessers(r, r.team[i]).includes(i)
  s.remaining = [0, 1].map((t) => lipsHidden(r, t).length)
  s.coop = lipsHouse(r)
  delete s.tab
  s.lipsDrinks = r.rules.lipsDrinks
  if (r.phase === 'rest' && i >= 0) {
    if (r.last.bombShot && r.team[i] !== r.last.winner)
      s.roundDrinks = { shots: 1 }
    else if (r.tab[i]) s.roundDrinks = { sips: r.tab[i] }
  }
  // Rivals and the TV see progress, never another team's clue, vote,
  // prewritten clue, bot strategy or identities of unexposed cards.
  s.crews = r.crews.map(
    ({ state, until, secs, clue, got, votes, n, fuse, lead, queue }, t) => ({
      state,
      until,
      secs,
      ...(i >= 0 && r.team[i] === t ? { clue, got, votes, n, fuse, lead } : {}),
      ...(r.giver[t] === i && i >= 0 ? { queue } : {}),
    }),
  )
}

function lipsResume(r, delay) {
  r.until += delay
  if (r.house != null) r.house += delay
  for (const c of r.crews)
    for (const key of ['until', 'fuse', 'bot'])
      if (c[key] != null) c[key] += delay
  lipsClock(r)
}
