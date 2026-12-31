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
  ['More team games', phoneGames.slice(partyPicks.length)],
  ['New · 3D', newRaces],
  ['3D', games3D.slice(newRaces.length)],
  ['Solo testing', miniOrder.slice(partyOptions.length)],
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
  'volley',
  'paint',
  'beam',
  'mech',
  'brawl',
  'grapple',
  'truck',
]
function crewChoices(pick, testing, capable) {
  return crewGroups
    .slice(0, testing ? 5 : 4)
    .map(
      ([name, ids]) =>
        `<optgroup label="${name}">${ids.map((k) => `<option value="${k}" ${!capable && needs3D(k) ? 'disabled' : ''} ${k === pick ? 'selected' : ''}>${agentJobs[k].name}</option>`).join('')}</optgroup>`,
    )
    .join('')
}
// Hand-drawn miniatures stay legible even on a small room settings sheet.
const crewArt = {
  22: `<g transform="rotate(-12 22 22)"><ellipse cx="22" cy="23" rx="18" ry="15" fill="#b46143"/><ellipse cx="22" cy="20" rx="18" ry="15" fill="#ff9365"/><ellipse cx="22" cy="20" rx="12" ry="10" fill="#9874f2"/><path d="m8 12 5 3m13-9-1 4m11 17-5-3M17 30l-1 4" stroke="#fff3d4" stroke-width="4"/><circle cx="24" cy="18" r="6" fill="#ffd068"/><path d="M21 17h3" stroke="white"/></g>`,
  16: `<g transform="rotate(42 22 22)"><rect x="14" y="1" width="16" height="24" rx="8" fill="#98dfff"/><rect x="19" y="6" width="6" height="14" rx="3" fill="#262443"/><rect x="14" y="19" width="16" height="24" rx="8" fill="#ffc25c"/><rect x="19" y="24" width="6" height="14" rx="3" fill="#262443"/><path d="M22 15v13" stroke-width="6"/><path d="M22 15v13" stroke="white" stroke-width="2.5"/></g>`,
  12: `<g transform="rotate(7 22 22)"><path d="M17 39l5-10 6 10Z" fill="#ff797a"/><rect x="8" y="4" width="28" height="26" rx="5" fill="#7895c9"/><rect x="12" y="8" width="20" height="18" rx="2" fill="#394969"/><circle cx="22" cy="17" r="6" fill="#ffca5a"/><path d="M22 11v4M3 31h38" stroke-width="3"/></g>`,
  15: `<path d="M5 13 20 6l17 6-2 12Q21 46 8 26Z" fill="#9667c0"/><path d="M7 16Q22 25 37 16l-2 11Q19 39 7 25Z" fill="#2a203b"/><path d="M5 15Q1 8 22 5q18 0 18 9L22 20Z" fill="#135b8a"/><path d="M16 9h10l-5 7Z" fill="#ffcb65"/><path d="m13 21 5 3m12-3-5 3" stroke="#ff8470" stroke-width="4"/>`,
  23: `<circle cx="22" cy="22" r="18" fill="#fff1cf"/><path d="M4 22Q9 8 20 12q-5-6-1-8C9 6 4 12 4 22Z" fill="#ff7977"/><path d="M20 12Q35 8 39 23q-5 10-14 13 5-19-5-24Z" fill="#8ad9ff"/><path d="M20 12Q6 27 19 39 2 36 5 20Z" fill="#ffc75e"/><circle cx="20" cy="12" r="4" fill="white"/>`,
  24: `<g transform="rotate(24 22 22)"><path d="M22 32v-9h14v-12h-5" stroke="#8fd3ff" fill="none" stroke-width="4"/><rect x="7" y="5" width="26" height="13" rx="4" fill="#ffac34"/><path d="M9 11h22" stroke="#ffc96a"/><path d="M9 15v7q2 4 5 0v-4h6" fill="#ffac34"/><rect x="18" y="26" width="8" height="15" rx="3" fill="#48d1ed"/></g>`,
  29: `<g transform="rotate(-8 22 22)"><path d="M8 28v10h7v-9m14 0v9h7V28" stroke-width="4" fill="#5b526e"/><path d="M5 30V17l4-11h26l4 11v13Z" fill="#ff9245"/><path d="M10 17l2-7h20l2 7Z" fill="#90eaef"/><path d="M17 23h10m-10 4h10"/><path d="M4 29h36v5H4Z" fill="#a6bad6"/><path stroke="#fff0b8" stroke-width="4" d="M9 23h2m22 0h2"/></g>`,
  26: `<path d="M12 19 4 6l12 5m16 8 8-13-13 5" fill="#ffc35d"/><path d="M7 31V17l9-10h12l9 10v14l-8 7H15Z" fill="#d882ff"/><path d="m11 17 11 3 11-3-4 10H15Z" fill="#28203d"/><path d="m14 21 5 2m11-2-5 2" stroke="#a5fff1"/><path d="M15 37v-6h14v6m-9-5v5m4-5v5" fill="#b2b8fc"/>`,
  28: `<path d="M8 3c1 11 14 5 14 16" fill="none" stroke="#ebd4af" stroke-width="4"/><path d="M19 16v12c0 15 20 15 20 0l-4-7-4 8c-1 3-5 3-5-1V16Z" fill="#a2cdf9"/><circle cx="22" cy="15" r="7.5" fill="#ffd065"/><circle cx="22" cy="15" r="3" fill="#27263a"/>`,
  25: `<path d="m13 38 9-19 9 19Z" fill="#a198fb"/><g transform="rotate(14 22 22)"><rect x="3" y="18" width="38" height="7" rx="2" fill="#ffbf5c"/><rect x="28" y="6" width="12" height="12" rx="3" fill="#ff8378"/><path d="M7 21h14" stroke="#ffe7a8"/></g>`,
  27: `<g transform="rotate(20 22 22)"><rect x="9" y="29" width="24" height="10" rx="3" fill="#fff2d9"/><path d="M11 30C2 26 2 15 8 16 6 3 26 0 33 9q9 9-1 21Z" fill="#ff605d"/><path d="M7 16q6-3 9 6l5-1" fill="#ff8972"/><path d="M15 12q3-4 11-3" stroke="#ffc6b7" fill="none"/><path d="M15 34h10"/></g>`,
  19: `<path d="M4 40V20h13v20m8 0V10h14v30" fill="#91a7e8"/><path d="M8 26h4m17-10h6m-6 7h6m-6 7h6" stroke="#ffefbd" stroke-width="3"/><path d="M5 15Q8 2 23 6l-4-4m4 4-7 5" stroke="#5afedc" fill="none" stroke-width="3"/>`,
  21: `<path d="M3 9 16 15l6-3 6 3 13-6-5 19-8-3-6 15-6-15-8 3Z" fill="#6adacc"/><path d="M15 15l7 25 7-25" fill="#8367d9"/><circle cx="22" cy="12" r="8" fill="#ffaa55"/><path d="M17 11h10v4H17Z" fill="#322942"/>`,
  20: `<circle cx="22" cy="22" r="17" fill="#ff8e78"/><circle cx="22" cy="22" r="12" fill="#fff0d5"/><circle cx="22" cy="22" r="6" fill="#f45750"/><path d="M22 22 37 7m-7 7V7l7-5v5h5l-5 7Z" fill="#70d5ff"/>`,
}
function gameTiles(ids, chosen) {
  return ids
    .map(
      (k) =>
        `<label><input type="checkbox" value="${k}" ${chosen.includes(k) ? 'checked' : ''} onchange="crewOptions()"><svg viewBox="0 0 44 44" aria-hidden="true" stroke="#100f1a" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round">${crewArt[k]}</svg><span>${agentJobs[k].name}</span></label>`,
    )
    .join('')
}
function crewPage(idx) {
  modal
    .querySelectorAll('.crewTabs button')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)))
  modal
    .querySelectorAll('.miniChoices')
    .forEach((box, i) => (box.hidden = i !== idx))
}
function agentRules(options) {
  const chosen = allowedPicks(options.crewList)
  const three = chosen.every(needs3D)
  return `<div class="bar crewCaption"><b>Pick your games</b><output id="pickCount"></output></div>
    <div class="crewTabs">${['Party', '3D games'].map((title, i) => `<button type="button" onclick="crewPage(${i})" aria-pressed="${three === (i === 1)}">${title} <b></b></button>`).join('')}</div>
    <div class="miniChoices" role="group" aria-label="Party games" ${three ? 'hidden' : ''}>${gameTiles(phoneGames, chosen)}</div>
    <div class="miniChoices" role="group" aria-label="3D games" ${three ? '' : 'hidden'}>${gameTiles(games3D, chosen)}</div>
    <label class="bar rule">Play first<select id="crewPick"><option value="-1">Shuffle</option>${partyOptions.map((k) => `<option value="${k}" ${k === options.crewPick ? 'selected' : ''}>${agentJobs[k].name}</option>`).join('')}</select></label>
    <label class="bar rule">Optional sip for losing team<input id="crewDrinks" type="checkbox" ${options.crewDrinks === false ? '' : 'checked'}></label>`
}
function selectedMinis() {
  return Array.from(
    modal.querySelectorAll('.miniChoices input:checked'),
    (el) => +el.value,
  )
}
function crewOptions() {
  const picks = selectedMinis(),
    first = $('#crewPick')
  modal.querySelectorAll('.crewTabs b').forEach((b, i) => {
    const n = picks.filter((k) => Number(needs3D(k)) === i).length
    b.textContent = n || ''
  })
  if (!picks.includes(+first.value)) first.value = '-1'
  for (const el of first.options)
    el.disabled = el.hidden = +el.value !== -1 && !picks.includes(+el.value)
  first.closest('label').hidden = picks.length <= 1
  $('#pickCount').textContent = picks.length
    ? picks.length + (picks.length === 1 ? ' round' : ' rounds')
    : 'Pick at least one'
  const action = $('#applyRules')
  if (action) action.disabled = !picks.length
}
function crewCanvas(k, demo = false) {
  return `<canvas width="360" height="420" aria-label="${agentJobs[k].name}${demo ? ' preview' : ''}" class="arena" ${demo ? 'data-demo="' + (k - 6) + '"' : ''}></canvas>`
}
function crewPreview(k) {
  if (needs3D(k) && !start3())
    return '<p>This device doesn’t support WebGL 2.</p>'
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
  const testing = url.get('lab') === '1' || !partyOptions.includes(k)
  const capable = !!start3()
  const choices = testing
    ? capable
      ? miniOrder
      : flatGames
    : capable
      ? partyOptions
      : phoneGames
  const mix = testing
    ? 0
    : !capable && needs3D(k)
      ? 4
      : partyPicks.includes(k)
        ? 3
        : !needs3D(k)
          ? 4
          : newRaces.includes(k)
            ? 5
            : 6
  const list = tourFor(mix, !capable && testing)
  app.style.setProperty('--accent', colors[7])
  const available = !needs3D(k) || capable
  const next = (n) =>
    `crewPicker('${crewSlugs[choices[((choices.includes(k) ? choices.indexOf(k) : n > 0 ? -1 : 0) + n + choices.length) % choices.length] - 7]}')`
  app.innerHTML = `<header>${iconBtn('All games', icon('M15 5l-7 7 7 7'), 'home()')}<div class="title"><h2>Minigames</h2><small>You + 2 bots vs 3 bots</small></div><span></span></header>
  <section class="game mode-7 rushPicker">
  <div class="rushSelect">${iconBtn('Previous game', icon('M15 5l-7 7 7 7'), next(-1))}
  <select aria-label="Choose a game" onchange="crewPicker(crewSlugs[+this.value - 7])">${crewChoices(k, testing, capable)}</select>
  ${iconBtn('Next game', icon('M9 5l7 7-7 7'), next(1))}</div>
  <div class="crewMedia">${crewPreview(k)}</div>
  <p class="rushGoal">${available ? agentJobs[k].rule : 'The six party games work without 3D.'}</p>
  <div class="rushPlay">${primary('Play now', `crewPractice(${k})`, !available)}${btn('Play all ' + list.length, `crewPractice(-1,${mix})`)}</div>
  </section>`
  liveAnimate()
}
function crewPractice(k, mix = 0) {
  if (actionLock || !soloTest || r) return
  send('practice', {
    g: 7,
    quick: k >= 0,
    tour: k < 0,
    flat: k < 0 && !mix && !start3(),
    settings: {
      crewPick: k,
      crewMix: mix,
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
  if (r.end) {
    const winner = r.result.winner
    const title = winner < 0 ? 'Dead heat' : crews[winner] + ' win!'
    return `<div class="crewFinish"><h3 class="crew-${winner}">${winner < 0 ? '' : crewPin(winner)}${title}</h3>${crewBar(false)}${r.crewRounds > 6 ? '<small>Last six rounds · Full results in Log</small>' : ''}
    <div class="raceResults">${r.history
      .slice(-6)
      .map(
        (row) =>
          `<div><b class="crew-0">${miniScore(row.k, row.gains[0])}</b><span>${agentJobs[row.k].name}</span><b class="crew-1">${miniScore(row.k, row.gains[1])}</b></div>`,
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
  return `<div class="rushLive${needs3D(k) ? ' play3d' : ''}"><h3>${job.name}</h3>${crewCanvas(k)}<p>${r.mine != null ? 'Waiting for the other crew…' : job.rule}</p></div>`
}
