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
]
const agentPrompts = {
  warm: 'Warm-up',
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
  agentLoop = 0

function agentAction(s) {
  const t = s.team[s.me]
  const mine = s.mine == null
  if (s.phase === 'warmup') return s.warm[s.me].length < 4 ? 'warm' : ''
  if (s.phase === 'choose')
    return s.captains[s.chooser] === s.me ? 'choose' : ''
  if (s.phase === 'pick')
    return s.captains[t] === s.me && s.drillers[t] == null ? 'pick' : ''
  return mine && ['role', 'play', 'accuse'].includes(s.phase) ? s.phase : ''
}
const crewOf = (t) => r.names.map((_, j) => j).filter((j) => r.team[j] === t)
const agentName = (j) => (j === r.me ? 'You' : esc(r.names[j]))
const agentSend = (v, k) => send('agent', { step: r.step, v, k })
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
  return `<div class="agentStage">${agentStage(agentRun)}</div>`
}
function agentStageName(run, now) {
  if (run.startAt == null) return 'idle'
  if (now < run.startAt) return 'ready'
  return now < run.startAt + showFor[run.k] ? 'show' : 'input'
}
function agentStage(run) {
  const { k, target } = run
  const stage = (run.stage = agentStageName(run, gameNow()))
  if (run.value != null) return '<h3>Locked in</h3>'
  const job = agentJobs[k]
  const intro = `<h3>${job.name}</h3><p>${job.rule}</p>`
  if (stage === 'idle')
    return intro + primary(k === 1 ? 'Ready' : 'Go', 'agentGo()')
  if (stage === 'ready') return intro + '<b class="agentCount"></b>'
  if (k === 0)
    return `<h3>${job.name}</h3><div class="needleTrack"><u style="left:${target}%"></u><i></i></div>${agentTrigger('Stop')}`
  if (k === 1)
    return `<h3>Stop at ${target} seconds</h3><p>${run.begun == null ? 'It counts from your first tap.' : 'Counting…'}</p>${agentTrigger(run.begun == null ? 'Start' : 'Stop')}`
  if (stage === 'show')
    return k === 2 ? agentDots(run) : `<div class="agentCode">${target}</div>`
  return `<h3>${k === 2 ? 'How many dots?' : 'What was the code?'}</h3><output class="agentEntry">${run.entry || '&nbsp;'}</output><div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => btn(d, `agentKey('${d}')`)).join('')}${btn('⌫', "agentKey('back')")}${btn(0, "agentKey('0')")}${btn('OK', "agentKey('ok')", 'primary')}</div>`
}
// Fire on touch, not on release. Keyboards still send a plain click.
const agentTrigger = (label) =>
  `<button class="primary agentTrigger" onpointerdown="agentHit()" onclick="if(!event.detail)agentHit()">${label}</button>`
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
function agentGo() {
  if (!agentRun || agentRun.startAt != null) return
  agentRun.startAt = gameNow()
  agentRedraw()
}
function agentRedraw() {
  const stage = $('.agentStage')
  if (stage && agentRun) stage.innerHTML = agentStage(agentRun)
  agentDraw()
}
function needleAt(run, now) {
  const turn = ((now - run.startAt) / sweep) % 2
  return 100 * (turn < 1 ? turn : 2 - turn)
}
function agentHit() {
  const run = agentRun,
    now = gameNow()
  if (!run || run.value != null || run.stage !== 'input') return
  if (run.k === 0) return agentLock(needleAt(run, now))
  if (run.begun == null) {
    run.begun = now
    return agentRedraw()
  }
  // A double tap is a slip, not an answer.
  if (now - run.begun > 400) agentLock((now - run.begun) / 1000)
}
function agentKey(key) {
  const run = agentRun
  if (!run || run.value != null || run.k < 2 || run.stage !== 'input') return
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
  buzz(20)
  agentRedraw()
  agentFlush()
}
// The server takes one answer per step, so repeating it after a dropped
// connection is safe.
function agentFlush() {
  if (agentRun?.value == null || pending || actionLock || retryCode) return
  if (!['warm', 'play'].includes(agentAction(r))) return
  agentSend(agentRun.value, agentRun.k)
}
function agentDraw() {
  const run = agentRun
  if (!run || run.startAt == null || run.value != null) return
  const now = gameNow()
  if (agentStageName(run, now) !== run.stage) return agentRedraw()
  const count = $('.agentCount')
  if (count) {
    const left = String(Math.ceil((run.startAt - now) / 1000))
    if (count.textContent !== left) {
      count.textContent = left
      tone(520, 0.05)
    }
  }
  const needle = $('.needleTrack i')
  if (needle) needle.style.left = needleAt(run, now) + '%'
  agentNoise(run, now)
}
// On the counting job every Job # keeps changing. Only a mole's last digit
// means anything, and from across the table they all look alike.
function agentNoise(run, now) {
  const label = $('.jobNo b')
  if (!label || run.k !== 1 || run.begun == null) return
  if (r.mole) {
    const digit = Math.floor((now - run.begun) / 1000) % 10
    label.textContent = r.jobNo.slice(0, 6) + digit
  } else if (now > (run.flickAt ?? run.begun)) {
    run.flickAt = now + 400 + Math.random() * 1300
    label.textContent = r.jobNo.slice(0, 6) + Math.floor(Math.random() * 10)
  }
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
  if (r?.g !== 6 || r.end) return
  const left = Math.max(0, r.voteDeadline - gameNow())
  const run = agentRun
  if (run && run.value == null && agentAction(r) === 'play' && left < 700) {
    // Time is nearly up. Send whatever is there.
    if (run.entry) agentKey('ok')
    else if (run.begun != null) agentHit()
  }
  agentDraw()
  agentFlush()
  const clock = $('.agentClock')
  if (clock) {
    const text = Math.ceil(left / 1000) + 's'
    const label = clock.querySelector('b')
    if (label.textContent !== text) label.textContent = text
    clock.querySelector('i').style.transform =
      `scaleX(${Math.min(1, left / (r.voteSeconds * 1000))})`
  }
  const wait = $('.agentWait')
  if (wait && !r.practice) {
    const here = r.names.map((_, j) => j).filter((j) => !r.away.includes(j))
    const done = here.filter((j) => r.locked.includes(j)).length
    const text = `${done} of ${here.length} ready`
    if (wait.textContent !== text) wait.textContent = text
  }
}

