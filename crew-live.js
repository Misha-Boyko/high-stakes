// Independent from the room queue so movement never holds up game actions.
let liveRun = null,
  liveBusy = false,
  liveAt = 0,
  liveLoop = 0,
  crewDemo = null
const buzz = (ms) => {
  if (sound) navigator.vibrate?.(ms)
}
const fanfare = () => tone(820, 0.09)
const agentPlaying = (s) =>
  s?.g === 7 &&
  s.phase === 'play' &&
  s.k >= 7 &&
  s.pausedAt == null &&
  !s.waiting
const crewKey = () => [r.code, r.session, r.round, r.step].join('.')
const crewStartAt = () => r.voteDeadline - (r.voteSeconds - r.agentLead) * 1000
function agentStart() {
  if (liveRun?.id !== crewKey()) {
    heldKeys.clear()
    liveRun = arcadeRun({
      k: r.k - 7,
      seed: r.seed,
      secs: r.secs,
      team: r.team,
      me: display ? -1 : r.me,
      skills: r.bots ?? null,
      away: r.idleSeats,
    })
    liveRun.id = crewKey()
    liveRun.sounds = true
  }
  liveRun.startAt = crewStartAt()
}
const agentClockNow = (run) => (gameNow() - run.startAt) / 1000
function crewLooks(team, labels) {
  return team.map((t, j) => ({
    name: [...labels[j]].slice(0, 7).join(''),
    color: colors[j],
    team: t,
  }))
}
function agentPen(canvas) {
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const width = canvas.clientWidth || arcadeW
  const scale = (width * Math.min(2, devicePixelRatio || 1)) / arcadeW
  const [w, h] = [arcadeW, arcadeH].map((n) => Math.round(n * scale))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  pen.setTransform(scale, 0, 0, scale, 0, 0)
  return pen
}

function crewFrame(canvas) {
  if (canvas.dataset.demo) return crewDemoFrame(canvas)
  if (!agentPlaying(r) || liveRun?.id !== crewKey()) return
  const run = liveRun
  const now = agentClockNow(run)
  if (now >= 0) arcadeStep(run, now)
  agentShare()
  agentFinishRun()
  const pen = agentPen(canvas)
  if (!pen) return
  arcadeDraw(pen, run, Math.max(0, now), crewLooks(r.team, r.names))
  if (
    now < 0 ||
    (!run.game.ownClock &&
      now >= run.secs &&
      !(run.game.sharedArena && run.done != null))
  ) {
    pen.fillStyle = '#100f1ab5'
    pen.fillRect(0, 0, arcadeW, arcadeH)
    if (now < 0) {
      arcadeText(pen, run.game.name, 180, 105, 38, '#fff2d9', 310)
      arcadeText(pen, run.game.button, 180, 153, 22, '#ffd068', 322)
      arcadeText(
        pen,
        String(Math.ceil(-now)),
        180,
        266,
        95 + (-now % 1) * 12,
        '#fff2d9',
      )
    } else arcadeText(pen, 'Time!', 180, 210, 60, '#fff2d9')
  }
}
function agentFinishRun() {
  const run = liveRun
  if (
    !run?.over ||
    display ||
    r.mine != null ||
    !agentPlaying(r) ||
    run.id !== crewKey()
  )
    return
  if (pending || actionLock || retryCode || Date.now() < (run.retry ?? 0))
    return
  run.retry = Date.now() + 700
  agentSend(
    r.practice
      ? { teams: [arcadeCrew(run, 0), arcadeCrew(run, 1)] }
      : { crew: arcadeCrew(run, r.team[r.me]) },
  )
}
function crewDemoFrame(canvas) {
  const k = Number(canvas.dataset.demo) - 1
  const now = performance.now() / 1000
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (
    crewDemo?.canvas !== canvas ||
    crewDemo.over ||
    now - crewDemo.from > 16
  ) {
    const team = r?.team ?? [0, 1, 0, 1, 0, 1]
    const names = r?.names ?? ['You', 'Alex', 'Sam', 'Jake', 'Zoe', 'Maya']
    crewDemo = arcadeRun({
      k,
      seed: 721,
      secs: arcade[k].demoSeconds ?? 16,
      team,
      skills: team.map((_, j) => 0.68 + (j % 4) * 0.1),
    })
    crewDemo.from = now
    crewDemo.focus = r?.me >= 0 ? r.me : 0
    crewDemo.canvas = canvas
    crewDemo.looks = crewLooks(team, names)
  }
  const run = crewDemo
  if ((still && run.painted) || now - run.painted < 1 / 24) return
  const pen = agentPen(canvas)
  if (!pen) return
  run.painted = now
  const t = still ? 1.5 : now - run.from + 0.6
  arcadeStep(run, t)
  const focus = run.players[run.focus]
  focus.me = true
  try {
    arcadeDraw(pen, run, t, run.looks)
  } finally {
    focus.me = false
  }
}
function liveAnimate() {
  if (liveLoop) return
  liveLoop = requestAnimationFrame(function frame() {
    liveLoop = 0
    const canvas = $('.arena')
    if (!canvas) {
      crewDemo = null
      return
    }
    crewFrame(canvas)
    if (canvas.isConnected) liveLoop = requestAnimationFrame(frame)
  })
}
// Share movement beside the normal queue, so it never delays a real move.
async function agentShare() {
  const run = liveRun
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
      body: JSON.stringify({
        a: 'live',
        code,
        key,
        session: r.session,
        round: r.round,
        x: { step, trail, tv: display },
      }),
      signal: AbortSignal.timeout(3000),
    })
    const s = await res.json()
    if (liveRun !== run) return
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
  return {
    x: ((e.clientX - box.left) / (box.width || 1)) * arcadeW,
    y:
      ((e.clientY - box.top) / (box.height || 1)) * arcadeH -
      (liveRun?.k === 3 ? crewPanelY : 0),
  }
}
const agentControls = () =>
  agentPlaying(r) &&
  liveRun?.id === crewKey() &&
  !liveRun.over &&
  !display &&
  !modal.open &&
  !messenger.open &&
  r.mine == null &&
  $('.arena:not([data-demo])')
    ? liveRun.input
    : null
