// Double Agent. The server runs the phases. This file draws them, plays the
// arcade games from arcade.js and shares each player's movement.
const crews = ['Nuts', 'Bolts']
const agentPrompts = {
  role: 'Check your role',
  give: 'Give out your sips',
  play: 'Get ready to play',
  accuse: 'Name the mole',
}
let agentRun = null,
  agentDemo = null,
  agentStep = '',
  agentPeek = false,
  agentPoured = 0,
  agentLoop = 0,
  liveBusy = false,
  liveAt = 0

const agentPlaying = (s) => ['warmup', 'play'].includes(s.phase)
function agentAction(s) {
  if (s.mine != null) return ''
  if (s.phase === 'drink') return s.stash[s.me] ? 'give' : ''
  if (agentPlaying(s)) return 'play'
  return ['role', 'accuse'].includes(s.phase) ? s.phase : ''
}
const crewOf = (t) => r.names.map((_, j) => j).filter((j) => r.team[j] === t)
const agentName = (j) => (j === r.me ? 'You' : esc(r.names[j]))
const agentSend = (v) => send('agent', { step: r.step, v })
const agentTap = (v) => `agentSend(${v})`
function agentStat(k, x) {
  if (x.away) return 'Away'
  if (x.n == null) return 'Froze'
  const { did, stand } = arcade[k]
  if (stand) return x.n < x.of ? `Out after ${x.n}s` : 'Still standing'
  return did[0] === '%' ? x.n + did : `${x.n} of ${x.of} ${did}`
}
const sipsText = (n) => n + (n === 1 ? ' sip' : ' sips')