function agentHeader() {
  const title =
    r.phase === 'warmup'
      ? 'Warm-up'
      : r.phase === 'role'
        ? 'Your role'
        : r.phase === 'accuse'
          ? 'Point the finger'
          : `Job ${r.job + 1} of 6${r.job === 5 ? ' · Double depth' : ''}`
  return `<div class="agentBar"><b>${title}</b><span class="agentClock" role="timer"><b></b><span aria-hidden="true"><i></i></span></span></div>`
}
function agentRace(fresh) {
  const gains = r.phase === 'reveal' ? r.history.at(-1).gains : [0, 0]
  return `<div class="race${fresh ? ' fresh' : ''}">${crews
    .map((name, t) => {
      const share = (d) => Math.min(1, d / vaultDepth)
      return `<div class="crew-${t}"><span>${name}${r.team[r.me] === t ? ' (you)' : ''}</span><span class="drill"><i style="--to:${share(r.depth[t])};--from:${share(r.depth[t] - gains[t])}"></i></span><b>${r.depth[t]} cm${gains[t] ? ` <em>+${gains[t]}</em>` : ''}</b></div>`
    })
    .join('')}</div>`
}
function agentColumns(row) {
  return `<div class="crews">${crews
    .map(
      (name, t) =>
        `<div class="crew crew-${t}"><h4>${name}</h4>${crewOf(t)
          .map((j) => row(j, t))
          .join('')}</div>`,
    )
    .join('')}</div>`
}
const agentRow = (j, note, end = '', cls = '', style = '') =>
  `<div class="crewRow ${cls}${j === r.me ? ' own' : ''}" style="${style}"><span><b>${agentName(j)}</b><small>${note}</small></span>${end === '' ? '' : `<strong>${end}</strong>`}</div>`

