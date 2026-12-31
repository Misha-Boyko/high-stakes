// Double Agent. Two crews play quick live games to win the race to a vault, and
// a mole can choke on purpose. Everyone scores for themselves: your own points
// put you on the leaderboard, and a crew scores the average of its players. The
// build puts this file in front of worker.mjs, which supplies rand, pick and
// indices. The games themselves live in arcade.js.
//
// A match moves through phases. Each one ends when everybody has finished or
// when its time runs out:
// warmup > role > jobs of (next > play > reveal > [drink]) > accuse > end
// The host can turn moles off. Then it's only the games, with no warm-up, roles
// or accusing.
const agentPay = { win: 200, tie: 100, name: 200, wrong: 100, mole: 600 }
// The top of the leaderboard gets paid too, whichever crew they were on.
const agentPodium = [300, 200, 100]
const agentSeconds = { role: 25, next: 12, reveal: 11, accuse: 30 }
// How long each arcade game may run, in the order arcade.js lists them. Most
// typing and puzzle games end sooner, when only one player is left standing.
const arcadeSeconds = [
  // rooftop, shootout, wingsuit, mech, brawl, grapple
  45, 44, 42, 45, 42, 42,
  // hot potato
  100,
  // copy cat, split the steak, split the pitcher, shape up, plug the hole
  80, 90, 85, 85, 75,
  // pizza night, just the tip
  95, 75,
  // kicked out, keep it up
  90, 90,
  // dodgeball, belly bump, word war, beer pong
  80, 80, 80, 80,
]
// The parkour run is both the warm-up and the finale.
const agentParkour = 0
const agent3d = [1, 2, 3, 4, 5]
// Every match has Hot Potato, a cutting game, two duels with the other crew, a
// wild card and the finale.
const agentPotato = 6
const agentDuels = [16, 17, 18, 19]
const agentCuts = [8, 12]
const agentWild = [...agent3d, 7, 9, 10, 11, 13, 14, 15]
// The most sips one game can hand out, and what the top score adds.
const agentMugs = 2
const agentStarMugs = 2
// Phones finish on their own clocks. Leave a moment for results to arrive.
const agentGrace = 4
const agentCrew = (r, t) => r.order.filter((j) => r.team[j] === t)
// Two missed games in a row means a dead phone. Play on without it until the
// player finishes a game again.
const agentAway = (r, j) => r.idle[j] >= 2
const agentBot = (r, j) => r.practice && j !== 0
const isMole = (r, j) => r.moles.includes(j)
function agentShuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function setupAgent(r) {
  const seats = indices(r.p)
  r.order = agentShuffle(seats.slice())
  r.team = []
  const flip = rand(2)
  r.order.forEach((j, k) => (r.team[j] = (k + flip) % 2))
  // A guaranteed mole on a crew of two would be obvious to the other player.
  r.sureMoles = seats.length >= 6
  r.moles = [0, 1].flatMap((t) =>
    r.rules.mole && (r.sureMoles || Math.random() < 0.6)
      ? [pick(agentCrew(r, t))]
      : [],
  )
  r.idle = seats.map(() => 0)
  r.depth = [0, 0]
  r.history = []
  r.sips = seats.map(() => 0)
  r.points = seats.map(() => 0)
  r.stash = seats.map(() => 0)
  r.job = -1
  // A rematch starts with the games the room has not just played.
  const played = r.lineup ?? []
  const fresh = (list) =>
    agentShuffle(list.slice()).sort(
      (a, b) => played.includes(a) - played.includes(b),
    )
  const games = [
    agentPotato,
    // A first match gets the steak.
    played.length ? fresh(agentCuts)[0] : agentCuts[0],
    ...fresh(agentDuels).slice(0, 2),
    fresh(agentWild)[0],
  ]
  // The host can pick the minigames instead, even a single one. They come in
  // the order they were picked.
  const { minigames } = r.rules
  r.lineup = minigames.length
    ? minigames
    : [...agentShuffle(games), agentParkour]
  r.warm = null
  r.step = 0
  if (!r.rules.mole) return agentNextJob(r)
  // Everyone warms up on the finale, before anybody has a reason to miss.
  // That puts an honest score on record for the job worth double.
  r.finale = r.lineup.at(-1)
  r.k = r.finale
  agentGame(r, 'warmup', 8)
}
function agentPhase(r, phase, seconds = agentSeconds[phase]) {
  r.phase = phase
  r.step++
  r.acts = {}
  r.voteSeconds = seconds
  r.voteDeadline = Date.now() + seconds * 1000
}
// Every phone builds the same course from the seed and starts it together.
function agentGame(r, phase, lead) {
  r.lead = lead
  r.secs = arcadeSeconds[r.k]
  r.seed = 1 + rand(2 ** 31)
  agentPhase(r, phase, lead + r.secs + agentGrace)
  if (!r.practice) return
  r.bots = indices(r.p).map((j) => {
    const choke = phase === 'play' && isMole(r, j) && Math.random() < 0.4
    return Math.round(choke ? 5 + rand(30) : 50 + rand(50)) / 100
  })
}
function agentNextJob(r) {
  r.job++
  if (r.job >= r.lineup.length)
    return r.rules.mole ? agentPhase(r, 'accuse') : agentFinish(r)
  r.k = r.lineup[r.job]
  agentPhase(r, 'next')
}
const wholeNumber = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
function agentResult(v) {
  if (!v || typeof v !== 'object') return null
  const { score, n, of, beers = 0 } = v
  return wholeNumber(score, 100) &&
    [n, of].every((n) => wholeNumber(n, 999)) &&
    wholeNumber(beers, agentMugs)
    ? { score, n, of, beers }
    : null
}
function agentResults(r) {
  return r.p.map((_, j) => {
    let v = r.acts[j] ?? null
    // The solo phone also played the guests, so everyone saw these results.
    if (agentBot(r, j))
      v = agentResult(r.acts[0]?.bots?.[j]) ?? {
        score: Math.round(r.bots[j] * 100),
        n: 0,
        of: 0,
        beers: 0,
      }
    const away = !v && agentAway(r, j)
    r.idle[j] = v ? 0 : r.idle[j] + 1
    return v
      ? { score: v.score, n: v.n, of: v.of, beers: v.beers, away: false }
      : { score: 0, n: null, of: 0, beers: 0, away }
  })
}
// A crew scores the average of its players. A dead phone doesn't count.
function agentCrewScore(r, results, t) {
  const here = agentCrew(r, t).filter((j) => !results[j].away)
  const sum = here.reduce((sum, j) => sum + results[j].score, 0)
  return Math.round(sum / (here.length || 1))
}
function agentSettleJob(r) {
  const results = agentResults(r)
  const boost = r.job && r.job === r.lineup.length - 1 ? 2 : 1
  const gains = [0, 1].map((t) => boost * agentCrewScore(r, results, t))
  r.depth = r.depth.map((d, t) => d + gains[t])
  const before = agentRanks(r.points)
  r.points = r.points.map((n, j) => n + boost * results[j].score)
  const drinks = agentDrinks(r, results, gains, boost)
  r.history.push({
    k: r.k,
    results,
    before,
    gains,
    boost,
    drinks,
  })
  const extra = drinks ? 0 : r.rules.talkSeconds
  agentPhase(r, 'reveal', agentSeconds.reveal + extra)
}
// The losing crew drinks, and so does the worst score of all. Whoever grabbed
// beers in the game, or topped it, gets sips to hand out.
function agentDrinks(r, results, gains, boost) {
  const size = r.rules.agentDrinks * boost
  if (!size) return null
  const loser = gains[0] === gains[1] ? -1 : +(gains[1] < gains[0])
  const here = indices(r.p).filter((j) => !results[j].away)
  const scores = here.map((j) => results[j].score)
  // A big tie singles nobody out.
  const only = (score) => {
    const list = here.filter((j) => results[j].score === score)
    return list.length < 3 ? list : []
  }
  const worst = only(Math.min(...scores))
  const best = Math.max(...scores)
  const stars = best > 0 ? only(best).filter((j) => !worst.includes(j)) : []
  const sips = r.p.map((_, j) =>
    here.includes(j) ? size * (+(r.team[j] === loser) + +worst.includes(j)) : 0,
  )
  sips.forEach((n, j) => (r.sips[j] += n))
  const won = r.p.map(
    (_, j) =>
      r.rules.agentDrinks *
      (results[j].beers + (stars.includes(j) ? agentStarMugs : 0)),
  )
  won.forEach((n, j) => (r.stash[j] += n))
  return { sips, loser, worst, stars, won, given: [] }
}
// Hand one sip to somebody. It says how many were left, so a repeat after a
// dropped connection never pours twice.
function agentGive(r, i, to, left) {
  if (!Number.isInteger(to) || !r.p[to] || to === i) return
  if (r.stash[i] < 1 || r.stash[i] !== left) return
  const { drinks } = r.history.at(-1)
  r.stash[i]--
  r.sips[to]++
  drinks.sips[to]++
  drinks.given.push([i, to])
}
// Where everybody stands. Equal points share a place.
const agentRanks = (points) =>
  points.map((n) => points.filter((other) => other > n).length)
