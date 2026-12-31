// The progress bars are identical on both crews' phones. The private role
// card explains the extra gesture, so a glance at the board reveals no role.
function liveCrewRace() {
  return `<div class="race liveCrew">${crews
    .map((name, t) => {
      const own = t === r.team[r.me]
      const tag = own ? 'button' : 'div'
      return `<${tag} class="crew-${t}" ${own ? 'onclick="armDelay()" aria-label="Your crew progress"' : ''}>
    <span>${name}${own ? ' · You' : ''}</span><span class="drill"><i></i><svg viewBox="0 0 43 26" aria-hidden="true"><g stroke="#100f19" stroke-width="2" stroke-linejoin="round"><path fill="#94a0bc" d="M24 4L41 13 24 22Z"/><path d="M29 7v12M34 10v6" stroke-width="1.5"/><rect x="3" y="3" width="23" height="18" rx="5" fill="currentColor"/><path fill="#252234" d="M10 5h10v8H10z"/><path stroke="#90c7dd" d="M13 8h4"/><path stroke="#fff5bd" d="M4 7H1M4 13H0"/><circle cx="9" cy="21" r="4" fill="#585069"/><circle cx="21" cy="21" r="4" fill="#585069"/></g></svg></span><b>0%</b></${tag}>`
    })
    .join('')}</div>`
}
function drawCrewRace() {
  document.querySelectorAll('.liveCrew > *').forEach((row, t) => {
    const n = r.progress[t]
    row.style.setProperty('--to', n / 100)
    row.querySelector('b').textContent = n + '%'
    row.classList.toggle(
      'armed',
      t === r.team[r.me] && (r.jamUsed || !!agentRun?.jam),
    )
  })
}
function armDelay() {
  if (!r.mole || r.jamUsed || !raceActive(agentRun) || agentRun.panelLocked)
    return
  agentRun.jam = true
  drawCrewRace()
  flushRace(agentRun)
}
function raceActive(run) {
  return (
    run &&
    run === agentRun &&
    isRace(run.k) &&
    r.g === 7 &&
    r.phase === 'play' &&
    r.pausedAt == null &&
    r.mine == null &&
    run.stage === 'input' &&
    gameNow() < r.voteDeadline &&
    gameNow() >= run.startAt
  )
}
// Batch taps while a packet is in flight. A reconnect restores the most
// recent accepted prefix. Local input never waits for another phone.
function flushRace(run) {
  if (!raceActive(run) || pending || retryCode || actionLock || !run.taps)
    return
  if (run.taps.length <= r.myTaps.length && (!run.jam || r.jamUsed)) return
  const count = run.taps.length
  agentSend({ taps: run.taps.slice(), jam: !!run.jam }).then((ok) => {
    if (ok && run.taps.length > count) flushRace(run)
  })
}
function valveLabel(i, left) {
  return (
    'Valve ' +
    (i + 1) +
    ', ' +
    (left ? left + (left === 1 ? ' tap left' : ' taps left') : 'locked')
  )
}
function consolePanel(run, board) {
  const { k, target } = run
  const signs = ['diamond', 'circle', 'triangle', 'cross']
  const controls = Array.from(
    { length: k === 4 ? 8 : target.length },
    (_, i) => {
      const n = k === 4 ? (i < 4 ? i : target[i - 4]) : i
      const label =
        k === 4
          ? (i < 4 ? 'Left ' : 'Right ') + signs[n]
          : k === 5
            ? valveLabel(i, target[i] - board.cells[i])
            : 'Breaker ' + target[i]
      const locked = k === 5 ? board.cells[i] === target[i] : board.cells[n]
      const [x, y, w, h] =
        k === 4
          ? [i < 4 ? 2 : 50, 7 + (i % 4) * 20, 48, 20]
          : k === 5
            ? [5 + i * 30, 10, 30, 80]
            : [7 + (i % 3) * 29, 7 + Math.floor(i / 3) * 27, 29, 27]
      const pressed =
        k === 4 && i < 4 ? `aria-pressed="${board.selected === i}"` : ''
      return `<button ${pressed} style="left:${x}%;top:${y}%;width:${w}%;height:${h}%" aria-label="${label}" onclick="racePress(${i})" ${locked ? 'disabled' : ''}></button>`
    },
  ).join('')
  return `<div class="raceConsole">${raceArtwork(k, target, board)}${controls}</div>`
}
function racePanel(run) {
  run.taps ??= r.myTaps.slice()
  const board = raceRead(run.k, run.target, run.taps)
  const locked = board.done === board.max
  run.panelLocked = locked
  const job = agentJobs[run.k]
  return `<div class="raceIntro"><h3>${job.name}</h3><p>${job.rule}</p></div><div class="panelSpace">${consolePanel(run, board)}</div>
    <div class="panelFeedback" role="status"><b>${locked ? '✓ Panel locked' : raceHint(run.k, board)}</b><span>${locked ? 'Crew finishing…' : board.done + ' / ' + board.max}</span></div>`
}
function raceHint(k, board) {
  if (k === 4)
    return board.selected == null ? 'Choose a left plug' : 'Match on the right'
  if (k === 5) return 'Aim for the green mark'
  return 'Next · ' + (board.done + 1)
}

