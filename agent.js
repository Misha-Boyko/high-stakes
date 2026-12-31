// Minigames. Team flags last one match. Every player takes part in every race.
const crews = ['Nuts', 'Bolts']
const crewGame = (k) => (isExtra(k) ? extras.arcade[k - 30] : arcade[k - 7])
const crewCatalog = [
  ['Classic five', partyPicks],
  ['Duels', extraDuels],
  ['Word games', [36, 44, 45]],
  ['Precision', [37, 38, 39, 40, 41, 42, 43]],
  ['Team action', [30, 31, 32, 33, 34, 35]],
]
const agentJobs = Object.fromEntries(
  allPicks.map((k) => [k, { name: crewGame(k).name, rule: crewGame(k).how }]),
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
  const racingExtra = r.phase === 'play' && liveRun?.extra
  if (racingExtra) refreshLadder()
  const left = racingExtra
    ? Math.max(0, 1000 * (r.secs - agentClockNow(liveRun)))
    : Math.max(0, r.voteDeadline - gameNow())
  if (
    r.phase === 'brief' &&
    !display &&
    needs3D(r.k) &&
    !crewSupports(r.k) &&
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
const crewSlugs = {
  22: 'knockout',
  16: 'chain',
  12: 'balance',
  15: 'guard',
  27: 'brawl',
  ...Object.fromEntries(extraPicks.map((k) => [k, crewSlug(crewGame(k).name)])),
}
function crewSlug(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z]/g, '')
}
function crewSupports(k) {
  return !needs3D(k) || !!(isExtra(k) ? extras.start3() : start3())
}
function crewChoices(pick, choices) {
  return crewCatalog
    .map(
      ([title, ids]) =>
        `<optgroup label="${title}">${ids.map((k) => `<option value="${k}" ${choices.includes(k) ? '' : 'disabled'} ${k === pick ? 'selected' : ''}>${agentJobs[k].name}</option>`).join('')}</optgroup>`,
    )
    .join('')
}
// Hand-drawn miniatures stay legible even on a small room settings sheet.
const crewArt = {
  22: `<g transform="rotate(-12 22 22)"><ellipse cx="22" cy="23" rx="18" ry="15" fill="#b46143"/><ellipse cx="22" cy="20" rx="18" ry="15" fill="#ff9365"/><ellipse cx="22" cy="20" rx="12" ry="10" fill="#9874f2"/><path d="m8 12 5 3m13-9-1 4m11 17-5-3M17 30l-1 4" stroke="#fff3d4" stroke-width="4"/><circle cx="24" cy="18" r="6" fill="#ffd068"/><path d="M21 17h3" stroke="white"/></g>`,
  16: `<g transform="rotate(42 22 22)"><rect x="14" y="1" width="16" height="24" rx="8" fill="#98dfff"/><rect x="19" y="6" width="6" height="14" rx="3" fill="#262443"/><rect x="14" y="19" width="16" height="24" rx="8" fill="#ffc25c"/><rect x="19" y="24" width="6" height="14" rx="3" fill="#262443"/><path d="M22 15v13" stroke-width="6"/><path d="M22 15v13" stroke="white" stroke-width="2.5"/></g>`,
  12: `<g transform="rotate(7 22 22)"><path d="M17 39l5-10 6 10Z" fill="#ff797a"/><rect x="8" y="4" width="28" height="26" rx="5" fill="#7895c9"/><rect x="12" y="8" width="20" height="18" rx="2" fill="#394969"/><circle cx="22" cy="17" r="6" fill="#ffca5a"/><path d="M22 11v4M3 31h38" stroke-width="3"/></g>`,
  15: `<path d="M5 13 20 6l17 6-2 12Q21 46 8 26Z" fill="#9667c0"/><path d="M7 16Q22 25 37 16l-2 11Q19 39 7 25Z" fill="#2a203b"/><path d="M5 15Q1 8 22 5q18 0 18 9L22 20Z" fill="#135b8a"/><path d="M16 9h10l-5 7Z" fill="#ffcb65"/><path d="m13 21 5 3m12-3-5 3" stroke="#ff8470" stroke-width="4"/>`,
  27: `<g transform="rotate(20 22 22)"><rect x="9" y="29" width="24" height="10" rx="3" fill="#fff2d9"/><path d="M11 30C2 26 2 15 8 16 6 3 26 0 33 9q9 9-1 21Z" fill="#ff605d"/><path d="M7 16q6-3 9 6l5-1" fill="#ff8972"/><path d="M15 12q3-4 11-3" stroke="#ffc6b7" fill="none"/><path d="M15 34h10"/></g>`,
}
let crewSelection = []
function gameTiles(ids, chosen) {
  return ids
    .map((k) => {
      const art = crewArt[k]
        ? `<svg viewBox="0 0 44 44" aria-hidden="true" stroke="#100f1a" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round">${crewArt[k]}</svg>`
        : ''
      return `<label><input type="checkbox" value="${k}" ${chosen.includes(k) ? 'checked' : ''} onchange="crewOptions(this)">${art}<span>${agentJobs[k].name}</span></label>`
    })
    .join('')
}
function agentRules(options) {
  crewSelection = [...allowedPicks(options.crewList)]
  const selected = crewCatalog.findIndex(([, ids]) =>
    ids.includes(crewSelection[0]),
  )
  return `<div class="bar crewCaption"><b>Pick your games</b><output id="pickCount"></output></div>
    <div class="crewPresets">${btn('Classic five', "crewPreset('classic')", 'quiet')}${btn('Mix six', "crewPreset('mix')", 'quiet')}${btn('Clear', "crewPreset('clear')", 'quiet')}</div>
    <div class="rule" hidden><input type="checkbox" id="crewMix" ${options.crewMix ? 'checked' : ''}></div>
    <div id="crewCatalog">${crewCatalog.map(([title, ids], index) => `<details name="crewCategory" ${index === selected ? 'open' : ''}><summary>${title}<small></small></summary><div class="miniChoices" role="group" aria-label="${title}">${gameTiles(ids, crewSelection)}</div></details>`).join('')}</div>
    <small id="crewMixInfo">Hot Potato, a cutting game, two duels, a wild card and a double-points Rooftop Run finale.</small>
    <label class="bar rule">Play first<select id="crewPick"><option value="-1">Shuffle</option>${allPicks.map((k) => `<option value="${k}" ${k === options.crewPick ? 'selected' : ''}>${agentJobs[k].name}</option>`).join('')}</select></label>
    <label class="bar rule">Play in pick order<input id="crewOrder" type="checkbox" onchange="crewOptions()" ${options.crewOrder ? 'checked' : ''}></label>
    <label class="bar rule">Optional sip prompts<input id="crewDrinks" type="checkbox" onchange="crewOptions()" ${options.crewDrinks === false ? '' : 'checked'}></label>
    <small id="crewDrinkHint"></small>
    <label class="bar rule">Collect and give sips<input id="crewBeers" type="checkbox" ${options.crewBeers === false ? '' : 'checked'}></label>`
}
function crewPreset(mode) {
  $('#crewMix').checked = mode === 'mix'
  crewSelection = mode === 'clear' ? [] : [...partyPicks]
  for (const box of modal.querySelectorAll('.miniChoices input'))
    box.checked = crewSelection.includes(+box.value)
  if (mode === 'classic') $('#crewCatalog details').open = true
  crewOptions()
}
function selectedMinis() {
  return [...crewSelection]
}
function crewOptions(box) {
  if (box) {
    crewSelection = crewSelection.filter((k) => k !== +box.value)
    if (box.checked) crewSelection.push(+box.value)
    if (!partyPicks.includes(+box.value)) $('#crewOrder').checked = true
  }
  const picks = selectedMinis(),
    first = $('#crewPick'),
    mix = $('#crewMix').checked
  for (const group of modal.querySelectorAll('#crewCatalog details')) {
    group.querySelector('small').textContent =
      group.querySelectorAll('input:checked').length +
      ' / ' +
      group.querySelectorAll('input').length
  }
  $('#crewCatalog').hidden = mix
  $('#crewMixInfo').hidden = !mix
  $('#crewOrder').closest('label').hidden = mix || picks.length <= 1
  const hint = $('#crewDrinkHint')
  hint.hidden = !$('#crewDrinks').checked
  hint.textContent =
    mix || picks.some(isExtra)
      ? 'Losing team · 1 sip each. Last place in a new game · 1 extra. Double-points finales double the prompts.'
      : 'Losing team · 1 sip each. Nobody drinks on a tie.'
  $('#crewBeers').closest('label').hidden =
    !$('#crewDrinks').checked || (!mix && !picks.some(isExtra))
  if (!picks.includes(+first.value) || $('#crewOrder').checked || mix)
    first.value = '-1'
  for (const el of first.options)
    el.disabled = el.hidden = +el.value !== -1 && !picks.includes(+el.value)
  first.closest('label').hidden =
    mix || picks.length <= 1 || $('#crewOrder').checked
  $('#pickCount').textContent = mix
    ? '6 rounds'
    : picks.length
      ? picks.length + (picks.length === 1 ? ' round' : ' rounds')
      : 'Pick at least one'
  const action = $('#applyRules')
  if (action) action.disabled = !picks.length && !mix
}
function crewCanvas(k, demo = false) {
  return `<canvas width="360" height="420" aria-label="${agentJobs[k].name}${demo ? ' preview' : ''}" class="arena" ${demo ? 'data-demo="' + (k - 6) + '"' : ''}></canvas>`
}
function crewPreview(k) {
  if (!crewSupports(k)) return '<p>This device doesn’t support WebGL 2.</p>'
  return crewCanvas(k, true)
}
function leaveCrew() {
  const k = r.k
  exitRoom()
  crewPicker(crewSlugs[k])
}
function crewInstructions(k) {
  const game = crewGame(k)
  if (agentThumbs() || display) return game.how
  const goal = game.desktopGoal ?? game.how
  return `${goal}<span class="crewKeys">${game.pc}</span>`
}
function crewPicker(slug) {
  if (r || !soloTest) return
  const choices = crewCatalog.flatMap(([, ids]) => ids).filter(crewSupports)
  const legacy = {
    mech: 'mechfight',
    grapple: 'grappleswing',
    rooftop: 'rooftoprun',
  }
  const alias = legacy[crewSlug(slug)] ?? crewSlug(slug)
  const k =
    allPicks.find(
      (id) => crewSlugs[id] === alias || crewSlug(agentJobs[id].name) === alias,
    ) ?? choices[0]
  const classicCount = choices.filter((id) => partyPicks.includes(id)).length
  const available = choices.includes(k)
  const index = choices.indexOf(k)
  app.style.setProperty('--accent', colors[7])
  const next = (n) => {
    const from = index < 0 && n < 0 ? 0 : index
    return `crewPicker('${crewSlugs[choices[(from + n + choices.length) % choices.length]]}')`
  }
  app.innerHTML = `<header>${iconBtn('All games', icon('M15 5l-7 7 7 7'), 'home()')}<div class="title"><h2>Minigames</h2><small>You + 2 bots vs 3 bots</small></div><span></span></header>
  <section class="game mode-7 rushPicker">
  <div class="rushSelect">${iconBtn('Previous game', icon('M15 5l-7 7 7 7'), next(-1))}
  <select aria-label="Choose a game" onchange="crewPicker(crewSlugs[this.value])">${crewChoices(k, choices)}</select>
  ${iconBtn('Next game', icon('M9 5l7 7-7 7'), next(1))}</div>
  <div class="crewMedia">${crewPreview(k)}</div>
  <p class="rushGoal">${available ? crewInstructions(k) : 'This game needs WebGL 2. Pick any enabled game.'}</p>
  <div class="rushPlay">${primary('Play now', `crewPractice(${k})`, !available)}${isExtra(k) ? btn('Mix six', 'crewPractice(-2)') : btn('Classic ' + classicCount, 'crewPractice(-1)')}</div>
  </section>`
  liveAnimate()
}
function crewPractice(k) {
  if (actionLock || !soloTest || r) return
  send('practice', {
    g: 7,
    quick: k >= 0,
    tour: k === -1,
    flat: k < 0 && !start3(),
    settings: {
      crewPick: k,
      crewMix: k === -2,
      crewDrinks: true,
      crewBeers: false,
    },
  })
}
function crewBar(clock) {
  return `<div class="agentBar">${crews.map((name, t) => `<b class="crew-${t}">${crewPin(t)}${name}${r.team[r.me] === t ? ' (you)' : ''} ${r.crewRounds > 1 ? '· ' + r.wins[t] : ''}</b>`).join('')}${clock ? '<span hidden class="agentClock" role="timer"><b></b><span aria-hidden="true"><i></i></span></span>' : ''}</div>`
}
function crewSips() {
  const sips = r.history.at(-1)?.sips
  if (!r.crewDrinks || !sips?.some(Boolean)) return ''
  const rows = [...new Set(sips)]
    .filter(Boolean)
    .sort((a, b) => b - a)
    .map((n) => {
      const people = sips.flatMap((v, i) => (v === n ? [agentName(i)] : []))
      return `<span>${people.join(', ')} · ${n} ${n === 1 ? 'sip' : 'sips'}${people.length > 1 ? ' each' : ''}</span>`
    })
  if (r.phase === 'brief')
    return `<div class="raceGlasses briefSips">${rows.join('')}</div>`
  return `<div class="raceGlasses">${rows.join('')}</div><small>${r.practice ? 'Practice · ' : ''}Optional · Any drink</small>`
}
function crewResult() {
  const prev = r.history.at(-1)
  if (!prev) return ''
  const status = prev.winner < 0 ? 'Tie' : crews[prev.winner] + ' win'
  return `<div class="rushResult" role="status"><div>${status} · Nuts ${miniScore(prev.k, prev.gains[0])} / Bolts ${miniScore(prev.k, prev.gains[1])}</div></div>`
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
  if (r.phase === 'results') return crewRewards()
  if (r.end) {
    const winner = r.result.winner
    const title = winner < 0 ? 'Dead heat' : crews[winner] + ' win!'
    return `<div class="crewFinish"><h3 class="crew-${winner}">${winner < 0 ? '' : crewPin(winner)}${title}</h3>${crewBar(false)}
    ${crewSips()}${r.byPoints ? raceLadder(r.points) : ''}
    <div class="raceResults">${r.history
      .map(
        (row) =>
          `<div><b class="crew-0">${miniScore(row.k, row.gains[0])}</b><span>${agentJobs[row.k].name}</span><b class="crew-1">${miniScore(row.k, row.gains[1])}</b></div>`,
      )
      .join('')}</div></div>`
  }
  if (!playing) {
    const ready = r.mine != null
    const fallback = !crewSupports(k)
    return (
      crewResult() +
      (!isExtra(r.history.at(-1)?.k) || r.practice ? crewSips() : '') +
      crewBar(r.voteDeadline != null) +
      `<div class="crewBrief"><h3>${job.name}</h3><div class="crewMedia">${crewPreview(k)}</div>
    <p class="rushGoal">${crewInstructions(k)}</p>${isExtra(k) ? `<small>${r.byPoints && r.crewRounds > 1 && r.job === r.crewRounds - 1 ? 'Double points · ' : ''}${crewGame(k).stand ? 'Three lives · Last one standing' : 'Beat their average'}${r.beersOn ? ' · Collect 🍺 to give sips' : ''}</small>` : ''}${r.flatOnly ? '<small>2D games for this room</small>' : ''}
    ${r.practice ? '' : `<div class="crewLineup">${crews.map((_, t) => `<span class="crew-${t}">${crewOf(t).map(agentName).join(' · ')}</span>`).join('')}</div><small class="agentWait"></small>`}
    ${display ? '' : primary(ready ? 'Ready ✓' : r.practice ? 'Start round' : 'Ready', 'agentSend(true)', ready || fallback)}</div>`
    )
  }
  if (!crewSupports(k))
    return '<h3>3D unavailable on this screen</h3><p>Waiting for the next round.</p>'
  agentStart()
  if (isExtra(k)) {
    const rule = liveRun.desktop ? crewGame(k).pc : crewGame(k).button
    return `<div class="raceStage"><div class="raceHUD"><h3>${job.name}</h3><span class="agentClock" hidden><b></b><span><i></i></span></span></div>
    <div class="tug"><i></i></div>
    <div class="raceTrack">${crewCanvas(k)}</div>
    <aside class="miniRanks"><h4>Standings</h4><div class="liveRanks"></div></aside>
    <p>${r.mine != null ? 'Waiting for the other crew…' : rule}</p></div>`
  }
  return `<div class="rushLive${needs3D(k) ? ' play3d' : ''}"><h3>${job.name}</h3>${crewCanvas(k)}<p>${r.mine != null ? 'Waiting for the other crew…' : liveRun.desktop ? crewGame(k).pc : job.rule}</p></div>`
}