// Playing. The run lives outside the page, so a redraw never restarts it.
function agentStart() {
  const id = r.session + '.' + r.step
  if (agentRun?.id === id) return
  agentRun = arcadeRun({
    k: r.k,
    seed: r.seed,
    secs: r.secs,
    team: r.team,
    me: display ? -1 : r.me,
    skills: r.bots ?? null,
    away: r.away,
    beers: r.beersOn && r.phase === 'play',
    thumbs: agentThumbs(),
  })
  agentRun.id = id
  agentRun.startAt = r.voteDeadline - (r.voteSeconds - r.lead) * 1000
  agentRun.sounds = true
}
// Phones and tablets get a drawn keyboard. A computer has a better one.
const agentThumbs = () => !display && matchMedia('(pointer: coarse)').matches
const agentClockNow = (run) => (gameNow() - run.startAt) / 1000
function agentLooks() {
  return r.names.map((name, j) => ({
    name: [...name].slice(0, 8).join(''),
    color: playerColor(j),
    team: r.team[j],
  }))
}
// A game always has 360 by 420 units in the middle. Wide screens see more of
// the world on both sides.
function agentPen(canvas, run) {
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const width = canvas.clientWidth || arcadeW,
    height = canvas.clientHeight || arcadeH
  const units = Math.max(arcadeW, (width / height) * arcadeH)
  run.pad = units < arcadeW + 4 ? 0 : (units - arcadeW) / 2
  const sharp = Math.min(2, devicePixelRatio || 1)
  const scale = (width * sharp) / (arcadeW + 2 * run.pad)
  const [w, h] = [arcadeW + 2 * run.pad, arcadeH].map((n) =>
    Math.round(n * scale),
  )
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  pen.setTransform(scale, 0, 0, scale, run.pad * scale, 0)
  return pen
}
function agentFrame() {
  const canvas = $('.arena')
  if (!canvas || r?.g !== 6) return
  if (canvas.dataset.demo) return agentDemoFrame(canvas)
  const run = agentRun
  if (!run) return
  const now = agentClockNow(run)
  if (now >= 0) {
    arcadeStep(run, now)
  }
  agentShare()
  agentFinishRun()
  const pen = agentPen(canvas, run)
  if (!pen) return
  arcadeDraw(pen, run, Math.max(0, now), agentLooks())
  if (now < 0) {
    pen.fillStyle = '#100f1ab0'
    pen.fillRect(-run.pad, 0, arcadeW + 2 * run.pad, arcadeH)
    const { name, button, pc = button, stand } = run.game
    arcadeText(pen, name, 180, 130, 46, '#fff2d9')
    arcadeText(pen, run.thumbs ? button : pc, 180, 172, 21, '#ffd068')
    if (stand) arcadeText(pen, 'LAST ONE STANDING', 180, 74, 22, '#ff8fa6')
    arcadeText(
      pen,
      String(Math.ceil(-now)),
      180,
      300,
      100 + (-now % 1) * 45,
      '#8df07f',
    )
  } else if (now < 0.7) arcadeText(pen, 'GO!', 180, 230, 90, '#8df07f')
  else if (run.done != null) {
    const last = r.names[run.winner]
    const [text, color] = last
      ? [
          [...last].slice(0, 9).join('') + ' SURVIVES!',
          crewColors[r.team[run.winner]],
        ]
      : run.won < 0
        ? ['DEAD HEAT!', '#fff2d9']
        : [crews[run.won] + ' WIN!', crewColors[run.won]]
    const slam = Math.max(0, 0.2 - (now - run.done)) * 220
    const size = Math.min(68, 660 / text.length)
    arcadeText(pen, text.toUpperCase(), 180, 205, size + slam, color)
    if (last) arcadeText(pen, 'LAST ONE STANDING', 180, 240, 24, '#fff2d9')
    if (!run.cheered) {
      run.cheered = true
      if (display || run.won === r.team[r.me]) fanfare()
      else tone(147, 0.5, 0.05)
    }
  } else if (run.ended == null && now >= run.secs)
    arcadeText(pen, 'TIME!', 180, 205, 84, '#ffd068')
  agentMusic(run, now)
  const beat = Math.ceil(-now)
  if (now < 1 && run.beat !== beat && beat <= 3) {
    run.beat = beat
    tone(beat > 0 ? 520 : 880, beat > 0 ? 0.08 : 0.25, 0.05)
  }
  if (now >= 0 && r.phase === 'play') {
    const [a, b] = [0, 1].map((t) => arcadeCrew(run, t))
    const share = 0.5 + clamp((a - b) / 60, -0.44, 0.44)
    const bar = $('.tug i')
    if (bar) bar.style.width = share * 100 + '%'
  }
}
// A TV or a solo phone plays a bassline that speeds up at the end. Seven phones
// playing it at once would be a racket, so they only get their own sounds.
function agentMusic(run, now) {
  const left = run.secs - now
  if (now < 0 || left < 0 || run.ended != null) return
  const second = left <= 5 ? Math.ceil(left) : 0
  if (second && run.second !== second) tone(880, 0.07, 0.04)
  run.second = second
  if (!display && !r.practice) return
  const pace = left <= 5 ? 0.165 : 0.21
  run.noteAt ??= 0
  if (now < run.noteAt) return
  run.noteAt = Math.max(run.noteAt + pace, now)
  run.note = (run.note ?? -1) + 1
  const bass = [110, 110, 165, 110, 131, 110, 165, 98]
  tone(bass[run.note % 8] * (run.note % 32 > 15 ? 1.189 : 1), 0.12, 0.03)
  if (run.note % 2) tone(2600, 0.02, 0.008)
}
// The server takes one result per step, so repeating it after a dropped
// connection is safe.
function agentFinishRun() {
  const run = agentRun
  if (!run?.over || display || r.mine != null || !agentPlaying(r)) return
  if (pending || actionLock || retryCode || Date.now() < (run.retry ?? 0))
    return
  run.retry = Date.now() + 700
  const v = arcadeOutcome(run, run.players[r.me])
  if (r.bots) v.bots = run.players.map((p) => arcadeOutcome(run, p))
  agentSend(v)
}
// A looping demo with everybody's own character, so the next game explains
// itself before it starts.
function agentDemoFrame(canvas) {
  const k = Number(canvas.dataset.demo) - 1
  const now = performance.now() / 1000
  if (agentDemo?.k !== k || now - agentDemo.from > 12) {
    agentDemo = arcadeRun({
      k,
      seed: 1 + Math.floor(Math.random() * 1e9),
      secs: 12.5,
      beers: r.beersOn,
      team: r.team,
      skills: r.names.map((_, j) => 0.45 + ((j * 0.37) % 0.55)),
    })
    agentDemo.from = now
    agentDemo.thumbs = agentThumbs()
    // Look over your own guest's shoulder, so the demo shows the real thing.
    if (arcade[k].stand) agentDemo.focus = Math.max(0, r.me ?? 0)
  }
  arcadeStep(agentDemo, now - agentDemo.from)
  const pen = agentPen(canvas, agentDemo)
  if (pen) arcadeDraw(pen, agentDemo, now - agentDemo.from, agentLooks())
}
function agentAnimate() {
  if (agentLoop || !$('.arena')) return
  agentLoop = requestAnimationFrame(function frame() {
    agentLoop = 0
    try {
      agentFrame()
    } finally {
      if ($('.arena')) agentLoop = requestAnimationFrame(frame)
    }
  })
}