function agentFinish(r) {
  const named = r.p.map((_, j) => (r.rules.mole ? r.acts[j] : null) ?? null)
  for (const j of indices(r.p)) {
    if (!agentBot(r, j) || !r.rules.mole) continue
    // Guests suspect whoever has scored worst.
    const doubt = (i) => Math.random() * 100 - r.points[i]
    named[j] = agentCrew(r, r.team[j])
      .filter((i) => i !== j)
      .map((i) => [doubt(i), i])
      .sort((a, b) => b[0] - a[0])[0][1]
  }
  const [a, b] = r.depth
  const winner = a === b ? -1 : +(b > a)
  const pay = r.p.map(() => 0)
  const sips = r.p.map(() => 0)
  const caught = []
  for (const t of [0, 1]) {
    const crew = agentCrew(r, t)
    const mole = crew.find((j) => isMole(r, j)) ?? null
    const loyal = crew.filter((j) => j !== mole)
    for (const j of loyal) {
      pay[j] += winner === t ? agentPay.win : winner < 0 ? agentPay.tie : 0
      if (named[j] == null) continue
      if (named[j] === (mole ?? -1)) pay[j] += agentPay.name
      else {
        pay[j] -= agentPay.wrong
        // Accusing a crew that had no mole costs a sip as well.
        if (mole == null) sips[j] = 1
        // Being terrible finally pays. The mole earns nothing from it.
        if (loyal.includes(named[j])) pay[named[j]] += agentPay.wrong
      }
    }
    if (mole == null) continue
    const votes = loyal.filter((j) => named[j] === mole).length
    if (votes > loyal.length / 2) {
      caught.push(mole)
      sips[mole] = 3
    } else {
      // A crew that got fooled drinks for it.
      for (const j of loyal) sips[j] = 2
      if (winner === 1 - t) pay[mole] += agentPay.mole
    }
  }
  agentRanks(r.points).forEach((rank, j) => {
    if (r.points[j] > 0) pay[j] += agentPodium[rank] ?? 0
  })
  r.score = r.score.map((v, j) => v + pay[j])
  const last = r.rules.agentDrinks
    ? sips.map((n) => n * r.rules.agentDrinks)
    : null
  last?.forEach((n, j) => (r.sips[j] += n))
  r.result = { winner, moles: r.moles, caught, named, pay, sips: last }
  r.phase = 'end'
  r.step++
  r.voteDeadline = null
  r.end = true
}
// Close the current phase, whether everyone finished or time ran out.
function agentAdvance(r) {
  if (r.end) return
  if (r.phase === 'warmup') {
    r.warm = agentResults(r)
    agentPhase(r, 'role')
  } else if (r.phase === 'next') agentGame(r, 'play', 5)
  else if (r.phase === 'play') agentSettleJob(r)
  else if (r.phase === 'reveal' && r.history.at(-1).drinks) {
    agentPhase(r, 'drink', r.rules.talkSeconds)
    for (const j of indices(r.p))
      while (agentBot(r, j) && r.stash[j])
        agentGive(r, j, pick(indices(r.p).filter((i) => i !== j)), r.stash[j])
  } else if (r.phase === 'accuse') agentFinish(r)
  else agentNextJob(r)
}
// Every move names the step it was made for, so a late one is ignored.
function agentMove(r, i, x) {
  if (r.g !== 6 || r.end || !x || x.step !== r.step) return
  const { v } = x
  const t = r.team[i]
  if (r.phase === 'drink' && v && typeof v === 'object')
    return agentGive(r, i, v.give, v.left)
  if (r.acts[i] != null) return
  if (r.phase === 'warmup' || r.phase === 'play') {
    // Nothing can be finished during the countdown.
    if (Date.now() < r.voteDeadline - (r.secs + agentGrace) * 1000) return
    const result = agentResult(v)
    if (!result) return
    r.acts[i] = result
    if (r.practice && Array.isArray(v.bots))
      r.acts[i].bots = r.p.map((_, j) => agentResult(v.bots[j]))
  } else if (r.phase === 'accuse') {
    const nobody = v === -1 && !r.sureMoles
    if (!nobody && (!Number.isInteger(v) || v === i || r.team[v] !== t)) return
    r.acts[i] = v
  } else r.acts[i] = true
  const waiting = indices(r.p).filter(
    (j) => r.acts[j] == null && !agentBot(r, j) && !agentAway(r, j),
  )
  if (!waiting.length) agentAdvance(r)
}
// Send each phone its own role, and nobody else's.
function agentView(r, i, s) {
  for (const name of ['moles', 'order', 'idle', 'acts', 'lineup', 'bots'])
    delete s[name]
  s.jobs = r.lineup.length
  s.away = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = Object.keys(r.acts).map(Number)
  s.total = s.locked.length
  s.moleOn = !!r.rules.mole
  s.beersOn = !!r.rules.agentDrinks
  if (i < 0) return
  s.mine = r.acts[i] == null ? null : r.phase === 'accuse' ? r.acts[i] : true
  if (s.moleOn && r.phase !== 'warmup' && !r.end) s.mole = isMole(r, i)
  if (r.practice && ['warmup', 'play'].includes(r.phase)) s.bots = r.bots
}

