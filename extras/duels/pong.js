// Beer Pong. Two crews at the ends of one long table. Your three cups are your
// three lives, and everybody throws at once.
//
// p.x is where a player's row of cups stands. The low three bits of p.mask say
// which cups are left, and the rest is the tick of their last throw. p.n holds
// where that ball comes down, in centimetres. A ball is let go 0.75 s after it
// was chosen, so every phone knows about it by then. Whoever owns the row it
// lands in decides whether it went in.
//
// Places marked "rel" are seen by the player: x to the right, z to the enemy.
const pongWind = 0.75,
  pongLip = 0.55,
  pongEnd = 5.3,
  pongFloor = -0.8,
  pongWide = 3.1,
  pongLimit = 1.6,
  pongSlow = 9,
  pongHint = 0.15
const pongPull = { least: 25, most: 145, near: -1.2, step: 0.059, side: 0.055 }
// Cups grow in steps, which is what ends a close game.
const pongSizes = [0.3, 0.36, 0.42, 0.47]
const pongStages = [
  [0.28, 'PINT GLASSES!'],
  [0.52, 'THE CROWD JOINS IN!'],
  [0.76, 'LAST CALL! BUCKETS!'],
]
const pongDir = (p) => (p.team ? -1 : 1)
const pongRow = (p) => -pongDir(p) * (2.6 + (p.idx - (p.size - 1) / 2) * 0.95)
const pongStand = (p) => pongDir(p) * (p.idx - (p.size - 1) / 2) * 1.35
const pongHand = (p) => [
  pongStand(p) + pongDir(p) * 0.35,
  0.75,
  -pongDir(p) * 5,
]
const pongCups = (p) => [0, 1, 2].filter((k) => (p.mask >> k) & 1)
function pongSize(run, t) {
  let size = pongSizes[0]
  pongStages.forEach(([share], i) => {
    const grown = clamp((t - share * run.secs) / 0.6, 0, 1)
    size += (pongSizes[i + 1] - pongSizes[i]) * grown
  })
  return size
}
const pongCupX = (x, k, size) => x + (k - 1) * Math.max(0.8, size * 2 + 0.04)
const pongReload = (run, t) => 1.9 - 0.75 * clamp(t / run.secs, 0, 1)
// The cup closest to where a ball came down, with x as the middle of the row.
function pongNearest(run, b, x, mask, t) {
  const size = pongSize(run, t)
  let best = null
  for (const k of pongCups({ mask })) {
    const dx = b.to[0] - pongCupX(x, k, size),
      dz = b.to[2] - pongRow(b.owner)
    const far = Math.hypot(dx, dz)
    if (!best || far < best.far) best = { k, dx, dz, far, off: far - size }
  }
  return best
}
// Who there is to throw at. When the enemy crew is gone, it's your own mates.
const pongGone = (run, p) => run.out(p) || (p.ghost && !p.seen && run.t > 6)
const pongWar = (run, p) =>
  run.crews[1 - p.team].members.every((m) => pongGone(run, m.p))
const pongFoes = (run, p) =>
  run.crews[pongWar(run, p) ? p.team : 1 - p.team].members
    .map((m) => m.p)
    .filter((q) => q !== p && !pongGone(run, q))
function pongAdd(run, ball) {
  const { to, team } = ball
  // Rows are further apart than a cup is wide, so a ball has one possible owner.
  // Balls only come down on your own side once your crew has turned on itself.
  const side = ball.by && to[2] * pongDir(ball.by) < 0 ? team : 1 - team
  ball.owner = run.crews[side].members
    .map((m) => m.p)
    .find((p) => p !== ball.by && Math.abs(pongRow(p) - to[2]) < 0.475)
  run.pong.balls.push(ball)
}
// Keeps the list of balls up to date. Called at every tick from both clocks.
function pongTend(run) {
  const { pong } = run
  const t = run.focus < 0 && run.players.some((p) => p.ghost) ? run.s : run.t
  if (pong.at === t) return
  pong.at = t
  for (const c of run.crews)
    for (const { p } of c.members) {
      const tick = p.mask >> 3
      if (!tick || tick === p.heard) continue
      p.heard = tick
      const go = tick / 60 + pongWind
      const from = pongHand(p)
      const [x, z] = [(p.n & 1023) - 512, ((p.n >> 10) & 2047) - 500]
      const to = [(pongDir(p) * x) / 100, pongLip, (pongDir(p) * z) / 100]
      const far = Math.hypot(to[0] - from[0], to[2] - from[2])
      const land = go + 1.05 + far * 0.03
      pongAdd(run, { by: p, team: p.team, go, land, from, to, high: 2.1 })
    }
  // Late on the crowd has a go at everybody who is still in.
  const rain = run.world.rain[pong.rain]
  if (rain && t >= rain.at) {
    pong.rain++
    for (const c of run.crews)
      for (const { p } of c.members) {
        if (run.out(p)) continue
        const side = rain.x[p.seat % 7] > 0 ? -1 : 1
        const to = [rain.x[p.seat % 7], pongLip, pongRow(p)]
        const from = [side * 4.6, 0.6, to[2] + 0.6]
        const go = rain.at + 0.3
        pongAdd(run, {
          by: null,
          team: 1 - p.team,
          go,
          land: go + 1.5,
          from,
          to,
          high: 2.8,
        })
      }
  }
  for (const b of pong.balls) {
    if (b.end || b.spin || t < b.land) continue
    const q = b.owner
    const near = q && pongNearest(run, b, q.x, q.mask, t)
    if (!near) b.end = { kind: 'miss', at: b.land }
    else if (q.ghost) {
      // Only their phone knows. A close one circles the rim until it says so.
      if (near.off < 0.3) b.spin = near.k
      else b.end = { kind: 'miss', at: b.land }
    }
  }
  pong.balls = pong.balls.filter((b) => t < b.land + 2.6)
  pong.sips = pong.sips.filter((s) => t < s.at + 1.3)
}
const pongCall = (run, call) => {
  run.pong.calls.push({ at: run.t, ...call })
  if (run.pong.calls.length > 6) run.pong.calls.shift()
}
// Somebody has to drink cup k.
function pongDrink(run, q, k, at) {
  const from = [pongCupX(q.x, k, pongSize(run, at)), 0.3, pongRow(q)]
  run.pong.sips.push({ q, from, at })
  burst3(run, [from[0], 0.6, from[2]], ['#ffb52e', '#fff3d0', '#ffd98a'], 18, 5)
  run.pong.cheer = at
}
function pongLose(p, run, k) {
  p.mask &= ~(1 << k)
  p.safe = run.t + 1.6
  p.threwAt = run.t
  pongDrink(run, p, k, run.t)
  loseLife(p, run)
}