// Keep the native buttons under each finger across rapid alternating taps.
// Mistakes briefly occupy the counter, never the instruction.
function updatePanel(run, prev, next, i) {
  const panel = $('.agentStage .raceConsole')
  if (!panel || next.done === next.max) return agentRedraw()
  const { k, target } = run
  const keys = panel.querySelectorAll('button')
  const counter = $('.panelFeedback span')
  const count = next.done + ' / ' + next.max
  clearTimeout(run.hintTimer)
  const slip = next.faults > prev.faults
  counter.classList.toggle('slipped', slip)
  counter.textContent = slip ? 'Slip +0.75s' : count
  if (slip) {
    run.hintTimer = setTimeout(() => {
      counter.textContent = count
      counter.classList.remove('slipped')
    }, 700)
    respond(
      keys[i],
      [{ backgroundColor: '#ff544c80' }, { backgroundColor: 'transparent' }],
      240,
    )
    return
  }
  const keyboard = keys[i].matches(':focus-visible')
  $('.panelFeedback b').textContent = raceHint(k, next)
  panel.querySelector('svg').outerHTML = raceArtwork(k, target, next)
  if (k === 4) {
    keys.forEach((key, j) => {
      if (j < 4) key.setAttribute('aria-pressed', String(next.selected === j))
      key.disabled = !!next.cells[j < 4 ? j : target[j - 4]]
    })
    if (next.selected == null) {
      const wire = panel.querySelectorAll('.fixedCable')[prev.selected]
      respond(wire, [{ opacity: 0 }, { opacity: 1 }], 160)
    }
  } else if (k === 5) {
    const left = target[i] - next.cells[i]
    keys[i].setAttribute('aria-label', valveLabel(i, left))
    keys[i].disabled = !left
    respond(
      panel.querySelectorAll('.rotor')[i],
      [{ transform: 'rotate(-45deg)' }, { transform: 'rotate(0deg)' }],
      120,
    )
  } else {
    keys[i].disabled = true
    respond(
      panel.querySelectorAll('.breakerKey')[i],
      [{ transform: 'translateY(0)' }, { transform: 'translateY(6px)' }],
      90,
    )
  }
  if (keyboard && (keys[i].disabled || k === 4)) {
    const start = k === 4 && next.selected != null ? 4 : 0
    Array.from(keys)
      .slice(start)
      .find((key) => !key.disabled)
      ?.focus({ preventScroll: true })
  }
}
function racePress(i) {
  const run = agentRun
  if (!raceActive(run)) return
  const prev = raceRead(run.k, run.target, run.taps)
  if (prev.done === prev.max || run.taps.length >= 160) return
  if (run.k === 4 && prev.selected == null && i >= 4) {
    respond(
      $('.panelFeedback b'),
      [{ color: '#fff' }, { color: '#b1ee90' }],
      300,
    )
    return
  }
  const next = raceRead(run.k, run.target, [...run.taps, i])
  if (
    !next ||
    (prev.done === next.done &&
      prev.faults === next.faults &&
      prev.selected === next.selected)
  )
    return
  run.taps.push(i)
  updatePanel(run, prev, next, i)
  if (next.faults > prev.faults) tone(155, 0.085)
  else if (next.done > prev.done) tone(360 + next.done * 40, 0.065)
  flushRace(run)
}

