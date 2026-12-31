// Keep the original room IDs. Arcade simulation indices start at zero.
const arcadeSeconds = [
  16, 20, 17, 20, 19, 18, 18, 15, 20, 18, 18, 18, 28, 20, 24, 40, 24, 20, 22,
  22, 24, 24, 25,
]
const agentLead = 3
const crewGrace = 4
const crewGames = miniOrder
function shuffledCrew(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}
const agentCrew = (r, t) => r.order.filter((j) => r.team[j] === t)
// Two missed jobs in a row means a dead phone. Play on without it until the
// player answers again.
const agentAway = (r, j) => r.idle[j] >= 2
const agentBot = (r, j) => r.practice && j !== 0
// Scores belong to teams. A win earns one flag and a tie earns neither side a flag.
function setupAgent(r) {
  r.order = shuffledCrew(indices(r.p))
  const first = rand(2)
  r.team = []
  r.order.forEach((j, i) => (r.team[j] = (first + i) % 2))
  r.idle = r.p.map(() => 0)
  r.wins = [0, 0]
  r.history = []
  r.step = 0
  r.crewVersion = 1
  r.crewDrinks = r.rules.crewDrinks
  r.flatOnly = false
  r.sippers = []
  if (r.practice && r.tour) {
    const list = botTours.find((games) => games.length === r.tour) ?? miniOrder
    r.lineup = [...list]
  } else if (r.practice) {
    r.lineup = [
      crewGames.includes(r.rules.crewPick) ? r.rules.crewPick : partyPicks[0],
    ]
  } else {
    // Build live rounds from an allowlist, including rematches from older rooms.
    r.lineup = shuffledCrew([...allowedPicks(r.rules.crewList)])
    const first = r.lineup.indexOf(r.rules.crewPick)
    if (first > 0) r.lineup.unshift(...r.lineup.splice(first, 1))
  }
  r.crewRounds = r.lineup.length
  r.recentRaces = [...r.lineup]
  crewBrief(r)
}
function crewPhase(r, phase, seconds) {
  delete r.knockoutClose
  r.phase = phase
  r.step++
  r.acts = {}
  r.voteSeconds = seconds
  r.voteDeadline = seconds ? Date.now() + seconds * 1000 : null
}
function crewBrief(r) {
  r.job = r.history.length
  r.k = r.lineup[r.job]
  r.secs = arcadeSeconds[r.k - 7]
  r.seed = 1 + rand(2 ** 30)
  crewPhase(r, 'brief', r.practice ? 0 : 25)
}
// A phone that cannot render WebGL switches the whole room to the same 2D
// course before the countdown. No one has to sit out a 3D-only set.
function crewFallback(r) {
  r.flatOnly = true
  // Preserve results and any compatible games the host selected. A 3D-only
  // room gets a playable replacement set even when every game needs WebGL.
  const played = r.lineup.slice(0, r.job)
  const pending = r.lineup.slice(r.job).filter((k) => !needs3D(k))
  if (!pending.length && !played.length) {
    const pool = r.practice ? [...phoneGames] : shuffledCrew([...phoneGames])
    pending.push(...pool.slice(0, r.lineup.length))
  }
  r.lineup = [...played, ...pending]
  r.crewRounds = r.lineup.length
  // A shortened run can share its length with a 3D tour. On replay,
  // choose a compatible tour regardless of how many games were completed.
  if (r.tour)
    r.tour = r.tour === miniOrder.length ? flatGames.length : phoneGames.length
  if (r.job >= r.crewRounds) return crewEnd(r)
  r.recentRaces = [...r.lineup]
  crewBrief(r)
}
function crewStart(r) {
  r.sippers = []
  if (r.practice) r.bots = indices(r.p).map(() => 0.58 + rand(37) / 100)
  crewPhase(r, 'play', agentLead + r.secs + crewGrace)
}
// Every live phone simulates the shared objective from the same course and
// teammate trails. Use the median of each side to absorb network jitter.
function crewMedian(numbers) {
  if (!numbers.length) return 0
  numbers.sort((a, b) => a - b)
  const half = (numbers.length - 1) / 2
  return Math.round((numbers[Math.floor(half)] + numbers[Math.ceil(half)]) / 2)
}
function agentSettleJob(r) {
  const results = r.p.map((_, j) => {
    const value = r.practice ? r.acts[0]?.teams?.[r.team[j]] : r.acts[j]
    r.idle[j] = value == null ? r.idle[j] + 1 : 0
    return value
  })
  const gains = [0, 1].map((t) =>
    crewMedian(
      agentCrew(r, t)
        .map((i) => results[i])
        .filter((n) => n != null),
    ),
  )
  const winner = gains[0] === gains[1] ? -1 : +(gains[1] > gains[0])
  if (winner >= 0) r.wins[winner]++
  r.sippers =
    r.crewDrinks && winner >= 0
      ? agentCrew(r, 1 - winner).filter((i) => results[i] != null)
      : []
  r.history.push({ k: r.k, gains, winner })
  recordTurn(
    r,
    null,
    'Round ' +
      (r.job + 1) +
      ' · Nuts ' +
      miniScore(r.k, gains[0]) +
      ' · Bolts ' +
      miniScore(r.k, gains[1]),
  )
  delete r.bots
  if (r.history.length < r.crewRounds) return crewBrief(r)
  crewEnd(r)
}
function crewEnd(r) {
  crewPhase(r, 'end', 0)
  r.end = true
  const [a, b] = r.wins
  r.result = { winner: a === b ? -1 : +(b > a) }
}
function agentAdvance(r) {
  if (r.phase === 'brief') crewStart(r)
  else if (r.phase === 'play') agentSettleJob(r)
}
function agentMove(r, i, x) {
  if (r.g !== 7 || r.end || x?.step !== r.step || r.acts[i] != null) return
  const v = x.v
  if (r.phase === 'brief') {
    if (v?.no3d === true && needs3D(r.k)) return crewFallback(r)
    if (v !== true) return
    r.acts[i] = true
  } else if (r.phase === 'play') {
    const elapsed =
      Date.now() - r.voteDeadline + (r.voteSeconds - agentLead) * 1000
    // Knockout ends on the last ring-out. Other games always run to time.
    if (elapsed < (r.k === 22 ? 6 : r.secs) * 1000) return
    const validScore = (n) =>
      Number.isInteger(n) && n >= 0 && n <= (r.k === 22 ? 4 : 100)
    if (r.practice) {
      if (
        !Array.isArray(v?.teams) ||
        v.teams.length !== 2 ||
        !v.teams.every(validScore)
      )
        return
      r.acts[i] = { teams: v.teams }
    } else {
      if (!validScore(v?.crew)) return
      r.acts[i] = v.crew
      // Don't leave everybody waiting for a disconnected phone after a win.
      if (r.k === 22 && Object.keys(r.acts).length > r.p.length / 2)
        r.knockoutClose ??= Date.now() + 2200
    }
  } else return
  const waiting = indices(r.p).some(
    (j) => r.acts[j] == null && !agentBot(r, j) && !agentAway(r, j),
  )
  if (!waiting) agentAdvance(r)
}
function agentView(r, i, s) {
  for (const name of [
    'order',
    'idle',
    'acts',
    'lineup',
    'recentRaces',
    'sippers',
  ])
    delete s[name]
  s.agentLead = agentLead
  s.idleSeats = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = r.phase === 'brief' ? Object.keys(r.acts).map(Number) : []
  s.total = s.locked.length
  if (i < 0) return
  s.jobSips = +r.sippers.includes(i)
  s.mine = r.acts[i] == null ? null : true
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
async function agentLive(db, { code, key, x, session: match, round: lap }) {
  const room = await db
    .prepare('SELECT data FROM rooms WHERE code=?')
    .bind(String(code))
    .first()
  const r = room && JSON.parse(room.data)
  if (
    r?.g !== 7 ||
    r.phase !== 'play' ||
    !crewGames.includes(r.k) ||
    r.practice ||
    r.pausedAt != null ||
    match !== r.session ||
    lap !== r.round ||
    Date.now() >= r.voteDeadline
  )
    return { step: r?.step ?? 0, live: {} }
  const i = r.p.findIndex((t) => t.key === key)
  const trail = x?.step === r.step ? liveTrail(x.trail) : null
  if (i < 0 && !x?.tv) return { step: r.step, live: {} }
  if (
    trail &&
    trail.some(
      (s, j) =>
        s[0] < 0 || s[0] > r.secs * 1000 + 20 || (j && s[0] <= trail[j - 1][0]),
    )
  )
    return { step: r.step, live: {} }

  if (i >= 0 && !x.tv && trail)
    await db
      .prepare(
        'INSERT INTO rooms VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET data=excluded.data,touched=excluded.touched',
      )
      .bind(
        liveCode(r.code, i),
        0,
        JSON.stringify([r.session, r.round, r.step, trail]),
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
    const [session, round, step, moves] = JSON.parse(data)
    const j = Number(id.split('~')[1])
    if (
      session === r.session &&
      round === r.round &&
      step === r.step &&
      (x?.tv || j !== i)
    )
      live[j] = moves
  }
  return { step: r.step, live }
}