// ---- Fingers and the mouse. A drag can start anywhere and end anywhere.
const pongInput = () => {
  const input = globalThis.document && agentControls()
  return input && liveRun.extra && liveRun.game.name === 'Beer Pong'
    ? input
    : null
}
const pongEdge = (run, { x, y }) =>
  run.thumbs && y > 318 && (x < 76 || x > 284) ? (x < 180 ? -1 : 1) : 0
globalThis.document?.addEventListener(
  'pointerdown',
  (e) => {
    const canvas = e.target.closest?.('.arena')
    const input = canvas && pongInput()
    if (!input || agentClockNow(liveRun) < 0) return
    const at = arenaPoint(canvas, e)
    const fingers = (input.fingers ??= new Map())
    const edge = pongEdge(liveRun, at)
    if (edge) fingers.set(e.pointerId, { edge })
    else if (![...fingers.values()].some((f) => !f.edge))
      fingers.set(e.pointerId, { fromX: at.x, fromY: at.y, ...at })
  },
  true,
)
globalThis.document?.addEventListener(
  'pointermove',
  (e) => {
    const finger = pongInput()?.fingers?.get(e.pointerId)
    const canvas = finger && document.querySelector('.arena')
    if (canvas) Object.assign(finger, arenaPoint(canvas, e))
  },
  true,
)
for (const type of ['pointerup', 'pointercancel', 'blur'])
  globalThis.window?.addEventListener?.(
    type,
    (e) => {
      const input = pongInput()
      if (!input?.fingers) return
      if (e.pointerId == null) return input.fingers.clear()
      const finger = input.fingers.get(e.pointerId)
      input.fingers.delete(e.pointerId)
      if (finger && !finger.edge && type === 'pointerup')
        input.fling = pongDrag(finger)
    },
    true,
  )