// Live movement. Each phone writes a short trail of its own to its own row and
// reads everybody else's, so seven phones never fight over the room's row.
// A trail is a list of [ms, x, y, state, count, hits, z, score].
const liveCode = (code, i) => code + '~' + i
function liveTrail(x) {
  if (!Array.isArray(x) || !x.length || x.length > 8) return null
  const fits = (s) =>
    Array.isArray(s) &&
    s.length === 8 &&
    s.every((n) => Number.isInteger(n) && Math.abs(n) < 2 ** 31)
  return x.every(fits) ? x : null
}
async function agentLive(db, code, key, x) {
  const room = await db
    .prepare('SELECT data FROM rooms WHERE code=?')
    .bind(String(code))
    .first()
  const r = room && JSON.parse(room.data)
  if (r?.g !== 6 || !['warmup', 'play'].includes(r.phase) || r.practice)
    return { step: r?.step ?? 0, live: {} }
  const i = r.p.findIndex((t) => t.key === key)
  const trail = x?.step === r.step ? liveTrail(x.trail) : null
  if (i >= 0 && trail)
    await db
      .prepare(
        'INSERT INTO rooms VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET data=excluded.data,touched=excluded.touched',
      )
      .bind(
        liveCode(r.code, i),
        0,
        JSON.stringify([r.session, r.step, trail]),
        Date.now(),
      )
      .run()
  const rows = await db
    .prepare(
      'SELECT json_group_object(code,data) AS live FROM rooms WHERE code BETWEEN ? AND ?',
    )
    .bind(liveCode(r.code, 0), liveCode(r.code, 9))
    .first()
  const live = {}
  for (const [id, data] of Object.entries(JSON.parse(rows?.live || '{}'))) {
    const [session, step, moves] = JSON.parse(data)
    const j = Number(id.split('~')[1])
    if (session === r.session && step === r.step && j !== i) live[j] = moves
  }
  return { step: r.step, live }
}