function agentWarmup() {
  const done = display ? 4 : r.warm[r.me].length
  if (done === 4)
    return `<h3>${display ? 'Everyone is warming up' : 'Warmed up'}</h3><p>These scores are your honest baseline. Everyone sees them later.</p>${display ? '' : r.warm[r.me].map((w, k) => `<div class="crewRow"><span><b>${agentJobs[k].name}</b><small>${agentResult(k, w)}</small></span><strong>${w.score}</strong></div>`).join('')}<small class="agentWait"></small>`
  const last = r.warm[r.me].at(-1)
  return (
    `<small>Try ${done + 1} of 4${last ? ` · Last one: ${agentResult(done - 1, last)}, ${last.score} points` : ' · No roles yet, so play it straight'}</small>` +
    agentTask(`${r.session}.${r.step}.${done}`, done, r.tasks[done], null)
  )
}
function agentRole() {
  const crew = crews[r.team[r.me]]
  return `<div class="agentRole"><small>You’re on the ${crew}</small><strong>${r.mole ? 'Mole' : 'Loyal'}</strong><p>${
    r.mole
      ? `Make the ${crew} lose without getting named. Choke when it counts, and play well enough to be trusted.`
      : `Help the ${crew} win. Work out whether a teammate is choking on purpose, then name them at the end.`
  }</p><p>${
    r.mole
      ? 'Your Job # hides the answer. Dots: the last two digits. Counting: the last digit is the seconds. Code: the whole number.'
      : 'Your Job # is only noise. A mole’s can hide the answer, so they can miss by a believable amount every time.'
  }</p></div>`
}
function agentRoles() {
  const odds = r.sureMoles
    ? 'Each crew has one mole.'
    : 'Each crew might have a mole.'
  const card = display
    ? ''
    : btn(
        agentPeek
          ? agentRole()
          : `<span class="roleIcon">${art(6)}</span><strong>Your role</strong><span>Tap to peek. Shield your screen.</span>`,
        'agentFlip()',
        'agentCard',
      )
  const ready = display
    ? ''
    : r.mine == null
      ? primary('I know my role', agentTap(true))
      : '<small>Waiting for the others</small>'
  return `<p>${odds}</p>${card || agentColumns((j) => agentRow(j, ''))}${ready}<small class="agentWait"></small>`
}
function agentFlip() {
  agentPeek = !agentPeek
  render()
}
const agentRoleButton = () =>
  display ? '' : btn('Check my role', "panel('Your role',agentRole())", 'quiet')