const pongDrag = (f) => [f.fromX - f.x, f.y - f.fromY]
// Where a pull of so many units comes down (rel), or null when it's too short.
function pongLand(run, p, [side, back]) {
  if (back < pongPull.least) return null
  const x = pongDir(p) * pongStand(p) + side * pongPull.side
  const far = Math.min(back, pongPull.most)
  const z = pongWar(run, p)
    ? far * 0.028 - 5
    : pongPull.near + far * pongPull.step
  return [clamp(x, -4.5, 4.5), z]
}
// What your own keys, mouse and thumbs ask for.
function pongMine(p, run, input, dt) {
  const held = typeof heldKeys === 'undefined' ? new Set() : heldKeys
  const on = (key) => +held.has(key)
  const fingers = [...(input.fingers?.values() ?? [])]
  const finger = fingers.find((f) => !f.edge)
  const edges = fingers.reduce((sum, f) => sum + (f.edge ?? 0), 0)
  const want = { slide: clamp(on('d') - on('a') + edges, -1, 1) }
  const turn = on('arrowright') - on('arrowleft')
  p.keyAim = clamp(p.keyAim + turn * 62 * dt, -80, 80)
  if (turn) p.keyAt = run.t
  if (input.fling) {
    want.land = pongLand(run, p, input.fling)
    want.back = input.fling[1]
    run.input.fling = null
  }
  // Space swings the power up and down. A finger holds "down" as well.
  if (input.down && !fingers.length) {
    p.charge += dt
    p.keyAt = run.t
  } else if (p.charge) {
    want.land = pongLand(run, p, pongKeyPull(p))
    want.back = pongKeyPull(p)[1]
    p.charge = 0
  }
  p.pull = finger
    ? pongDrag(finger)
    : p.charge || run.t - p.keyAt < 1.5
      ? pongKeyPull(p)
      : null
  return want
}
function pongKeyPull(p) {
  const swing = Math.abs(((p.charge / 1.3 + 1) % 2) - 1)
  return [p.keyAim, 26 + 119 * swing]
}
// How a guest thinks: pick a cup, take aim, and maybe notice what's coming.
function pongGuest(p, run) {
  const { t } = run
  const want = { slide: 0 }
  const skill = clamp(p.skill, 0, 1)
  const size = pongSize(run, t)
  const next = run.pong.balls
    .filter((b) => b.owner === p && !b.judged && t > b.go + 0.45 - skill * 0.2)
    .sort((a, b) => a.land - b.land)[0]
  if (next) {
    next.dodge ??= p.random() < 0.1 + skill * 0.6
    if (next.dodge) {
      const left = Math.max(0, next.land - t)
      const gap = (way) => {
        const x = clamp(p.x + way * left * 0.9, -pongLimit, pongLimit)
        return pongNearest(run, next, x, p.mask, next.land)?.off ?? 9
      }
      const best = [0, 1, -1].sort((a, b) => gap(b) - gap(a))[0]
      if (gap(0) < 0.08) want.slide = best * pongDir(p)
    }
  } else if (Math.abs(p.x) > 0.7)
    want.slide = -Math.sign(p.x) * pongDir(p) * 0.5
  if (t < p.loadAt || p.state === 1) return want
  p.plotAt ??= t + 0.3 + (1 - skill) * 1.3 + p.random() * 0.9
  if (t < p.plotAt) return want
  p.plotAt = null
  const foes = pongFoes(run, p)
  if (!foes.length) return want
  const q = foes[Math.floor(p.random() * foes.length)]
  const cups = pongCups(q)
  const k = cups[Math.floor(p.random() * cups.length)]
  const spread = 0.55 + (1 - p.skill) * 0.75
  const miss = () => (p.random() + p.random() + p.random() - 1.5) * spread
  const dir = pongDir(p)
  want.land = [
    dir * pongCupX(q.x, k, size) + miss(),
    dir * pongRow(q) + miss() * 1.1,
  ]
  return want
}

