// Minigames. Team flags last one match. Every player takes part in every race.
const crews = ['Nuts', 'Bolts']
const agentJobs = Object.fromEntries(
  arcade.map((game, i) => [i + 7, { name: game.name, rule: game.how }]),
)
const agentPrompts = { brief: 'Ready?', play: 'Go!' }
const agentAction = (s) =>
  s.mine == null && !s.waiting && ['brief', 'play'].includes(s.phase)
    ? s.phase
    : ''
const crewOf = (t) => r.names.map((_, j) => j).filter((j) => r.team[j] === t)
const agentName = (j) => (j === r.me ? 'You' : esc(r.names[j]))
const agentSend = (v) => send('agent', { step: r.step, v })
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
    needs3D(r.k) &&
    !start3() &&
    !pending &&
    !actionLock &&
    !retryCode
  ) {
    agentSend({ no3d: true })
    return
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
  ['Party picks', partyPicks],
  ['More games', miniOrder.slice(partyPicks.length)],
]
const crewSlugs = [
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
  'knockout',
]
function crewChoices(pick) {
  return crewGroups
    .map(
      ([name, ids]) =>
        `<optgroup label="${name}">${ids.map((k) => `<option value="${k}" ${k === pick ? 'selected' : ''}>${agentJobs[k].name}</option>`).join('')}</optgroup>`,
    )
    .join('')
}
function agentRules(options) {
  return (
    `<label class="bar rule">Match<select id="crewMix" onchange="crewOptions()">${[
      [3, 'Party picks'],
      [0, 'All games'],
      [1, '2D only'],
      [2, '3D only'],
    ]
      .map(
        ([i, n]) =>
          `<option value="${i}" ${i === options.crewMix ? 'selected' : ''}>${n}</option>`,
      )
      .join('')}</select></label>
  <label class="bar rule">Opener<select id="crewPick"><option value="-1">Shuffle</option>${crewChoices(options.crewPick)}</select></label>` +
    optionRow('Rounds', 'crewRounds', [1, 3, 4, 5], options.crewRounds ?? 4) +
    `<label class="bar rule">Optional sip for the losing crew<input id="crewDrinks" type="checkbox" ${options.crewDrinks === false ? '' : 'checked'}></label>`
  )
}
function crewOptions() {
  const mix = +$('#crewMix').value
  const first = $('#crewPick')
  for (const el of first.options) {
    const k = +el.value
    el.disabled = el.hidden =
      k >= 0 &&
      (mix === 1
        ? needs3D(k)
        : mix === 2
          ? !needs3D(k)
          : mix === 3 && !partyPicks.includes(k))
  }
  if (first.selectedOptions[0]?.disabled) first.value = -1
  const rounds = $('#crewRounds')
  const limit = mix === 2 ? 3 : mix === 3 ? partyPicks.length : 5
  for (const el of rounds.options)
    el.disabled = el.hidden = Number(el.value) > limit
  if (+rounds.value > limit) rounds.value = limit
}
function crewCanvas(k, demo = false) {
  return `<canvas width="360" height="420" aria-label="${agentJobs[k].name}${demo ? ' preview' : ''}" class="arena" ${demo ? 'data-demo="' + (k - 6) + '"' : ''}></canvas>`
}
function crewPreview(k) {
  if (needs3D(k) && !start3())
    return '<p>3D needs WebGL 2. Choose a 2D game on this device.</p>'
  return crewCanvas(k, true)
}
function leaveCrew() {
  const k = r.k
  exitRoom()
  crewPicker(crewSlugs[k - 7])
}
function crewPicker(slug) {
  if (r || !soloTest) return
  const requested = 7 + crewSlugs.indexOf(slug)
  const k = miniOrder.includes(requested) ? requested : miniOrder[0]
  const featured = partyPicks.includes(k)
  const capable = !featured && !!start3()
  const choices = featured ? partyPicks : capable ? miniOrder : flatGames
  app.style.setProperty('--accent', colors[7])
  const available = !needs3D(k) || capable
  const next = (n) =>
    `crewPicker('${crewSlugs[choices[(choices.indexOf(k) + n + choices.length) % choices.length] - 7]}')`
  app.innerHTML = `<header>${iconBtn('All games', icon('M15 5l-7 7 7 7'), 'home()')}<div class="title"><h2>Minigames</h2><small>You + 2 bots vs 3 bots</small></div><span></span></header>
  <section class="game mode-7 rushPicker">
  <div class="rushSelect">${iconBtn('Previous game', icon('M15 5l-7 7 7 7'), next(-1))}
  <select aria-label="Choose a game" onchange="crewPicker(crewSlugs[+this.value - 7])">${crewChoices(k)}</select>
  ${iconBtn('Next game', icon('M9 5l7 7-7 7'), next(1))}</div>
  <div class="crewMedia">${crewPreview(k)}</div>
  <p class="rushGoal">${agentJobs[k].rule}</p>
  <div class="rushPlay">${primary('Play now', `crewPractice(${k})`, !available)}${btn('Play all ' + choices.length, featured ? 'crewPractice(-1,true)' : 'crewPractice(-1)')}</div>
  </section>`
  liveAnimate()
}
function crewPractice(k, featured = false) {
  if (actionLock || !soloTest || r) return
  send('practice', {
    g: 7,
    quick: k >= 0,
    tour: k < 0,
    flat: k < 0 && !featured && !start3(),
    settings: {
      crewPick: k,
      crewRounds: k < 0 ? 5 : 1,
      crewMix: featured ? 3 : 0,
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
  if (!playing) liveRun = null
  queueMicrotask(() => {
    agentTick()
    if ($('.arena')) liveAnimate()
  })
  if (r.end) {
    const winner = r.result.winner
    const title = winner < 0 ? 'Dead heat' : crews[winner] + ' win!'
    return `<div class="crewFinish"><h3 class="crew-${winner}">${winner < 0 ? '' : crewPin(winner)}${title}</h3>${crewBar(false)}${r.crewRounds > 5 ? '<small>Last five rounds · Full results in Log</small>' : ''}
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
    const fallback = needs3D(k) && !start3()
    return (
      crewResult() +
      crewBar(r.voteDeadline != null) +
      `<div class="crewBrief"><h3>${job.name}</h3><div class="crewMedia">${crewPreview(k)}</div>
    <p class="rushGoal">${job.rule}</p>${r.flatOnly ? '<small>2D games for this room</small>' : ''}
    ${r.practice ? '' : `<div class="crewLineup">${crews.map((_, t) => `<span class="crew-${t}">${crewOf(t).map(agentName).join(' · ')}</span>`).join('')}</div><small class="agentWait"></small>`}
    ${display ? '' : primary(ready ? 'Ready ✓' : r.practice ? 'Start round' : 'Ready', 'agentSend(true)', ready || fallback)}</div>`
    )
  }
  if (needs3D(k) && !start3())
    return '<h3>3D unavailable on this screen</h3><p>Waiting for the next round.</p>'
  agentStart()
  return `<div class="rushLive"><h3>${job.name}</h3>${crewCanvas(k)}<p>${r.mine != null ? 'Waiting for the other crew…' : job.rule}</p></div>`
}
