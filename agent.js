// Double Agent. The server runs the phases. This file draws them and times the
// skill jobs on the phone, where a slow connection cannot spoil a tap.
const crews = ['Nuts', 'Bolts'],
  vaultDepth = 700
const agentJobs = [
  { name: 'Stop the needle', rule: 'Tap when the needle hits the green line.' },
  {
    name: 'Count in your head',
    rule: 'Start the clock, then stop it on time.',
  },
  { name: 'Count the dots', rule: 'They flash for a moment. How many?' },
  { name: 'Crack the code', rule: 'Memorize it before it disappears.' },
  {
    name: 'Patch panel',
    rule: 'Tap a left plug, then its match on the right.',
  },
  {
    name: 'Valve rush',
    rule: 'Tap each valve until it points up. Green means locked.',
  },
  { name: 'Breaker dash', rule: 'Hit the switches in order, from 1 to 9.' },
]
const agentPrompts = {
  role: 'Check your role',
  choose: 'Choose the next job',
  pick: 'Pick your Driller',
  play: 'Get ready',
  accuse: 'Name the mole',
}
const sweep = 650,
  showFor = [0, 0, 1600, 2200]
let agentRun = null,
  agentStep = '',
  agentShown = '',
  agentPeek = false,
  agentSeen = false,
  agentLoop = 0

function agentAction(s) {
  const t = s.team[s.me]
  const mine = s.mine == null
  if (s.phase === 'choose')
    return s.captains[s.chooser] === s.me ? 'choose' : ''
  if (s.phase === 'pick')
    return s.captains[t] === s.me && s.drillers[t] == null ? 'pick' : ''
  return mine && ['role', 'play', 'accuse'].includes(s.phase) ? s.phase : ''
}
const crewOf = (t) => r.names.map((_, j) => j).filter((j) => r.team[j] === t)
const agentName = (j) => (j === r.me ? 'You' : esc(r.names[j]))
const agentSend = (v) => send('agent', { step: r.step, v })
const agentTap = (v) => `agentSend(${v})`
function agentResult(k, { v, target, away }) {
  if (away) return 'Away'
  if (v == null) return 'Froze'
  if (k === 0) {
    const off = Math.round(Math.abs(v - target))
    return off ? 'Off by ' + off : 'Dead on'
  }
  if (k === 1) return `${v.toFixed(1)}s for ${target}s`
  if (k === 2) return `Said ${v}, was ${target}`
  return [...target].filter((d, i) => d === v[i]).length + ' of 7 right'
}

// One job on this phone. It survives a redraw because it lives outside the DOM.
function agentTask(id, k, target, startAt) {
  if (agentRun?.id !== id)
    agentRun = { id, k, target, startAt, entry: '', begun: null, value: null }
  else if (agentRun.startAt !== startAt) {
    // Keep the player's elapsed time and memory window across a room pause.
    if (agentRun.begun != null) agentRun.begun += startAt - agentRun.startAt
    agentRun.startAt = startAt
  }
  return `<div class="agentStage">${agentStage(agentRun)}</div>`
}
function agentStageName(run, now) {
  if (now < run.startAt) return 'ready'
  return now < run.startAt + (showFor[run.k] ?? 0) ? 'show' : 'input'
}
function agentStage(run) {
  const { k, target } = run
  const stage = (run.stage = agentStageName(run, gameNow()))
  if (run.value != null)
    return k === 1 ? '<h3>Stopped</h3>' : '<h3>Locked in</h3>'
  const job = agentJobs[k]
  const intro = `<h3>${job.name}</h3><p>${job.rule}</p>`
  if (stage === 'ready')
    return (
      intro +
      (r.raceDemo
        ? '<small>Tap your crew’s bar once during play to add a secret delay.</small>'
        : isRace(k)
          ? '<small>Speed and accuracy earn depth for your crew.</small>'
          : '') +
      (k === 1 ? '<b>Get ready</b>' : '<b class="agentCount"></b>')
    )
  if (isRace(k)) return racePanel(run)
  if (k === 0)
    return `<h3>Stop on green</h3><div class="needleTrack"><u style="left:${target}%"></u><i></i></div>${agentTrigger('Stop')}`
  if (k === 1)
    return `<h3>Stop at <span class="timeGoal">${target} seconds</span></h3><p>${run.begun == null ? 'It counts from your first tap.' : 'Counting…'}</p>${agentTrigger(run.begun == null ? 'Start' : 'Stop')}`
  if (stage === 'show')
    return k === 2 ? agentDots(run) : `<div class="agentCode">${target}</div>`
  return `<h3>${k === 2 ? 'How many dots?' : 'What was the code?'}</h3><output class="agentEntry">${run.entry || '&nbsp;'}</output><div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => btn(d, `agentKey('${d}')`)).join('')}${btn('⌫', "agentKey('back')")}${btn(0, "agentKey('0')")}${btn('OK', "agentKey('ok')", 'primary')}</div>`
}
// Touch fires on press. Keep a click fallback for browsers and assistive
// controls that only send a click. The action is tied to this button so a
// delayed click from Start can never count as Stop.
const agentTrigger = (label) =>
  `<button type="button" class="primary agentTrigger" data-action="${label}" onpointerdown="if(event.button===0)agentHit('${label}')" onclick="agentHit('${label}')">${label}</button>`
