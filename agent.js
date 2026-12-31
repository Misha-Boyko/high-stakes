// Minigames. Team flags last one match. Every player takes part in every race.
const crews = ['Nuts', 'Bolts']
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
  ...arcade.map((game) => ({ name: game.name, rule: game.how })),
]
const agentPrompts = { brief: 'Ready?', play: 'Go!' }
const agentAction = (s) =>
  s.mine == null && !s.waiting && ['brief', 'play'].includes(s.phase)
    ? s.phase
    : ''
let agentRun = null,
  agentLoop = 0
const sweep = 650,
  showFor = [0, 0, 1600, 2200]
const crewOf = (t) => r.names.map((_, j) => j).filter((j) => r.team[j] === t)
const agentName = (j) => (j === r.me ? 'You' : esc(r.names[j]))
const agentSend = (v) => send('agent', { step: r.step, v })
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
    return intro + (k === 1 ? '<b>Get ready</b>' : '<b class="agentCount"></b>')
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

function agentTick() {
  if (r?.g !== 7 || r.waiting || r.end || r.pausedAt != null) return
  const left = Math.max(0, r.voteDeadline - gameNow())
  if (
    r.phase === 'brief' &&
    !display &&
    r.k >= 19 &&
    !start3() &&
    !pending &&
    !actionLock &&
    !retryCode
  ) {
    agentSend({ no3d: true })
    return
  }
  if (r.phase === 'play' && r.k < 7) {
    const run = agentRun
    if (isRace(r.k)) {
      drawCrewRace()
      if (run && agentAction(r) === 'play') flushRace(run)
    }
    if (
      run &&
      run.value == null &&
      agentAction(r) === 'play' &&
      left < 700 &&
      run.entry
    )
      agentKey('ok')
    agentDraw()
    agentFlush()
  }
  const clock = $('.agentClock')
  if (clock) {
    const seconds = r.phase === 'play' ? r.secs : r.voteSeconds
    clock.hidden = left > seconds * 1000
    clock.querySelector('b').textContent = Math.ceil(left / 1000) + 's'
    clock.querySelector('i').style.transform =
      `scaleX(${Math.min(1, left / (seconds * 1000))})`
  }
  const wait = $('.agentWait')
  if (wait && !r.practice) {
    const here = r.names
      .map((_, i) => i)
      .filter((i) => !r.idleSeats.includes(i))
    wait.textContent =
      here.filter((j) => r.locked.includes(j)).length +
      ' of ' +
      here.length +
      ' ready'
  }
}
const crewGroups = [
  ['Play together', 7, 18],
  ['3D races', 19, 21],
  ['Repair panels', 4, 6],
  ['Quick skills', 0, 3],
]
const crewSlugs = [
  'needle',
  'count',
  'dots',
  'code',
  'patch',
  'valves',
  'breakers',
  'tug',
  'getaway',
  'gate',
  'plates',
  'relay',
  'balance',
  'catch',
  'drill',
  'guard',
  'chain',
  'vent',
  'safe',
  'rooftop',
  'shootout',
  'wingsuit',
]
function crewChoices(pick) {
  return crewGroups
    .map(
      ([name, first, last]) =>
        `<optgroup label="${name}">${agentJobs
          .slice(first, last + 1)
          .map(
            (job, i) =>
              `<option value="${first + i}" ${first + i === pick ? 'selected' : ''}>${job.name}</option>`,
          )
          .join('')}</optgroup>`,
    )
    .join('')
}
function agentRules(options) {
  return (
    `<label class="bar rule">Match<select id="crewMix" onchange="crewOptions()">${['All games', '2D only', '3D only'].map((n, i) => `<option value="${i}" ${i === options.crewMix ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="bar rule">First race<select id="crewPick"><option value="-1">Shuffle</option>${crewChoices(options.crewPick)}</select></label>` +
    optionRow('Races', 'crewRounds', [1, 3, 5], options.crewRounds ?? 5) +
    `<label class="bar rule">Optional sip for the losing crew<input id="crewDrinks" type="checkbox" ${options.crewDrinks === false ? '' : 'checked'}></label>`
  )
}
function crewOptions() {
  const mix = +$('#crewMix').value
  const first = $('#crewPick')
  for (const el of first.options) {
    const k = +el.value
    el.disabled = el.hidden =
      k >= 0 && (mix === 1 ? k >= 19 : mix === 2 ? k < 19 : false)
  }
  if (first.selectedOptions[0]?.disabled) first.value = -1
  const rounds = $('#crewRounds')
  rounds.querySelector('[value="5"]').disabled = mix === 2
  if (mix === 2 && rounds.value === '5') rounds.value = 3
}
function crewCanvas(k, demo = false) {
  return `<canvas width="360" height="420" aria-label="${agentJobs[k].name}${demo ? ' preview' : ''}" class="arena" ${demo ? 'data-demo="' + (k - 6) + '"' : ''}></canvas>`
}
function crewPreview(k) {
  if (k >= 19 && !start3())
    return '<p>3D needs WebGL 2. Choose a 2D race on this device.</p>'
  if (k >= 7) return crewCanvas(k, true)
  if (isRace(k)) return crewPanelPreview(k)
  const icons = [
    '<path d="M42 97a78 78 0 0 1 156 0" stroke="#8fd3ff"/><path d="M137 19l-6 28" stroke="#64e4bf"/><path d="M120 97l24-56"/><circle cx="120" cy="97" r="5"/>',
    '<circle cx="120" cy="66" r="44" stroke="#8fd3ff"/><path d="M114 8h12m-6 2v10m38 12 9-9m-47 20v23l16 10"/>',
    Array.from(
      { length: 16 },
      (_, i) =>
        `<circle cx="${36 + (i % 6) * 34 + Math.sin(i * 5) * 8}" cy="${28 + Math.floor(i / 6) * 33 + Math.cos(i * 3) * 9}" r="4" stroke="${i % 3 ? '#8fd3ff' : '#ffd068'}"/>`,
    ).join(''),
    '<rect x="33" y="32" width="174" height="60" rx="14" stroke="#8fd3ff"/><path d="M58 58h1m23 0h1m23 0h1m23 0h1m23 0h1m23 0h1" stroke-width="12"/>',
  ]
  return `<svg viewBox="0 0 240 120" class="skillPic" aria-hidden="true"><g stroke-width="7" fill="none" stroke-linecap="round" stroke="#ffd068">${icons[k]}</g></svg>`
}
function leaveCrew() {
  const k = r.k
  exitRoom()
  crewPicker(crewSlugs[k])
}
function crewPicker(slug) {
  if (r || !soloTest) return
  const k = crewSlugs.includes(slug) ? crewSlugs.indexOf(slug) : 7
  app.style.setProperty('--accent', colors[7])
  const available = k < 19 || !!start3()
  const order = crewGroups.flatMap(([, a, b]) =>
    Array.from({ length: b - a + 1 }, (_, i) => a + i),
  )
  const next = (n) =>
    `crewPicker('${crewSlugs[order[(order.indexOf(k) + n + order.length) % order.length]]}')`
  app.innerHTML = `<header>${iconBtn('All games', icon('M15 5l-7 7 7 7'), 'home()')}<div class="title"><h2>Minigames</h2><small>You + 2 bots vs 3 bots</small></div><span></span></header>
  <section class="game mode-7 rushPicker">
  <div class="rushSelect">${iconBtn('Previous race', icon('M15 5l-7 7 7 7'), next(-1))}
  <select aria-label="Choose a race" onchange="crewPicker(crewSlugs[+this.value])">${crewChoices(k)}</select>
  ${iconBtn('Next race', icon('M9 5l7 7-7 7'), next(1))}</div>
  <div class="crewMedia">${crewPreview(k)}</div>
  <p class="rushGoal">${agentJobs[k].rule}</p>
  <div class="rushPlay">${primary('Play race', `crewPractice(${k})`, !available)}${btn(start3() ? 'Play all 15' : 'Play all 12', 'crewPractice(-1)')}</div>
  </section>`
  liveAnimate()
}
function crewPractice(k) {
  if (actionLock || !soloTest || r) return
  send('practice', {
    g: 7,
    quick: k >= 0,
    tour: k < 0,
    flat: k < 0 && !start3(),
    settings: {
      crewPick: k,
      crewRounds: k < 0 ? 5 : 1,
      crewMix: 0,
      crewDrinks: false,
    },
  })
}
function crewBar(clock) {
  return `<div class="agentBar">${crews.map((name, t) => `<b class="crew-${t}">${crewPin(t)}${name}${r.team[r.me] === t ? ' (you)' : ''} ${r.crewRounds > 1 ? '· ' + r.wins[t] : ''}</b>`).join('')}${clock ? '<span hidden class="agentClock" role="timer"><b></b><span aria-hidden="true"><i></i></span></span>' : ''}</div>`
}
function crewResult() {
  const prev = r.history.at(-1)
  if (!prev) return ''
  const status = prev.winner < 0 ? 'Tie' : crews[prev.winner] + ' win'
  return `<div class="rushResult" role="status"><div>${status} · Nuts ${prev.gains[0]}% / Bolts ${prev.gains[1]}%</div></div>`
}
function agent() {
  const k = r.k,
    job = agentJobs[k]
  const playing = r.phase === 'play'
  if (!playing || k >= 7) agentRun = null
  if (!playing || k < 7) liveRun = null
  queueMicrotask(() => {
    agentTick()
    if ($('.agentStage')) agentAnimate()
    if ($('.arena')) liveAnimate()
  })
  if (r.end) {
    const winner = r.result.winner
    const title = winner < 0 ? 'Dead heat' : crews[winner] + ' win!'
    return `<div class="crewFinish"><h3 class="crew-${winner}">${winner < 0 ? '' : crewPin(winner)}${title}</h3>${crewBar(false)}${r.tour ? '<small>Last five races · Full results in Log</small>' : ''}
    <div class="raceResults">${r.history
      .slice(-5)
      .map(
        (row) =>
          `<div><b class="crew-0">${row.gains[0]}%</b><span>${agentJobs[row.k].name}</span><b class="crew-1">${row.gains[1]}%</b></div>`,
      )
      .join('')}</div></div>`
  }
  if (!playing) {
    const ready = r.mine != null
    const fallback = k >= 19 && !start3()
    return (
      crewResult() +
      crewBar(r.voteDeadline != null) +
      `<div class="crewBrief"><h3>${job.name}</h3><div class="crewMedia">${crewPreview(k)}</div>
    <p class="rushGoal">${job.rule}</p>${r.flatOnly ? '<small>2D races for this room</small>' : ''}
    ${r.practice ? '' : `<div class="crewLineup">${crews.map((_, t) => `<span class="crew-${t}">${crewOf(t).map(agentName).join(' · ')}</span>`).join('')}</div><small class="agentWait"></small>`}
    ${display ? '' : primary(ready ? 'Ready ✓' : r.practice ? 'Start race' : 'Ready', 'agentSend(true)', ready || fallback)}</div>`
    )
  }
  if (k >= 7) {
    if (k >= 19 && !start3())
      return '<h3>3D unavailable on this screen</h3><p>Waiting for the next race.</p>'
    agentStart()
    return `<div class="rushLive"><h3>${job.name}</h3>${crewCanvas(k)}<p>${r.mine != null ? 'Waiting for the other crew…' : job.rule}</p></div>`
  }
  const top = crewBar(k !== 1) + (isRace(k) ? liveCrewRace() : '')
  if (display || (r.mine != null && !isRace(k)))
    return (
      top +
      `<h3>${job.name}</h3><p>${display ? job.rule : 'Locked in. Waiting for the others.'}</p>`
    )
  return top + agentTask(crewKey(), k, r.target, crewStartAt())
}