function agentChoose() {
  const mine = agentAction(r) === 'choose'
  const who = r.captains[r.chooser]
  return `<h3>${mine ? 'Pick the next job' : esc(r.names[who]) + ' picks the job'}</h3><p>The ${crews[r.chooser]} choose this one.</p><div class="agentList">${agentJobs.map((job, k) => (mine ? btn(job.name, agentTap(k)) : `<div class="crewRow"><b>${job.name}</b></div>`)).join('')}</div>${agentRoleButton()}`
}
function agentPickView() {
  const mine = agentAction(r) === 'pick'
  const job = agentJobs[r.k]
  const lines = agentColumns((j, t) => {
    const warm = r.warm[j][r.k]
    const note =
      (warm ? 'Warm-up ' + warm.score : 'No warm-up') +
      (r.captains[t] === j ? ' · Captain' : '')
    if (mine && t === r.team[r.me]) {
      const off = !r.choices[t].includes(j)
      return btn(
        `<span><b>${agentName(j)}</b><small>${off ? 'Drilled last time' : note}</small></span>`,
        agentTap(j),
        'crewRow',
        off,
      )
    }
    return agentRow(j, note, r.drillers[t] === j ? '⛏' : '')
  })
  const t = r.team[r.me]
  const line = mine
    ? 'Who do you trust? Tap your Driller.'
    : display
      ? 'Captains are picking their Drillers.'
      : r.drillers[t] == null
        ? esc(r.names[r.captains[t]]) + ' is picking your Driller.'
        : `${agentName(r.drillers[t])} drill${r.drillers[t] === r.me ? '' : 's'}. Waiting for the ${crews[1 - t]}.`
  return `<h3>${job.name}</h3><p>${line} The Driller counts ×${r.weight}.</p>${lines}${agentRoleButton()}`
}
function agentPlay() {
  const drill = r.drillers
    .map(
      (j, t) =>
        `<span class="crew-${t}">⛏ ${j === r.me ? 'You drill for the ' + crews[t] : esc(r.names[j])}</span>`,
    )
    .join('')
  const head = `<div class="drillers">${drill}</div>`
  if (display || r.mine != null)
    return `${head}<h3>${agentJobs[r.k].name}</h3><p>${display ? agentJobs[r.k].rule : 'Locked in. No excuses yet.'}</p><small class="agentWait"></small>`
  const startAt = r.voteDeadline - (r.voteSeconds - r.agentLead) * 1000
  return `${head}${agentTask(r.session + '.' + r.step, r.k, r.target, startAt)}<small class="jobNo">Job #<b>${r.jobNo}</b></small>`
}
function agentReveal(fresh) {
  const { k, results, drillers } = r.history.at(-1)
  // Drillers flip last.
  const order = r.names
    .map((_, j) => j)
    .sort((a, b) => drillers.includes(a) - drillers.includes(b))
  const table = agentColumns((j) => {
    const x = results[j]
    const warm = r.warm[j][k]
    return agentRow(
      j,
      agentResult(k, x) + (warm ? `<br>Warm-up ${warm.score}` : ''),
      (drillers.includes(j) ? '⛏ ' : '') + (x.away ? '–' : x.score),
      drillers.includes(j) ? 'driller' : '',
      `--row:${order.indexOf(j)}`,
    )
  })
  const next =
    display || r.mine != null
      ? ''
      : primary(r.job === 5 ? 'Ready to accuse' : 'Next job', agentTap(true))
  return `<div class="reveal${fresh ? ' fresh' : ''}"><h3>${agentJobs[k].name}</h3>${table}</div>${next}<div class="row"><small class="agentWait"></small>${agentRoleButton()}</div>`
}
function agentAccuse() {
  if (display)
    return `<h3>Who choked on purpose?</h3><p>Everyone is naming a suspect on their phone.</p><small class="agentWait"></small>`
  if (r.mine != null)
    return `<h3>${r.mine < 0 ? 'You named nobody' : 'You named ' + esc(r.names[r.mine])}</h3><p>Waiting for the others.</p><small class="agentWait"></small>`
  const t = r.team[r.me]
  const record = (j) =>
    r.history
      .filter((h) => h.drillers.includes(j))
      .map((h) => h.results[j].score)
      .join(', ')
  const suspects = crewOf(t)
    .filter((j) => j !== r.me)
    .map((j) =>
      btn(
        `<span><b>${esc(r.names[j])}</b><small>${record(j) ? 'As Driller: ' + record(j) : 'Never drilled'}</small></span>`,
        agentTap(j),
        'crewRow',
      ),
    )
  if (!r.sureMoles) suspects.push(btn('Nobody. We just suck.', agentTap(-1)))
  return `<h3>Who’s your mole?</h3><p>Right pays $200. A wrong name costs you $100 and pays them.</p><div class="agentList">${suspects.join('')}</div>`
}
function agentVerdict() {
  const { winner, moles, caught, pay } = r.result
  const race = winner < 0 ? 'Dead heat' : `The ${crews[winner]} drilled deepest`
  if (display)
    return [winner < 0 ? 'Dead heat!' : crews[winner] + ' win!', race]
  const mole = moles.includes(r.me)
  const won = winner === r.team[r.me]
  const title = mole
    ? caught.includes(r.me)
      ? 'Busted!'
      : pay[r.me]
        ? 'Clean getaway!'
        : 'You failed, mole!'
    : won
      ? 'You cracked it!'
      : winner < 0
        ? 'Dead heat!'
        : 'Out-drilled!'
  const gain = (pay[r.me] > 0 ? '+' : '') + cash(pay[r.me])
  return [title, `${race} · <b>${gain}</b>`]
}
// Their lowest score, beside what they did before they had a reason to miss.
function agentChoke(j) {
  const worst = r.history
    .filter((h) => !h.results[j].away)
    .sort((a, b) => a.results[j].score - b.results[j].score)[0]
  if (!worst) return ''
  const warm = r.warm[j][worst.k]
  return `<small>Worst choke: ${agentJobs[worst.k].name}, ${agentResult(worst.k, worst.results[j]).toLowerCase()}${warm ? `. Warm-up: ${agentResult(worst.k, warm).toLowerCase()}` : ''}.</small>`
}
function agentEnd() {
  const { moles, caught, named, pay } = r.result
  const [title, detail] = agentVerdict()
  const unmasked = crews
    .map((name, t) => {
      const mole = moles.find((j) => r.team[j] === t)
      return `<div class="unmasked crew-${t}">${mole == null ? `<b>${name}: no mole</b><small>They missed all by themselves.</small>` : `<b>${name} mole: ${agentName(mole)} · ${caught.includes(mole) ? 'Caught' : 'Not caught'}</b>${agentChoke(mole)}`}</div>`
    })
    .join('')
  const table = agentColumns((j) => {
    const who = named[j]
    const note = moles.includes(j)
      ? 'Mole'
      : who == null
        ? 'Named no one'
        : who < 0
          ? 'Said nobody'
          : 'Named ' + (who === r.me ? 'you' : esc(r.names[who]))
    return agentRow(j, note, (pay[j] > 0 ? '+' : '') + cash(pay[j]))
  })
  return `<div class="outcome" role="status"><h3>${title}</h3><p>${detail}</p></div>${agentRace()}${unmasked}${table}`
}
function agent() {
  const id = r.session + '.' + r.round + '.' + r.step
  if (agentStep !== id) {
    agentStep = id
    agentPeek = false
    // Nothing may cover a job, and a role never stays open between phases.
    if (modal.open && (r.phase === 'play' || modal.querySelector('.agentRole')))
      closeM()
  }
  if (r.end) return agentEnd()
  const fresh = r.phase === 'reveal' && agentShown !== id
  if (fresh) agentShown = id
  const body = {
    warmup: agentWarmup,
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
  if (agentPeek && r?.g === 6) agentFlip()
})
function agentImpact(s) {
  const { winner, moles, caught, pay } = s.result
  const names = moles.map((j) => s.names[j]).join(' & ')
  if (display)
    return impact('bang', moles.length ? 'Unmasked!' : 'No moles!', names)
  const gain = pay[s.me]
  if (caught.includes(s.me)) return impact('lose', 'Busted!')
  if (moles.includes(s.me) && gain > 0)
    return impact('jackpot', '+' + cash(gain), 'Clean getaway')
  if (gain > 0)
    return impact(
      winner === s.team[s.me] ? 'win' : 'cash',
      '+' + cash(gain),
      names && 'Mole: ' + names,
    )
  impact('lose', gain < 0 ? cash(gain) : 'Nothing!', names && 'Mole: ' + names)
}
function agentRules(options) {
  const choice = (label, id, values, current) =>
    `<label class="bar rule">${label}<select id="${id}">${values.map(([n, text]) => `<option value="${n}" ${n === current ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
  return (
    '<small>Two crews race through six skill jobs. A mole chokes on purpose. With 6 or 7 players each crew has one. With 4 or 5 it might not.</small>' +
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
