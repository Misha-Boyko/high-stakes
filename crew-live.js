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
const agentThumbs = () => !display && matchMedia('(pointer: coarse)').matches
// Room IDs survive playlist changes. Each engine still uses its own indices.
function crewRun(roomGame, options) {
  const extra = isExtra(roomGame)
  const k = roomGame - (extra ? 30 : 7)
  const create = extra ? extras.arcadeRun : arcadeRun
  const thumbs = agentThumbs()
  const run = create({ ...options, k, thumbs })
  run.desktop = !thumbs && !display
  run.extra = extra
  if (extra && run.game.keys) extras.loadLexicon()
  return run
}
function agentStart() {
  if (liveRun?.id !== crewKey()) {
    heldKeys.clear()
    liveRun = crewRun(r.k, {
      beers: !!r.beersOn,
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
function agentPen(canvas, run) {
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const width = canvas.clientWidth || arcadeW
  const height = canvas.clientHeight || arcadeH
  const units = run.extra ? (width / height) * arcadeH : arcadeW
  run.pad = units < arcadeW + 4 ? 0 : (units - arcadeW) / 2
  const viewWidth = arcadeW + 2 * run.pad
  const scale = (width * Math.min(2, devicePixelRatio || 1)) / viewWidth
  const [w, h] = [viewWidth, arcadeH].map((n) => Math.round(n * scale))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  pen.setTransform(scale, 0, 0, scale, run.pad * scale, 0)
  return pen
}

function crewFrame(canvas) {
  if (canvas.dataset.demo) return crewDemoFrame(canvas)
  if (!agentPlaying(r) || liveRun?.id !== crewKey()) return
  const run = liveRun
  const now = agentClockNow(run)
  if (now >= 0) (run.extra ? extras.arcadeStep : arcadeStep)(run, now)
  agentShare()
  agentFinishRun()
  const pen = agentPen(canvas, run)
  if (!pen) return
  const draw = run.extra ? extras.arcadeDraw : arcadeDraw
  draw(pen, run, Math.max(0, now), crewLooks(r.team, r.names))
  if (run.extra) return extraRaceHud(pen, run, now)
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
      arcadeText(
        pen,
        run.desktop ? run.game.pc : run.game.button,
        180,
        153,
        22,
        '#ffd068',
        322,
      )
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
function extraRaceHud(pen, run, now) {
  if (now < 0) {
    pen.fillStyle = '#100f1ab0'
    pen.fillRect(-run.pad, 0, arcadeW + 2 * run.pad, arcadeH)
    const { name, button, pc = button, stand } = run.game
    arcadeText(pen, name, 180, 130, 46, '#fff2d9', 328)
    arcadeText(
      pen,
      run.desktop ? pc : button,
      180,
      172,
      21,
      '#ffd068',
      332 + 2 * run.pad,
    )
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
    arcadeText(pen, text.toUpperCase(), 180, 205, size + slam, color, 336)
    if (last) arcadeText(pen, 'LAST ONE STANDING', 180, 240, 24, '#fff2d9')
    if (!run.cheered) {
      run.cheered = true
      if (display || run.won === r.team[r.me]) fanfare()
      else tone(147, 0.5, 0.05)
    }
  } else if (run.ended == null && now >= run.secs)
    arcadeText(pen, 'TIME!', 180, 205, 84, '#ffd068')
  const left = run.secs - now
  if (
    now >= 0 &&
    left > 0 &&
    left <= 5 &&
    run.ended == null &&
    run.second !== Math.ceil(left)
  ) {
    run.second = Math.ceil(left)
    tone(880, 0.07, 0.04)
  }
  const beat = Math.ceil(-now)
  if (now < 1 && run.beat !== beat && beat <= 3) {
    run.beat = beat
    tone(beat > 0 ? 520 : 880, beat > 0 ? 0.08 : 0.25, 0.05)
  }
  if (now >= 0 && r.phase === 'play') {
    const [a, b] = [0, 1].map((t) => extras.arcadeCrew(run, t))
    const share = 0.5 + clamp((a - b) / 60, -0.44, 0.44)
    const bar = $('.tug i')
    if (bar) bar.style.width = share * 100 + '%'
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
  if (run.extra) {
    const outcome = extras.arcadeOutcome(run, run.players[r.me])
    if (r.practice)
      outcome.bots = run.players.map((p) => extras.arcadeOutcome(run, p))
    return agentSend(outcome)
  }
  agentSend(
    r.practice
      ? { teams: [arcadeCrew(run, 0), arcadeCrew(run, 1)] }
      : { crew: arcadeCrew(run, r.team[r.me]) },
  )
}
function crewDemoFrame(canvas) {
  const roomGame = Number(canvas.dataset.demo) + 6
  const extra = isExtra(roomGame)
  const now = performance.now() / 1000
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (
    crewDemo?.canvas !== canvas ||
    crewDemo.roomGame !== roomGame ||
    crewDemo.over ||
    now - crewDemo.from > (extra ? 12 : 16)
  ) {
    const team = r?.team ?? [0, 1, 0, 1, 0, 1]
    const names = r?.names ?? ['You', 'Alex', 'Sam', 'Jake', 'Zoe', 'Maya']
    crewDemo = crewRun(roomGame, {
      seed: 721,
      secs: extra ? 12.5 : (arcade[roomGame - 7].demoSeconds ?? 16),
      beers: !!r?.beersOn,
      team,
      skills: team.map((_, j) => 0.68 + (j % 4) * 0.1),
    })
    crewDemo.roomGame = roomGame
    crewDemo.from = now
    if (!extra || crewDemo.game.stand) crewDemo.focus = r?.me >= 0 ? r.me : 0
    crewDemo.canvas = canvas
    crewDemo.looks = crewLooks(team, names)
  }
  const run = crewDemo
  if ((still && run.painted) || now - run.painted < 1 / 24) return
  const pen = agentPen(canvas, run)
  if (!pen) return
  run.painted = now
  const t = still ? 1.5 : now - run.from + 0.6
  if (run.extra) {
    extras.arcadeStep(run, t)
    extras.arcadeDraw(pen, run, t, run.looks)
    return
  }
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
    if (s.step === step && s.live)
      (run.extra ? extras.arcadeReceive : arcadeReceive)(run, s.live)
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
  const pad = liveRun?.pad ?? 0
  // A contained canvas can have letterboxing on tall phones.
  if (liveRun?.extra && box.width && box.height) {
    const scale = Math.min(
      box.width / (arcadeW + 2 * pad),
      box.height / arcadeH,
    )
    return {
      x: (e.clientX - box.left - box.width / 2) / scale + arcadeW / 2,
      y: (e.clientY - box.top - box.height / 2) / scale + arcadeH / 2,
    }
  }
  return {
    x: ((e.clientX - box.left) / (box.width || 1)) * arcadeW,
    y:
      ((e.clientY - box.top) / (box.height || 1)) * arcadeH -
      (!liveRun?.extra && liveRun?.k === 3 ? crewPanelY : 0),
  }
}
const agentControls = () =>
  agentPlaying(r) &&
  liveRun?.id === crewKey() &&
  !liveRun.over &&
  !display &&
  !modal.open &&
  !messenger.open &&
  !$('.zachScene[open]') &&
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
  if (liveRun.extra && liveRun.game.keys) {
    if (liveRun.thumbs) agentType(extras.bombKeyAt(arenaPoint(canvas, e)))
    return
  }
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
  input.keyAim = null
  input.taps++
  input.down = true
  input.finger = e.pointerId
  Object.assign(input, arenaPoint(canvas, e))
  if (liveRun.extra) input.from = [input.x, input.y]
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
function agentType(key) {
  if (!key) return
  const run = liveRun
  run.input.typed = (run.input.typed ?? '') + key
  Object.assign(run.players[run.focus], { pressed: key, pressedAt: run.clock })
}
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
  const steers =
    stick === 'all' ||
    (stick === 'left' && at.x < arcadeW / 2 && e.pointerType !== 'mouse')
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
    !liveRun.extra &&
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
    (liveRun.game.whole || (liveRun.extra && !liveRun.game.three)) &&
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
  if (!input || (e.pointerId != null && input.finger !== e.pointerId)) return
  if (!liveRun.game.three) {
    input.finger = null
    input.down = heldKeys.has(' ') || (!!liveRun.game.creep && heldUp())
  }
}
for (const type of ['pointerup', 'pointercancel'])
  window.addEventListener(type, agentRelease)
function extraPuzzleKeys(e, input) {
  if (liveRun.game.keys) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const key =
      { Enter: '>', Backspace: '<' }[e.key] ??
      (/^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : '')
    // Backspace goes back a page in some browsers, and space scrolls.
    if (key || e.key === ' ') e.preventDefault()
    return agentType(key)
  }
  // Some puzzles have a key for everything you can click.
  const { press, hold } = liveRun.game
  const key = e.key.toLowerCase()
  if (key === ' ' && hold) {
    if (!e.repeat) input.taps++
    input.down = true
  } else {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const me = liveRun.players[liveRun.focus]
    const spot = press?.(key, liveRun, me)
    if (!spot) return
    if (!e.repeat) (input.presses ??= []).push(spot)
  }
  e.preventDefault()
}
// Keep steering independent of browser key repeat. Text and puzzle games
// always receive literal keys, even if a letter is also a movement key.
const heldKeys = new Set()
const heldUp = () => heldKeys.has('w') || heldKeys.has('arrowup')
const movementKey = (e) =>
  /^Key[WASD]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase()

function crewSteer(run, name, down, soft = false) {
  const { game, input } = run
  const on = (a, b) => +(heldKeys.has(a) || heldKeys.has(b))
  const x = on('d', 'arrowright') - on('a', 'arrowleft')
  const y = +heldUp() - on('s', 'arrowdown')
  const jump = name === 'w' || name === 'arrowup' || name === ' '

  if (game.whole && !game.three) {
    if (down && (x || y)) {
      const length = (soft ? 0.5 : 1) / Math.hypot(x, y)
      input.keyAim = [x * length, -y * length]
      input.taps = 0
    }
  } else if (game.tug) {
    if (jump && down) input.taps++
    input.pull = x
    input.flick = 0
  } else if (game.leanKeys) {
    input.x = x ? (x > 0 ? arcadeW : 0) : null
  } else if (game.creep) {
    input.down = heldUp() || heldKeys.has(' ') || input.finger != null
  } else if (name === ' ') {
    if (down) input.taps++
    if (game.cursorKeys) input.touch = false
    if (game.hold) input.down = down || !!input.holders?.size
  } else if (game.cursorKeys) {
    input.look = null
    input.cursor = x || y ? { x, y } : null
  } else if (game.stick && input.stick?.id == null) {
    const fromX = game.stick === 'left' ? 74 : 180
    input.stick = x || y ? { fromX, fromY: 345, x, y } : null
  }
}

document.addEventListener('keydown', (e) => {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.isComposing ||
    e.defaultPrevented ||
    e.target?.isContentEditable ||
    e.target?.closest?.('input,textarea,select,[contenteditable]')
  )
    return
  const input = agentControls()
  if (!input) return
  const { game } = liveRun
  const countdown = agentClockNow(liveRun) < 0
  if (liveRun.extra && !game.three) {
    if (!countdown) extraPuzzleKeys(e, input)
    return
  }
  const name = movementKey(e)
  const horizontal = ['a', 'd', 'arrowleft', 'arrowright'].includes(name)
  const up = name === 'w' || name === 'arrowup'
  const direction = horizontal || up || name === 's' || name === 'arrowdown'
  const steering = (game.stick || game.cursorKeys || game.whole) && direction
  const action =
    name === ' ' &&
    (game.tug || game.creep || game.aim || game.hold || game.right)
  if (
    !steering &&
    !action &&
    !(horizontal && (game.tug || game.leanKeys || game.cupKeys)) &&
    !(up && (game.tug || game.creep))
  )
    return
  e.preventDefault()
  // Holding a direction before GO is fine. Never queue a premature shot.
  if (countdown && (action || (up && game.tug) || game.whole)) return
  if (e.repeat || heldKeys.has(name)) return
  heldKeys.add(name)
  crewSteer(liveRun, name, true, e.shiftKey)
})
document.addEventListener('keyup', (e) => {
  const name = movementKey(e)
  if (!liveRun) return
  if (heldKeys.delete(name)) crewSteer(liveRun, name, false)
  else if (
    name === ' ' &&
    liveRun.extra &&
    !liveRun.game.three &&
    liveRun.game.hold &&
    liveRun.input.finger == null
  )
    liveRun.input.down = false
})

// Losing focus, opening a menu or pausing must never leave a movement or
// a charged punch latched. A cancelled drag isn't a deliberate release.
function resetCrewInput() {
  heldKeys.clear()
  if (!liveRun) return
  const { input, players, focus, game } = liveRun
  if (game.three) agentLift({ type: 'blur' }, input)
  if (game.cupKeys && players[focus]) players[focus].charge = 0
  liveRun.input = { taps: 0, down: false, x: null, y: null, dx: 0, dy: 0 }
}
window.addEventListener('blur', resetCrewInput)
