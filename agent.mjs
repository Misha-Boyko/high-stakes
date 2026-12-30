// Double Agent. Two crews race to drill a vault, and a mole can choke on
// purpose. The build puts this file in front of worker.mjs, which supplies
// rand, pick and indices.
//
// A game moves through phases. Each one ends when everybody has finished or
// when its time runs out:
// warmup > role > six jobs of ([choose] > pick > play > reveal) > accuse
const agentJobs = 6
const agentPay = { win: 3, tie: 1, name: 2, wrong: 1, mole: 6 }
const agentSeconds = { warmup: 90, role: 25, choose: 12, pick: 15, accuse: 30 }
// Every phone counts down from the same moment before a job begins.
const agentLead = 4
const digits = (n) =>
  Array.from({ length: n }, (_, k) => (k ? rand(10) : 1 + rand(9))).join('')
// Neighbors get different targets, so reading a friend's phone is no help.
const agentTasks = [
  { target: () => 15 + rand(71), seconds: () => 9 },
  { target: () => 5 + rand(4), seconds: () => 16 },
  { target: () => 14 + rand(17), seconds: () => 13 },
  { target: () => digits(7), seconds: () => 16 },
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
  // The first four jobs use each challenge once. Later ones are chosen.
  r.lineup = [0, 1, 2, 3]
  for (let i = 3; i > 0; i--) {
    const j = rand(i + 1)
    ;[r.lineup[i], r.lineup[j]] = [r.lineup[j], r.lineup[i]]
  }
  r.warmTasks = seats.map(() => agentTasks.map((task) => task.target()))
  r.warm = seats.map((j) =>
    agentBot(r, j)
      ? agentTasks.map((_, k) => agentWarm(r, j, k, agentGuess(r, j, k)))
      : [],
  )
  r.step = 0
  agentPhase(r, 'warmup')
}
function agentWarm(r, j, k, v) {
  const target = r.warmTasks[j][k]
  return { v, target, score: agentScore(k, target, v) }
}
function agentPhase(r, phase, seconds = agentSeconds[phase]) {
  r.phase = phase
  r.step++
  r.acts = {}
  r.voteSeconds = seconds
  r.voteDeadline = Date.now() + seconds * 1000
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
  if (agentBot(r, r.captains[r.chooser])) agentPick(r, rand(4))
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
  r.jobNos = r.p.map((_, j) => {
    const noise = digits(7)
    if (!isMole(r, j)) return noise
    const target = String(r.targets[j])
    return r.k === 3
      ? target
      : r.k === 2
        ? noise.slice(0, 5) + target.padStart(2, '0')
        : noise
  })
  agentPhase(r, 'play', agentLead + agentTasks[r.k].seconds())
}
// Guests miss by a believable amount. A mole misses by more when it counts.
function agentGuess(r, j, k, target = r.warmTasks[j][k], choke = false) {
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
function agentSettleJob(r) {
  const results = r.p.map((_, j) => {
    let v = r.acts[j] ?? null
    if (agentBot(r, j)) {
      const drilling = r.drillers.includes(j)
      const choke = isMole(r, j) && Math.random() < (drilling ? 0.75 : 0.25)
      v = agentGuess(r, j, r.k, r.targets[j], choke)
    }
    const away = v == null && agentAway(r, j)
    r.idle[j] = v == null ? r.idle[j] + 1 : 0
    const target = r.targets[j]
    return { v, target, away, score: agentScore(r.k, target, v) }
  })
  const boost = r.job === agentJobs - 1 ? 2 : 1
  const gains = [0, 1].map((t) => {
    let sum = 0,
      weight = 0
    for (const j of agentCrew(r, t)) {
      if (results[j].away) continue
      const w = r.drillers[t] === j ? r.weight : 1
      sum += w * results[j].score
      weight += w
    }
    return weight ? Math.round((sum * boost) / weight) : 0
  })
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
        // Being terrible finally pays. The mole earns nothing from it.
        if (loyal.includes(named[j])) pay[named[j]] += agentPay.wrong
      }
    }
    if (mole == null) continue
    const votes = loyal.filter((j) => named[j] === mole).length
    if (votes > loyal.length / 2) caught.push(mole)
    else if (winner === 1 - t) pay[mole] += agentPay.mole
  }
  r.score = r.score.map((v, j) => v + pay[j])
  r.result = { winner, moles: r.moles, caught, named, pay }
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
  if (r.phase === 'warmup') agentPhase(r, 'role')
  else if (r.phase === 'role' || r.phase === 'reveal') agentNextJob(r)
  else if (r.phase === 'choose') agentPick(r, rand(4))
  else if (r.phase === 'pick') {
    r.drillers = r.drillers.map((j, t) => j ?? pick(agentChoices(r, t)))
    agentPicked(r)
  } else if (r.phase === 'play') agentSettleJob(r)
  else agentFinish(r)
}
// Every move names the step it was made for, so a late one is ignored.
function agentMove(r, i, x) {
  if (r.g !== 7 || r.end || !x || x.step !== r.step) return
  const { v } = x
  const t = r.team[i]
  if (r.phase === 'warmup') {
    const k = r.warm[i].length
    if (k > 3 || x.k !== k) return
    r.warm[i].push(agentWarm(r, i, k, agentValue(k, v)))
    if (r.warm[i].length === 4) r.acts[i] = true
  } else if (r.phase === 'choose') {
    if (i === r.captains[r.chooser] && [0, 1, 2, 3].includes(v)) agentPick(r, v)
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
    const value = agentValue(r.k, v)
    if (value == null) return
    r.acts[i] = value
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
// Send each phone its own targets and role, and nobody else's.
function agentView(r, i, s) {
  for (const name of [
    'moles',
    'order',
    'idle',
    'warmTasks',
    'targets',
    'jobNos',
    'acts',
    'lineup',
  ])
    delete s[name]
  s.agentLead = agentLead
  s.idleSeats = indices(r.p).filter((j) => agentAway(r, j))
  s.locked = Object.keys(r.acts).map(Number)
  s.total = s.locked.length
  if (r.phase === 'warmup') s.warm = r.warm.map((w, j) => (j === i ? w : []))
  if (r.phase === 'pick') s.choices = [0, 1].map((t) => agentChoices(r, t))
  if (i < 0) return
  if (r.phase === 'reveal') s.jobSips = jobSips(r, r.history.at(-1), i)
  s.mine = r.acts[i] ?? null
  if (r.phase === 'warmup') s.tasks = r.warmTasks[i]
  else if (!r.end) s.mole = isMole(r, i)
  if (r.phase === 'play') {
    s.target = r.targets[i]
    s.jobNo = r.jobNos[i]
  }
}