// Spread the dots over a shuffled grid so none of them overlap.
function agentDots({ target, id }) {
  let seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, target)
  const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
  const cells = Array.from({ length: 42 }, (_, i) => [next(), i])
    .sort((a, b) => a[0] - b[0])
    .slice(0, target)
  return `<svg class="agentDots" viewBox="0 0 70 60" role="img" aria-label="${target} dots">${cells
    .map(
      ([, i]) =>
        `<circle cx="${(i % 7) * 10 + 3.4 + next() * 3.2}" cy="${Math.floor(i / 7) * 10 + 3.4 + next() * 3.2}" r="2.7"/>`,
    )
    .join('')}</svg>`
}
function agentRedraw() {
  const stage = $('.agentStage')
  if (!stage || !agentRun) return
  stage.innerHTML = agentStage(agentRun)
  agentDraw()
}
function needleAt(run, now) {
  const turn = ((now - run.startAt) / sweep) % 2
  return 100 * (turn < 1 ? turn : 2 - turn)
}
function agentHit(action) {
  const run = agentRun,
    now = gameNow()
  if (!run || run.value != null || run.stage !== 'input' || r.pausedAt != null)
    return
  if (run.k === 0 && action === 'Stop') return agentLock(needleAt(run, now))
  if (run.k !== 1) return
  if (action === 'Start' && run.begun == null) {
    run.begun = now
    return agentRedraw()
  }
  if (action === 'Stop' && run.begun != null)
    agentLock(Math.max(0, now - run.begun) / 1000)
}
function agentKey(key) {
  const run = agentRun
  if (
    !run ||
    run.value != null ||
    ![2, 3].includes(run.k) ||
    run.stage !== 'input'
  )
    return
  if (key === 'ok') {
    if (run.entry) agentLock(run.k === 2 ? Number(run.entry) : run.entry)
    return
  }
  if (key === 'back') run.entry = run.entry.slice(0, -1)
  else if (run.entry.length < (run.k === 2 ? 2 : 7)) run.entry += key
  $('.agentEntry').textContent = run.entry || '\u00a0'
}
document.addEventListener('keydown', (e) => {
  if (!$('.keypad') || modal.open || messenger.open || e.repeat) return
  const key = { Backspace: 'back', Enter: 'ok' }[e.key] ?? e.key
  if (!/^(\d|back|ok)$/.test(key)) return
  e.preventDefault()
  agentKey(key)
})
function agentLock(value) {
  agentRun.value = value
  agentRedraw()
  agentFlush()
}
// The server takes one answer per step, so repeating it after a dropped
// connection is safe.
function agentFlush() {
  if (agentRun?.value == null || pending || actionLock || retryCode) return
  if (agentAction(r) !== 'play') return
  agentSend(agentRun.value)
}
function agentDraw() {
  if (r?.phase !== 'play' || r.pausedAt != null) return
  const run = agentRun
  if (!run || run.startAt == null || run.value != null) return
  const now = gameNow()
  if (agentStageName(run, now) !== run.stage) return agentRedraw()
  const count = $('.agentCount')
  if (count) {
    const left = String(Math.ceil((run.startAt - now) / 1000))
    if (count.textContent !== left) {
      count.textContent = left
      respond(
        count,
        [
          { transform: 'scale(.9)', opacity: 0.65 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        150,
      )
      tone(520, 0.05)
    }
  }
  const needle = $('.needleTrack i')
  if (needle) needle.style.left = needleAt(run, now) + '%'
}
function agentAnimate() {
  if (agentLoop) return
  agentLoop = requestAnimationFrame(function frame() {
    agentDraw()
    agentLoop = $('.agentStage') ? requestAnimationFrame(frame) : 0
  })
}
// Runs with the room tick. Never remounts anything under a finger.
function agentTick() {
  if (r?.g !== 7 || r.waiting || r.end || r.pausedAt != null) return
  const left = Math.max(0, r.voteDeadline - gameNow())
  const run = agentRun
  if (r.phase === 'play' && isRace(r.k)) {
    drawCrewRace()
    if (run && agentAction(r) === 'play') flushRace(run)
  }
  if (run && run.value == null && agentAction(r) === 'play' && left < 700) {
    // Time is nearly up. Send whatever is there.
    if (run.entry) agentKey('ok')
  }
  agentDraw()
  agentFlush()
  const clock = $('.agentClock')
  if (clock) {
    // The pre-roll counts down separately. Keep the header in place.
    const seconds = r.voteSeconds - (r.phase === 'play' ? r.agentLead : 0)
    clock.hidden =
      left > seconds * 1000 ||
      (r.phase === 'play' && r.practice && r.mine != null)
    const text = Math.ceil(left / 1000) + 's'
    const label = clock.querySelector('b')
    if (label.textContent !== text) label.textContent = text
    clock.querySelector('i').style.transform =
      `scaleX(${Math.min(1, left / (seconds * 1000))})`
  }
  const wait = $('.agentWait')
  if (wait && !r.practice) {
    const here = r.names
      .map((_, j) => j)
      .filter((j) => !r.idleSeats.includes(j))
    const done = here.filter((j) => r.locked.includes(j)).length
    const status =
      r.phase === 'accuse' ? 'voted' : r.phase === 'play' ? 'finished' : 'ready'
    const text = `${done} of ${here.length} ${status}`
    if (wait.textContent !== text) wait.textContent = text
  }
}

function agentHeader() {
  const title = r.raceDemo
    ? 'Race practice'
    : r.phase === 'role'
      ? 'Role check'
      : r.phase === 'accuse'
        ? 'Point the finger'
        : `Job ${r.job + 1} of 6${r.job === 5 ? ' · Double depth' : ''}`
  // Neither a phone nor the shared display should give away elapsed seconds.
  const clock =
    r.voteDeadline == null || (r.phase === 'play' && r.k === 1)
      ? ''
      : '<span hidden class="agentClock" role="timer"><b></b><span aria-hidden="true"><i></i></span></span>'
  return `<div class="agentBar"><b>${title}</b>${clock}</div>`
}
// The same two enamel pins identify crews from the private card to the verdict.
function crewPin(t) {
  const nut = `<path fill="#b7642f" d="M3 13 16 5l13 8v10l-13 8-13-8Z"/>
    <path fill="#f7a843" d="M16 22v8L4 23v-8Z" stroke="none"/>
    <path fill="#ffd068" d="M3 10 16 2l13 8v10l-13 8L3 20Z"/>
    <path d="M6 11l10-6 5 3" stroke="#fff4bf" fill="none" stroke-width="2"/>
    <circle cx="16" cy="15" r="6.4" fill="#8a462a"/><path d="M10.5 17a6 6 0 0 1 11 0 6 6 0 0 1-11 0" fill="#242130" stroke="none"/>`
  const bolt = `<g transform="rotate(35 16 16)">
    <path fill="#72b2e7" d="M11 9h10v17l-5 4-5-4Z"/>
    <path d="M14 12V25" stroke="#d9f5ff"/>
    <path d="m10 17 12-3m-12 8 12-3m-12 8 12-3"/>
    <path d="M5 6 9 2h14l4 4v6H5Z" fill="#8fd3ff"/><path fill="#4175ae" d="M19 6h8v6h-8Z"/>
    <path d="M6 6h12M9 9h3" stroke="#effaff"/></g>`
  return `<svg class="crewPin" viewBox="0 0 32 32" aria-hidden="true"><g stroke="#100f1a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${t === 0 ? nut : bolt}</g></svg>`
}
function agentRace(fresh) {
  if (r.phase === 'play' && isRace(r.k)) return liveCrewRace()

  const gains = r.phase === 'reveal' ? r.history.at(-1).gains : [0, 0]
  return `<div class="race${fresh ? ' fresh' : ''}">${crews
    .map((name, t) => {
      const share = (d) => Math.min(1, d / vaultDepth)
      return `<div class="crew-${t}"><span class="depthName">${crewPin(t)}${name}<small>${r.team[r.me] === t ? 'You' : ''}</small></span><span class="drill"><i style="--to:${share(r.depth[t])};--from:${share(r.depth[t] - gains[t])}"></i></span><b>${r.depth[t]} cm${gains[t] ? ` <em>+${gains[t]}</em>` : ''}</b></div>`
    })
    .join('')}</div>`
}
function agentColumns(row) {
  return `<div class="crews">${crews
    .map(
      (name, t) =>
        `<div class="crew crew-${t}"><h4>${crewPin(t)}${name}</h4>${crewOf(t)
          .map((j) => row(j, t))
          .join('')}</div>`,
    )
    .join('')}</div>`
}
const agentRow = (j, note, end = '', cls = '', style = '') =>
  `<div class="crewRow ${cls}${j === r.me ? ' own' : ''}" style="${style}"><span><b>${agentName(j)}</b><small>${note}</small></span>${end === '' ? '' : `<strong>${end}</strong>`}</div>`

function agentRole() {
  const t = r.team[r.me]
  return `<span class="agentRole crew-${t}">
    <span class="crewBadge">${crewPin(t)} ${crews[t]}</span>
    <strong>${r.mole ? 'Mole' : 'Loyal'}</strong>
    <span class="roleGoal">${r.mole ? 'Make your crew lose without getting caught.' : 'Drill farther than the other crew.'}</span>
    <span class="roleNote">${
      r.mole
        ? r.jamUsed
          ? 'Delay used. Keep playing it cool.'
          : 'Once per game, tap your crew’s bar before you finish a race. A dot confirms the secret 1.5s delay.'
        : 'Everyone plays. The Driller has extra weight. Watch who slips up before the final vote.'
    }</span>
    </span>`
}
function agentRoles() {
  const odds = r.sureMoles
    ? 'One mole on each crew.'
    : 'Each crew could have a mole.'
  const ready = r.mine != null
  const card = display
    ? agentColumns((j) => agentRow(j, ''))
    : btn(
        agentPeek
          ? agentRole()
          : `<span class="roleIcon">${art(7)}</span><strong>${ready ? 'Role hidden' : 'Tap to peek'}</strong><span>${ready ? 'Tap to check again' : 'Keep your screen to yourself.'}</span>`,
        'agentFlip()',
        'agentCard' + (agentPeek ? ' open' : ''),
      )
  const action = display
    ? ''
    : ready
      ? '<small>Waiting for the others</small>'
      : agentSeen
        ? primary('I know my role', 'agentReady()')
        : ''
  return `<p>Six jobs. Two crews. ${odds}</p>${card}<div class="agentReady">${action}<small class="agentWait"></small></div>`
}
function agentFlip() {
  agentPeek = !agentPeek
  agentSeen = true
  render()
}
function agentReady() {
  if (!agentSeen || r.phase !== 'role' || r.mine != null) return
  if (agentPeek) agentFlip()
  agentSend(true)
}
const agentRoleButton = () =>
  display ? '' : btn('Check my role', "panel('Your role',agentRole())", 'quiet')
function agentChoose() {
  const mine = agentAction(r) === 'choose'
  const who = r.captains[r.chooser]
  return `<h3>${mine ? 'Pick the next job' : esc(r.names[who]) + ' picks the job'}</h3><p>The ${crews[r.chooser]} choose this one.</p><div class="agentList jobChoices">${agentJobs.map((job, k) => (mine ? btn(job.name, agentTap(k)) : `<div class="crewRow"><b>${job.name}</b></div>`)).join('')}</div>${agentRoleButton()}`
}
function agentPickView() {
  const mine = agentAction(r) === 'pick'
  const job = agentJobs[r.k]
  const lines = agentColumns((j, t) => {
    const away = r.idleSeats.includes(j)
    const note = away ? 'Away' : r.captains[t] === j ? 'Captain' : ''
    if (mine && t === r.team[r.me]) {
      const off = !r.choices[t].includes(j)
      return btn(
        `<span><b>${agentName(j)}</b><small>${off && !away ? 'Last Driller' : note}</small></span>${off ? '' : icon('M9 6l6 6-6 6')}`,
        agentTap(j),
        j === r.me ? 'crewRow own' : 'crewRow',
        off,
      )
    }
    const drills = r.drillers[t] === j
    return agentRow(
      j,
      note,
      drills ? '×' + r.weight : '',
      drills ? 'driller' : '',
    )
  })
  const t = r.team[r.me]
  const line = mine
    ? '<b class="captainCall">You’re captain · Pick a Driller</b>'
    : display
      ? 'Captains are picking their Drillers.'
      : r.drillers[t] == null
        ? esc(r.names[r.captains[t]]) + ' is picking your Driller.'
        : `${agentName(r.drillers[t])} drill${r.drillers[t] === r.me ? '' : 's'}. Waiting for the ${crews[1 - t]}.`
  return `<div class="jobBrief"><h3>${job.name}</h3><p>${line}</p><small>Everyone plays. The Driller counts ×${r.weight}.</small></div>${lines}${agentRoleButton()}`
}
function agentPlay() {
  if (isRace(r.k) && display)
    return `<div class="raceWatching"><h3>${agentJobs[r.k].name}</h3><p>Team progress · Speed and accuracy decide the depth.</p></div>`

  const drill = r.drillers
    .map(
      (j, t) =>
        `<span class="crew-${t}">${crewPin(t)}<b>${agentName(j)}</b> ×${r.weight}</span>`,
    )
    .join('')
  const head = `<div class="drillers" aria-label="Drillers">${drill}</div>`
  if (display || (r.mine != null && !isRace(r.k)))
    return `${head}<h3>${agentJobs[r.k].name}</h3><p>${display ? agentJobs[r.k].rule : r.k === 1 ? 'Stopped. Waiting for the others.' : 'Locked in. Waiting for the others.'}</p><small class="agentWait"></small>`
  const startAt = r.voteDeadline - (r.voteSeconds - r.agentLead) * 1000
  return `${head}${agentTask(r.session + '.' + r.round + '.' + r.step, r.k, r.target, startAt)}`
}
function agentReveal(fresh) {
  const {
    k,
    results,
    drillers,
    gains: [a, b],
  } = r.history.at(-1)
  const lead =
    a === b
      ? 'Dead heat!'
      : crews[Number(b > a)] + ' win by ' + Math.abs(a - b) + ' cm'
  const headline = `<div class="jobLead"><small>${agentJobs[k].name}</small><h3>${lead}</h3></div>`
  if (r.raceDemo)
    return `<div class="raceRecap">${headline}<p>${r.jamUsed ? 'Delay used · 1.5s' : 'Delay unused'}</p></div><div class="row raceButtons">${btn('Retry', `tryRace(${k})`)}${primary('Next race →', `tryRace(${k === 6 ? 4 : k + 1})`)}</div>`
  const next =
    display || r.mine != null
      ? ''
      : primary(r.job === 5 ? 'Ready to accuse' : 'Next job', agentTap(true))
  const footer = `${next}<div class="row"><small class="agentWait"></small>${agentRoleButton()}</div>`
  if (isRace(k)) {
    return `<div class="raceRecap">${headline}
    <p>${drillers.map((j, t) => `<span class="crew-${t}">${crewPin(t)} ${agentName(j)} ×${r.weight}</span>`).join('')}</p>
    <small>${a === b ? 'Same depth. Anyone holding back?' : 'A slip or sabotage? Compare notes.'}</small></div>${footer}`
  }
  // Drillers flip last.
  const order = r.names
    .map((_, j) => j)
    .sort((a, b) => drillers.includes(a) - drillers.includes(b))
  const table = agentColumns((j) => {
    const drills = drillers.includes(j)
    return agentRow(
      j,
      agentResult(k, results[j]),
      drills ? '×' + r.weight : '',
      drills ? 'driller' : '',
      `--row:${order.indexOf(j)}`,
    )
  })
  return `<div class="reveal${fresh ? ' fresh' : ''}">${headline}${table}</div>${footer}`
}
function agentAccuse() {
  if (display)
    return `<h3>Who choked on purpose?</h3><p>Everyone is naming a suspect on their phone.</p><small class="agentWait"></small>`
  if (r.mine != null)
    return `<h3>${r.mine < 0 ? 'You named nobody' : 'You named ' + esc(r.names[r.mine])}</h3><p>Waiting for the others.</p><small class="agentWait"></small>`
  const t = r.team[r.me]
  const record = (j) => {
    const jobs = r.history.filter((h) => h.drillers[t] === j)
    if (!jobs.length) return 'Never drilled'
    const wins = jobs.filter((h) => h.gains[t] > h.gains[1 - t]).length
    const ties = jobs.filter((h) => h.gains[t] === h.gains[1 - t]).length
    const losses = jobs.length - wins - ties
    return (
      'As Driller · ' +
      [
        [wins, 'won'],
        [losses, 'lost'],
        [ties, 'tied'],
      ]
        .filter(([n]) => n)
        .map(([n, word]) => n + ' ' + word)
        .join(', ')
    )
  }
  const suspects = crewOf(t)
    .filter((j) => j !== r.me)
    .map((j) =>
      btn(
        `<span><b>${esc(r.names[j])}</b><small>${record(j)}</small></span>`,
        agentTap(j),
        'crewRow',
      ),
    )
  if (!r.sureMoles) suspects.push(btn('Nobody. We just suck.', agentTap(-1)))
  return `<h3>Who’s your mole?</h3><p>A majority of active loyal players must agree.</p><div class="agentList">${suspects.join('')}</div>`
}
function agentVerdict() {
  const { winner, moles, caught } = r.result
  const race =
    winner < 0
      ? 'Both crews drilled ' + r.depth[0] + ' cm'
      : `${crews[winner]} win by ${Math.abs(r.depth[0] - r.depth[1])} cm`
  if (display) return [winner < 0 ? 'Dead heat!' : 'Vault cracked!', race]
  const mole = moles.includes(r.me)
  const won = winner === r.team[r.me]
  const title = mole
    ? caught.includes(r.me)
      ? 'Busted!'
      : winner >= 0 && !won
        ? 'Clean getaway!'
        : 'You failed, mole!'
    : won
      ? 'You cracked it!'
      : winner < 0
        ? 'Dead heat!'
        : 'Out-drilled!'
  return [title, race]
}
// Show the mole’s weakest job.
function agentChoke(j) {
  const worst = r.history
    .filter((h) => h.results && !h.results[j].away && h.results[j].score < 100)
    .sort((a, b) => a.results[j].score - b.results[j].score)[0]
  if (!worst) return ''
  return `<small>Biggest slip · ${agentJobs[worst.k].name}, ${agentResult(worst.k, worst.results[j]).toLowerCase()}.</small>`
}
function agentVotes() {
  const { moles, named } = r.result
  return agentColumns((j) => {
    const who = named[j]
    const note = moles.includes(j)
      ? 'Mole · vote ignored'
      : who == null
        ? 'No vote'
        : who < 0
          ? 'Cleared the crew'
          : 'Named ' + (who === r.me ? 'you' : esc(r.names[who]))
    return agentRow(j, note)
  })
}
function agentRead() {
  const { moles, named } = r.result
  const pick = named[r.me]
  if (pick == null || moles.includes(r.me)) return ''
  if (pick < 0)
    return moles.some((j) => r.team[j] === r.team[r.me])
      ? 'You cleared a crew with a mole.'
      : 'Good call. Your crew was clean.'
  return moles.includes(pick)
    ? 'You spotted the mole.'
    : `False alarm. ${agentName(pick)} was loyal.`
}
function agentEnd() {
  const { moles, caught, delays } = r.result
  const [title, detail] = agentVerdict()
  const unmasked = crews
    .map((name, t) => {
      const mole = moles.find((j) => r.team[j] === t)
      const delayed = delays?.[moles.indexOf(mole)]
      const note =
        delayed == null
          ? mole == null
            ? ''
            : agentChoke(mole)
          : `<small>Delayed job ${delayed + 1} · ${agentJobs[r.history[delayed].k].name}</small>`
      const tag =
        mole == null ? 'Clean' : caught.includes(mole) ? 'Caught' : 'Escaped'
      return `<div class="unmasked crew-${t}">${crewPin(t)}<div><b>${name} · ${mole == null ? 'No mole' : agentName(mole)}</b>${note}</div><span>${tag}</span></div>`
    })
    .join('')
  const read = agentRead()
  const votes = display
    ? agentVotes()
    : btn('See votes', "panel('Final votes',agentVotes())", 'quiet')
  return `<div class="outcome" role="status"><h3>${title}</h3><p>${detail}</p></div>${agentRace()}<div class="caseFile"><h4>Undercover report</h4>${unmasked}</div><div class="voteRecap">${read ? '<small>' + read + '</small>' : ''}${votes}</div>`
}
function agent() {
  const id = r.session + '.' + r.round + '.' + r.step
  if (agentStep !== id) {
    agentStep = id
    agentPeek = false
    agentSeen = false
    // Nothing may cover a job, and a role never stays open between phases.
    if (modal.open && (r.phase === 'play' || modal.querySelector('.agentRole')))
      closeM()
  }
  if (r.end) return agentEnd()
  const fresh = r.phase === 'reveal' && agentShown !== id
  if (fresh) agentShown = id
  const body = {
    role: agentRoles,
    choose: agentChoose,
    pick: agentPickView,
    play: agentPlay,
    reveal: () => agentReveal(fresh),
    accuse: agentAccuse,
  }[r.phase]()
  queueMicrotask(agentTick)
  if (body.includes('agentStage')) queueMicrotask(agentAnimate)
  return agentHeader() + (r.job < 0 ? '' : agentRace(fresh)) + body
}
// Hide a role as soon as the phone is put down.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  if (modal.open && modal.querySelector('.agentRole')) closeM()
  if (agentPeek && r?.g === 7 && !r.waiting) agentFlip()
})
function agentRules(options) {
  const choice = (label, id, values, current) =>
    `<label class="bar rule">${label}<select id="${id}">${values.map(([n, text]) => `<option value="${n}" ${n === current ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
  return (
    '<small>Three panel races, one skill job, then two captain picks. Each mole can secretly slow their crew once. With 6 or 7 players each crew has a mole. With 4 or 5 it might not.</small>' +
    choice(
      'Driller counts',
      'driller',
      [2, 3, 4].map((n) => [n, '×' + n]),
      options.driller ?? 3,
    ) +
    choice(
      'Time to argue',
      'talkSeconds',
      [10, 20, 40].map((n) => [n, n + ' sec']),
      options.talkSeconds ?? 20,
    )
  )
}