// Share movement beside the normal queue, so it never delays a real move.
async function agentShare() {
  const run = agentRun
  if (!run || r.practice || liveBusy || retryCode || !agentPlaying(r)) return
  const now = agentClockNow(run)
  if (now < 0 || now > run.secs + 2.5 || Date.now() - liveAt < 190) return
  liveBusy = true
  liveAt = Date.now()
  const { step, code } = r
  // Enough to cover a lost request as well.
  const trail = run.players[run.focus]?.trail.slice(-8)
  try {
    const res = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a: 'live', code, key, x: { step, trail } }),
      signal: AbortSignal.timeout(3000),
    })
    const s = await res.json()
    if (agentRun !== run) return
    if (s.step === step) arcadeReceive(run, s.live)
    // The room has moved on. Catch up on the next tick.
    else if (r?.step === step) lastPoll = 0
  } catch {
    // Ghosts pause until the connection is back. Your own game carries on.
  } finally {
    liveBusy = false
  }
}

// One thumb runs every game. Listen on touch, not on release.
const arenaPoint = (canvas, e) => {
  const box = canvas.getBoundingClientRect()
  const pad = agentRun?.pad ?? 0
  const units = arcadeW + 2 * pad
  return {
    x: ((e.clientX - box.left) / (box.width || 1)) * units - pad,
    y: ((e.clientY - box.top) / (box.height || 1)) * arcadeH,
  }
}
const agentControls = () =>
  agentRun && !agentRun.over && !display && !$('.arena')?.dataset.demo
    ? agentRun.input
    : null
document.addEventListener('pointerdown', (e) => {
  const canvas = e.target.closest?.('.arena')
  const input = canvas && agentControls()
  if (!input || agentClockNow(agentRun) < 0) return
  e.preventDefault()
  if (e.isTrusted) canvas.setPointerCapture?.(e.pointerId)
  if (agentRun.game.three) return agentTouch(e, canvas, input)
  if (agentRun.game.keys)
    return agentRun.thumbs && agentType(bombKeyAt(arenaPoint(canvas, e)))
  input.taps++
  input.down = true
  input.finger = e.pointerId
  Object.assign(input, arenaPoint(canvas, e))
  // A fast swipe can move on before the next tick, so remember where it began.
  input.from = [input.x, input.y]
})
document.addEventListener('pointermove', (e) => {
  const input = agentControls()
  if (input && agentRun.game.three) return agentDrag(e, input)
  if (input?.down && input.finger === e.pointerId)
    Object.assign(input, arenaPoint($('.arena'), e))
})
// Hot Potato reads letters, from its own keyboard or a real one.
function agentType(key) {
  if (!key) return
  const run = agentRun
  run.input.typed = (run.input.typed ?? '') + key
  Object.assign(run.players[run.focus], { pressed: key, pressedAt: run.clock })
}
// The 3D games take two thumbs. One steers or aims, the other jumps or fires.
function agentTouch(e, canvas, input) {
  const { stick, aim } = agentRun.game
  const at = arenaPoint(canvas, e)
  if (aim && e.pointerType === 'mouse') {
    agentLook(at, input)
    input.taps++
    return
  }
  // Hold games: any finger that isn't steering holds until it lifts.
  const holds = agentRun.game.hold
  const steers = stick === 'all' || (stick === 'left' && at.x < arcadeW / 2)
  if (steers && !input.stick)
    input.stick = { id: e.pointerId, fromX: at.x, fromY: at.y, x: 0, y: 0 }
  else if (aim && !input.aimer)
    input.aimer = { id: e.pointerId, ...at, moved: 0, since: performance.now() }
  else {
    input.taps++
    if (holds) {
      input.down = true
      input.holder = e.pointerId
    }
  }
}
// A mouse points straight at the target.
function agentLook(at, input) {
  input.look = [(at.x / arcadeW - 0.5) * 1.5, 0.4 - (at.y / arcadeH) * 0.65]
}
function agentDrag(e, input) {
  const canvas = $('.arena')
  const at = arenaPoint(canvas, e)
  if (agentRun.game.aim && e.pointerType === 'mouse')
    return e.target === canvas && agentLook(at, input)
  const { stick, aimer } = input
  if (stick?.id === e.pointerId) {
    const x = at.x - stick.fromX,
      y = stick.fromY - at.y
    const far = Math.max(34, Math.hypot(x, y))
    stick.x = x / far
    stick.y = y / far
    // The stick follows a thumb that drifts, so turning back is always quick.
    stick.fromX = at.x - stick.x * 34
    stick.fromY = at.y + stick.y * 34
  } else if (aimer?.id === e.pointerId) {
    input.look = null
    input.dx += at.x - aimer.x
    input.dy += at.y - aimer.y
    aimer.moved += Math.abs(at.x - aimer.x) + Math.abs(at.y - aimer.y)
    aimer.x = at.x
    aimer.y = at.y
  }
}
function agentLift(e, input) {
  if (e.pointerId == null || input.stick?.id === e.pointerId) input.stick = null
  if (e.pointerId == null || input.holder === e.pointerId) {
    input.down = false
    input.holder = null
  }
  const { aimer } = input
  if (!aimer || (e.pointerId != null && aimer.id !== e.pointerId)) return
  // A quick touch that never moved is a shot.
  if (aimer.moved < 9 && performance.now() - aimer.since < 260) input.taps++
  input.aimer = null
}
function agentRelease(e) {
  const input = agentRun?.input
  if (input && agentRun.game.three) agentLift(e, input)
  if (!input || (e.pointerId != null && input.finger !== e.pointerId)) return
  input.down = false
}
for (const type of ['pointerup', 'pointercancel', 'blur'])
  window.addEventListener(type, agentRelease)
