// Double Agent. Two crews race to drill a vault, and a mole can choke on
// purpose. The build puts this file in front of worker.mjs, which supplies
// rand, pick and indices.
//
// A game moves through phases. Each one ends when everybody has finished or
// when its time runs out:
// role > six jobs of ([choose] > pick > play > reveal) > accuse
const agentJobs = 6
const agentSeconds = { role: 25, choose: 12, pick: 15, accuse: 30 }
// Every phone counts down from the same moment before a job begins.
const agentLead = 4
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
const agentActive = (r, t) => agentCrew(r, t).filter((j) => !agentAway(r, j))
const agentBot = (r, j) => r.practice && j !== 0
const isMole = (r, j) => r.moles.includes(j)

function setupAgent(r) {
  const seats = indices(r.p)
  r.order = seats.slice()
  for (let i = r.order.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[r.order[i], r.order[j]] = [r.order[j], r.order[i]]
  }
  r.team = []
  const flip = rand(2)
  r.order.forEach((j, k) => (r.team[j] = (k + flip) % 2))
  // A guaranteed mole on a crew of two would be obvious to the other player.
  r.sureMoles = seats.length >= 6
  r.moles = [0, 1].flatMap((t) =>
    r.sureMoles || Math.random() < 0.6 ? [pick(agentCrew(r, t))] : [],
  )
  r.idle = seats.map(() => 0)
  r.depth = [0, 0]
  r.history = []
  r.job = -1
  r.k = null
  r.drillers = [null, null]
  r.weight = r.rules.driller
  // Everyone gets all three races. The trailing crew calls the final two jobs.
  r.lineup = [...shuffledPanel([4, 5, 6]), rand(4)]
  r.jams = {}
  r.step = 0
  agentPhase(r, 'role')
}
function agentPhase(r, phase, seconds = agentSeconds[phase]) {
  r.phase = phase
  r.step++
  r.acts = {}
  r.voteSeconds = seconds
  // Let a solo player read the briefing and debrief at their own pace.
  r.voteDeadline =
    r.practice && phase !== 'play' ? null : Date.now() + seconds * 1000
}
function agentNextJob(r) {
  r.job++
  if (r.job >= agentJobs) return agentPhase(r, 'accuse')
  r.drillers = [null, null]
  // Skip a missing captain so a dead phone never stalls its crew.
  r.captains = [0, 1].map((t) => {
    const crew = agentCrew(r, t)
    const turn = crew.map((_, k) => crew[(r.job + k) % crew.length])
    return turn.find((j) => !agentAway(r, j)) ?? turn[0]
  })
  if (r.job < 4) return agentPick(r, r.lineup[r.job])
  r.chooser = r.depth[0] === r.depth[1] ? rand(2) : +(r.depth[1] < r.depth[0])
  agentPhase(r, 'choose')
  if (agentBot(r, r.captains[r.chooser])) agentPick(r, rand(agentTasks.length))
}
function agentPick(r, k) {
  r.k = k
  agentPhase(r, 'pick')
  for (const t of [0, 1])
    if (agentBot(r, r.captains[t])) r.drillers[t] = pick(agentChoices(r, t))
  agentPicked(r)
}
// Nobody drills twice in a row, unless that leaves the captain no choice.
function agentChoices(r, t) {
  const crew = agentActive(r, t)
  const last = r.history.at(-1)?.drillers[t]
  const fresh = crew.filter((j) => j !== last)
  if (agentCrew(r, t).length > 2 && fresh.length) return fresh
  return crew.length ? crew : agentCrew(r, t)
}
function agentPicked(r) {
  if (r.drillers.some((j) => j == null)) return
  r.targets = r.p.map(() => agentTasks[r.k].target())
  if (isRace(r.k)) {
    r.jams ??= {}
    r.runs = {}
    if (r.practice)
      for (const j of indices(r.p).slice(1)) {
        r.runs[j] = { time: 3600 + rand(6800), faults: rand(3) }
        if (isMole(r, j) && r.jams[j] == null && (r.job === 2 || rand(4) === 0))
          r.jams[j] = r.job
      }
  }
  agentPhase(r, 'play', agentLead + agentTasks[r.k].seconds())
}
// Guests miss by a believable amount. A mole misses by more when it counts.
function agentGuess(k, target, choke) {
  const spread = (Math.random() + Math.random() - 1) * (choke ? 2.4 : 1)
  if (k === 3) {
    const wrong = rand(choke ? 5 : 3)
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
// Earlier packets can never clear a mistake or spend the jam twice.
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
  if (v.jam === true && isMole(r, i) && r.jams[i] == null) r.jams[i] = r.job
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
  let sum = 0,
    weight = 0
  for (const j of agentCrew(r, t)) {
    if (values[j] == null) continue
    const w = r.drillers[t] === j ? r.weight : 1
    sum += w * values[j]
    weight += w
  }
  return weight ? sum / weight : 0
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
function agentSettleJob(r) {
  const results = r.p.map((_, j) => {
    if (isRace(r.k)) return raceResult(r, j)
    let v = r.acts[j] ?? null
    if (agentBot(r, j)) {
      const drilling = r.drillers.includes(j)
      const choke = isMole(r, j) && Math.random() < (drilling ? 0.75 : 0.25)
      v = agentGuess(r.k, r.targets[j], choke)
    }
    const away = v == null && agentAway(r, j)
    r.idle[j] = v == null ? r.idle[j] + 1 : 0
    const target = r.targets[j]
    return { v, target, away, score: agentScore(r.k, target, v) }
  })
  const boost = r.job === agentJobs - 1 ? 2 : 1
  const gains = [0, 1].map((t) => {
    const average = crewAverage(
      r,
      t,
      results.map((x) => (x.away ? null : x.score)),
    )
    const slowed =
      isRace(r.k) && agentCrew(r, t).some((j) => r.jams[j] === r.job)
    // A jam costs the crew 1.5 seconds and looks like two ordinary slips.
    return Math.round(Math.max(0, average - (slowed ? 6 : 0)) * boost)
  })
  delete r.runs
  r.depth = r.depth.map((d, t) => d + gains[t])
  recordTurn(
    r,
    null,
    'Job ' +
      (r.job + 1) +
      ' · Nuts +' +
      gains[0] +
      ' cm · Bolts +' +
      gains[1] +
      ' cm',
  )
  r.history.push({ k: r.k, drillers: r.drillers, results, gains, boost })
  agentPhase(r, 'reveal', 10 + r.rules.talkSeconds)
}
function jobSips(r, job, j) {
  const side = r.team[j]
  return +(job.results[j].v != null && job.gains[side] < job.gains[1 - side])
}
function agentFinish(r) {
  const named = r.p.map((_, j) => r.acts[j] ?? null)
  for (const j of indices(r.p)) {
    if (!agentBot(r, j)) continue
    // Bots can only suspect a Driller from evidence visible to players.
    const doubt = (i) => {
      const jobs = r.history.filter((h) => h.drillers.includes(i))
      if (!jobs.length) return Math.random() * 60
      const scores = jobs.map((h) =>
        isRace(h.k) ? h.gains[r.team[i]] / h.boost : h.results[i].score,
      )
      return (
        Math.random() * 60 + 100 - scores.reduce((a, b) => a + b) / jobs.length
      )
    }
    named[j] = agentCrew(r, r.team[j])
      .filter((i) => i !== j)
      .map((i) => [doubt(i), i])
      .sort((a, b) => b[0] - a[0])[0][1]
  }
  const [a, b] = r.depth
  const winner = a === b ? -1 : +(b > a)
  const caught = []
  for (const t of [0, 1]) {
    const crew = agentCrew(r, t)
    const mole = crew.find((j) => isMole(r, j)) ?? null
    const loyal = crew.filter(
      (j) => j !== mole && (!agentAway(r, j) || named[j] != null),
    )
    if (mole == null) continue
    const votes = loyal.filter((j) => named[j] === mole).length
    if (votes > loyal.length / 2) caught.push(mole)
  }
  // Only unmask the sabotage after both crews finish voting.
  const delays = r.moles.map((j) => r.jams?.[j] ?? null)
  r.result = { winner, moles: r.moles, caught, named, delays }
  recordTurn(
    r,
    null,
    (winner < 0 ? 'Tie' : (winner ? 'Bolts' : 'Nuts') + ' win') +
      ' · ' +
      (r.moles.length
        ? 'Moles · ' + r.moles.map((j) => r.p[j].name).join(', ')
        : 'No moles'),
  )
  r.phase = 'end'
  r.step++
  r.voteDeadline = null
  r.end = true
}
// Close the current phase, whether everyone finished or time ran out.
function agentAdvance(r) {
  if (r.end) return
  if (r.phase === 'role' || r.phase === 'reveal') agentNextJob(r)
  else if (r.phase === 'choose') agentPick(r, rand(agentTasks.length))
  else if (r.phase === 'pick') {
    r.drillers = r.drillers.map((j, t) => j ?? pick(agentChoices(r, t)))
    agentPicked(r)
  } else if (r.phase === 'play') agentSettleJob(r)
  else agentFinish(r)
}
// Every move names the step it was made for, so a late one is ignored.
function agentMove(r, i, x) {
  if (
    r.g !== 7 ||
    r.end ||
    !x ||
    x.step !== r.step ||
    (r.raceDemo && r.phase !== 'play')
  )
    return
  const { v } = x
  const t = r.team[i]
  if (r.phase === 'choose') {
    if (i === r.captains[r.chooser] && Number.isInteger(v) && !!agentTasks[v])
      agentPick(r, v)
    return
  } else if (r.phase === 'pick') {
    if (i !== r.captains[t] || r.drillers[t] != null) return
    if (!agentChoices(r, t).includes(v)) return
    r.drillers[t] = v
    return agentPicked(r)
  } else if (r.acts[i] != null) return
  else if (r.phase === 'play') {
    // Nothing can be answered during the countdown.
    if (Date.now() < r.voteDeadline - (r.voteSeconds - agentLead) * 1000) return
    if (isRace(r.k)) {
      agentRaceMove(r, i, v)
      if (r.acts[i] == null) return
    } else {
      const value = agentValue(r.k, v)
      if (value == null) return
      r.acts[i] = value
    }
  } else if (r.phase === 'accuse') {
    const nobody = v === -1 && !r.sureMoles
    if (!nobody && (!Number.isInteger(v) || v === i || r.team[v] !== t)) return
    r.acts[i] = v
  } else r.acts[i] = true
  const waiting = indices(r.p).filter(
    (j) => r.acts[j] == null && !agentBot(r, j) && !agentAway(r, j),
  )
  if (!waiting.length && !botsRacing(r)) agentAdvance(r)
}
// Send each phone its own targets and role, and nobody else's.
function agentView(r, i, s) {
  for (const name of [
    'moles',
    'order',
    'idle',
    'warmTasks',
    'warm',
    'targets',
    'jobNos',
    'acts',
    'lineup',
    'runs',
    'jams',
  ])
    delete s[name]
  // No per-seat race times, fault counts, completion order or sabotage in
  // public views. The team totals are all the evidence the room gets.
  s.history = r.history.map((job) => {
    if (!isRace(job.k)) return job
    const { results, ...summary } = job
    return summary
  })
  const racing = r.phase === 'play' && isRace(r.k)
  if (racing) s.progress = raceProgress(r)
  s.agentLead = agentLead
  s.idleSeats = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = racing ? [] : Object.keys(r.acts).map(Number)
  s.total = s.locked.length
  if (r.phase === 'pick') s.choices = [0, 1].map((t) => agentChoices(r, t))
  if (i < 0) return
  if (r.phase === 'reveal') s.jobSips = jobSips(r, r.history.at(-1), i)
  s.mine = r.acts[i] ?? null
  if (!r.end) s.mole = isMole(r, i)
  if (r.phase === 'play') s.target = r.targets[i]
  if (racing) s.myTaps = r.runs[i]?.taps ?? []
  if (s.mole) s.jamUsed = r.jams?.[i] != null
}