arcade.push({
  name: 'Beer Pong',
  how: 'Sink balls in enemy cups. Your three cups are your lives, so slide them out of the way.',
  button: 'PULL BACK, let go · dodge',
  pc: 'A/D dodge · Drag to throw or aim with ← → and hold Space',
  roast: 'drank the whole table.',
  stand: true,
  duel: true,
  three: true,
  unit: 100,
  // A narrow lens makes the far cups bigger.
  aim: true,
  cupKeys: true,
  hold: true,
  sky: '#1c1230',
  reach: 60,
  livesOf: (p) => pongCups(p).length,
  make(random, secs) {
    const rain = []
    for (let at = secs * 0.54; at < secs - 2;) {
      const x = Array.from({ length: 7 }, () => between(random, -1.7, 1.7))
      rain.push({ at, x })
      at += 3.4 - 2.2 * clamp((at / secs - 0.54) / 0.4, 0, 1)
    }
    return { rain }
  },
  init(p) {
    p.x = pongDir(p) * (p.idx - (p.size - 1) / 2) * 0.4
    p.z = -pongDir(p) * pongEnd
    p.mask = 7
    p.slip = p.charge = p.keyAim = p.safe = p.heard = p.threwAt = 0
    p.keyAt = -9
    p.loadAt = 0.8
    p.pull = p.queue = p.last = null
    p.sinks = 0
    p.shared = 7
  },
  setup(c, run) {
    run.pong ??= { balls: [], calls: [], sips: [], rain: 0, cheer: -9 }
  },
  guest: pongGuest,
  step(p, run, dt, input) {
    pongTend(run)
    const { t } = run
    p.popAt = 9
    const want = p.me ? pongMine(p, run, input, dt) : input
    const speed = 1.15 * (want.slide ?? 0) * pongDir(p)
    p.slip += (speed - p.slip) * Math.min(1, 9 * dt)
    p.x = clamp(p.x + p.slip * dt, -pongLimit, pongLimit)
    this.judge(p, run)
    if (p.state === 4) return
    // Let go too early and the ball leaves as soon as your hand is free.
    if (want.land) p.queue = want
    if (p.queue && t >= p.loadAt && p.state !== 1) {
      const [x, z] = p.queue.land
      p.last = p.queue.back ?? null
      p.queue = null
      p.n =
        clamp(Math.round(x * 100) + 512, 0, 1023) |
        (clamp(Math.round(z * 100) + 500, 0, 2047) << 10)
      p.mask = (p.mask & 7) | (Math.round(t * 60) << 3)
      p.loadAt = t + pongReload(run, t)
      p.threwAt = t
      if (p.me) tone(300, 0.09, 0.03)
    }
    // Hiding behind your cups isn't allowed.
    if (t - p.threwAt < pongSlow) return
    pongLose(p, run, pongCups(p).at(-1))
    if (p.me) pongCall(run, { kind: 'slow' })
  },
  // Has anything come down in this player's own row?
  judge(p, run) {
    const { t } = run
    for (const b of run.pong.balls) {
      if (b.owner !== p || b.judged || t < b.land) continue
      b.judged = true
      // Too late to be fair, after a bad connection.
      if (t > b.land + 0.6) continue
      const near = pongNearest(run, b, p.x, p.mask, t)
      if (!near) continue
      const inside = near.off < 0
      if (inside && t >= p.safe) {
        b.end = { kind: 'sunk', at: t }
        b.sunk = true
        pongLose(p, run, near.k)
        if (p.me) pongCall(run, { kind: 'hit', by: b.by, out: !p.lives })
        if (!p.lives) return
        continue
      }
      const rim = near.off < 0.12
      b.end = { kind: rim ? 'rim' : 'miss', at: t, away: near }
      if (!p.me || near.off > 0.3) continue
      const cm = Math.max(1, Math.round(near.off * 100))
      pongCall(run, { kind: 'phew', cm: inside ? 0 : cm })
      tone(rim ? 1250 : 700, 0.05, 0.03)
    }
  },
  // Everybody hears how a throw went once the owner of the cup has spoken.
  crew(c, run) {
    if (c.team) return
    pongTend(run)
    const { s, pong } = run
    const all = run.crews.flatMap((c) => c.members)
    for (const { p, at } of all) {
      const lost = p.shared & ~at.mask
      p.shared = at.mask & 7
      if (!lost) continue
      p.lostAt = s
      if (p.ghost) pongDrink(run, p, Math.log2(lost & -lost), s)
    }
    for (const b of pong.balls) {
      const m = all.find((m) => m.p === b.owner)
      if (m && !b.near && s >= b.land)
        b.near = pongNearest(run, b, m.at.x, m.at.mask, s)
      if (b.told || s < b.land + pongHint) continue
      b.told = true
      if (!m) {
        if (b.by?.me) this.missed(b, run)
        continue
      }
      const q = m.p
      if (q.ghost) {
        b.sunk = q.lostAt >= b.land - 0.02
        if (b.sunk) b.end = { kind: 'sunk', at: run.t }
        else b.end ??= { kind: 'rim', at: run.t, away: b.near }
      }
      if (!b.by) continue
      if (!b.sunk) {
        if (b.by.me) this.missed(b, run)
        continue
      }
      const out = !(m.at.mask & 7)
      if (!q.me) pongCall(run, { kind: 'splash', by: b.by, q, out })
      if (b.by.ghost) continue
      b.by.sinks++
      b.by.kick = 1
      // Two in one night, or somebody's last cup, earns a sip to give away.
      if (b.by.mugs && (out || b.by.sinks === 2)) grabMug(b.by)
      if (!b.by.me) continue
      buzz([20, 30, 60])
      tone(660, 0.1, 0.05)
      tone(990, 0.22, 0.05)
      run.shake = Math.max(run.shake, 0.4)
    }
  },
  // Tell the thrower exactly how far off it was.
  missed(b, run) {
    let near = b.near
    // Between the rows there's still a closest cup to measure from.
    if (!near)
      for (const p of pongFoes(run, b.by)) {
        const v = pongNearest(run, { to: b.to, owner: p }, p.x, p.mask, run.s)
        if (v && (!near || v.far < near.far)) near = v
      }
    if (!near) return
    const dir = pongDir(b.by)
    const deep = Math.abs(near.dz) > Math.abs(near.dx)
    const word = deep
      ? near.dz * dir > 0
        ? 'LONG'
        : 'SHORT'
      : near.dx * dir > 0
        ? 'RIGHT'
        : 'LEFT'
    pongCall(run, { kind: 'miss', cm: Math.round(near.off * 100), word })
  },
  view(p, run) {
    if (run.focus < 0) {
      // The TV stands at the side, a little nearer to one crew in each half.
      const side = p.team ? 1 : -1
      return [
        [7, 4.6, side * 1.6],
        [-0.1, -0.35, side * 0.15],
      ]
    }
    const dir = pongDir(p)
    const wide = run.pad > 60
    return [
      [0, wide ? 6.4 : 7.2, -dir * (wide ? 9.5 : 11.4)],
      [0, -0.5, -dir * (wide ? 0.5 : 0.3)],
    ]
  },
  scene(run, team, t) {
    pongRoom(run, t)
    const size = pongSize(run, t)
    for (const c of run.crews)
      for (const { p } of c.members) pongPlayer(run, p, t, size)
    for (const b of run.pong.balls) {
      const at = pongBall(run, b, t, size)
      if (!at) continue
      const paint = b.by ? crewColors[b.team] : '#ff7eb6'
      ball3(at, [0.24, 0.24, 0.24], '#ffffff', 0.9)
      if (t < b.go || t > b.land) continue
      // A short tail makes a small ball easy to follow.
      for (let i = 1; i < 5; i++) {
        const tail = pongBall(run, b, Math.max(b.go, t - i * 0.035), size)
        const thin = 0.2 - i * 0.035
        ball3(tail, [thin, thin, thin], paint, 0.9)
      }
      if (Math.abs(at[0]) < pongWide && Math.abs(at[2]) < pongEnd - 0.4)
        tube3([at[0], 0.012, at[2]], [0.26, 0.01, 0.26], '#0b2a22')
    }
    // The cup on its way to somebody's mouth.
    for (const { q, from, at } of run.pong.sips) {
      const k = clamp((t - at) / 0.55, 0, 1)
      const to = [pongStand(q), 0.5, -pongDir(q) * (pongEnd - 0.4)]
      const spot = from.map((v, i) => v + (to[i] - v) * k)
      spot[1] += Math.sin(k * Math.PI) * 1.3
      const tip = -k * 1.9
      const yaw = q.team ? 0 : Math.PI
      put3('tube', spot, [0.5, 0.5, 0.5], pongInk(run, q), 0, [yaw, tip, 0])
    }
    const me = run.players[run.focus]
    if (!me || run.out(me)) return
    const land = me.pull && pongLand(run, me, me.pull)
    if (!land || run.done != null) return
    // Only the start of the arc. The rest is up to you.
    const from = pongHand(me)
    const to = [pongDir(me) * land[0], pongLip, pongDir(me) * land[1]]
    for (let i = 1; i < 10; i++)
      ball3(
        pongArc(from, to, 2.1, i * 0.042),
        [0.13 - i * 0.006, 0.13 - i * 0.006, 0.13 - i * 0.006],
        t >= me.loadAt ? '#ffffff' : '#ff9a8a',
        1,
      )
  },
  // The scene draws everybody, because both crews are at the same table.
  body: () => null,
  hud: pongHud,
})
const pongInk = (run, p) => run.pong.looks?.[p.seat]?.color ?? '#c9c4d8'
function pongArc(from, to, high, k) {
  const at = from.map((v, i) => v + (to[i] - v) * k)
  at[1] += 4 * high * k * (1 - k)
  return at
}
// Where a ball is at time t.
function pongBall(run, b, t, size) {
  if (t < b.go) {
    if (!b.by || t < b.go - pongWind) return null
    // The arm goes back, waits, and comes forward.
    const k = clamp(1 - (b.go - t) / pongWind, 0, 1)
    const back = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.75
    const [x, y, z] = b.from
    return [x, y + back * 0.35, z - pongDir(b.by) * back]
  }
  if (t < b.land)
    return pongArc(b.from, b.to, b.high, (t - b.go) / (b.land - b.go))
  if (!b.end) {
    if (b.spin == null) return b.to
    const turn = (t - b.land) * 15
    const x = pongCupX(b.owner.x, b.spin, size)
    return [
      x + Math.cos(turn) * size,
      pongLip + 0.08,
      pongRow(b.owner) + Math.sin(turn) * size,
    ]
  }
  const age = t - b.end.at
  if (b.end.kind === 'sunk' || age > 1.3) return null
  if (age < 0) return b.to
  const [x, , z] = b.to
  if (b.end.kind === 'rim') {
    // Off the edge and up, away from the middle of the cup.
    const { dx, dz, far } = b.end.away ?? { dx: 1, dz: 0, far: 1 }
    const y = pongLip + 3.4 * age - 5.5 * age * age
    const push = (age * 1.7) / (far || 1)
    return [x + dx * push, Math.max(y, -0.6), z + dz * push]
  }
  // Past the cup it drops to the table and hops on.
  const long = (b.to[0] - b.from[0]) / (b.land - b.go),
    deep = (b.to[2] - b.from[2]) / (b.land - b.go)
  const at = [x + long * age * 0.45, 0, z + deep * age * 0.45]
  const on = Math.abs(at[0]) < pongWide && Math.abs(at[2]) < pongEnd - 0.4
  const fall = pongLip - 5 * age
  const hop = Math.abs(Math.sin((age - 0.09) * 9)) * 0.6 * Math.max(0, 1 - age)
  at[1] = Math.max(fall, 0.12) + (fall < 0.12 ? hop : 0)
  if (!on) at[1] -= Math.max(0, age - 0.1) ** 2 * 6
  return at
}
function pongPlayer(run, p, t, size) {
  const ink = pongInk(run, p),
    look = { color: ink, team: p.team },
    dir = pongDir(p),
    yaw = p.team ? Math.PI : 0,
    z = pongRow(p)
  const out = run.out(p)
  const at = [pongStand(p), pongFloor, -dir * pongEnd]
  if (out) {
    // Asleep next to the table.
    hero3(
      run,
      p,
      look,
      [at[0], pongFloor + 0.3, at[2] - dir * 0.5],
      yaw,
      -1.45,
      0,
      'run',
      0,
    )
    return
  }
  const since = t - (p.mask >> 3) / 60
  const winding = p.mask >> 3 && since >= 0 && since < pongWind + 0.15
  const lean = winding
    ? since < pongWind
      ? -0.22 * Math.sin((since / pongWind) * Math.PI)
      : 0.25
    : p.state === 1
      ? -0.35
      : 0
  at[1] += Math.abs(Math.sin(run.clock * 4 + p.seat)) * 0.05
  hero3(run, p, look, at, yaw, lean, 0, winding ? 'aim' : 'run', 0.12)
  if (p.me)
    tube3([at[0], pongFloor + 0.02, at[2]], [0.95, 0.03, 0.95], '#ffffff', 1)
  // Their cups. Just after a hit they blink and nothing gets in.
  const safe = !p.ghost && t < p.safe && Math.sin(t * 30) > 0
  const x = p.x
  const cups = pongCups(p)
  if (cups.length) {
    // The coaster under a row belongs to one player and slides with it.
    const [a, b] = [cups[0], cups.at(-1)].map((k) => pongCupX(x, k, size))
    const wide = b - a + size * 2 + 0.24
    const mat = p.me ? '#ffffff' : crewColors[p.team]
    box3([(a + b) / 2, 0.015, z], [wide, 0.03, 0.72], mat, p.me ? 0.7 : 0.1)
  }
  for (const k of cups) {
    const cx = pongCupX(x, k, size)
    const wide = size * 2
    tube3([cx, 0.13, z], [wide * 0.8, 0.26, wide * 0.8], ink)
    tube3([cx, 0.38, z], [wide * 0.92, 0.26, wide * 0.92], ink)
    tube3(
      [cx, 0.52, z],
      [wide + 0.06, 0.07, wide + 0.06],
      '#ffffff',
      safe ? 1 : 0.4,
    )
    tube3(
      [cx, 0.55, z],
      [wide * 0.88, 0.03, wide * 0.88],
      safe ? '#ffffff' : '#f0a020',
      0.5,
    )
  }
}
// The table, the bar around it and a crowd that likes a splash.
function pongRoom(run, t) {
  box3([0, pongFloor - 0.05, 0], [60, 0.1, 60], '#33213f')
  for (let i = -5; i < 6; i++)
    box3([i * 2.6, pongFloor, 0], [0.06, 0.03, 40], '#271832')
  const long = (pongEnd - 0.4) * 2
  box3([0, -0.1, 0], [pongWide * 2, 0.2, long], '#17705a')
  box3([0, -0.13, 0], [pongWide * 2 + 0.24, 0.2, long + 0.24], '#f0e0c0')
  box3([0, 0.004, 0], [0.07, 0.01, long], '#ffffff', 0.3)
  box3([0, 0.004, 0], [pongWide * 2, 0.01, 0.07], '#ffffff', 0.3)
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      box3([x * 2.7, -0.5, z * 4.3], [0.25, 0.65, 0.25], '#8a6a4c')
  const party = clamp(1 - (t - run.pong.cheer) / 1.2, 0, 1)
  const shirts = ['#7b4b94', '#3f6b8f', '#94563f', '#4e7a4a', '#8a3f5c']
  // The near side stays empty on a TV, which looks across it.
  for (const side of run.focus < 0 ? [-1] : [-1, 1])
    for (let i = 0; i < 9; i++) {
      const wave = Math.abs(
        Math.sin(run.clock * (3 + party * 8) + i * 2 + side),
      )
      const y = pongFloor + wave * (0.08 + party * 0.5)
      const at = [side * (4.9 + (i % 2) * 0.8), y, (i - 4) * 1.35]
      tube3([at[0], y + 0.5, at[2]], [0.7, 1, 0.7], shirts[(i + side + 5) % 5])
      ball3([at[0], y + 1.2, at[2]], [0.55, 0.55, 0.55], '#d9a77f')
      if (i % 3 === 0)
        tube3(
          [at[0] - side * 0.5, y + 0.9, at[2]],
          [0.24, 0.32, 0.24],
          '#ffb52e',
          0.7,
        )
    }
  // A warm wall with bottles behind the enemy, and strings of lights.
  for (const end of run.focus < 0 ? [] : [-1, 1]) {
    if ((run.players[run.focus].team ? 1 : -1) === end) continue
    box3([0, 2, end * 11], [34, 6, 0.4], '#4a2b45')
    box3([0, 0.6, end * 10.6], [17, 0.12, 0.6], '#8a5a3c')
    const glass = ['#5fae7a', '#d98f3c', '#a8c8d8', '#b84a5c']
    for (let i = 0; i < 22; i++) {
      const tall = 0.5 + ((i * 5) % 4) * 0.09
      const at = [(i - 10.5) * 0.75, 0.6 + tall / 2, end * 10.55]
      tube3(at, [0.22, tall, 0.22], glass[(i * 7) % 4], 0.35)
    }
  }
  if (run.focus < 0) {
    box3([-9, 1.5, 0], [0.4, 7, 34], '#4a2b45')
    for (let i = -8; i < 9; i++)
      ball3(
        [-8.5, 2.2 + Math.abs(i % 2) * 0.3, i * 1.3],
        [0.2, 0.2, 0.2],
        '#ffd98a',
        1,
      )
  }
}

