// Minigames. Slots 0–6 are the original skill challenges and repair panels.
// The following slots share their simulation index with arcade.js, offset by seven.
const arcadeSeconds = [
  16, 20, 17, 20, 19, 18, 18, 15, 20, 18, 18, 18, 28, 20, 20,
]
const agentLead = 3
const crewGrace = 4
const digits = (n) =>
  Array.from({ length: n }, (_, k) => (k ? rand(10) : 1 + rand(9))).join('')
// Neighbors get different targets, so reading a friend's phone is no help.
function shuffledPanel(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}
const agentTasks = [
  { target: () => 15 + rand(71), seconds: () => 9 },
  { target: () => 5 + rand(4), seconds: () => 30 },
  { target: () => 14 + rand(17), seconds: () => 13 },
  { target: () => digits(7), seconds: () => 16 },
  { target: () => shuffledPanel([0, 1, 2, 3]), seconds: () => raceSeconds },
  {
    target: () =>
      shuffledPanel(
        pick([
          [2, 4, 6],
          [3, 4, 5],
          [2, 5, 5],
        ]),
      ),
    seconds: () => raceSeconds,
  },
  {
    target: () => shuffledPanel([1, 2, 3, 4, 5, 6, 7, 8, 9]),
    seconds: () => raceSeconds,
  },
]
function agentScore(k, target, v) {
  if (v == null) return 0
  if (k === 3) {
    const wrong = [...target].filter((d, i) => d !== v[i]).length
    return Math.max(0, 100 - 25 * wrong)
  }
  const cost = [4, 60, 12][k]
  return Math.max(0, Math.round(100 - cost * Math.abs(v - target)))
}
function agentValue(k, v) {
  if (k === 3) return typeof v === 'string' && /^\d{1,7}$/.test(v) ? v : null
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null
  if (k === 2) return Number.isInteger(v) && v < 1000 ? v : null
  return Math.min(k ? 60 : 100, Math.round(v * 10) / 10)
}
const agentCrew = (r, t) => r.order.filter((j) => r.team[j] === t)
// Two missed jobs in a row means a dead phone. Play on without it until the
// player answers again.
const agentAway = (r, j) => r.idle[j] >= 2
const agentBot = (r, j) => r.practice && j !== 0
function agentGuess(k, target) {
  const spread = Math.random() + Math.random() - 1
  if (k === 3) {
    const wrong = rand(3)
    const at = indices([...target]).sort(() => Math.random() - 0.5)
    return [...target]
      .map((d, i) => (at.indexOf(i) < wrong ? String((+d + 1) % 10) : d))
      .join('')
  }
  return agentValue(
    k,
    k === 2
      ? Math.max(1, Math.round(target + spread * 6))
      : Math.max(0, target + spread * (k ? 1.3 : 18)),
  )
}
function elapsedRace(r) {
  return Math.max(
    0,
    (r.pausedAt ?? Date.now()) - r.voteDeadline + raceSeconds * 1000,
  )
}
// Accept extensions of a previous attempt, including after a reconnect.
// Earlier packets can never clear a mistake.
function agentRaceMove(r, i, v) {
  const prev = r.runs[i]?.taps ?? []
  if (
    !Array.isArray(v?.taps) ||
    v.taps.length > 160 ||
    prev.some((t, n) => v.taps[n] !== t)
  )
    return
  const board = raceRead(r.k, r.targets[i], v.taps)
  if (!board) return
  const complete = board.done === board.max
  r.runs[i] = {
    taps: v.taps,
    progress: board.done / board.max,
    faults: board.faults,
    time: complete ? elapsedRace(r) : null,
  }
  if (complete) r.acts[i] = true
}
function crewAverage(r, t, values) {
  const active = agentCrew(r, t)
    .map((j) => values[j])
    .filter((v) => v != null)
  return active.length ? active.reduce((a, b) => a + b, 0) / active.length : 0
}
// Fast-forward the last part of a solo race once the player finishes.
// Scoring still uses the original times. Live rooms run in real time.
function botClock(r) {
  const ms = elapsedRace(r)
  const finish = r.runs[0]?.time
  return finish == null ? ms : ms + 5 * Math.max(0, ms - finish)
}
function botsRacing(r) {
  if (!r.practice || r.phase !== 'play' || !isRace(r.k) || r.acts[0] == null)
    return false
  const elapsed = botClock(r)
  return indices(r.p).some((j) => agentBot(r, j) && elapsed < r.runs[j].time)
}
function raceProgress(r) {
  const elapsed = r.practice ? botClock(r) : elapsedRace(r)
  const shares = indices(r.p).map((j) => {
    if (agentBot(r, j)) return Math.min(1, elapsed / r.runs[j].time)
    return r.runs[j]?.progress ?? (agentAway(r, j) ? null : 0)
  })
  return [0, 1].map((t) => Math.round(100 * crewAverage(r, t, shares)))
}
function raceResult(r, j) {
  const attempt = r.runs[j]
  const active = attempt?.taps?.length > 0 || agentBot(r, j)
  const away = !active && agentAway(r, j)
  r.idle[j] = active ? 0 : r.idle[j] + 1
  const seconds = (attempt?.time ?? raceSeconds * 1000) / 1000
  const progress = agentBot(r, j) ? 1 : (attempt?.progress ?? 0)
  const score = Math.max(
    0,
    progress * (100 - 4 * seconds) - 3 * (attempt?.faults ?? 0),
  )
  return { v: active ? true : null, away, score }
}

