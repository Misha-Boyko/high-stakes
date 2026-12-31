// Dodgeball. A crew on each side of the line, and nobody crosses it.
// A throw is one small record: when, from where and which way. Everybody works
// out the same flight from it. Whoever gets hit decides that on their own phone.
// The ball machine picks its targets at the shared moment, for all to see.
//
// p.n packs the time of your last throw, lives lost, a charged ball, whether
// the last throw burned, who hit you last and your catches. p.mask packs where
// that throw started and its direction.
const dodgeWind = 0.8,
  dodgeWide = 4.8,
  dodgeDeep = 5.6,
  dodgeLine = 0.6,
  dodgeSnatch = 0.36,
  dodgeLobTime = 1.75,
  dodgeLobSize = 1.05,
  dodgeZoom = 0.92
const dodgeOuch = ['BONK!', 'RIGHT IN THE FACE!', 'THAT WILL BRUISE!', 'OOF!']
const dodgeSide = (team) => (team ? -1 : 1)
// The walls close in during the second half.
function dodgeRoom(run, t) {
  const shut = clamp((t / run.secs - 0.45) / 0.45, 0, 1)
  return { w: dodgeWide - 2 * shut, d: dodgeDeep - 1.5 * shut, shut }
}
const dodgeRest = (run, t) => 2.2 - 1.2 * Math.min(1, t / run.secs)
// Three balls a throw, for a while in the middle and again at the end.
const dodgeMulti = (run, t) => {
  const share = t / run.secs
  return (share > 0.4 && share < 0.55) || share > 0.7
}
const dodgeLost = (p) => (p.n >> 13) & 3
const dodgeCharged = (p) => (p.n >> 15) & 1
// Seats 0–7 are players. The machine needs its own hit source.
const dodgeMachine = 8
const dodgeBy = (p) => (p.n >> 17) & 15
const dodgeCatches = (p) => (p.n >> 21) & 15
const dodgeRivals = (p, run) =>
  run.crews[1 - p.team].members.map((m) => m.p).filter((q) => !run.out(q))
function dodgePack(p) {
  const { cs, x, z, turn, fire } = p.toss
  const lost = standLives - p.lives
  p.n =
    cs |
    (lost << 13) |
    (+p.fire << 15) |
    (+fire << 16) |
    ((p.by & 15) << 17) |
    (Math.min(15, p.catches) << 21)
  p.mask = cs ? x | (z << 10) | (turn << 20) : 0
}
// Turn a record back into the balls that are (about to be) in the air.
function dodgeRead(run, p, n, mask) {
  const cs = n & 8191
  if (!cs || cs === p.heardThrow) return
  p.heardThrow = cs
  const at = cs / 100
  const fire = (n >> 16) & 1
  const x = (mask & 1023) / 60 - 8,
    z = ((mask >> 10) & 1023) / 60 - 8,
    turn = ((mask >> 20) & 2047) / 700 - 1.46
  const speed = (9 + 5.5 * Math.min(1, at / run.secs)) * (fire ? 1.35 : 1)
  p.threw = { at, x, z, turn }
  for (const k of dodgeMulti(run, at) ? [0, -1, 1] : [0]) {
    const way = turn + k * 0.22
    run.balls.push({
      key: (p.seat * 10000 + cs) * 3 + k + 1,
      seat: p.seat,
      team: p.team,
      at,
      go: at + dodgeWind,
      x,
      z,
      dx: Math.sin(way),
      dz: Math.cos(way) * dodgeSide(p.team),
      speed,
      fire,
      r: fire ? 0.44 : 0.28,
    })
  }
}
// Once a tick: collect new throws and tell who hit whom. Throws are read from
// the newest news, so a rival's wind-up shows as early as it can.
function dodgeHear(run) {
  if (run.heardAt === run.t) return
  run.heardAt = run.t
  for (const p of run.players) {
    if (p.ghost) {
      p.heard ??= 0
      for (; p.heard < p.trail.length; p.heard++)
        dodgeRead(run, p, p.trail[p.heard][4], p.trail[p.heard][5])
    } else dodgeRead(run, p, p.n, p.mask)
    // Roughly where they are heading, for the automatic aim.
    p.driftX = (p.driftX ?? 0) * 0.9 + (p.x - (p.heardX ?? p.x)) * 6
    p.heardX = p.x
    const lost = dodgeLost(p)
    if (lost > (p.toldLost ?? 0)) {
      const by = run.players[dodgeBy(p)]
      run.news = { p, by, out: lost >= standLives, at: run.t }
      if (by?.me) {
        tone(880, 0.09, 0.05)
        tone(1175, 0.16, 0.04)
      }
      // Knocking somebody out of the game is worth a sip.
      if (by && !by.ghost && lost >= standLives && by.mugs) grabMug(by)
    }
    p.toldLost = lost
    const catches = dodgeCatches(p)
    if (catches > (p.toldCatches ?? 0))
      run.news = { p, snatch: true, at: run.t }
    p.toldCatches = catches
  }
  if (run.balls.length)
    run.balls = run.balls.filter((b) => run.t < b.go + 14 / b.speed)
}
const dodgeBallAt = (b, t) => {
  const far = 0.5 + b.speed * Math.max(0, t - b.go)
  return [b.x + b.dx * far, b.z + b.dz * far]
}
// How a ball passes a spot: seconds until it is closest, and how close.
function dodgePass(b, x, z, t) {
  const along = (x - b.x) * b.dx + (z - b.z) * b.dz - 0.5
  const off = Math.abs((x - b.x) * b.dz - (z - b.z) * b.dx)
  return { eta: b.go + along / b.speed - t, off }
}
// Everything that is coming for this player, soonest first.
function dodgeThreats(p, run) {
  const list = []
  for (const b of run.balls) {
    if (b.team === p.team || b.gone) continue
    const { eta, off } = dodgePass(b, p.x, p.z, run.t)
    if (eta > -0.08) list.push({ it: b, eta, off, room: b.r + 0.4 })
  }
  for (const l of run.crews[p.team].lobs) {
    if (l.gone || run.t > l.at) continue
    const off = Math.hypot(p.x - l.x, p.z - l.z)
    list.push({ it: l, eta: l.at - run.t, off, room: dodgeLobSize })
  }
  return list.sort((a, b) => a.eta - b.eta)
}
const dodgeGrab = (p, run) =>
  dodgeThreats(p, run).find((d) => d.eta < dodgeSnatch && d.off < d.room + 0.3)