function raceLadder(points, live = false) {
  const order = points
    .map((_, i) => i)
    .sort((a, b) => points[b] - points[a] || a - b)
  return `<ol class="raceLadder">${order
    .map((seat, i) => {
      const place = points.filter((n) => n > points[seat]).length + 1
      const show = i < 3 || seat === r.me
      return `<li class="crew-${r.team[seat]} ${seat === r.me ? 'own' : ''} ${live && !show ? 'desktopOnly' : ''}"><i>${place}</i><b>${agentName(seat)}</b><strong>${points[seat]}</strong></li>`
    })
    .join('')}</ol>`
}
function refreshLadder() {
  const panel = $('.liveRanks')
  if (!panel || !liveRun?.extra) return
  const points = r.points.slice()
  const boost =
    r.byPoints && r.crewRounds > 1 && r.job === r.crewRounds - 1 ? 2 : 1
  for (const c of liveRun.crews)
    for (const m of c.members)
      points[m.p.seat] += boost * extras.arcadeShared(liveRun, m)
  const scoreKey = points.join(',')
  if (panel.dataset.scores !== scoreKey) {
    panel.dataset.scores = scoreKey
    panel.innerHTML = raceLadder(points, true)
  }
}
function crewRewards() {
  const left = r.bank[r.me]
  const give =
    !display && left
      ? `<div class="raceGifts"><strong>Give ${left} ${left === 1 ? 'sip' : 'sips'}</strong><div class="row">${r.names.map((name, i) => (i === r.me ? '' : btn(esc(name), `agentSend({give:${i},left:${left}})`, 'quiet'))).join('')}</div></div>`
      : ''
  return `${crewBar(true)}${crewResult()}${give}${crewSips()}${raceLadder(r.points)}${!display && r.me === 0 ? primary('Continue', 'agentSend({continue:true})') : ''}`
}
