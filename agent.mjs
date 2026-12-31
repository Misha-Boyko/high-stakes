// Double Agent. Two crews play live teamwork games to drill a vault, and a mole
// can choke on purpose. The build puts this file in front of worker.mjs, which
// supplies rand, pick and indices. The games themselves live in arcade.js.
//
// A match moves through phases. Each one ends when everybody has finished or
// when its time runs out:
// warmup > role > six jobs of (pick > play > reveal > [drink]) > accuse > end
// The host can turn moles off. Then it's only the games, with no warm-up, roles,
// captains or accusing.
const agentPay = { win: 300, tie: 150, name: 200, wrong: 100, mole: 600 }
const agentSeconds = { role: 25, pick: 16, reveal: 7, accuse: 30 }
// How long each arcade game runs, in the order arcade.js lists them.
const arcadeSeconds = [
  // The flat games in arcade.js.
  16, 20, 17, 20, 19, 18, 18, 15, 20, 18, 18, 18,
  // rooftop, shootout, wingsuit, balance, mech, brawl, grapple, getaway
  28, 28, 24, 22, 22, 24, 24, 25,
]
// A match has four 3D games, one flat game and the finale.
// The parkour run is both the warm-up and the finale.
const agentParkour = 12
const agent3d = [13, 14, 15, 16, 17, 18, 19]
const agentFlat = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
// A match plays six of them.
const agentJobs = 6
// Phones finish on their own clocks. Leave a moment for results to arrive.
const agentGrace = 4
const agentCrew = (r, t) => r.order.filter((j) => r.team[j] === t)
// Two missed games in a row means a dead phone. Play on without it until the
// player finishes a game again.
const agentAway = (r, j) => r.idle[j] >= 2
const agentActive = (r, t) => agentCrew(r, t).filter((j) => !agentAway(r, j))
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
  r.job = -1
  r.drillers = [null, null]
  r.weight = r.rules.driller
  // A rematch starts with the games the room has not just played.
  const played = r.lineup ?? []
  const fresh = (list) =>
    agentShuffle(list.slice()).sort(
      (a, b) => played.includes(a) - played.includes(b),
    )
  const deep = fresh(agent3d).slice(0, agentJobs - 2)
  const flat = fresh(agentFlat).slice(0, agentJobs - 1 - deep.length)
  r.lineup = [...agentShuffle([...deep, ...flat]), agentParkour]
  r.warm = null
  r.step = 0
  if (!r.rules.mole) return agentNextJob(r)
  // Everyone warms up on the finale, before anybody has a reason to miss.
  // That puts an honest score on record for the job worth double.
  r.finale = r.lineup[agentJobs - 1]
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
    const drilling = r.drillers.includes(j)
    const choke =
      phase === 'play' &&
      isMole(r, j) &&
      Math.random() < (drilling ? 0.75 : 0.25)
    return Math.round(choke ? 5 + rand(30) : 50 + rand(50)) / 100
  })
}
function agentNextJob(r) {
  r.job++
  if (r.job >= agentJobs)
    return r.rules.mole ? agentPhase(r, 'accuse') : agentFinish(r)
  r.k = r.lineup[r.job]
  r.drillers = [null, null]
  // Without moles, just show the next game for a moment.
  if (!r.rules.mole) return agentPhase(r, 'pick', 8)
  // Skip a missing captain so a dead phone never stalls its crew.
  r.captains = [0, 1].map((t) => {
    const crew = agentCrew(r, t)
    const turn = crew.map((_, k) => crew[(r.job + k) % crew.length])
    return turn.find((j) => !agentAway(r, j)) ?? turn[0]
  })
  agentPhase(r, 'pick')
  for (const t of [0, 1])
    if (agentBot(r, r.captains[t])) r.drillers[t] = pick(agentChoices(r, t))
}
// Nobody drills twice in a row, unless that leaves the captain no choice.
function agentChoices(r, t) {
  const crew = agentActive(r, t)
  const last = r.history.at(-1)?.drillers[t]
  const fresh = crew.filter((j) => j !== last)
  if (agentCrew(r, t).length > 2 && fresh.length) return fresh
  return crew.length ? crew : agentCrew(r, t)
}
const wholeNumber = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
function agentResult(v) {
  if (!v || typeof v !== 'object') return null
  const { score, n, of, crew } = v
  return [score, crew].every((n) => wholeNumber(n, 100)) &&
    [n, of].every((n) => wholeNumber(n, 999))
    ? { score, n, of, crew }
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
        crew: Math.round(r.bots[j] * 100),
      }
    const away = !v && agentAway(r, j)
    r.idle[j] = v ? 0 : r.idle[j] + 1
    return v
      ? { score: v.score, n: v.n, of: v.of, crew: v.crew, away: false }
      : { score: 0, n: null, of: 0, crew: null, away }
  })
}
// Every phone works out the shared part of a game for itself. They can differ
// by a hair, so take the middle report of the crew.
function agentCrewScore(r, results, t) {
  const seen = agentCrew(r, t)
    .map((j) => results[j].crew)
    .filter((n) => n != null)
    .sort((a, b) => a - b)
  if (!seen.length) return 0
  const half = (seen.length - 1) / 2
  return Math.round((seen[Math.floor(half)] + seen[Math.ceil(half)]) / 2)
}
function agentSettleJob(r) {
  const results = agentResults(r)
  const boost = r.job === agentJobs - 1 ? 2 : 1
  const gains = [0, 1].map((t) => boost * agentCrewScore(r, results, t))
  r.depth = r.depth.map((d, t) => d + gains[t])
  const drinks = agentDrinks(r, results, gains, boost)
  r.history.push({
    k: r.k,
    drillers: r.drillers,
    results,
    gains,
    boost,
    drinks,
  })
  const extra = drinks ? 0 : r.rules.talkSeconds
  agentPhase(r, 'reveal', agentSeconds.reveal + extra)
}
// The crew that got out-drilled drinks, and so does the worst score of all.
// A Driller who carried the winning crew hands sips out.
function agentDrinks(r, results, gains, boost) {
  const size = r.rules.agentDrinks * boost
  if (!size) return null
  const loser = gains[0] === gains[1] ? -1 : +(gains[1] < gains[0])
  const here = indices(r.p).filter((j) => !results[j].away)
  const low = Math.min(...here.map((j) => results[j].score))
  const worst = here.filter((j) => results[j].score === low)
  const sips = r.p.map((_, j) =>
    here.includes(j)
      ? size *
        (+(r.team[j] === loser) + +(worst.length < 3 && worst.includes(j)))
      : 0,
  )
  // Without a Driller, the winning crew's best player gives.
  const best = here
    .filter((j) => r.team[j] === 1 - loser)
    .sort((a, b) => results[b].score - results[a].score)[0]
  const star =
    loser < 0 ? null : r.rules.mole ? r.drillers[1 - loser] : (best ?? null)
  const give = star != null && results[star].score >= 75 ? star : null
  sips.forEach((n, j) => (r.sips[j] += n))
  return {
    sips,
    loser,
    worst: worst.length < 3 ? worst : [],
    give,
    amount: 2 * size,
  }
}
function agentFinish(r) {
  const named = r.p.map((_, j) => (r.rules.mole ? r.acts[j] : null) ?? null)
  for (const j of indices(r.p)) {
    if (!agentBot(r, j) || !r.rules.mole) continue
    // Guests suspect whoever has scored worst while drilling.
    const doubt = (i) =>
      Math.random() * 60 +
      r.history.reduce(
        (sum, h) =>
          sum + (h.drillers.includes(i) ? 100 - h.results[i].score : 0),
        0,
      )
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
  } else if (r.phase === 'pick') {
    if (r.rules.mole)
      r.drillers = r.drillers.map((j, t) => j ?? pick(agentChoices(r, t)))
    agentGame(r, 'play', 5)
  } else if (r.phase === 'play') agentSettleJob(r)
  else if (r.phase === 'reveal' && r.history.at(-1).drinks)
    agentPhase(r, 'drink', r.rules.talkSeconds)
  else if (r.phase === 'accuse') agentFinish(r)
  else agentNextJob(r)
}
// Every move names the step it was made for, so a late one is ignored.
function agentMove(r, i, x) {
  if (r.g !== 6 || r.end || !x || x.step !== r.step) return
  const { v } = x
  const t = r.team[i]
  if (r.phase === 'pick' && r.rules.mole) {
    const captain = i === r.captains[t] && r.drillers[t] == null
    if (captain) {
      if (!agentChoices(r, t).includes(v)) return
      r.drillers[t] = v
    } else if (!r.practice || v !== true) return
    // In solo play, wait until the player has seen how the next game works.
    if (r.drillers.every((j) => j != null)) agentAdvance(r)
    return
  }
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
  s.away = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = Object.keys(r.acts).map(Number)
  s.total = s.locked.length
  s.moleOn = !!r.rules.mole
  if (r.phase === 'pick' && r.rules.mole)
    s.choices = [0, 1].map((t) => agentChoices(r, t))
  if (i < 0) return
  s.mine = r.acts[i] == null ? null : r.phase === 'accuse' ? r.acts[i] : true
  if (s.moleOn && r.phase !== 'warmup' && !r.end) s.mole = isMole(r, i)
  if (r.practice && ['warmup', 'play'].includes(r.phase)) s.bots = r.bots
}

// Live movement. Each phone writes a short trail of its own to its own row and
// reads everybody else's, so seven phones never fight over the room's row.
// A trail is a list of [ms, x, y, state, count, hits, z].
const liveCode = (code, i) => code + '~' + i
function liveTrail(x) {
  if (!Array.isArray(x) || !x.length || x.length > 8) return null
  const fits = (s) =>
    Array.isArray(s) &&
    s.length === 7 &&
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