// Where the mouse points, at the height where balls fly.
function dodgePoint(p, run, look) {
  const [eye, target] = dodgeView(p)
  const ahead = unit3(minus3(target, eye)),
    right = unit3(cross3([0, 1, 0], ahead)),
    up = cross3(ahead, right)
  const w = arcadeW + 2 * run.pad
  const slope = Math.tan(dodgeZoom / 2)
  const x = (((look[0] / 1.5 + 0.5) * arcadeW + run.pad) / w) * 2 - 1
  const y = 1 - ((0.4 - look[1]) / 0.65) * 2
  const ray = ahead.map(
    (n, i) => n + (right[i] * x * slope * w) / arcadeH + up[i] * y * slope,
  )
  // Above the horizon is simply very far away.
  const far = (0.9 - eye[1]) / Math.min(-0.05, ray[1])
  return [eye[0] + ray[0] * far, eye[2] + ray[2] * far]
}
// With thumbs or space: the rival straight ahead of you, or the way you lean.
function dodgePick(p, run) {
  let best = null
  for (const q of dodgeRivals(p, run)) {
    const off = Math.abs(q.x - p.x - p.lean * 1.6) + Math.abs(q.z) * 0.2
    if (!best || off < best.off) best = { q, off }
  }
  return best?.q
}
function dodgeAim(p, run) {
  if (p.look && run.t - p.lookAt < 3) return { at: dodgePoint(p, run, p.look) }
  const q = dodgePick(p, run)
  if (!q) return { at: [p.x, dodgeSide(p.team) * 3] }
  const { w } = dodgeRoom(run, run.t)
  return { q, at: [clamp(q.x + clamp(q.driftX, -1.6, 1.6), -w, w), q.z] }
}
function dodgeView(p) {
  const side = dodgeSide(p.team)
  return [
    [p.x * 0.66, 5.2, side * -9.7],
    [p.x * 0.56, 0.2, side * 0.6],
  ]
}