document.addEventListener('keydown', (e) => {
  const input = agentControls()
  if (!input || !$('.arena') || modal.open || agentClockNow(agentRun) < 0)
    return
  if (agentRun.game.three) return agentKeys(e, input, true)
  if (agentRun.game.keys) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const key =
      { Enter: '>', Backspace: '<' }[e.key] ??
      (/^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : '')
    // Backspace goes back a page in some browsers, and space scrolls.
    if (key || e.key === ' ') e.preventDefault()
    return agentType(key)
  }
  // Some puzzles have a key for everything you can click.
  const { press, hold } = agentRun.game
  const key = e.key.toLowerCase()
  if (key === ' ' && hold) {
    if (!e.repeat) input.taps++
    input.down = true
  } else {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const me = agentRun.players[agentRun.focus]
    const spot = press?.(key, agentRun, me)
    if (!spot) return
    if (!e.repeat) (input.presses ??= []).push(spot)
  }
  e.preventDefault()
})
// Arrows or WASD steer, space jumps or fires.
const heldKeys = new Set()
function agentKeys(e, input, down) {
  const name = e.key.toLowerCase()
  const known = 'wasd'.includes(name) || name.startsWith('arrow')
  if (name === ' ') {
    if (down && !e.repeat) input.taps++
    if (agentRun.game.hold) input.down = down
  } else if (known && name.length) {
    if (down) heldKeys.add(name)
    else heldKeys.delete(name)
    const on = (...keys) => +keys.some((k) => heldKeys.has(k))
    const x = on('d', 'arrowright') - on('a', 'arrowleft')
    const y = on('w', 'arrowup') - on('s', 'arrowdown')
    if (agentRun.game.stick)
      input.stick = x || y ? { fromX: 74, fromY: 345, x, y } : null
  } else return
  e.preventDefault()
}
document.addEventListener('keyup', (e) => {
  if (agentRun?.game.three) agentKeys(e, agentRun.input, false)
  else if (e.key === ' ') agentRelease({})
})

// Runs with the room tick. Never remounts anything under a finger.
function agentTick() {
  if (r?.g !== 6 || r.end) return
  agentShare()
  agentFinishRun()
  const run = agentPlaying(r) ? agentRun : null
  const left = run
    ? clamp(run.secs - agentClockNow(run), 0, run.secs)
    : Math.max(0, (r.voteDeadline - gameNow()) / 1000)
  const total = run ? run.secs : r.voteSeconds
  const clock = $('.agentClock')
  if (clock) {
    const text = Math.ceil(left) + 's'
    const label = clock.querySelector('b')
    if (label.textContent !== text) label.textContent = text
    clock.querySelector('i').style.transform =
      `scaleX(${Math.min(1, left / total)})`
  }
  const live = $('.liveBoard')
  if (live) {
    const rows = agentLiveRows()
    if (live.innerHTML !== rows) live.innerHTML = rows
  }
  const wait = $('.agentWait')
  if (wait && !r.practice) {
    const here = r.names.map((_, j) => j).filter((j) => !r.away.includes(j))
    const done = here.filter((j) => r.locked.includes(j)).length
    const text = `${done} of ${here.length} ready`
    if (wait.textContent !== text) wait.textContent = text
  }
}

