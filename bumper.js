// The phones send directions, never collision results. Each launch is
// simulated once on the shared clock from the same latched inputs.
const bashX = 180,
  bashY = 213,
  bashPeriod = 4,
  bashLock = bashPeriod - 1.4,
  bashGo = bashLock + 0.15
const bashRadius = (round) => 151 - Math.max(0, round - 2) * 12
function bashStart(p, run, round) {
  const radius = bashRadius(round) * 0.71
  const angle =
    run.world.turns[round] +
    p.team * Math.PI +
    ((p.idx - (p.size - 1) / 2) * Math.PI) / Math.max(3, p.size)
  return {
    x: bashX + Math.cos(angle) * radius,
    y: bashY + Math.sin(angle) * radius,
    vx: 0,
    vy: 0,
    round,
    out: false,
    hit: -2,
  }
}
const bashRound = (t) => Math.floor((t + 1e-6) / bashPeriod)
arcade.push({
  name: 'Bumper Knockout',
  how: 'Tap a rival or drag to aim. Knock them off the ring! Your team cushions hits.',
  button: 'Drag to aim · Tap a rival',
  did: 'launches survived',
  roast: 'went flying.',
  whole: true,
  demoSeconds: 24,
  linked: true,
  unit: 1000,
  make(random, secs) {
    return {
      turns: Array.from({ length: secs / bashPeriod }, () =>
        between(random, -0.56, 0.56),
      ),
      round: 0,
    }
  },
  init(p, run) {
    p.x = p.y = p.did = 0
    p.of = run.world.turns.length
    p.car = bashStart(p, run, 0)
  },
  guest(p, run) {
    const i = bashRound(run.t)
    if (i >= p.of || run.t - i * bashPeriod < 0.82 + p.idx * 0.09) return {}
    if (p.planRound !== i) {
      const rivals = run.crews[1 - p.team].members
      if (!rivals.length) return {}
      const target = rivals[Math.floor(p.random() * rivals.length)].p
      const at = bashStart(target, run, i)
      // Intercept the rival on their approach instead of aiming at
      // the empty pad they leave behind.
      const error = guestNails(p, i) ? 12 + 20 * (1 - p.skill) : 135
      p.target = {
        x: bashX + (at.x - bashX) * 0.42 + between(p.random, -error, error),
        y: bashY + (at.y - bashY) * 0.42 + between(p.random, -error, error),
      }
      p.planRound = i
    }
    return p.target
  },
  step(p, run, dt, input) {
    const i = bashRound(run.t)
    if (i >= p.of || p.n > i) return
    if (p.aimRound !== i) {
      p.aimRound = i
      p.x = p.y = 0
      p.ready = false
    }
    if (
      input.x != null &&
      (!p.me ||
        input.down ||
        input.taps ||
        input.x !== p.prevX ||
        input.y !== p.prevY)
    ) {
      p.prevX = input.x
      p.prevY = input.y
      const pad = bashStart(p, run, i)
      let x = input.x - (input.originX ?? input.x),
        y = input.y - (input.originY ?? input.y)
      if (Math.hypot(x, y) <= 10) {
        x = input.x - pad.x
        y = input.y - pad.y
      }
      const d = Math.hypot(x, y)
      if (d > 4) {
        p.x = x / d
        p.y = y / d
        p.ready = true
      }
    }
    if (run.t + 1e-6 >= i * bashPeriod + bashLock) {
      p.n = i + 1
      p.z = p.ready ? 1 : 0
    }
  },
  crew() {},
  resolve(run, dt) {
    const w = run.world
    const i = bashRound(run.s)
    if (i >= w.turns.length) return
    w.seats ??= run.crews.flatMap((c) => c.members)
    if (w.round !== i) {
      w.round = i
      for (const { p } of w.seats) p.car = bashStart(p, run, i)
    }
    const age = run.s - i * bashPeriod
    if (age + 1e-6 < bashGo) return
    const radius = bashRadius(i)
    if (w.fired !== i) {
      w.fired = i
      if (run.sounds) tone(510, 0.11, 0.08)
      for (const { p, at } of w.seats) {
        const b = p.car
        if (at.n !== i + 1 || at.z < 0.5) continue
        const scale =
          (335 + radius * 0.47) / Math.max(0.01, Math.hypot(at.x, at.y))
        b.vx = at.x * scale
        b.vy = at.y * scale
        b.launched = true
      }
    }
    // The curved edge pulls stationary cars outwards. Two substeps
    // keep fast head-on impacts from tunnelling through one another.
    for (let sub = 0; sub < 2; sub++) {
      const h = dt / 2
      for (const { p } of w.seats) {
        const b = p.car
        if (b.out) continue
        const pull = (b.launched ? 218 : 255) / radius
        b.vx += h * ((b.x - bashX) * pull - 2.5 * b.vx)
        b.vy += h * ((b.y - bashY) * pull - 2.5 * b.vy)
        b.x += b.vx * h
        b.y += b.vy * h
      }
      for (let j = 0; j < w.seats.length; j++) {
        const a = w.seats[j].p.car
        if (a.out) continue
        for (let k = j + 1; k < w.seats.length; k++) {
          const b = w.seats[k].p.car
          if (b.out) continue
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d >= 44 || !d) continue
          const nx = (b.x - a.x) / d,
            ny = (b.y - a.y) / d
          const overlap = (44 - d) / 2
          a.x -= nx * overlap
          a.y -= ny * overlap
          b.x += nx * overlap
          b.y += ny * overlap
          const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
          if (closing <= 0) continue
          const ally = w.seats[j].p.team === w.seats[k].p.team
          const impulse = ally
            ? closing * 0.83
            : closing * 0.96 + Math.min(28, closing * 0.2)
          a.vx -= nx * impulse
          a.vy -= ny * impulse
          b.vx += nx * impulse
          b.vy += ny * impulse
          if (ally && closing > 95) {
            a.vx *= 0.91
            a.vy *= 0.91
            b.vx *= 0.91
            b.vy *= 0.91
            a.saved = b.saved = run.s
          }
          if (closing > 150) {
            a.hit = b.hit = run.s
            if (run.sounds && run.s - (w.thud ?? -1) > 0.09) {
              tone(125, 0.08, 0.07)
              w.thud = run.s
            }
          }
        }
      }
      for (const { p, share } of w.seats) {
        const b = p.car
        if (b.out || Math.hypot(b.x - bashX, b.y - bashY) <= radius) continue
        b.out = run.s
        const score = run.crews[1 - p.team]
        // Drifting off on an untouched board should leave both crews at zero.
        if (!score.members.some((m) => m.p.car.launched)) continue
        score.sum += share
        score.bonusAt = run.s
        if (p.me && run.sounds) buzz(32)
      }
    }
    if (age >= bashPeriod - dt - 1e-6 && !w.doneRound?.[i]) {
      w.doneRound ??= []
      w.doneRound[i] = true
      for (const { p } of w.seats) if (p.car.launched && !p.car.out) p.did++
    }
  },
  result: (c, run) => (100 * c.sum) / run.world.turns.length,
  place(p, run) {
    const b = p.car
    if (b.out || !run.crews[p.team].members.some((m) => m.p === p))
      return [-300, -300]
    return [b.x, b.y + 7]
  },
  draw(pen, run, crew, clock) {
    const w = run.world,
      i = w.round,
      r = bashRadius(i)
    const me = run.players[run.focus]
    const seats = w.seats ?? run.crews.flatMap((c) => c.members)
    const aiming = w.fired !== i
    const left = Math.max(0, i * bashPeriod + bashLock - clock)
    const pulse = calmArcade() ? 0 : Math.sin(clock * 6)
    const disc = (x, y, size, color) => {
      pen.fillStyle = color
      circleAt(pen, x, y, size)
    }
    const arc = (x, y, size, color, width, start = 0, end = Math.PI * 2) => {
      pen.lineWidth = width
      pen.strokeStyle = color
      pen.beginPath()
      pen.arc(x, y, size, start, end)
      pen.stroke()
    }
    // An inflatable island casting a shadow on the lagoon.
    const water = pen.createLinearGradient(0, 0, 0, 420)
    water.addColorStop(0, '#134397')
    water.addColorStop(0.53, '#058dc0')
    water.addColorStop(1, '#134b96')
    pen.fillStyle = water
    pen.fillRect(0, 0, 360, 420)
    for (let n = 0; n < 64; n++) {
      const x = ((n * 137) % 389) - 12,
        y = ((n * 73) % 431) + pulse * 1.6
      pen.fillStyle = n % 2 ? '#9dfaf438' : '#0a427052'
      roundBox(pen, x, y, 8 + (n % 19), 3 + (n % 3), 2)
      if (n % 3 === 0) arc(x + 12, y + 8, 3 + (n % 7), '#acf6ff52', 1.5)
    }
    const rim = i >= 4 ? '#ff6955' : '#ff9350'
    disc(bashX, bashY + 16, r + 9, '#0628587a')
    disc(bashX, bashY + 10, r + 6, '#512753')
    disc(bashX, bashY + 7, r + 5, '#cd3955')
    disc(bashX, bashY, r + 6, '#511d4a')
    disc(bashX, bashY, r + 3, rim)
    for (let n = 0; n < 28; n++) {
      const angle = (n * Math.PI) / 14
      arc(bashX, bashY, r - 3, '#fff4ce', 12, angle, angle + 0.109)
    }
    arc(bashX, bashY, r + 1, '#ffffff87', 2)
    disc(bashX, bashY, r - 9, '#7f3155')
    const floor = pen.createRadialGradient(155, 176, 10, bashX, bashY, r)
    floor.addColorStop(0, '#ad8dfa')
    floor.addColorStop(0.78, '#7555d2')
    floor.addColorStop(1, '#4e308d')
    disc(bashX, bashY, r - 12, floor)
    arc(bashX, bashY, r - 16, '#ffccff80', 2)
    arc(bashX, bashY, r * 0.53, '#fff4fc50', 2)
    pen.save()
    pen.translate(bashX, bashY)
    for (let n = 0; n < 12; n++) {
      pen.rotate(Math.PI / 6)
      pen.fillStyle = '#fff6ff30'
      roundBox(pen, -2, r - 34, 4, 12, 2)
    }
    pen.beginPath()
    for (let n = 0; n < 16; n++) {
      const s = n % 2 ? 24 : 44
      pen.lineTo(
        Math.cos((n * Math.PI) / 8) * s,
        Math.sin((n * Math.PI) / 8) * s,
      )
    }
    pen.closePath()
    pen.fillStyle = '#fff9ec33'
    pen.fill()
    pen.restore()
    // Only show the home team's plans before the whistle.
    if (aiming)
      for (const { p } of seats) {
        if (!p.me && me?.team !== p.team) continue
        const b = p.car
        const ready =
          Math.hypot(p.x, p.y) > 0.5 && (p.me ? p.aimRound === i : p.n >= i)
        if (!ready) continue
        const size = p.me ? 74 + pulse * 2 : 50
        pen.save()
        pen.translate(b.x, b.y)
        pen.rotate(Math.atan2(p.y, p.x))
        pen.beginPath()
        pen.moveTo(16, -4)
        pen.lineTo(size - 16, -4)
        pen.lineTo(size - 16, -12)
        pen.lineTo(size, 0)
        pen.lineTo(size - 16, 12)
        pen.lineTo(size - 16, 4)
        pen.lineTo(16, 4)
        pen.closePath()
        pen.lineJoin = 'round'
        pen.lineWidth = 5
        pen.strokeStyle = '#241238'
        pen.stroke()
        pen.fillStyle = p.me ? '#dcff54' : crewColors[p.team]
        pen.fill()
        pen.restore()
      }
    for (const { p } of seats) {
      const b = p.car,
        x = b.x,
        y = b.y,
        tint = crewColors[p.team]
      if (b.out) {
        const age = run.s - b.out
        if (age < 0.52) {
          pen.save()
          pen.globalAlpha = 1 - age / 0.52
          arc(x, y, 14 + age * 58, '#ecffff', 3)
          for (let j = 0; j < 9; j++)
            disc(
              x + Math.cos(j * 2.8) * age * 70,
              y + Math.sin(j * 2.8) * age * 75 - 35 * Math.sin(age * 6),
              4 + (j % 3),
              j % 2 ? tint : '#fff',
            )
          arcadeText(pen, 'OUT!', clamp(x, 24, 336), y - 26 * age, 22, '#fff')
          pen.restore()
        }
        continue
      }
      if (!aiming && Math.hypot(b.vx, b.vy) > 90 && !calmArcade()) {
        pen.strokeStyle = p.team ? '#a3edff80' : '#fff19e80'
        pen.lineWidth = 21
        pen.lineCap = 'round'
        pen.beginPath()
        pen.moveTo(x, y)
        pen.lineTo(x - b.vx * 0.11, y - b.vy * 0.11)
        pen.stroke()
      }
      const impact = run.s - b.hit
      if (impact < 0.19) arc(x, y, 23 + impact * 81, '#fff9ad', 4 - impact * 19)
      disc(x, y + 6, 23, '#23134267')
      disc(x, y + 3, 22, '#26113f')
      disc(x, y + 2, 20, p.team ? '#1176b4' : '#c46118')
      disc(x, y - 2, 20, tint)
      disc(x, y - 3, 14, '#2c1b41')
      arc(x, y - 2, 17, '#fffcf3', 3, 3.25, 4.55)
      arc(x, y - 2, 17, '#fffcf3', 3, 0.32, 0.94)
      if (p.me) arc(x, y, 24, '#fff', 2.5)
      if (run.s - b.saved < 0.25) arc(x, y, 26, '#91ffd5', 3)
    }
    for (const c of run.crews) {
      const x = c.team ? 294 : 66
      const tint = crewColors[c.team]
      const mine = me?.team === c.team
      pen.fillStyle = '#161135'
      roundBox(pen, x - 57, 6, 114, 35, 17)
      disc(x + 36, 23, 15, tint)
      if (run.s - c.bonusAt < 0.3) arc(x + 36, 23, 16, '#fff', 3)
      arcadeText(
        pen,
        me ? (mine ? 'US' : 'RIVALS') : c.team ? 'BLUE' : 'GOLD',
        x - 17,
        30,
        19,
        tint,
      )
      arcadeText(
        pen,
        Math.round(this.result(c, run)) + '%',
        x + 35,
        29,
        15,
        '#fff',
        34,
      )
    }
    arcadeText(pen, i + 1 + ' / ' + w.turns.length, 180, 29, 21, '#fff')
    if (aiming) {
      const width = (312 * left) / bashLock
      pen.fillStyle = '#21123a'
      roundBox(pen, 20, 46, 320, 9, 5)
      pen.fillStyle = left > 0.5 ? '#b5ff83' : '#ffcb55'
      roundBox(pen, 24, 48, Math.max(5, width), 5, 3)
    }
    const label = aiming
      ? left > 0
        ? 'DRAG TO AIM'
        : 'LOCKED!'
      : me?.car.out
        ? 'OUT!'
        : run.s - i * bashPeriod - bashGo < 0.44
          ? 'GO!'
          : i === w.turns.length - 1
            ? 'FINAL!'
            : i >= 2
              ? 'RING SHRINKS'
              : 'BUMP!'
    if (run.done == null) {
      pen.fillStyle = '#1a1338'
      roundBox(pen, 28, 378, 119, 33, 16)
      arcadeText(pen, label, 87, 401, 18, '#fff', 105)
      arcadeText(
        pen,
        aiming
          ? left > 0
            ? 'TAP A RIVAL'
            : 'READY?'
          : run.s - me?.car.saved < 0.35
            ? 'SOFT BUMP!'
            : seats.filter(({ p }) => p.car.out).length + ' OUT',
        279,
        402,
        19,
        '#fff',
      )
    }
  },
})