// A single coordinate system keeps plugs, cables, gauges and tap targets aligned.
// The drawing is non-interactive so native controls remain accessible.
function raceArtwork(k, target, board) {
  const { cells, selected } = board
  const metal = ['#8793ad', '#52607c', '#252942']
  const enamel = ['#ff7175', '#54dafa', '#fece5b', '#b29aff']
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
  function gradient(id, colors, dir = 'x2="0" y2="1"') {
    return `<linearGradient id="${id}" ${dir}>${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
  }
  const defs =
    gradient('steel', metal) +
    gradient('coal', ['#131627', '#27283b']) +
    gradient('pipe', [
      '#461f21',
      '#be5432',
      '#ffb064',
      '#ffcf84',
      '#c6663b',
      '#6c3431',
      '#361922',
    ]) +
    gradient('keyFace', ['#fff2ac', '#ffcf54', '#ff9d31']) +
    gradient(
      'shine',
      ['#bec9df', '#687693', '#454967', '#343958'],
      'x2="1" y2=".7"',
    )
  const screw = (x, y) =>
    `<g transform="translate(${x} ${y})"><circle cy="1" r="5" fill="#060920"/><circle r="3.8" fill="#adbad0"/><path d="M-2 2L2-2" stroke="#454760" stroke-width="1.8"/></g>`
  const bezel = `<rect x="3" y="6" width="354" height="278" rx="24" fill="#070818" stroke="#0d0a17" stroke-width="5"/>
    <rect x="3" y="2" width="354" height="276" rx="24" fill="url(#steel)" stroke="#0b0b19" stroke-width="4"/>
    <path d="M11 37V26Q11 10 27 10H333Q349 10 349 27V36" stroke="#aebed8" fill="none" stroke-width="3"/>
    <rect x="17" y="18" width="326" height="244" rx="15" fill="#78819f"/>
    <rect x="17" y="16" width="326" height="243" rx="15" fill="url(#coal)" stroke="#0d0d1e" stroke-width="4"/>
    ${screw(14, 14) + screw(346, 14) + screw(14, 265) + screw(346, 265)}
    <g fill="#111328">${repeat(6, (i) => `<path d="M${145 + i * 12} 264h8l-5 8h-8Z"/>`)}</g>`
  function patch() {
    const signs = [
      'M0-12L11 0 0 12 -11 0Z',
      'M-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0',
      'M0-12L12 10H-12Z',
      'M-4-12H4V-4H12V4H4V12H-4V4H-12V-4H-4Z',
    ]
    const socket = (n, j, right) => {
      const on = cells[n],
        active = !right && selected === n
      return `<g transform="translate(${right ? 299 : 61} ${50 + j * 58})">
        <rect x="-33" y="-24" width="66" height="50" rx="13" fill="#060912" stroke="${active ? '#fff5d9' : '#4c526c'}" stroke-width="2.6"/>
        <rect x="-30" y="-21" width="60" height="40" rx="11" fill="${enamel[n]}" opacity="${on ? 0.41 : 1}"/>
        <rect x="-30" y="-21" width="60" height="40" rx="11" fill="#08081b" opacity=".38"/>
        <rect x="-30" y="-21" width="60" height="34" rx="11" fill="${enamel[n]}" opacity="${on ? 0.45 : 1}"/>
        <path d="M-26-11q1-6 8-6h27" stroke="white" opacity=".64" stroke-width="3" fill="none"/>
        <path transform="translate(0 -3)" d="${signs[n]}" fill="#16152a"/>
        <g transform="translate(${right ? -39 : 39} 0)">
          <circle r="11" fill="url(#shine)" stroke="#090918" stroke-width="3"/>
          <circle r="6" fill="${on ? '#ccff90' : active ? enamel[n] : '#06081a'}"/>
        </g></g>`
    }
    const cords = repeat(4, (i) => {
      const y = 50 + i * 58,
        end = 50 + target.indexOf(i) * 58
      const d = cells[i]
        ? `M100 ${y} C173 ${y + 4} 187 ${end + 4} 260 ${end}`
        : `M100 ${y} C123 ${y} 126 ${y + 11} 150 ${y + 9}`
      const x = cells[i] ? 251 : 148
      return `<g class="fixedCable"><g stroke-linecap="round" fill="none">
      <path d="${d}" transform="translate(0 3)" stroke="#070615" stroke-width="16"/>
      <path d="${d}" stroke="#080817" stroke-width="15"/>
      <path d="${d}" stroke="${enamel[i]}" stroke-width="10"/>
      <path d="${d}" transform="translate(0 -2)" stroke="#fffcf4" opacity=".65" stroke-width="2.4"/>
      </g><g transform="translate(${x} ${cells[i] ? end : y + 9})"><rect x="2" y="-4" width="20" height="8" rx="3" fill="#ebcc84" stroke="#080919" stroke-width="2"/>
      <rect x="-9" y="-8" width="18" height="16" rx="4" fill="#323049" stroke="#080919" stroke-width="2.4"/><path d="M-4-4h8" stroke="#a1a1bb" stroke-width="2"/></g></g>`
    })
    return `<g stroke="#3d405a" stroke-width="2" fill="none">${repeat(4, (i) => `<path d="M110 ${50 + i * 58}h58l12 -12h38l12 12h22" stroke-dasharray="4 4"/>`)}</g>${repeat(4, (i) => socket(i, i, false) + socket(target[i], i, true))}${cords}`
  }
  function valves() {
    const pipe = (
      y,
    ) => `<g transform="translate(0 ${y})"><path d="M18 0H342" stroke="#090919" stroke-width="32"/><path d="M18 0H342" stroke="url(#pipe)" stroke-width="25" fill="none"/><rect x="18" y="-12" width="324" height="24" fill="url(#pipe)"/>
    ${[32, 119, 231, 314].map((x) => `<rect x="${x}" y="-17" width="13" height="34" rx="3" stroke="#15122a" stroke-width="3" fill="url(#steel)"/>`).join('')}</g>`
    return (
      pipe(49) +
      pipe(225) +
      repeat(3, (i) => {
        const left = target[i] - cells[i],
          lit = left === 0
        const x = 74 + i * 106
        return `<g transform="translate(${x} 137)">
        <path d="M0 -91V92" stroke="#08081a" stroke-width="39"/>
        <rect x="-16" y="-93" width="32" height="188" rx="9" fill="${lit ? '#6bdbaa' : '#b0613f'}"/>
        <path d="M-8 -88V91" stroke="#ffe9a0" opacity=".5" stroke-width="5"/>
        <rect x="-24" y="-84" width="48" height="18" rx="6" fill="url(#steel)" stroke="#090918" stroke-width="3"/>
        <rect x="-22" y="59" width="44" height="30" rx="7" fill="#08091b" stroke="#535977" stroke-width="3"/>
        <g fill="${lit ? '#acfa7c' : '#ffc876'}">${repeat(3, (j) => `<rect x="${-15 + 11 * j}" y="67" width="8" height="14" rx="2" opacity="${lit || left <= 5 - 2 * j ? 1 : 0.17}"/>`)}</g>
        <circle cy="5" r="52" fill="#0b091b"/>
        <circle r="51" fill="url(#shine)" stroke="#0c0b1b" stroke-width="3"/>
        <circle r="44" fill="#1d1b2e" stroke="#0b0b19" stroke-width="3"/>
        ${repeat(8, (j) => `<path transform="rotate(${j * 45})" d="M0-41v6" stroke="${j ? '#8b8da0' : '#aaff81'}" stroke-width="${j ? 3 : 11}"/>`)}
        <path d="M-8-55H8L0-44Z" fill="#bdfc87" stroke="#141023" stroke-width="2"/>
        <g transform="rotate(${-45 * left})"><g class="rotor">
          <path d="M0-28V28M-28 0H28" stroke="${lit ? '#5ad59e' : '#f16549'}" stroke-width="12"/>
          <circle r="26" fill="none" stroke="${lit ? '#67efb0' : '#ff744d'}" stroke-width="10"/>
          <path d="M-25 1 Q-26-25 0-26" stroke="#fff8ca" fill="none" stroke-width="3" opacity=".72"/>
          <circle r="14" fill="url(#steel)" stroke="#1b1324" stroke-width="3"/>
          <path d="M0-35L8-19H-8Z" fill="#fff5de" stroke="#161021" stroke-width="2"/>
          <path d="M-5-5H5L8 0 5 5H-5L-8 0Z" fill="#141423"/>
        </g></g></g>`
      })
    )
  }
  function breakers() {
    return repeat(9, (i) => {
      const active = cells[i],
        x = 78 + (i % 3) * 102,
        y = 60 + Math.floor(i / 3) * 77
      return `<g transform="translate(${x} ${y})"><rect x="-47" y="-35" width="94" height="70" rx="14" fill="#090918" stroke="#444761" stroke-width="2"/>
        <g class="breakerKey" transform="translate(0 ${active ? 6 : 0})">
        <rect x="-42" y="-29" width="84" height="60" rx="10" fill="${active ? '#101b29' : '#974125'}"/>
        <rect x="-42" y="-29" width="84" height="51" rx="10" fill="${active ? '#233d40' : 'url(#keyFace)'}"/>
        <path d="M-37-17q0-7 7-7h48" stroke="${active ? '#375356' : '#fffade'}" fill="none" stroke-width="3"/>
        <g fill="${active ? '#87ffb4' : '#201527'}"><text x="-6" y="10" font-family="DejaVu Sans,sans-serif" font-weight="900" font-size="37" text-anchor="middle">${target[i]}</text>
        <rect x="23" y="-16" width="8" height="25" rx="4" opacity="${active ? 1 : 0.28}"/></g></g></g>`
    })
  }
  return `<svg viewBox="0 0 360 288" xmlns="http://www.w3.org/2000/svg" class="consoleArt" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${bezel}${k === 4 ? patch() : k === 5 ? valves() : breakers()}</svg>`
}

const raceLinks = ['patch', 'valves', 'breakers']
function tryRace(k) {
  if (!isRace(k) || !soloTest || actionLock) return
  send('practice', { g: 7, race: k })
}
function demoIntro(k) {
  const target = [
    [2, 0, 3, 1],
    [3, 4, 5],
    [6, 9, 5, 3, 1, 8, 4, 7, 2],
  ][k - 4]
  const moves = [
    [0, 5, 1, 7, 2],
    [0, 0, 0, 1, 1, 1, 2, 2],
    [4, 8, 3],
  ][k - 4]
  const art = raceArtwork(k, target, raceRead(k, target, moves))
  const keyboard = document.activeElement?.matches(
    '.raceTabs button:focus-visible',
  )
  app.style.setProperty('--accent', colors[7])
  app.innerHTML = `<header>${iconBtn('All games', icon('M15 5l-7 7 7 7'), 'home()')}<div class="title"><h2>Double Agent</h2><small>Race practice · ${raceSeconds}s</small></div><span></span></header>
 <section class="game demoPanel">
  <div class="raceTabs" role="group" aria-label="Choose a race">${['Cables', 'Valves', 'Breakers'].map((name, i) => `<button aria-pressed="${i + 4 === k}" onclick="demoIntro(${i + 4})">${name}</button>`).join('')}</div>
  <div class="raceIntro"><h3>${agentJobs[k].name}</h3><p>${agentJobs[k].rule}</p></div>
  <div class="raceConsole">${art}</div>
  <small>Race as the mole. Tap your crew’s bar once to sneak in a 1.5s delay.</small>
  ${primary('Start race', `tryRace(${k})`)}
 </section>`
  respond($('.demoPanel .consoleArt'), [{ opacity: 0.5 }, { opacity: 1 }], 150)
  if (keyboard)
    $('.raceTabs [aria-pressed="true"]').focus({ preventScroll: true })
}
