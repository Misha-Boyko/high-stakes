// The phones send aim vectors, never collision results. Each launch is
// simulated once on the shared clock from the same latched inputs.
const bashX = 180,
  bashY = 213,
  bashPeriod = 8,
  bashLock = 6,
  bashGo = bashLock + 0.16,
  bashRest = 7.35
const bashRadius = (round) => 151 - Math.min(round, 4) * 9
const bashAlive = (crew) => crew.members.filter((m) => !m.p.car.out).length
function bashStart(p, run) {
  const radius = bashRadius(0) * 0.71
  const angle =
    run.world.angle +
    p.team * Math.PI +
    ((p.idx - (p.size - 1) / 2) * Math.PI) / Math.max(3, p.size)
  return {
    x: bashX + Math.cos(angle) * radius,
    y: bashY + Math.sin(angle) * radius,
    vx: 0,
    vy: 0,
    round: 0,
    out: false,
    hit: -2,
  }
}
const bashRound = (t) => Math.floor((t + 1e-6) / bashPeriod)
// The same vector drives the arrow and the launch. Its length travels with
// the existing x/y samples, so every phone gets the same power at lock-in.
const bashBase = 24,
  bashReach = 84
const bashPower = (p) => Math.min(1, Math.hypot(p.x, p.y))
function bashArrow(p, round) {
  const armed = p.z >= round + 0.5
  const angle = armed
    ? Math.atan2(p.y, p.x)
    : Math.atan2(bashY - p.car.y, bashX - p.car.x)
  const length = bashBase + bashReach * (armed ? bashPower(p) : 0.6)
  return { armed, angle, length }
}
function bashAim(p, input, round) {
  const b = p.car
  // Latch the last pressed direction. Releasing one half of a diagonal
  // should not redirect the shot or arm a second round.
  if (input.keyAim) {
    ;[p.x, p.y] = input.keyAim
    p.ready = true
    p.z = round + 1
    p.touchRound = null
    return
  }
  if (input.taps) {
    p.touchRound = round
    p.offsetX = p.offsetY = 0
    // Grabbing the arrow again should move its tip by the drag distance,
    // even when the finger lands somewhere along its shaft.
    const { armed, angle, length } = bashArrow(p, round)
    const dx = (input.originX ?? input.x) - b.x
    const dy = (input.originY ?? input.y) - b.y
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const along = dx * cos + dy * sin
    const onArrow =
      along >= bashBase &&
      along <= length + 14 &&
      Math.abs(dx * sin - dy * cos) < 16
    if (onArrow && armed) {
      p.offsetX = cos * length - dx
      p.offsetY = sin * length - dy
    }
    p.swipe = !onArrow && input.originX != null
  }
  if (p.touchRound !== round) return
  // Keep swipe-anywhere aiming for players who prefer to leave the ring
  // visible. A simple tap still aims directly at the tapped spot.
  if (
    p.swipe &&
    Math.hypot(input.x - input.originX, input.y - input.originY) > 10
  ) {
    p.offsetX = b.x - input.originX
    p.offsetY = b.y - input.originY
    p.swipe = false
  }
  const dx = input.x + p.offsetX - b.x
  const dy = input.y + p.offsetY - b.y
  const distance = Math.hypot(dx, dy)
  // The shortest arrow still has a visible head. Keep its bearing when
  // the finger is directly over the bumper.
  if (distance <= 4 && !p.ready) return
  const power = clamp((distance - bashBase) / bashReach, 0.2, 1)
  const angle = distance <= 4 ? Math.atan2(p.y, p.x) : Math.atan2(dy, dx)
  p.x = Math.cos(angle) * power
  p.y = Math.sin(angle) * power
  p.ready = true
  p.z = round + 1
}
function drawBashArrow(pen, p, round) {
  const { angle, length } = bashArrow(p, round)
  const size = p.me ? length : 33 + 17 * bashPower(p)
  const head = p.me ? 15 : 11
  pen.save()
  pen.translate(p.car.x, p.car.y)
  pen.rotate(angle)
  pen.beginPath()
  pen.moveTo(bashBase, -4)
  pen.lineTo(size - head, -4)
  pen.lineTo(size - head, -head * 0.8)
  pen.lineTo(size, 0)
  pen.lineTo(size - head, head * 0.8)
  pen.lineTo(size - head, 4)
  pen.lineTo(bashBase, 4)
  pen.closePath()
  pen.lineJoin = 'round'
  pen.lineWidth = 5
  pen.strokeStyle = '#241238'
  pen.stroke()
  pen.fillStyle = p.me ? '#dcff54' : crewColors[p.team]
  pen.fill()
  pen.restore()
}
arcade[15] = {
  name: 'Bumper Knockout',
  how: 'Drag the arrow to aim. Stretch it to hit harder. Last team on the ring wins!',
  button: 'Longer arrow = stronger shot',
  desktopGoal: 'Last team in the ring wins. Longer arrows hit harder.',
  pc: 'Drag or use WASD to aim · Shift for a softer hit',
  did: 'launches survived',
  roast: 'went flying.',
  whole: true,
  demoSeconds: 40,
  ownClock: true,
  linked: true,
  unit: 1000,
  make(random, secs) {
    return {
      turns: Math.floor(secs / bashPeriod),
      angle: between(random, -0.56, 0.56),
      radius: bashRadius(0),
      round: 0,
    }
  },
  init(p, run) {
    p.x = p.y = p.did = 0
    p.of = run.world.turns
    p.car = bashStart(p, run)
  },
  guest(p, run) {
    const i = bashRound(run.t)
    if (
      p.car.out ||
      run.finishedAt != null ||
      i >= p.of ||
      run.t - i * bashPeriod < 1.25 + p.idx * 0.35
    )
      return {}
    if (p.planRound !== i) {
      const rivals = run.crews[1 - p.team].members.filter((m) => !m.p.car.out)
      if (!rivals.length) return {}
      const target = rivals[Math.floor(p.random() * rivals.length)].p
      const at = target.car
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
    if (p.car.out || run.finishedAt != null || i >= p.of || p.n > i) return
    if (p.aimRound !== i) {
      p.aimRound = i
      p.x = p.y = p.z = 0
      p.ready = false
    }
    if (input.x != null || input.keyAim) {
      if (p.me) bashAim(p, input, i)
      else {
        // The bots keep their original full-speed shots.
        const dx = input.x - p.car.x,
          dy = input.y - p.car.y
        const d = Math.hypot(dx, dy)
        if (d > 4) {
          p.x = dx / d
          p.y = dy / d
          p.ready = true
          p.z = i + 1
        }
      }
    }
    if (run.t + 1e-6 >= i * bashPeriod + bashLock) {
      p.n = i + 1
      p.z = p.ready ? i + 1 : 0
    }
  },
  crew() {},
  resolve(run, dt) {
    const w = run.world
    if (run.finishedAt != null) return
    // Leave enough time after the last physics tick for the shared trail
    // buffer on live phones. All six seconds of aiming are playable.
    const i = bashRound(run.s + run.delay)
    if (i >= w.turns) return
    w.seats ??= run.crews.flatMap((c) => c.members)
    if (w.round !== i) {
      w.round = i
      for (const { p } of w.seats) {
        const b = p.car
        b.round = i
        b.launched = false
        b.vx = b.vy = 0
      }
    }
    const age = run.s - i * bashPeriod
    if (age + 1e-6 < bashGo || w.settled === i) return
    const final = i === w.turns - 1
    // The rim only moves during play. No one disappears while aiming.
    const radius = (w.radius = final
      ? bashRadius(i) * (1 - clamp((age - bashGo - 0.52) / 0.65, 0, 1))
      : bashRadius(i) - 9 * clamp((age - bashGo) / 0.95, 0, 1))
    if (w.fired !== i) {
      w.fired = i
      if (run.sounds) tone(510, 0.11, 0.08)
      for (const { p, at } of w.seats) {
        const b = p.car
        if (b.out || at.n !== i + 1 || at.z < i + 0.5) continue
        const scale = (330 + i * 9) / Math.max(1, Math.hypot(at.x, at.y))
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
        const pull = (b.launched ? 110 : 181) / bashRadius(i)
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
      for (const { p } of w.seats) {
        const b = p.car
        if (
          b.out ||
          (radius > 0 && Math.hypot(b.x - bashX, b.y - bashY) <= radius)
        )
          continue
        b.out = run.s
        b.vx = b.vy = 0
        run.crews[1 - p.team].bonusAt = run.s
        if (p.me && run.sounds) buzz(32)
      }
      if (run.crews.some((c) => bashAlive(c) === 0)) {
        run.finishedAt = run.s
        break
      }
    }
    if (run.finishedAt != null || age >= bashRest - 1e-6) {
      w.settled = i
      for (const { p } of w.seats) {
        if (p.car.launched && !p.car.out) p.did++
        p.car.vx = p.car.vy = 0
      }
    }
  },
  result: bashAlive,
  place(p, run) {
    const b = p.car
    if (b.out || !run.crews[p.team].members.some((m) => m.p === p))
      return [-300, -300]
    return [b.x, b.y + 7]
  },
  // The draggable tip stays visible even when aiming directly at a rival.
  drawAim(pen, run) {
    const me = run.players[run.focus],
      w = run.world
    if (me && !me.car.out && w.fired !== w.round && run.finishedAt == null)
      drawBashArrow(pen, me, w.round)
  },
  draw(pen, run, crew, clock) {
    const w = run.world,
      i = w.round,
      r = Math.max(18, w.radius)
    const me = run.players[run.focus]
    const seats = w.seats ?? run.crews.flatMap((c) => c.members)
    const aiming = w.fired !== i && run.finishedAt == null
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
    const rim = i === w.turns - 1 ? '#ff6955' : '#ff9350'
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
      roundBox(pen, -2, Math.max(0, r - 34), 4, 12, 2)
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
    // Keep names off arrows aimed up through the usual label position.
    for (const { p } of seats) {
      const visible = me && me.team === p.team && (p.me || p.z >= i + 0.5)
      p.labelBelow =
        visible && p.car.y < 332 && Math.sin(bashArrow(p, i).angle) < -0.75
    }
    // Allied plans are drawn behind the players. Rivals' plans stay hidden.
    if (aiming && me)
      for (const { p } of seats)
        if (p !== me && me.team === p.team && !p.car.out && p.z >= i + 0.5)
          drawBashArrow(pen, p, i)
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
      arcadeText(pen, String(bashAlive(c)), x + 36, 30, 21, '#161135', 34)
    }
    const final = i === w.turns - 1
    arcadeText(
      pen,
      final ? 'FINAL' : 'TURN ' + (i + 1),
      180,
      30,
      20,
      '#fff',
      80,
    )
    if (aiming) {
      const width = (312 * left) / bashLock
      pen.fillStyle = '#21123a'
      roundBox(pen, 20, 46, 320, 9, 5)
      pen.fillStyle = left > 1 ? '#b5ff83' : '#ffcb55'
      roundBox(pen, 24, 48, Math.max(5, width), 5, 3)
    }
    const status =
      run.finishedAt != null
        ? bashAlive(run.crews[0])
          ? 'GOLD WINS!'
          : bashAlive(run.crews[1])
            ? 'BLUE WINS!'
            : 'DRAW!'
        : aiming
          ? left <= 0
            ? 'LOCKED!'
            : (me?.car.out
                ? 'OUT · WATCHING'
                : !me
                  ? 'AUTO-FIRE'
                  : me.z >= i + 0.5
                    ? 'FIRE'
                    : run.desktop
                      ? 'AIM · FIRE'
                      : 'DRAG ARROW · FIRE') +
              ' IN ' +
              Math.ceil(left) +
              's'
          : run.s - i * bashPeriod - bashGo < 0.4
            ? 'GO!'
            : final
              ? 'SUDDEN DEATH'
              : me?.car.out
                ? 'OUT · WATCHING'
                : 'HOLD ON!'
    pen.fillStyle = '#171635'
    roundBox(pen, 51, 376, 258, 37, 19)
    arcadeText(
      pen,
      status,
      180,
      402,
      22,
      aiming && left <= 1 ? '#ffbb58' : '#fff2d9',
      235,
    )
  },
}