arcade.push({
  name: 'Dodgeball',
  how: 'Hit them, don’t get hit. Tap just before a ball lands on you to catch it.',
  button: 'LEFT runs · RIGHT throws',
  desktopGoal: 'Throw at rivals. Catch a ball just before it hits you.',
  pc: 'WASD move · Click or Space to throw or catch',
  roast: 'caught every ball with their face.',
  stand: true,
  duel: true,
  three: true,
  unit: 100,
  stick: 'left',
  right: 'THROW',
  aim: true,
  sky: '#241a3a',
  reach: 80,
  livesOf: (p) => standLives - dodgeLost(p),
  make: (random, secs) => ({
    machine: secs * 0.14,
    signs: [
      [0.3, 'DODGE! DUCK! DRINK!'],
      [secs * 0.14, 'BALL MACHINE IS ON!'],
      [secs * 0.4, 'TRIPLE BALLS!'],
      [secs * 0.55, 'THE WALLS! THE WALLS!'],
      [secs * 0.7, 'TRIPLE BALLS AGAIN!'],
      [secs * 0.86, 'SOMEBODY DIE ALREADY!'],
    ],
  }),
  init(p) {
    const side = dodgeSide(p.team)
    p.x = side * (p.idx - (p.size - 1) / 2) * Math.min(3, 8 / p.size)
    p.z = side * -3.4
    p.vx = p.vz = p.lean = 0
    p.wind = p.ready = p.safe = p.tapAt = p.lookAt = p.thumbAt = -9
    p.toss = { cs: 0, x: 0, z: 0, turn: 0, fire: false }
    p.fire = false
    p.by = dodgeMachine
    p.catches = 0
    p.goX = p.x
    p.goZ = p.z
    p.goAt = 0
    // Guests start calmly, and not all at once.
    p.trigger = 2.2 + p.random() * 3
  },
  setup(c, run) {
    run.balls = []
    c.lobs = []
    c.lobAt = run.world.machine + 1
    c.turn = 0
  },
  step(p, run, dt, input) {
    dodgeHear(run)
    const { t } = run
    const side = dodgeSide(p.team)
    if (input.look && input.look !== p.look) {
      p.look = input.look
      p.lookAt = t
    }
    // A thumb counts when it lands. The engine counts it again when it lifts.
    let tap = input.taps > 0
    if (input.aimer && input.aimer !== p.aimer) {
      tap = true
      p.thumbAt = t
    } else if (t - p.thumbAt < 0.35) tap = false
    p.aimer = input.aimer

    // Your feet are planted while you wind up.
    const winds = t < p.wind
    const size = Math.max(1, Math.hypot(input.mx ?? 0, input.mz ?? 0))
    const pace = winds ? 0 : p.state === 1 ? 3 : 5.4
    const mx = ((input.mx ?? 0) / size) * side,
      mz = ((input.mz ?? 0) / size) * side
    if (Math.abs(mx) > 0.2) p.lean = mx
    else p.lean *= 0.97
    const grip = Math.min(1, (winds ? 40 : 14) * dt)
    p.vx += (mx * pace - p.vx) * grip
    p.vz += (mz * pace - p.vz) * grip
    const { w, d } = dodgeRoom(run, t)
    p.x = clamp(p.x + p.vx * dt, -w, w)
    p.z = clamp(p.z * side + p.vz * side * dt, -d, -dodgeLine) * side

    if (tap) {
      // Mashing never catches anything: the hands need a moment.
      const grab = !winds && t - p.tapAt > 0.5 && dodgeGrab(p, run)
      p.tapAt = t
      if (grab) this.snatch(p, run, grab.it)
      else if (p.ready - t < 0.25) p.queued = true
    }
    if (p.queued && t >= p.ready) this.throw(p, run, input.aim)

    for (const b of run.balls) {
      if (b.team === p.team || b.gone || t < b.go || t < p.safe) continue
      const { eta, off } = dodgePass(b, p.x, p.z, t)
      // Close enough along the way and across it.
      if (off < b.r + 0.38 && eta < 0.3 / b.speed && eta > -dt - 0.3 / b.speed)
        this.smack(p, run, b, b.seat)
    }
    for (const l of run.crews[p.team].lobs) {
      if (l.gone || t < l.at || t > l.at + 0.1 || t < p.safe) continue
      if (Math.hypot(p.x - l.x, p.z - l.z) < dodgeLobSize)
        this.smack(p, run, l, dodgeMachine)
    }
    dodgePack(p)
  },
  throw(p, run, aim) {
    const { t } = run
    p.queued = false
    const [x, z] = aim ?? dodgeAim(p, run).at
    const ahead = Math.max(0.3, (z - p.z) * dodgeSide(p.team))
    const turn = clamp(Math.atan2(x - p.x, ahead), -1.4, 1.4)
    p.toss = {
      cs: Math.round(t * 100),
      x: Math.round((p.x + 8) * 60),
      z: Math.round((p.z + 8) * 60),
      turn: Math.round((turn + 1.46) * 700),
      fire: p.fire,
    }
    p.fire = false
    p.wind = t + dodgeWind
    p.ready = p.wind + dodgeRest(run, t)
    if (p.me) tone(220, 0.12, 0.03)
  },
  snatch(p, run, it) {
    it.gone = run.t
    good(p, 0)
    p.catches++
    p.fire = true
    p.ready = run.t
    p.safe = Math.max(p.safe, run.t + 0.4)
    p.pop = 'CAUGHT IT!'
    if (p.mugs) grabMug(p)
    if (p.me) buzz(40)
  },
  smack(p, run, it, by) {
    it.gone = run.t
    p.by = by
    p.safe = run.t + 1.7
    p.queued = false
    loseLife(p, run)
    p.pop = p.lives
      ? dodgeOuch[(p.seat + p.lives + Math.abs(it.key)) % dodgeOuch.length]
      : 'YOU ARE OUT!'
    p.popAt = 0
  },
  guest(p, run) {
    dodgeHear(run)
    const { t } = run
    const side = dodgeSide(p.team)
    const { w, d } = dodgeRoom(run, t)
    const late = t / run.secs
    // Each ball is seen in time or it isn't. Panic makes them worse.
    const odds = clamp(0.6 + 0.36 * p.skill - 0.2 * late, 0, 1)
    const seen = []
    let taps = 0
    for (const threat of dodgeThreats(p, run)) {
      const { it, eta, off, room } = threat
      if (eta > 1.3) continue
      const plan = (p.plan[it.key] ??= {
        sees: p.random() < odds,
        grabs: p.random() < 0.02 + 0.13 * Math.max(0, p.skill),
      })
      if (plan.grabs && off < room && t > p.wind) {
        if (eta < 0.2 && t - p.tapAt > 0.5) taps = 1
      } else if (plan.sees) seen.push(threat)
    }
    if (t > p.goAt) {
      p.goAt = t + 0.6 + p.random() * 1.4
      p.goX = between(p.random, -w, w) * 0.85
      p.goZ = -side * between(p.random, dodgeLine + 0.6, d)
    }
    // Try a few directions and take the one that stays clear of it all.
    let best = null
    for (let k = 0; k < 9; k++) {
      const vx = k < 8 ? Math.cos(k * 0.785) : 0,
        vz = k < 8 ? Math.sin(k * 0.785) : 0
      const ex = clamp(p.x + vx * 1.5, -w, w),
        ez = clamp((p.z + vz * 1.5) * side, -d, -dodgeLine) * side
      let cost = Math.hypot(ex - p.goX, ez - p.goZ) * 0.35
      for (const { it, eta, room } of seen) {
        const run2 = Math.min(1.5, 5 * Math.max(0, eta)) / 1.5
        const x = p.x + (ex - p.x) * run2,
          z = p.z + (ez - p.z) * run2
        const off = it.lob
          ? Math.hypot(x - it.x, z - it.z)
          : dodgePass(it, x, z, t).off
        cost += Math.max(0, room + 0.35 - off) * 12
      }
      if (!best || cost < best.cost) best = { vx, vz, cost }
    }
    const input = { mx: best.vx * side, mz: best.vz * side, taps }
    if (t < p.ready || t < 1.6 || taps) return input
    // Nobody throws with a ball in their face, except the slow ones.
    if (!p.trigger) p.trigger = t + p.random() * (1.5 - p.skill)
    if (t < p.trigger || seen.some((s) => s.eta < 1 && s.off < 1.2))
      return input
    p.trigger = 0
    const rivals = dodgeRivals(p, run)
    if (!rivals.length) return input
    const q = rivals[Math.floor(p.random() * rivals.length)]
    const miss = (p.random() - 0.5) * (2.6 - 1.8 * p.skill)
    return {
      ...input,
      taps: 1,
      aim: [clamp(q.x + q.driftX * p.random() + miss, -w, w), q.z],
    }
  },
  // The machine lobs balls at where people stand, one crew member at a time.
  crew(c, run) {
    const { s } = run
    if (c.lobs[0] && s > c.lobs[0].at + 1.5) c.lobs.shift()
    if (s < c.lobAt || s > run.secs - 1) return
    const share = c.lobAt / run.secs
    const isUp = (m) => m.at.state !== 4 && m.at.score > 0
    const up = c.members.filter(isUp)
    // With no rivals left, the machine takes on everybody at once.
    const alone = !run.crews[1 - c.team].members.some(isUp)
    const count = Math.min(up.length, alone ? 4 : share > 0.65 ? 2 : 1)
    for (let i = 0; i < count; i++) {
      const { at } = up[c.turn % up.length]
      c.lobs.push({
        lob: true,
        key: -1 - c.turn * 2 - c.team,
        at: c.lobAt + dodgeLobTime,
        x: at.x,
        z: at.z,
      })
      c.turn++
    }
    c.lobAt += alone ? 1.3 : Math.max(1.3, 4.4 - 3.8 * share)
  },
  view: (p) => dodgeView(p),
  // A TV looks from the side line, so both crews are always in the picture.
  far: () => [
    [-8.6, 6.3, 0],
    [-0.5, 0.2, 0],
  ],
  scene(run, team, t, eye) {
    dodgeHear(run)
    const { w, d, shut } = dodgeRoom(run, t)
    this.gym(run, t, eye)
    // The part you can stand on, in the colours of the crews.
    for (const side of [-1, 1]) {
      const tint = side < 0 ? ['#c98f4e', '#bd8445'] : ['#6f9fc4', '#6493b9']
      const deep = d - 0.1 + 0.55
      for (let i = 0; i < 8; i++)
        box3(
          [((i - 3.5) * (w + 0.45)) / 4, 0.0, (side * deep) / 2],
          [(w + 0.45) / 4, 0.06, deep],
          tint[i % 2],
        )
      // Padded walls, which close in later.
      const warn = shut > 0 && shut < 1 && Math.sin(t * 12) > 0
      const pad = warn ? '#ff5f56' : side < 0 ? '#ffd068' : '#8fd3ff'
      for (const x of [-1, 1])
        box3(
          [x * (w + 0.6), 0.22, (side * (d + 0.6)) / 2],
          [0.28, 0.44, d + 0.6],
          pad,
          0.2,
        )
      box3([0, 0.16, side * (d + 0.6)], [w * 2 + 1.4, 0.32, 0.28], pad, 0.2)
    }
    box3([0, 0.04, 0], [w * 2 + 0.9, 0.05, 0.3], '#ffffff', 0.9)
    tube3([0, 0.035, 0], [2.2, 0.05, 2.2], '#ffffff', 0.8)
    this.machine(run, t)
    for (const c of run.crews) this.lobs(run, c, t)
    this.balls(run, t, run.players[run.focus]?.team)
    const me = run.players[run.focus]
    if (me && !run.out(me) && run.done == null) this.help(run, me, t)
    // The engine only draws one crew. The other one is drawn here.
    for (const { p } of run.crews[1 - team].members)
      p.nameAt = this.stand(run, p, run.looks?.[p.seat], p.x, p.z, t)
  },
  // Benches full of people, behind the far walls only.
  gym(run, t, eye) {
    box3([0, -0.25, 0], [34, 0.4, 34], '#3b2c52')
    const crowd = ['#ff7eb6', '#b8e34d', '#ffbf4d', '#79c0ff', '#b79cff']
    const row = (x, z, along) => {
      for (let step = 0; step < 2; step++) {
        const out = 1 + step * 0.17
        const at = [x * out, 0.35 + step * 0.8, z * out]
        box3(at, along ? [15, 0.9, 1.3] : [1.3, 0.9, 15], '#5a4577')
        for (let i = 0; i < 11; i++) {
          const n = (i * 7 + step * 3) % 5
          const hop = Math.abs(Math.sin(t * (4 + n) + i)) * 0.16
          const slide = (i - 5) * 1.35 + step * 0.5
          const [px, pz] = [
            at[0] + (along ? slide : 0),
            at[2] + (along ? 0 : slide),
          ]
          ball3([px, at[1] + 0.8 + hop, pz], [0.75, 0.9, 0.65], crowd[n])
          ball3([px, at[1] + 1.4 + hop, pz], [0.48, 0.48, 0.48], '#ffc9a3')
        }
      }
    }
    const end = Math.abs(eye[2]) > 2 ? -Math.sign(eye[2]) : 0
    if (end) row(0, end * 9.2, true)
    else row(9, 0, false)
    if (end) for (const x of [-1, 1]) row(x * 9.6, 0, false)
  },
  // A cannon on a pole at the end of the centre line.
  machine(run, t) {
    const on = t > run.world.machine
    const x = 6.4
    let kick = 0,
      turn = -1.57
    for (const c of run.crews)
      for (const l of c.lobs) {
        const age = t - (l.at - 1.15)
        if (age < -0.6 || age > 0.35) continue
        turn = Math.atan2(l.x - x, l.z)
        if (age > 0) kick = 1 - age / 0.35
      }
    const shake = on ? Math.sin(t * 30) * 0.03 : 0
    tube3([x, 0.7, 0], [0.5, 1.4, 0.5], '#4b4560')
    box3([x + shake, 1.5, 0], [1, 0.9, 1], on ? '#e5383b' : '#8b85a0', 0.2, [
      turn,
      0,
      0,
    ])
    const [dx, , dz] = spin3([0, 0, 0.8 - kick * 0.35], turn, 0, 0)
    tube3([x + dx, 1.85, dz], [0.62, 1.2, 0.62], '#191822', 0.2, [turn, 1, 0])
    ball3([x, 2.15, 0], [0.3, 0.3, 0.3], on ? '#d4ff61' : '#5b556e', 1)
  },
  lobs(run, c, t) {
    for (const l of c.lobs) {
      const left = l.at - t
      if (left > dodgeLobTime || left < -0.3) continue
      if (left <= 0) {
        if (l.burst) continue
        l.burst = true
        burst3(run, [l.x, 0.3, l.z], ['#ff7a6b', '#ffffff'], 7, 5)
        continue
      }
      if (l.gone) continue
      const size = dodgeLobSize * 2
      const blink = 0.35 + 0.45 * Math.sin(t * 16)
      tube3([l.x, 0.045, l.z], [size, 0.03, size], '#e5383b', blink)
      const fill = size * clamp(1 - left / dodgeLobTime, 0.1, 1)
      tube3([l.x, 0.065, l.z], [fill, 0.03, fill], '#ffb13d', 1)
      const way = 1 - left / 1.15
      if (way < 0) continue
      ball3(
        [6 + (l.x - 6) * way, 2 - 1.6 * way + 14 * way * (1 - way), l.z * way],
        [0.62, 0.62, 0.62],
        '#ff5f56',
        0.5,
      )
    }
  },
  balls(run, t, mine) {
    for (const b of run.balls) {
      if (b.gone && t >= b.gone) {
        if (b.burst) continue
        b.burst = true
        const [x, z] = dodgeBallAt(b, b.gone)
        burst3(run, [x, 1, z], [b.fire ? '#ff9c2e' : '#ff5f56', '#ffffff'], 9)
        continue
      }
      if (t < b.at) continue
      const flying = t >= b.go
      const color = crewColors[b.team]
      const [x, z] = dodgeBallAt(b, t)
      if (Math.abs(x) > 8 || Math.abs(z) > 8) continue
      // The line on the floor, growing during the wind-up.
      const grown = clamp((t - b.at) / 0.3, 0, 1)
      const { w, d } = dodgeRoom(run, t)
      const reach = Math.min(
        Math.abs(b.dx) > 0.01
          ? (w + 0.4 - b.x * Math.sign(b.dx)) / Math.abs(b.dx)
          : 99,
        (d + 0.4 + Math.abs(b.z)) / Math.abs(b.dz),
      )
      const from = flying ? 0.5 + b.speed * (t - b.go) : 0.6,
        to = 0.6 + (reach - 0.6) * grown
      if (to > from) {
        const mid = (from + to) / 2
        const flash = !flying && Math.sin(t * 22) > 0
        box3(
          [b.x + b.dx * mid, 0.075, b.z + b.dz * mid],
          [
            b.r * (b.team === mine ? 0.35 : flying ? 1.1 : 0.8),
            0.03,
            to - from,
          ],
          b.team === mine
            ? color
            : b.fire
              ? '#ff7a1e'
              : flash
                ? '#ffffff'
                : '#e5383b',
          0.9,
          [Math.atan2(b.dx, b.dz), 0, 0],
        )
      }
      if (!flying) continue
      const size = b.r * 2.1
      tube3([x, 0.1, z], [size, 0.02, size], '#241a3a')
      ball3([x, 1, z], [size, size, size], b.fire ? '#ffb52e' : '#ff5f56', 0.6)
      box3([x, 1, z], [size * 1.02, 0.1, size * 0.5], color, 0.8, [
        t * 9,
        t * 14,
        0,
      ])
      for (let i = 1; i < (b.fire ? 6 : 4); i++) {
        const tail = size * (0.8 - i * 0.12)
        ball3(
          [
            x - b.dx * i * 0.34,
            1 + (b.fire ? Math.sin(t * 40 + i) * 0.08 : 0),
            z - b.dz * i * 0.34,
          ],
          [tail, tail, tail],
          b.fire ? ['#ff9c2e', '#ff6a1e', '#e5383b'][i % 3] : color,
          0.9,
        )
      }
    }
  },
  // Only for you: who you aim at, and when to snatch a ball.
  help(run, me, t) {
    const aim = dodgeAim(me, run)
    const ready = run.t >= me.ready
    const tint = me.fire ? '#ff9c2e' : ready ? '#d4ff61' : '#8b85a0'
    const [ax, az] = aim.q ? [aim.q.x, aim.q.z] : aim.at
    if (Math.abs(ax) < 9 && Math.abs(az) < 9) {
      const wide = aim.q ? 1.5 : 0.9
      for (let i = 0; i < 4; i++) {
        const turn = t * 2 + i * 1.571
        box3(
          [
            ax + (Math.sin(turn) * wide) / 2,
            0.12,
            az + (Math.cos(turn) * wide) / 2,
          ],
          [0.42, 0.05, 0.14],
          tint,
          1,
          [turn, 0, 0],
        )
      }
    }
    const danger = dodgeThreats(me, run).find(
      (d) => d.eta < 0.9 && d.off < d.room + 0.1,
    )
    if (!danger || t < me.safe) return
    // A ring that closes in. Tap when it turns green.
    const now = danger.eta < dodgeSnatch
    const wide = 1.3 + Math.max(0, danger.eta - 0.1) * 3.4
    for (let i = 0; i < 14; i++) {
      const turn = i * 0.449
      ball3(
        [
          me.x + (Math.sin(turn) * wide) / 2,
          0.14,
          me.z + (Math.cos(turn) * wide) / 2,
        ],
        [0.17, 0.1, 0.17],
        now ? '#8df07f' : '#ff5f56',
        1,
      )
    }
  },
  body(run, p, look, x, y, z, t) {
    return this.stand(run, p, look, x, z, t)
  },
  // One player, from either crew. Returns the place for their name.
  stand(run, p, look, x, z, t) {
    look ??= { color: '#b79cff', team: p.team, name: '' }
    const ahead = p.team ? Math.PI : 0
    const side = dodgeSide(p.team)
    if (run.out(p)) {
      // They watch from the side line, holding a drink.
      const bx = 6.6,
        bz = -side * (1.8 + p.idx * 1.1)
      hero3(run, p, look, [bx, -0.1, bz], -Math.PI / 2, 0, 0, 'run', 0)
      tube3([bx - 0.45, 0.8, bz - 0.35], [0.24, 0.34, 0.24], '#ffb52e', 0.7)
      p.wasLost = dodgeLost(p)
      return null
    }
    const threw = p.threw && t >= p.threw.at ? p.threw : null
    const age = threw ? t - threw.at : 99
    // News of a throw comes before the news of where they stood. Slide there.
    if (p.ghost && threw && age < dodgeWind + 0.5) {
      const pull =
        clamp(age / 0.35, 0, 1) * clamp((dodgeWind + 0.5 - age) / 0.4, 0, 1)
      x += (threw.x - x) * pull
      z += (threw.z - z) * pull
    }
    const dx = x - (p.wasX ?? x),
      dz = z - (p.wasZ ?? z)
    p.wasX = x
    p.wasZ = z
    const moving = Math.hypot(dx, dz) > 0.012
    const lost = dodgeLost(p)
    if (lost > (p.wasLost ?? 0)) {
      p.hitAt = t
      burst3(run, [x, 1, z], ['#ff7a6b', '#ffd068', '#ffffff'], 14, 6)
    }
    p.wasLost = lost
    const since = t - (p.hitAt ?? -9)
    if (p.me) {
      tube3([x, 0.05, z], [1.3, 0.05, 1.3], '#ffffff', 1)
      // The ring round your feet fills up until you can throw again.
      const rest = p.ready - p.wind
      const full = t >= p.ready ? 1 : clamp(1 - (p.ready - t) / rest, 0, 1)
      tube3([x, 0.075, z], [1.12, 0.04, 1.12], '#3a2630')
      tube3([x, 0.095, z], [1.12 * full, 0.04, 1.12 * full], look.color, 0.7)
    } else tube3([x, 0.05, z], [0.95, 0.04, 0.95], '#3a2630')
    // Blink while nothing can hurt you.
    const blink = since > 0.6 && since < 1.7 && Math.sin(t * 38) > 0.2
    const winds = age < dodgeWind
    const thrown = age - dodgeWind
    const follows = !winds && thrown < 0.3
    const faces = threw && age < dodgeWind + 0.3 ? threw.turn * side : 0
    const yaw = ahead + faces
    const drawn = clamp(age / 0.35, 0, 1)
    const pitch =
      since < 0.6
        ? -1.35 * Math.sin((since / 0.6) * Math.PI)
        : winds
          ? -0.3 * drawn
          : follows
            ? 0.5 * (1 - thrown / 0.3)
            : moving
              ? 0.1
              : 0
    if (!blink)
      hero3(
        run,
        p,
        look,
        [x, since < 0.6 ? Math.sin((since / 0.6) * Math.PI) * 0.5 : 0, z],
        yaw,
        pitch,
        clamp(-dx * 2 * side, -0.25, 0.25),
        follows ? 'aim' : 'run',
        moving ? 1 : 0,
      )
    // A ball in the hand means they can throw. The arm goes back first.
    const rest = threw ? dodgeRest(run, threw.at) : 0
    const hot = winds
      ? run.balls.some((b) => b.seat === p.seat && b.at === threw.at && b.fire)
      : dodgeCharged(p)
    if (winds || thrown > rest || hot) {
      const back = winds ? drawn : 0
      const o = spin3([0.52, 0.8 + back * 0.75, 0.25 - back * 0.75], yaw, 0, 0)
      const size = (hot ? 0.72 : 0.5) * (1 + back * 0.15)
      const at = [x + o[0], o[1], z + o[2]]
      ball3(at, [size, size, size], hot ? '#ffb52e' : '#ff5f56', 0.6)
      if (hot)
        for (let i = 0; i < 3; i++)
          ball3(
            [at[0], at[1] + 0.25 + i * 0.16, at[2]],
            [0.4 - i * 0.1, 0.4, 0.4 - i * 0.1],
            i % 2 ? '#ff6a1e' : '#ff9c2e',
            1,
            [0, Math.sin(run.clock * 20 + i) * 0.4, 0],
          )
      if (winds) {
        const hand = spin3(
          [0.46, 0.75 + back * 0.6, 0.1 - back * 0.5],
          yaw,
          0,
          0,
        )
        ball3(
          [x + hand[0], hand[1], z + hand[2]],
          [0.24, 0.5, 0.24],
          look.color,
        )
      }
    }
    return [x, 1.75, z]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    run.looks = looks
    const t = me ? run.clock : run.s
    // The engine names one crew. These are the others, with their lives.
    for (const { p } of run.crews[1 - frame.team].members) {
      const at = p.nameAt && spot(p.nameAt)
      if (!at) continue
      const size = clamp(190 / at[2], 12, 19)
      arcadeText(
        pen,
        looks[p.seat].name,
        at[0],
        at[1],
        size,
        crewColors[p.team],
      )
      lifeRow(pen, run, p, at[0], at[1] - size - 5, 4)
    }
    if (me && t < 2.6 && !run.out(me)) {
      const at = spot([me.x, 2, me.z])
      if (at)
        arcadeText(
          pen,
          'YOU ▼',
          at[0],
          at[1] + Math.sin(t * 12) * 4,
          20,
          '#fff',
        )
    }
    if (run.done != null) return
    if (me && !run.out(me)) {
      const danger =
        run.t > me.wind &&
        run.t > me.safe &&
        run.t - me.tapAt > 0.5 &&
        dodgeGrab(me, run)
      const at = danger && spot([me.x, 2.1, me.z])
      if (at) arcadeText(pen, 'CATCH!', at[0], at[1], 24, '#8df07f')
      else if (me.fire && me.popAt > 0.6 && t % 1 < 0.7) {
        const over = spot([me.x, 2.1, me.z])
        if (over) arcadeText(pen, 'FIREBALL!', over[0], over[1], 17, '#ffb52e')
      }
    } else if (me && me.popAt > 1)
      arcadeText(pen, 'OUT. HECKLE THEM.', 180, 330, 22, '#8b85a0')
    // One big line: the next horror, or who just got whom.
    const sign = run.world.signs.findLast(([at]) => t > at && t < at + 1.7)
    const news = run.news && run.t - run.news.at < 1.6 && run.news
    const y = frame.y + (me ? 96 : 196)
    if (sign) {
      const pop = Math.max(0, 0.15 - (t - sign[0])) * 120
      const size = Math.min(34, 560 / sign[1].length) + pop
      return arcadeText(pen, sign[1], 180, y, size, '#ffffff')
    }
    if (!news) return
    const name = (p) => (p.me ? 'YOU' : looks[p.seat].name.toUpperCase())
    const { p, by, out, snatch } = news
    // Your own knocks already have their own word.
    if (p.me) return
    const text = snatch
      ? name(p) + ' CAUGHT ONE!'
      : by
        ? name(by) + (out ? ' FINISHED ' : ' GOT ') + name(p) + '!'
        : 'THE MACHINE GOT ' + name(p) + '!'
    const pop = Math.max(0, 0.15 - (run.t - news.at)) * 100
    const size = Math.min(by?.me ? 32 : 22, 500 / text.length) + pop
    const tint = by?.me ? '#8df07f' : crewColors[by?.team ?? p.team]
    arcadeText(pen, text, 180, y, size, tint)
  },
})
