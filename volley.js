// Volley Panic. All x coordinates are shared. Each screen puts the home
// goal at the bottom by flipping only the vertical axis.
const volleyHome = (p) => 22 + ((p.idx + 0.5) * 316) / p.size
const volleyReach = (p) => 86 / p.size
const volleyBottom = (run) => run.players[run.focus]?.team ?? 0
const volleyY = (side, run) => (side === volleyBottom(run) ? 296 : 120)
const volleyFold = (x) => 326 - Math.abs(((((x - 34) % 584) + 584) % 584) - 292)
const volleyZone = (x, n) => clamp(Math.floor(((x - 22) * n) / 316), 0, n - 1)
function volleyFlight(w, b, start, side, x, dx, duration) {
  b.id = ++w.next
  b.start = start
  b.end = start + duration
  b.side = side
  b.x = x
  b.dx = dx
  b.goalX = volleyFold(x + dx)
}
function volleyServe(w, b, start, side) {
  b.rally = 0
  const target = between(w.random, 37, 323)
  volleyFlight(w, b, start, side, 180, target - 180, 1.58)
}
arcade.push({
  name: 'Volley Panic',
  how: 'Slide to cover your goal. Hit with the edge to angle a return. A second ball joins the rally!',
  button: 'Slide to defend',
  did: 'saves',
  roast: 'left the goal wide open.',
  whole: true,
  linked: true,
  demoSeconds: 24,
  make(random, secs) {
    const w = {
      random,
      balls: [{}],
      next: 0,
      extra: secs * 0.5,
      first: +(random() < 0.5),
    }
    volleyServe(w, w.balls[0], 0.35, w.first)
    return w
  },
  init(p) {
    p.x = volleyHome(p)
    p.did = p.of = 0
  },
  step(p, run, dt, input) {
    if (input.x == null) return
    const edge = 16 + volleyReach(p)
    p.x = clamp(
      p.x + clamp(input.x - p.x, -dt * 400, dt * 400),
      edge,
      360 - edge,
    )
  },
  guest(p, run) {
    let b
    for (const ball of run.world.balls) {
      if (
        ball.side !== p.team ||
        ball.end < run.t ||
        volleyZone(ball.goalX, p.size) !== p.idx
      )
        continue
      if (!b || ball.end < b.end) b = ball
    }
    if (!b) return { x: volleyHome(p) }
    if (p.play !== b.id) {
      p.play = b.id
      p.react = run.t + 0.13 + 0.32 * (1 - p.skill) + p.random() * 0.15
      const reach = volleyReach(p)
      // Pick a gap between rival paddles. Aim the edge of the pad,
      // not its centre, at the incoming ball to send it that way.
      const others = run.crews[1 - p.team].members
      const lanes = others.length || 1
      // Rotate the attack toward the least-tested part of the court.
      const pressure = others.map((m) => m.p.zoneShots ?? 0)
      const free = others.filter(
        (m, i) => pressure[i] === Math.min(...pressure),
      )
      const target = free[Math.floor(p.random() * free.length)]?.p
      const gap = target
        ? volleyHome(target) + ((p.random() < 0.5 ? -1 : 1) * 64) / lanes
        : 180
      const strike = clamp((gap - b.goalX) / 295, -0.83, 0.83)
      const error = guestNails(p, b.id)
        ? (p.random() - 0.5) * (0.22 + 0.72 * (1 - p.skill))
        : (p.idx % 2 ? 1 : -1) * 1.85
      p.destination = b.goalX - (strike + error) * reach
    }
    return { x: run.t >= p.react ? p.destination : volleyHome(p) }
  },
  crew() {},
  resolve(run) {
    const w = run.world
    if (run.s > run.secs + 1e-6) return
    if (w.balls.length === 1 && run.s >= w.extra) {
      w.balls.push({})
      volleyServe(w, w.balls[1], run.s + 0.3, 1 - w.balls[0].side)
    }
    for (const b of w.balls) {
      if (run.s + 1e-6 < b.end) continue
      const side = b.side,
        c = run.crews[side],
        opponent = run.crews[1 - side]
      const x = b.goalX
      const defender = c.members[volleyZone(x, c.members.length)]?.p
      if (defender) defender.zoneShots = (defender.zoneShots ?? 0) + 1
      let best = null
      for (const m of c.members) {
        if (Math.abs(m.at.x - x) > volleyReach(m.p)) continue
        if (!best || Math.abs(m.at.x - x) < Math.abs(best.at.x - x)) best = m
      }
      if (!best) {
        if (defender) defender.of++
        opponent.sum++
        opponent.goalAt = run.s
        b.miss = { x, side, time: run.s }
        if (run.sounds) {
          tone(830, 0.11, 0.075)
          tone(1245, 0.22, 0.05)
          if (run.players[run.focus]?.team === side) buzz(45)
        }
        // Alternate serves across both balls, even after own goals.
        w.first = 1 - w.first
        volleyServe(w, b, run.s + 0.48, w.first)
        continue
      }
      const { p, at } = best
      p.did++
      p.of++
      b.save = { x, side, time: run.s }
      p.savedAt = run.s
      p.kick = 1
      if (run.sounds) {
        tone(320 + Math.min(7, b.rally) * 54, 0.07, p.me ? 0.095 : 0.04)
        if (p.me) buzz(12)
      }
      // The first live trail that can include a touch arrives after the
      // shared delay. Give even fast rallies time to react and slide.
      const offset = (x - at.x) / volleyReach(p)
      const drift = between(w.random, -23, 23)
      const dx = offset * 295 + drift
      b.rally++
      volleyFlight(
        w,
        b,
        run.s,
        1 - side,
        x,
        dx,
        Math.max(1.29, 1.85 - b.rally * 0.09),
      )
    }
  },
  result: (c) => c.sum,
  place(p, run) {
    if (!run.crews[p.team].members.some((m) => m.p === p)) return [-300, -300]
    return [p.x, p.team === volleyBottom(run) ? 378 : 95]
  },
  draw(pen, run, c, t) {
    const w = run.world,
      mine = volleyBottom(run)
    const disc = (x, y, r, color) => {
      pen.fillStyle = color
      circleAt(pen, x, y, r)
    }
    const box = (x, y, width, height, r, color) => {
      pen.fillStyle = color
      roundBox(pen, x, y, width, height, r)
    }
    const stroke = (points, color, width) => {
      pen.beginPath()
      for (const [x, y] of points) pen.lineTo(x, y)
      pen.strokeStyle = color
      pen.lineWidth = width
      pen.stroke()
    }
    const ring = (x, y, r, color, width) => {
      pen.beginPath()
      pen.arc(x, y, r, 0, Math.PI * 2)
      pen.strokeStyle = color
      pen.lineWidth = width
      pen.stroke()
    }
    const gradient = (y0, y1, ...colors) => {
      const g = pen.createLinearGradient(0, y0, 0, y1)
      colors.forEach((color, j) =>
        g.addColorStop(j / (colors.length - 1), color),
      )
      return g
    }
    const ink = '#190f35',
      pulse = calmArcade() ? 0 : Math.sin(run.s * 5)
    pen.lineJoin = 'round'
    pen.lineCap = 'round'
    // Palm silhouettes and a glowing horizon surround the night court.
    box(
      0,
      0,
      360,
      420,
      0,
      gradient(0, 420, '#160e42', '#50207e', '#ff6866', '#293577', '#110c30'),
    )
    for (let j = 0; j < 44; j++)
      disc(
        (j * 127) % 360,
        (j * 37) % 176,
        j % 4 === 0 ? 1.4 : 0.7,
        '#ffecca99',
      )
    for (const side of [-1, 1]) {
      pen.save()
      pen.translate(180 + side * 175, 187)
      pen.scale(side, 1)
      stroke(
        [
          [0, 0],
          [-4, -40],
          [-1, -75],
          [-8, -101],
        ],
        ink,
        8,
      )
      for (let n = 0; n < 6; n++) {
        pen.save()
        pen.translate(-8, -101)
        pen.rotate(n * 1.09)
        pen.fillStyle = ink
        pen.beginPath()
        pen.moveTo(0, 0)
        pen.quadraticCurveTo(24, -20, 47, 12)
        pen.quadraticCurveTo(19, 2, 0, 0)
        pen.fill()
        pen.restore()
      }
      pen.restore()
    }
    for (let j = 0; j < 14; j++)
      box((j * 93) % 360, 226 + 12 * j, 26, 3, 2, '#ffccad70')
    // Rails, sand, service lines and a striped sun behind the net.
    box(11, 86, 338, 253, 22, '#221238')
    box(14, 89, 332, 244, 18, '#af437e')
    box(
      18,
      93,
      324,
      236,
      15,
      gradient(94, 329, '#432884', '#803e99', '#ac4c92', '#743b97', '#392778'),
    )
    for (let j = 0; j < 160; j++)
      disc(
        23 + ((j * 131) % 315),
        104 + ((j * 71) % 216),
        j % 2 ? 0.8 : 1.3,
        '#ffd5c323',
      )
    for (let n = -1; n < 2; n += 2) {
      const x = 180 + 159 * n
      box(x - 3, 103, 6, 216, 3, '#34e9ec')
      box(x - 1, 103, 2, 216, 1, '#dcffff')
      for (const y of [158, 265])
        stroke(
          [
            [24, y],
            [336, y],
          ],
          '#ffd7f05c',
          1.5,
        )
    }
    disc(180, 211, 50, '#ff88643b')
    disc(180, 211, 41, gradient(170, 252, '#fff093', '#ff725d', '#e536a8'))
    for (let j = 0; j < 6; j++)
      box(138, 202 + 8 * j, 84, 1 + 0.72 * j, 0, '#9e498e')
    for (let j = 0; j < 22; j++) {
      const x = 22 + 15 * j
      stroke(
        [
          [x, 207],
          [x, 216],
        ],
        '#fbceef80',
        1.2,
      )
    }
    box(17, 209, 326, 4, 2, '#fff3db')
    for (const x of [20, 340]) {
      box(x - 6, 202, 12, 19, 5, ink)
      disc(x, 207, 5, '#fff3b3')
    }
    // Equal total defended width, even on uneven crews. The local
    // bumper follows the current input while the shared rally catches up.
    for (const side of [1 - mine, mine]) {
      const team = run.crews[side],
        color = crewColors[side]
      const y = side === mine ? 318 : 98
      box(21, y - 2, 318, 4, 2, color + '66')
      for (let j = 1; j < team.members.length; j++) {
        const x = 22 + (316 * j) / team.members.length
        box(x - 1, y - 7, 2, 14, 1, '#ffe9fa8a')
      }
      for (const { p } of team.members) {
        const x = p.x,
          r = volleyReach(p) - 5
        const hot = run.s - p.savedAt < 0.2
        if (p.me) box(x - r - 5, y - 11, 2 * r + 10, 22, 10, '#fbffff')
        box(x - r - 3, y - 9, 2 * r + 6, 19, 9, ink)
        box(x - r, y - 6, 2 * r, 13, 6, hot ? '#f5ffb0' : color)
        box(x - r + 3, y - 5, 2 * r - 6, 3, 2, '#ffffffb8')
        for (const edge of [-1, 1]) {
          const sx = x + edge * (r - 6)
          stroke(
            [
              [sx - 3 * edge, y - 2],
              [sx, y + 1],
              [sx - 3 * edge, y + 4],
            ],
            ink,
            1.8,
          )
        }
      }
    }
    // Project to the input deadline rather than the delayed replay time.
    // A short compression at the pad lets the next trajectory start
    // exactly at the previous point of contact on all devices.
    for (const [j, b] of w.balls.entries()) {
      const tint = j ? '#66f7fa' : '#ffe74f'
      const target = volleyY(b.side, run)
      const from = b.rally ? volleyY(1 - b.side, run) : 211
      const duration = Math.max(0.01, b.end - b.start - run.delay)
      const u = clamp((run.s - b.start) / duration, 0, 1)
      const x = volleyFold(b.x + b.dx * u),
        y = from + (target - from) * u
      const charge = clamp(
        (run.s - b.end + run.delay) / Math.max(0.001, run.delay),
        0,
        1,
      )
      if (b.save && run.s - b.save.time < 0.27) {
        const age = run.s - b.save.time
        ring(
          b.save.x,
          volleyY(b.save.side, run),
          15 + age * 74,
          '#ffffb1',
          4 - age * 12,
        )
      }
      if (b.miss && run.s - b.miss.time < 0.47) {
        const age = run.s - b.miss.time
        const ty = volleyY(b.miss.side, run)
        for (let k = 0; k < 16; k++) {
          disc(
            b.miss.x + Math.sin(k * 2.4) * age * 139,
            ty + Math.cos(k * 2.4) * age * 119,
            4 - age * 7,
            k % 2 ? tint : '#fff',
          )
        }
      }
      if (
        (b.id > 1 && run.s < b.start - 0.08) ||
        (b.end > run.secs + 1e-6 && run.s >= run.secs)
      )
        continue
      if (charge > 0) {
        // Once the landing ring closes, the shot is committed. The
        // impact flare fills the wait for teammates' sampled positions.
        const glow = Math.sin(charge * Math.PI)
        disc(x, y, 18 + glow * 7, tint + '4d')
        ring(x, y, 18 + glow * 4, tint, 2)
      } else if (run.focus < 0 || b.side === mine) {
        const ty = target + (b.side === mine ? 8 : -8)
        ring(b.goalX, ty, 11 + 4 * (1 - u), tint, 2.5)
        for (const dir of [-1, 1]) {
          const a = b.goalX + dir * (18 + 2 * pulse)
          stroke(
            [
              [a + 4 * dir, ty - 4],
              [a, ty],
              [a + 4 * dir, ty + 4],
            ],
            tint,
            2.5,
          )
        }
      }
      if (!calmArcade()) {
        for (let k = 7; k > 0; k--) {
          const v = Math.max(0, u - k * 0.029 * (1 - charge))
          disc(
            volleyFold(b.x + b.dx * v),
            from + (target - from) * v,
            12 - k * 1.4,
            tint + '67',
          )
        }
      }
      disc(x + 1, y + 5, 15, '#1b12384a')
      pen.save()
      pen.translate(x, y)
      const compression = Math.sin(charge * Math.PI)
      pen.scale(1 + compression * 0.2, 1 - compression * 0.2)
      if (!calmArcade()) pen.rotate(5 * t + j)
      disc(0, 0, 16, ink)
      disc(0, 0, 14.5, '#fffdeb')
      for (const color of [
        tint,
        j ? '#6e5bff' : '#ff4863',
        j ? '#ff5cad' : '#24cadd',
      ]) {
        pen.fillStyle = color
        pen.beginPath()
        pen.arc(0, 0, 14.5, 0, 1.22)
        pen.quadraticCurveTo(6, 4, -2, -3)
        pen.quadraticCurveTo(4, -6, 14.5, 0)
        pen.fill()
        pen.rotate((2 * Math.PI) / 3)
      }
      disc(-2, -3, 3, '#fff')
      pen.restore()
      if (!charge) ring(x, y, 14.6, '#ffffffa8', 1.2)
    }
    // The goals on the scoreboard are the actual match score.
    for (const side of [mine, 1 - mine]) {
      const team = run.crews[side],
        x = side === mine ? 70 : 290,
        color = crewColors[side]
      const label =
        run.focus < 0
          ? side
            ? 'BLUE'
            : 'GOLD'
          : side === mine
            ? 'US'
            : 'RIVALS'
      box(x - 59, 8, 118, 36, 17, ink)
      box(x + 15, 10, 41, 32, 15, color)
      arcadeText(pen, label, x - 19, 33, 20, color)
      arcadeText(pen, String(team.sum), x + 35, 35, 25, '#fff')
      if (run.s - team.goalAt < 0.59) {
        const age = run.s - team.goalAt
        arcadeText(pen, label + ' +1', 180, 222 - age * 40, 32, color)
      }
    }
    const doubled = w.balls.length > 1
    const rally = Math.max(...w.balls.map((b) => b.rally))
    arcadeText(
      pen,
      doubled ? '2 BALLS' : rally ? 'RALLY ' + rally : 'SERVE',
      180,
      33,
      18,
      doubled ? '#96ffff' : '#fff6ba',
      84,
    )
    if (run.done == null) {
      for (const dir of [-1, 1]) {
        const x = 180 + dir * 126
        stroke(
          [
            [x - dir * 24, 396],
            [x, 396],
            [x - dir * 7, 389],
          ],
          '#94ebff',
          3,
        )
        stroke(
          [
            [x, 396],
            [x - dir * 7, 403],
          ],
          '#94ebff',
          3,
        )
      }
      if (t < run.secs - 5)
        arcadeText(pen, 'SLIDE TO DEFEND', 180, 403, 19, '#fff3cd')
    }
  },
})