document.addEventListener('pointerdown', (e) => {
  const canvas = e.target.closest?.('.arena')
  const input = canvas && agentControls()
  if (!input || agentClockNow(liveRun) < 0) return
  e.preventDefault()
  if (e.isTrusted) canvas.setPointerCapture?.(e.pointerId)
  if (liveRun.game.three) return agentTouch(e, canvas, input)
  if (liveRun.game.tug) {
    // A drag mustn't jump under a low beam. A second finger can jump
    // independently while the first one keeps pulling.
    if (input.grab) {
      input.taps++
      return
    }
    input.grab = {
      id: e.pointerId,
      start: arenaPoint(canvas, e).x,
      dragging: false,
    }
    return
  }
  input.taps++
  input.down = true
  input.finger = e.pointerId
  Object.assign(input, arenaPoint(canvas, e))
  input.originX = input.x
  input.originY = input.y
})
document.addEventListener('pointermove', (e) => {
  const input = agentControls()
  if (input && liveRun.game.three) return agentDrag(e, input)
  if (input?.grab && input.grab.id === e.pointerId) {
    moveTug(input, arenaPoint($('.arena'), e).x)
    return
  }
  if (input?.down && input.finger === e.pointerId)
    Object.assign(input, arenaPoint($('.arena'), e))
})
// The 3D games take two thumbs. One steers or aims, the other jumps or fires.
function agentTouch(e, canvas, input) {
  const { stick, aim } = liveRun.game
  const at = arenaPoint(canvas, e)
  if (aim && e.pointerType === 'mouse') {
    agentLook(at, input)
    input.taps++
    return
  }
  // Hold games: any finger that isn't steering holds until it lifts.
  const holds = liveRun.game.hold
  const steers = stick === 'all' || (stick === 'left' && at.x < arcadeW / 2)
  if (steers && !input.stick)
    input.stick = { id: e.pointerId, fromX: at.x, fromY: at.y, x: 0, y: 0 }
  else if (aim && !input.aimer)
    input.aimer = { id: e.pointerId, ...at, moved: 0, since: performance.now() }
  else {
    input.taps++
    if (holds) {
      input.holders ??= new Set()
      input.holders.add(e.pointerId)
      input.down = true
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
  if (liveRun.game.aim && e.pointerType === 'mouse')
    return e.target === canvas && agentLook(at, input)
  const { stick, aimer } = input
  if (stick?.id === e.pointerId) {
    const x = at.x - stick.fromX,
      y = stick.fromY - at.y
    const far = Math.max(34, Math.hypot(x, y))
    stick.x = x / far
    stick.y = y / far
    // A long swipe should take just one thumb radius to reverse.
    if (far > 34) {
      stick.fromX = at.x - stick.x * 34
      stick.fromY = at.y + stick.y * 34
    }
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
  if (e.pointerId == null) {
    input.holders?.clear()
    input.down = false
  } else if (input.holders?.delete(e.pointerId)) {
    input.down = input.holders.size > 0 || heldKeys.has(' ')
  }
  if (
    liveRun.game.hold &&
    !input.down &&
    (e.type === 'blur' || e.type === 'pointercancel')
  ) {
    const p = liveRun.players[liveRun.focus]
    if (p) {
      p.holdAt = null
      p.state = 0
    }
    input.taps = 0
  }
  const { aimer } = input
  if (!aimer || (e.pointerId != null && aimer.id !== e.pointerId)) return
  // A quick touch that never moved is a shot.
  if (
    e.type === 'pointerup' &&
    aimer.moved < 9 &&
    performance.now() - aimer.since < 260
  )
    input.taps++
  input.aimer = null
}
function moveTug(input, x) {
  const dx = x - input.grab.start
  if (Math.abs(dx) > 9) input.grab.dragging = true
  if (input.grab.dragging) input.pull = clamp(dx / 58, -1, 1)
}
function agentRelease(e) {
  const input = liveRun?.input
  if (
    input?.finger === e.pointerId &&
    input &&
    liveRun.game.whole &&
    input.down &&
    e.type === 'pointerup' &&
    agentControls()
  ) {
    Object.assign(input, arenaPoint($('.arena'), e))
  }
  if (input && liveRun.game.three) agentLift(e, input)
  if (input?.grab && (e.pointerId == null || e.pointerId === input.grab.id)) {
    if (e.type === 'pointerup' && agentControls()) {
      moveTug(input, arenaPoint($('.arena'), e).x)
      if (!input.grab.dragging) input.taps++
      else input.flick = input.pull
    }
    input.grab = null
    input.pull = 0
  }
  if (e.type === 'blur' && input) input.pull = 0
  if (!input || (e.pointerId != null && input.finger !== e.pointerId)) return
  input.down = false
}
for (const type of ['pointerup', 'pointercancel', 'blur'])
  window.addEventListener(type, agentRelease)
document.addEventListener('keydown', (e) => {
  const input = agentControls()
  if (!input || !$('.arena') || modal.open || agentClockNow(liveRun) < 0) return
  if (liveRun.game.three) return agentKeys(e, input, true)
  if (liveRun.game.tug && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    heldKeys.add(e.key)
    input.pull = +heldKeys.has('ArrowRight') - +heldKeys.has('ArrowLeft')
    return
  }
  const me = liveRun.players[liveRun.focus]
  const go = {
    ArrowLeft: [-70, 0],
    ArrowRight: [70, 0],
    ArrowUp: [0, -70],
    ArrowDown: [0, 70],
  }[e.key]
  if (go && me.car) {
    // Keyboard directions still launch at full strength.
    input.originX = input.x = me.car.x + go[0] * 2
    input.originY = input.y = me.car.y + go[1] * 2
    input.taps++
  } else if (go) {
    input.x = clamp(me.x + go[0], 0, arcadeW)
    input.y = clamp(me.y + go[1], 0, arcadeH)
  } else if (e.key === ' ') {
    if (!e.repeat) input.taps++
    input.down = true
  } else return
  e.preventDefault()
})
// Arrows or WASD steer, space jumps or fires.
const heldKeys = new Set()
function agentKeys(e, input, down) {
  const name = e.key.toLowerCase()
  const known = /^(?:[wasd]|arrow(?:up|down|left|right))$/.test(name)
  if (name === ' ') {
    if (down && !e.repeat) input.taps++
    if (liveRun.game.hold) {
      if (down) heldKeys.add(name)
      else heldKeys.delete(name)
      input.down = down || !!input.holders?.size
    }
  } else if (known && liveRun.game.stick) {
    if (down) heldKeys.add(name)
    else heldKeys.delete(name)
    const on = (...keys) => +keys.some((k) => heldKeys.has(k))
    const x = on('d', 'arrowright') - on('a', 'arrowleft')
    const y = on('w', 'arrowup') - on('s', 'arrowdown')
    const fromX = liveRun.game.stick === 'left' ? 74 : 180
    if (input.stick?.id == null)
      input.stick = x || y ? { fromX, fromY: 345, x, y } : null
  } else return
  e.preventDefault()
}
document.addEventListener('keyup', (e) => {
  // A modal can open between keydown and keyup. Release the previous
  // direction even when the game is no longer accepting new commands.
  if (liveRun?.game.three && heldKeys.has(e.key.toLowerCase()))
    agentKeys(e, liveRun.input, false)
  if (liveRun?.game.tug && heldKeys.delete(e.key)) {
    liveRun.input.pull =
      +heldKeys.has('ArrowRight') - +heldKeys.has('ArrowLeft')
  }
  if (e.key === ' ' && !liveRun?.game.three) agentRelease({})
})

window.addEventListener('blur', () => heldKeys.clear())