// The finale counts double, unless it's the only game.
const agentLast = () => r.job > 0 && r.job === r.jobs - 1
function agentHeader() {
  const title =
    {
      warmup: 'Warm-up · No roles yet',
      role: 'Your role',
      accuse: 'Point the finger',
    }[r.phase] ??
    `Job ${r.job + 1} of ${r.jobs}${agentLast() ? ' · Double points' : ''}`
  return `<div class="agentBar"><b>${title}</b><span class="agentClock" role="timer"><b></b><span aria-hidden="true"><i></i></span></span></div>`
}
function agentRace(fresh) {
  const gains = r.phase === 'reveal' ? r.history.at(-1).gains : [0, 0]
  return `<div class="race${fresh ? ' fresh' : ''}">${crews
    .map((name, t) => {
      const share = (d) => Math.min(1, d / (100 * r.jobs + 100))
      return `<div class="crew-${t}"><span>${name}${r.team[r.me] === t ? ' (you)' : ''}</span><span class="drill"><i style="--to:${share(r.depth[t])};--from:${share(r.depth[t] - gains[t])}"></i></span><b>${r.depth[t]}${gains[t] ? ` <em>+${gains[t]}</em>` : ''}</b></div>`
    })
    .join('')}</div>`
}
function agentColumns(row, titles = crews) {
  return `<div class="crews">${crews
    .map(
      (name, t) =>
        `<div class="crew crew-${t}"><h4>${titles[t]}</h4>${crewOf(t)
          .map((j) => row(j, t))
          .join('')}</div>`,
    )
    .join('')}</div>`
}
const agentRow = (j, note, end = '', cls = '', style = '') =>
  `<div class="crewRow ${cls}${j === r.me ? ' own' : ''}" style="${style}"><span><b>${agentName(j)}</b><small>${note}</small></span>${end === '' ? '' : `<strong>${end}</strong>`}</div>`

function agentArena() {
  agentStart()
  const tug =
    r.phase === 'play'
      ? `<div class="tug" aria-hidden="true"><b>${crews[0]}</b><span><i></i></span><b>${crews[1]}</b></div>`
      : `<small>This game comes back as the finale. Your score today is evidence later.</small>`
  const live = r.phase === 'play' ? '<ol class="liveBoard"></ol>' : ''
  return `${tug}<div class="stage${arcade[r.k].three || arcade[r.k].wide ? ' wide' : ''}"><canvas class="arena" role="img" aria-label="${arcade[r.k].name}. ${arcade[r.k].how}"></canvas>${live}</div><small class="arenaHint">${arcade[r.k].how}</small>`
}
const demoCanvas = () =>
  `<canvas class="arena demo" data-demo="${r.k + 1}" role="img" aria-label="Demo of ${arcade[r.k].name}"></canvas>`
function agentRole() {
  const crew = crews[r.team[r.me]]
  return `<div class="agentRole"><small>You’re on the ${crew}</small><strong>${r.mole ? 'Mole' : 'Loyal'}</strong><p>${
    r.mole
      ? `Make the ${crew} lose without getting named. Trip at the worst moment, blame your thumbs, and play well enough to be trusted.`
      : `Help the ${crew} win. Watch your teammates play. Somebody might be tripping on purpose, so name them at the end.`
  }</p></div>`
}
function agentRoles() {
  const odds = r.sureMoles
    ? 'Each crew has one mole.'
    : 'Each crew might have a mole.'
  const row = (j) => {
    const w = r.warm[j]
    return agentRow(j, agentStat(r.finale, w), w.away ? '–' : w.score)
  }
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
  return `<p>${odds}</p>${card}${display ? `<small>Warm-up scores</small>${agentColumns(row)}` : ''}${ready}<small class="agentWait"></small>`
}
function agentFlip() {
  agentPeek = !agentPeek
  render()
}
const agentRoleButton = () =>
  display || !r.moleOn
    ? ''
    : btn('Check my role', "panel('Your role',agentRole())", 'quiet')
// Nobody has to press anything after a game. The clock moves everyone on.
const agentSkip = (label = 'Skip') =>
  display || r.mine != null ? '' : btn(label, agentTap(true), 'quiet skip')