// Scores belong to teams. A win earns one flag and a tie earns neither side a flag.
function setupAgent(r) {
  r.order = shuffledPanel(indices(r.p))
  const first = rand(2)
  r.team = []
  r.order.forEach((j, i) => (r.team[j] = (first + i) % 2))
  r.idle = r.p.map(() => 0)
  r.wins = [0, 0]
  r.history = []
  r.step = 0
  r.crewVersion = 1
  r.crewRounds = r.rules.crewRounds
  r.crewDrinks = r.rules.crewDrinks
  r.flatOnly = false
  r.lineup = []
  r.sippers = []
  if (r.practice && r.tour) {
    r.lineup = indices(arcadeSeconds)
      .slice(0, r.tour)
      .map((k) => k + 7)
    r.crewRounds = r.lineup.length
    return crewBrief(r)
  }
  const games = indices([...agentTasks, ...arcadeSeconds])
  const mix = r.rules.crewMix
  const pool = games.filter((k) => mix === 0 || (mix === 1 ? k < 19 : k >= 19))
  if (pool.includes(r.rules.crewPick)) r.lineup.push(r.rules.crewPick)
  // Mix the new team games with one classic and a 3D race in longer sets.
  const recent = r.recentRaces ?? []
  const add = (list) => {
    const unused = list.filter((k) => !r.lineup.includes(k))
    const fresh = unused.filter((k) => !recent.includes(k))
    if (unused.length) r.lineup.push(pick(fresh.length ? fresh : unused))
  }
  if (!r.lineup.length) add(pool.filter((k) => k >= 7))
  if (r.crewRounds >= 3 && mix === 0 && r.lineup[0] < 19)
    add(pool.filter((k) => k >= 19))
  if (r.crewRounds >= 5 && mix !== 2 && r.lineup[0] >= 7)
    add(pool.filter((k) => k < 7))
  while (r.lineup.length < r.crewRounds) add(pool)
  r.recentRaces = [...r.lineup]
  crewBrief(r)
}
function crewPhase(r, phase, seconds) {
  r.phase = phase
  r.step++
  r.acts = {}
  r.voteSeconds = seconds
  r.voteDeadline = seconds ? Date.now() + seconds * 1000 : null
}
function crewBrief(r) {
  r.job = r.history.length
  r.k = r.lineup[r.job]
  r.secs = r.k < 7 ? agentTasks[r.k].seconds() : arcadeSeconds[r.k - 7]
  r.seed = 1 + rand(2 ** 30)
  crewPhase(r, 'brief', r.practice ? 0 : 25)
}
// A phone that cannot render WebGL switches the whole room to the same 2D
// course before the countdown. No one has to sit out a 3D-only set.
function crewFallback(r) {
  r.flatOnly = true
  const pool = shuffledPanel(
    indices(arcadeSeconds)
      .slice(0, 12)
      .map((i) => i + 7)
      .filter((k) => !r.lineup.includes(k)),
  )
  for (let n = r.job; n < r.lineup.length; n++)
    if (r.lineup[n] >= 19) r.lineup[n] = pool.pop()
  r.recentRaces = [...r.lineup]
  crewBrief(r)
}
function crewStart(r) {
  r.sippers = []
  if (r.k < 7) r.targets = r.p.map(() => agentTasks[r.k].target())
  if (isRace(r.k)) {
    r.runs = {}
    if (r.practice)
      for (const i of indices(r.p).slice(1))
        r.runs[i] = { time: 3600 + rand(6800), faults: rand(3) }
  } else if (r.k >= 7 && r.practice) {
    r.bots = indices(r.p).map(() => 0.58 + rand(37) / 100)
  }
  crewPhase(r, 'play', agentLead + r.secs + (r.k >= 7 ? crewGrace : 0))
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
  const arcade = r.k >= 7
  const results = r.p.map((_, j) => {
    if (isRace(r.k)) return raceResult(r, j)
    let v = r.acts[j] ?? null
    if (agentBot(r, j))
      v = arcade
        ? (r.acts[0]?.teams?.[r.team[j]] ?? null)
        : agentGuess(r.k, r.targets[j])
    if (arcade && typeof v === 'object' && v != null) v = v.teams[r.team[j]]
    const away = v == null && agentAway(r, j)
    r.idle[j] = v == null ? r.idle[j] + 1 : 0
    return { v, away, score: arcade ? v : agentScore(r.k, r.targets[j], v) }
  })
  const gains = [0, 1].map((t) =>
    arcade
      ? crewMedian(
          agentCrew(r, t)
            .map((i) => results[i].score)
            .filter((n) => n != null),
        )
      : Math.round(
          crewAverage(
            r,
            t,
            results.map((x) => (x.away ? null : x.score)),
          ),
        ),
  )
  const winner = gains[0] === gains[1] ? -1 : +(gains[1] > gains[0])
  if (winner >= 0) r.wins[winner]++
  r.sippers =
    r.crewDrinks && winner >= 0
      ? agentCrew(r, 1 - winner).filter((i) => results[i].v != null)
      : []
  r.history.push({ k: r.k, gains, winner })
  recordTurn(
    r,
    null,
    'Race ' +
      (r.job + 1) +
      ' · Nuts ' +
      gains[0] +
      '% · Bolts ' +
      gains[1] +
      '%',
  )
  delete r.runs
  delete r.bots
  delete r.targets
  if (r.history.length < r.crewRounds) return crewBrief(r)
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
    if (v?.no3d === true && r.k >= 19) return crewFallback(r)
    if (v !== true) return
    r.acts[i] = true
  } else if (r.phase === 'play') {
    const elapsed =
      Date.now() - r.voteDeadline + (r.voteSeconds - agentLead) * 1000
    if (elapsed < 0) return
    if (r.k >= 7) {
      if (elapsed < r.secs * 1000) return
      const percent = (n) => Number.isInteger(n) && n >= 0 && n <= 100
      if (r.practice) {
        if (
          !Array.isArray(v?.teams) ||
          v.teams.length !== 2 ||
          !v.teams.every(percent)
        )
          return
        r.acts[i] = { teams: v.teams }
      } else {
        if (!percent(v?.crew)) return
        r.acts[i] = v.crew
      }
    } else if (isRace(r.k)) {
      agentRaceMove(r, i, v)
      if (r.acts[i] == null) return
    } else {
      const value = agentValue(r.k, v)
      if (value == null) return
      r.acts[i] = value
    }
  } else return
  const waiting = indices(r.p).some(
    (j) => r.acts[j] == null && !agentBot(r, j) && !agentAway(r, j),
  )
  if (!waiting && !botsRacing(r)) agentAdvance(r)
}
function agentView(r, i, s) {
  for (const name of [
    'order',
    'idle',
    'targets',
    'acts',
    'lineup',
    'runs',
    'recentRaces',
    'sippers',
  ])
    delete s[name]
  s.agentLead = agentLead
  s.idleSeats = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = r.phase === 'brief' ? Object.keys(r.acts).map(Number) : []
  s.total = s.locked.length
  const racing = r.phase === 'play' && isRace(r.k)
  if (racing) s.progress = raceProgress(r)
  if (i < 0) return
  s.jobSips = +r.sippers.includes(i)
  s.mine = r.acts[i] == null ? null : true
  if (r.targets) s.target = r.targets[i]
  if (racing) s.myTaps = r.runs[i]?.taps ?? []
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
    r.k < 7 ||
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