// ---- Words and helpers on top of the picture
function pongName(run, p) {
  const name = run.pong.looks?.[p.seat]?.name ?? '?'
  return [...name].slice(0, 9).join('').toUpperCase()
}
function pongWords(run, call) {
  const who = (p) => (p ? pongName(run, p) : 'THE CROWD')
  const { kind, cm } = call
  if (kind === 'hit')
    return call.out
      ? ['YOU ARE OUT!', '#ff7a6b', who(call.by) + ' FINISHED YOU OFF']
      : ['SPLASH! YOU DRINK!', '#ff7a6b', who(call.by) + ' GOT YOU']
  if (kind === 'slow') return ['TOO SLOW! DRINK!', '#ff7a6b', 'KEEP THROWING']
  if (kind === 'splash')
    return call.out
      ? [`${who(call.q)} IS OUT!`, '#ffd068', 'LAST CUP, GONE']
      : [`SPLASH! ${who(call.q)} DRINKS`, '#8df07f', '']
  if (kind === 'phew')
    return [
      'PHEW!',
      '#8fd3ff',
      cm ? `MISSED YOU BY ${cm} CM` : 'SAVED BY THE BLINK',
    ]
  if (cm < 1) return ['DODGED!', '#ffd068', 'IT WAS RIGHT THERE']
  if (cm < 9) return ['OFF THE RIM!', '#ffd068', `${cm} CM ${call.word}`]
  return [`${cm} CM ${call.word}`, '#fff2d9', cm < 25 ? 'SO CLOSE' : '']
}
function pongHud(pen, run, c, frame, looks, spot, me) {
  const { pong } = run
  pong.looks = looks
  const now = run.t
  const left = -run.pad,
    right = arcadeW + run.pad
  // A name at the end of every row of cups, on the side with more room.
  const labels = []
  const size = pongSize(run, now)
  for (const { p } of run.crews.flatMap((c) => c.members)) {
    if (run.out(p)) {
      const at = spot([pongStand(p), 0.3, p.z - pongDir(p) * 0.5])
      if (at) arcadeText(pen, 'zzz', at[0], at[1], 13, '#b9b2cc')
      continue
    }
    const cups = pongCups(p)
    if (!cups.length) continue
    const edge = (k, way) =>
      spot([pongCupX(p.x, k, size) + way * (size + 0.12), 0.3, pongRow(p)])
    const ends = [edge(cups[0], -1), edge(cups.at(-1), 1)]
    if (!ends[0] || !ends[1]) continue
    ends.sort((a, b) => a[0] - b[0])
    const text = p.me ? 'YOU' : pongName(run, p)
    const tall = me && p.team === me.team ? 14 : 13
    const middle = (left + right) / 2
    const onRight = (ends[0][0] + ends[1][0]) / 2 < middle
    if (!me) {
      // Seen from the side the rows stand next to each other.
      const low = 7 + (p.idx % 2) * 13
      const [x, y] = ends.sort((a, b) => b[1] - a[1])[0]
      arcadeText(pen, text, x, y + low, 13, crewColors[p.team])
      continue
    }
    pen.font = `${tall}px Big, Impact, sans-serif`
    const half = pen.measureText(text).width / 2 + 5
    const x = clamp(
      onRight ? ends[1][0] + half : ends[0][0] - half,
      left + half,
      right - half,
    )
    const tint = p.me ? '#ffffff' : crewColors[p.team]
    const baseline = ends[0][1] + 5
    const y =
      [0, -17, 17, -34, 34, -51, 51]
        .map((d) => baseline + d)
        .find(
          (v) =>
            !labels.some(
              (a) =>
                Math.abs(a.x - x) < a.half + half && Math.abs(a.y - v) < 16,
            ),
        ) ?? baseline
    labels.push({ x, y, half })
    arcadeText(pen, text, x, y, tall, tint)
  }
  // The latest thing that happened to you, or else to anybody.
  const mine = (call) =>
    !me || call.by === me || ['hit', 'slow', 'phew', 'miss'].includes(call.kind)
  const heavy = { hit: 3, slow: 3, splash: 2, miss: 1, phew: 0 }
  const show = pong.calls
    .filter(
      (call) =>
        mine(call) && now - call.at < (heavy[call.kind] > 1 ? 1.5 : 1.1),
    )
    .sort((a, b) => heavy[b.kind] - heavy[a.kind] || b.at - a.at)[0]
  const top = frame.y + (me ? 84 : 60)
  if (show && run.done == null) {
    const [text, tint, small] = pongWords(run, show)
    const age = now - show.at
    const big = heavy[show.kind] > 1 ? Math.min(34, 460 / text.length) : 25
    arcadeText(pen, text, 180, top, big + Math.max(0, 0.15 - age) * 120, tint)
    if (small) arcadeText(pen, small, 180, top + 22, 15, '#fff2d9')
  } else {
    const other = pong.calls.findLast(
      (call) => !mine(call) && now - call.at < 1.3,
    )
    if (other)
      arcadeText(
        pen,
        pongWords(run, other)[0],
        180,
        frame.y + 62,
        16,
        '#d8d0ea',
      )
  }
  for (const [share, text] of pongStages) {
    const age = now - share * run.secs
    if (age < 0 || age > 2.2 || run.done != null) continue
    const slam = Math.max(0, 0.2 - age) * 120
    arcadeText(pen, text, 180, frame.y + 66, 22 + slam, '#ff7eb6')
  }
  if (!me || run.done != null || run.out(me)) return
  if (pongWar(run, me) && pongFoes(run, me).length) {
    me.warAt ??= now
    const slam = Math.max(0, 0.2 - (now - me.warAt)) * 120
    const text = 'CIVIL WAR! HIT YOUR OWN CREW'
    arcadeText(pen, text, 180, 146, 21 + slam, '#ff7eb6')
  }
  // Where the next ones land in your own row: a ring that closes.
  for (const b of pong.balls) {
    if (b.owner !== me || b.judged || now < b.go) continue
    const at = spot([b.to[0], pongLip, b.to[2]])
    if (!at) continue
    const k = clamp((b.land - now) / (b.land - b.go), 0, 1)
    pen.lineWidth = 3
    pen.strokeStyle = '#ff5f5f'
    pen.beginPath()
    pen.arc(at[0], at[1], 7 + k * 26, 0, 7)
    pen.stroke()
    pen.fillStyle = '#ff5f5f'
    circleAt(pen, at[0], at[1], 3)
  }
  pongAimer(pen, run, me, now)
  if (run.thumbs)
    for (const way of [-1, 1]) {
      const x = way < 0 ? 38 : 322
      const fingers = [...(run.input.fingers?.values() ?? [])]
      pen.fillStyle = fingers.some((f) => f.edge === way)
        ? '#ffffff70'
        : '#ffffff26'
      circleAt(pen, x, 366, 32)
      pen.fillStyle = '#ffffff'
      pen.beginPath()
      pen.moveTo(x + way * 15, 366)
      pen.lineTo(x - way * 9, 352)
      pen.lineTo(x - way * 9, 380)
      pen.fill()
    }
  const idle = pongSlow - (now - me.threwAt)
  if (idle < 3.5 && Math.sin(now * 14) > -0.5)
    arcadeText(
      pen,
      `THROW OR DRINK! ${Math.ceil(idle)}`,
      180,
      206,
      26,
      '#ff7a6b',
    )
  else if (now < 5 && !me.pull && !me.n)
    arcadeText(
      pen,
      run.thumbs ? 'PULL DOWN, THEN LET GO' : 'DRAG DOWN, THEN LET GO',
      180,
      206,
      21,
      '#ffffff',
    )
}
// The rubber band, the power and whether your hand is empty.
function pongAimer(pen, run, me, now) {
  const finger = [...(run.input.fingers?.values() ?? [])].find((f) => !f.edge)
  if (finger) {
    pen.strokeStyle = '#ffffff90'
    pen.lineWidth = 4
    pen.beginPath()
    pen.moveTo(finger.fromX - 9, finger.fromY)
    pen.lineTo(finger.x, finger.y)
    pen.lineTo(finger.fromX + 9, finger.fromY)
    pen.stroke()
    pen.fillStyle = '#ffffff50'
    circleAt(pen, finger.fromX, finger.fromY, 5)
    pen.fillStyle = '#ffffff'
    circleAt(pen, finger.x, finger.y, 8)
  }
  // The power, with a mark at your last throw so you can correct it.
  const x = run.pad > 60 ? 396 : 344,
    high = 120,
    foot = 312
  const { least, most } = pongPull
  const level = (back) => clamp((back - least) / (most - least), 0, 1) * high
  if (me.pull || me.last != null) {
    pen.fillStyle = '#100f1a90'
    roundBox(pen, x - 6, foot - high - 4, 12, high + 8, 6)
    if (me.pull) {
      pen.fillStyle = '#ffd068'
      const tall = level(me.pull[1])
      roundBox(pen, x - 4, foot - tall, 8, tall, 3)
    }
    if (me.last != null) {
      pen.fillStyle = '#ffffff'
      pen.fillRect(x - 12, foot - level(me.last) - 1, 24, 2.5)
      arcadeText(pen, 'LAST', x - 26, foot - level(me.last) + 4, 11, '#ffffff')
    }
  }
  const wait = clamp((me.loadAt - now) / pongReload(run, now), 0, 1)
  pen.lineWidth = 4
  pen.strokeStyle = '#100f1a90'
  pen.beginPath()
  pen.arc(180, 396, 12, 0, 7)
  pen.stroke()
  pen.strokeStyle = wait ? '#ffd068' : '#8df07f'
  pen.beginPath()
  pen.arc(180, 396, 12, -1.57, -1.57 + 6.283 * (1 - wait))
  pen.stroke()
  if (wait) return
  pen.fillStyle = '#ffffff'
  circleAt(pen, 180, 396, 7)
}