function agentNextView() {
  const game = arcade[r.k]
  const next = `<div class="nextUp">${demoCanvas()}<div><small>Next up</small><h3>${game.name}</h3><p>${game.how}</p>${r.beersOn ? '<small>Grab the 🍺. Each one is a sip to give away.</small>' : ''}</div></div>`
  return `${next}${r.history.length ? agentLadder({}) : agentColumns((j) => agentRow(j, r.moleOn ? 'Warm-up ' + r.warm[j].score : 'Fresh start'))}${agentSkip('Ready')}${agentRoleButton()}`
}
// Everybody's place in the match so far.
const agentPlace = (j) => r.points.filter((n) => n > r.points[j]).length
function agentLadder({ note, end, fresh, before }) {
  const rows = r.names
    .map((_, j) => j)
    .sort((a, b) => r.points[b] - r.points[a] || a - b)
    .map((j, row) => {
      const place = agentPlace(j)
      const climbed = before ? before[j] - place : 0
      const move = climbed
        ? `<u class="${climbed > 0 ? 'up' : 'down'}">${climbed > 0 ? '▲' : '▼'}${Math.abs(climbed)}</u>`
        : ''
      const mugs =
        r.stash[j] && !r.end
          ? ` <span class="stash">🍺${r.stash[j]}</span>`
          : ''
      return `<li class="rung crew-${r.team[j]}${j === r.me ? ' own' : ''}" style="--row:${row}"><i>${place + 1}</i><span><b>${agentName(j)}${mugs}</b>${note ? `<small>${note(j)}</small>` : ''}</span>${move}<strong>${end ? end(j) : r.points[j]}</strong></li>`
    })
  return `<ol class="ladder${fresh ? ' fresh' : ''}" aria-label="Leaderboard">${rows.join('')}</ol>`
}
// The same, while a game is on. It moves as people score.
function agentLiveRows() {
  const run = agentRun
  if (!run || r.phase !== 'play') return ''
  const boost = agentLast() ? 2 : 1
  const points = r.points.slice()
  for (const c of run.crews)
    for (const m of c.members) points[m.p.seat] += boost * arcadeShared(run, m)
  const order = r.names
    .map((_, j) => j)
    .sort((a, b) => points[b] - points[a] || a - b)
  const place = (j) => points.filter((n) => n > points[j]).length + 1
  // A phone has room for the top three and yourself.
  const shown = !agentThumbs()
    ? order
    : order.filter(
        (j, i) => i < (order.indexOf(r.me) < 3 ? 4 : 3) || j === r.me,
      )
  return shown
    .map(
      (j) =>
        `<li class="crew-${r.team[j]}${j === r.me ? ' own' : ''}"><i>${place(j)}</i><b>${agentName(j)}</b><strong>${points[j]}</strong></li>`,
    )
    .join('')
}
const agentAverage = (j) =>
  Math.round(
    r.history.reduce((sum, h) => sum + h.results[j].score, 0) /
      r.history.length,
  )
function agentReveal(fresh) {
  const { k, results, gains, boost, before } = r.history.at(-1)
  const note = (j) => {
    const x = results[j]
    const warm = agentLast() && r.moleOn ? ` · Warm-up ${r.warm[j].score}` : ''
    const plus = x.away ? '' : `<em>+${boost * x.score}</em> · `
    return plus + agentStat(k, x) + warm
  }
  const [a, b] = gains.map((n) => n / boost)
  const won = a === b ? 'Dead heat' : `${crews[+(b > a)]} win`
  const first = r.history.length < 2
  return `<div class="reveal"><h3>${arcade[k].name}</h3><p>${won}, ${Math.max(a, b)}% to ${Math.min(a, b)}%</p>${agentLadder({ note, fresh, before: first ? null : before })}</div>${agentSkip()}`
}
// A break with one clear instruction for everybody.
function agentGlasses(sips) {
  return `<div class="glasses">${sips
    .map((n, j) => [n, j])
    .filter(([n]) => n)
    .sort((a, b) => b[0] - a[0])
    .map(
      ([n, j]) =>
        `<div class="glass${j === r.me ? ' own' : ''}" style="--av:${playerColor(j)}"><b>${agentName(j)}</b><span aria-hidden="true">${'🍺'.repeat(Math.min(n, 6))}</span><small>${sipsText(n)}</small></div>`,
    )
    .join('')}</div>`
}
function agentDrink() {
  const { sips, loser, worst, stars, won, given } = r.history.at(-1).drinks
  const own = display ? null : sips[r.me]
  // Every screen names everybody who drinks, so nobody gets away with it.
  const anyone = sips.some((n) => n)
  const title =
    loser < 0 ? (anyone ? 'Drink!' : 'Nobody drinks') : `${crews[loser]} drink!`
  const you =
    display || !anyone
      ? ''
      : own
        ? `<strong>You: ${sipsText(own)}</strong>`
        : '<strong>You’re safe</strong>'
  const why = [
    loser < 0
      ? 'A tie, so neither crew drinks.'
      : `The ${crews[loser]} got outscored.`,
    worst.length
      ? `${worst.map(agentName).join(' and ')} ${arcade[r.k].roast}`
      : '',
  ]
  const [give, log] = agentGifts(stars, won, given)
  return `${give}<div class="drinkTime${anyone ? '' : ' safe'}"><h3>${title}</h3>${agentGlasses(sips)}${you}<p>${why.join(' ')}</p></div>${log}<small>Optional · Any drink</small>${agentSkip(!display && r.stash[r.me] ? 'Save the rest' : 'Skip')}${agentRoleButton()}`
}
// Sips won in the games. Give them out now, or save them for later.
function agentGifts(stars, won, given) {
  const left = display ? 0 : r.stash[r.me]
  const last = r.job === r.jobs - 1 ? ' Last chance.' : ''
  const star = !display && stars.includes(r.me) ? ' Top score.' : ''
  const give = left
    ? `<div class="giveOut"><h4>🍺 ${sipsText(left)} to give${left === won[r.me] ? '.' + star : ''}${last}</h4><div>${r.names
        .map((_, j) => j)
        .filter((j) => j !== r.me)
        .map((j) =>
          btn(
            esc(r.names[j]),
            `agentSend({give:${j},left:${left}})`,
            'crew-' + r.team[j],
          ),
        )
        .join('')}</div></div>`
    : ''
  // Who did it to whom. Repeats add up.
  const pairs = {}
  for (const pair of given) pairs[pair] = (pairs[pair] ?? 0) + 1
  const lines = Object.entries(pairs).map(([pair, n]) => {
    const [from, to] = pair.split(',').map(Number)
    return `<span>${agentName(from)} ➜ ${agentName(to)} <b>🍺${n}</b></span>`
  })
  return [give, lines.length ? `<p class="gift">${lines.join('')}</p>` : '']
}
function agentAccuse() {
  if (display)
    return `<h3>Who tripped on purpose?</h3><p>Everyone is naming a suspect on their phone.</p>${agentColumns((j) => agentRow(j, 'Warm-up ' + r.warm[j].score + ' → finale ' + r.history.at(-1).results[j].score))}<small class="agentWait"></small>`
  if (r.mine != null)
    return `<h3>${r.mine < 0 ? 'You named nobody' : 'You named ' + esc(r.names[r.mine])}</h3><p>Waiting for the others.</p><small class="agentWait"></small>`
  const record = (j) => {
    return `Average ${agentAverage(j)} · Warm-up ${r.warm[j].score}, finale ${r.history.at(-1).results[j].score}`
  }
  const suspects = crewOf(r.team[r.me])
    .filter((j) => j !== r.me)
    .map((j) =>
      btn(
        `<span><b>${esc(r.names[j])}</b><small>${record(j)}</small></span>`,
        agentTap(j),
        'crewRow',
      ),
    )
  if (!r.sureMoles) suspects.push(btn('Nobody. We just suck.', agentTap(-1)))
  return `<h3>Who’s your mole?</h3><p>Right pays $200. A wrong name costs you $100 and pays them.</p><div class="agentList">${suspects.join('')}</div>`
}
function agentVerdict() {
  const { winner, moles, caught, pay } = r.result
  const race = winner < 0 ? 'Dead heat' : `The ${crews[winner]} scored most`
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
        : 'Outscored!'
  const gain = (pay[r.me] > 0 ? '+' : '') + cash(pay[r.me])
  return [r.moleOn || !won ? title : 'You win!', `${race} · <b>${gain}</b>`]
}
// Their lowest score, beside what they did before they had a reason to miss.
function agentChoke(j) {
  const worst = r.history
    .filter((h) => !h.results[j].away)
    .sort((a, b) => a.results[j].score - b.results[j].score)[0]
  if (!worst) return ''
  return `<small>Worst run: ${arcade[worst.k].name}, ${agentStat(worst.k, worst.results[j]).toLowerCase()}. Warm-up ${r.warm[j].score}, finale ${r.history.at(-1).results[j].score}.</small>`
}
function agentEnd() {
  const { moles, caught, named, pay, sips } = r.result
  const [title, detail] = agentVerdict()
  const unmasked = (r.moleOn ? crews : [])
    .map((name, t) => {
      const mole = moles.find((j) => r.team[j] === t)
      return `<div class="unmasked crew-${t}">${mole == null ? `<b>${name}: no mole</b><small>They missed all by themselves.</small>` : `<b>${name} mole: ${agentName(mole)} · ${caught.includes(mole) ? 'Caught' : 'Not caught'}</b>${agentChoke(mole)}`}</div>`
    })
    .join('')
  const note = (j) => {
    const who = named[j]
    const text = !r.moleOn
      ? 'Average ' + agentAverage(j)
      : moles.includes(j)
        ? 'Mole'
        : who == null
          ? 'Named no one'
          : who < 0
            ? 'Said nobody'
            : 'Named ' + (who === r.me ? 'you' : esc(r.names[who]))
    const drink = sips?.[j] ? ` · <em>🍺 ${sipsText(sips[j])}</em>` : ''
    return `${r.points[j]} points · ${text}${drink}`
  }
  const end = (j) => (pay[j] > 0 ? '+' : '') + cash(pay[j])
  const table = agentLadder({ note, end })
  const last =
    !display && sips?.[r.me]
      ? `<p class="gift">🍺 Last drink: <b>${sipsText(sips[r.me])}</b>${moles.includes(r.me) ? ' for getting caught' : ' for getting fooled'}. Optional, any drink.</p>`
      : ''
  return `<div class="outcome" role="status"><h3>${title}</h3><p>${detail}</p></div>${agentRace()}${unmasked}${sips?.some((n) => n) ? `<div class="drinkTime"><h3>Last drinks!</h3>${agentGlasses(sips)}</div>` : ''}${last}${table}`
}
function agent() {
  loadLexicon()
  const id = r.session + '.' + r.round + '.' + r.step
  const fresh = agentStep !== id
  const poured =
    !display && r.phase === 'drink' ? r.history.at(-1).drinks.sips[r.me] : 0
  // Somebody just picked on you.
  if (!fresh && poured > agentPoured) {
    buzz([60, 40, 60])
    tone(1480, 0.3, 0.05)
  }
  agentPoured = poured
  if (fresh) {
    agentStep = id
    agentPeek = false
    // Nothing may cover a game, and a role never stays open between phases.
    if (modal.open && (agentPlaying(r) || modal.querySelector('.agentRole')))
      closeM()
    if (r.phase === 'drink') {
      const own = display || r.history.at(-1).drinks.sips[r.me]
      if (own) {
        buzz([90, 60, 90])
        // Two glasses, one clink.
        tone(1480, 0.35, 0.05)
        tone(1960, 0.45, 0.04)
      }
    }
  }
  if (r.end) return agentEnd()
  const body = {
    warmup: agentArena,
    role: agentRoles,
    next: agentNextView,
    play: agentArena,
    reveal: () => agentReveal(fresh),
    drink: agentDrink,
    accuse: agentAccuse,
  }[r.phase]()
  queueMicrotask(agentTick)
  if (body.includes('class="arena')) queueMicrotask(agentAnimate)
  const race =
    r.job < 0 || agentPlaying(r) ? '' : agentRace(fresh && r.phase === 'reveal')
  return agentHeader() + race + body
}
// Hide a role as soon as the phone is put down.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return agentAnimate()
  if (modal.open && modal.querySelector('.agentRole')) closeM()
  if (agentPeek && r?.g === 6) agentFlip()
})
function agentImpact(s) {
  const { winner, moles, caught, pay } = s.result
  const names = moles.map((j) => s.names[j]).join(' & ')
  if (display && !s.moleOn)
    return impact('bang', winner < 0 ? 'Dead heat!' : crews[winner] + ' win!')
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
    '<small>Two crews play quick live games. Your own points count, and a crew scores its average. With moles on, a traitor trips on purpose. With 6 or 7 players each crew has one. With 4 or 5 it might not.</small>' +
    choice(
      'Secret moles',
      'mole',
      [
        [1, 'On'],
        [0, 'Off, just the games'],
      ],
      options.mole ?? 1,
    ) +
    choice(
      'Drinks',
      'agentDrinks',
      [
        [0, 'Off'],
        [1, 'Sips'],
        [2, 'Double sips'],
      ],
      options.agentDrinks ?? 1,
    ) +
    choice(
      'Time to drink',
      'talkSeconds',
      [10, 15, 30].map((n) => [n, n + ' sec']),
      options.talkSeconds ?? 15,
    ) +
    agentChoices(options.minigames ?? [])
  )
}
// Pick the minigames by hand. They're played in the order they were tapped.
let agentPicked = []
function agentChoices(picked) {
  agentPicked = picked.slice()
  return `<details class="categories"${picked.length ? ' open' : ''}><summary>Minigames <b id="gameCount">${agentPickCount()}</b></summary><div class="row">${btn('Back to a mix of six', 'agentPick(-1)', 'quiet')}</div><div class="categoryGrid games">${arcade
    .map(
      (game, k) =>
        `<label><input type="checkbox" value="${k}" onchange="agentPick(${k})" ${picked.includes(k) ? 'checked' : ''}>${game.name}</label>`,
    )
    .join('')}</div></details>`
}
const agentPickCount = () =>
  agentPicked.length ? agentPicked.length + ' picked' : 'Mix of six'
function agentPick(k) {
  const had = agentPicked.includes(k)
  agentPicked = k < 0 ? [] : agentPicked.filter((other) => other !== k)
  if (k >= 0 && !had) agentPicked.push(k)
  for (const box of modal.querySelectorAll('.games input'))
    box.checked = agentPicked.includes(Number(box.value))
  $('#gameCount').textContent = agentPickCount()
}
// Solo, one tap plays one game: no moles, no warm-up.
function agentPicker() {
  panel(
    'Double Agent',
    primary('Full match', 'agentSolo(-1)') +
      '<small>Or play just one minigame.</small><div class="pickOne">' +
      arcade.map((game, k) => btn(game.name, `agentSolo(${k})`)).join('') +
      '</div>',
  )
}
function agentSolo(k) {
  closeM()
  if (r) exitRoom()
  return send('practice', {
    g: 6,
    settings: k < 0 ? {} : { minigames: [k], mole: 0 },
  })
}
