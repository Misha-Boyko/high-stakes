// A 2px ownership grid counts the floor independently of canvas resolution.
// Only replayed positions can change it. The local brush leads the wet paint.
const turfLeft = 12,
  turfTop = 52,
  turfCols = 168,
  turfRows = 156
const turfInk = ['#ffab23', '#189ff8']
const turfBody = ['#ffbd38', '#32b3ff']
const turfLight = ['#ffdf6b', '#62dafa']
const turfRadius = (p, now) => 40 / p.size + (p.wideUntil > now ? 12 : 0)
function turfStamp(w, p, x, y, radius) {
  const u = (x - turfLeft) / 2 - 0.5,
    v = (y - turfTop) / 2 - 0.5
  const r = radius / 2
  const side = p.team + 1
  for (
    let j = Math.max(0, Math.ceil(v - r));
    j <= Math.min(turfRows - 1, v + r);
    j++
  ) {
    const width = Math.sqrt(Math.max(0, r * r - (j - v) ** 2))
    const end = Math.min(turfCols - 1, u + width)
    for (let i = Math.max(0, Math.ceil(u - width)); i <= end; i++) {
      const index = j * turfCols + i,
        prev = w.floor[index]
      if (prev === side) continue
      if (prev) w.count[prev]--
      w.floor[index] = side
      w.count[side]++
    }
  }
  w.marks.push({ x, y, radius, team: p.team, turn: p.turn, fleck: ++p.dabs })
}
arcade.push({
  name: 'Paint Panic',
  how: 'Drag to paint over rivals. Split up to cover more floor. Grab the roller for a wider trail!',
  button: 'Drag to paint the most floor',
  did: 'brush strokes',
  roast: 'missed a spot.',
  whole: true,
  linked: true,
  demoSeconds: 20,
  make(random) {
    return {
      floor: new Uint8Array(turfCols * turfRows),
      count: [0, 0, 0],
      marks: [],
      rollerAt: 2.4,
      first: Math.floor(random() * 2),
    }
  },
  init(p) {
    p.x = p.team ? 310 : 50
    p.y = 208 + ((p.idx + 0.5) / p.size - 0.5) * 290
    p.wetX = p.x
    p.wetY = p.y
    p.dabs = p.did = p.wideUntil = 0
    p.of = 100
  },
  guest(p, run) {
    if (p.skill < 0) return {}
    const w = run.world
    if (
      !p.goal ||
      Math.hypot(p.goal.x - p.x, p.goal.y - p.y) < 6 ||
      run.t > p.rethink
    ) {
      p.rethink = run.t + between(p.random, 0.7, 1.45)
      let best = -Infinity
      // Sample whole routes, preferring long stretches of rival paint.
      for (let i = 0; i < 3 + 6 * p.skill; i++) {
        const x = between(p.random, 23, 337),
          y = between(p.random, 63, 353)
        const dx = x - p.x,
          dy = y - p.y
        const d = Math.hypot(dx, dy)
        if (d < 50 && i) continue
        let gain = p.random() * 3
        for (let j = 1; j <= 6; j++) {
          const col = Math.floor((p.x + (dx * j) / 6 - turfLeft) / 2)
          const row = Math.floor((p.y + (dy * j) / 6 - turfTop) / 2)
          const c = w.floor[row * turfCols + col]
          if (c !== p.team + 1) gain += c ? 1.7 : 1
        }
        if (gain > best) {
          p.goal = { x, y }
          best = gain
        }
      }
      if (run.s >= w.rollerAt && p.random() < 0.27 * p.skill)
        p.goal = { x: 180, y: 208 }
    }
    return p.goal
  },
  step(p, run, dt, input) {
    if (input.x == null || input.y == null) return
    const dx = clamp(input.x, 22, 338) - p.x,
      dy = clamp(input.y, 62, 354) - p.y
    const d = Math.hypot(dx, dy)
    if (!d) return
    const speed = p.me ? 196 : 115 + 67 * p.skill
    const f = Math.min(1, (speed * dt) / d)
    p.x += dx * f
    p.y += dy * f
  },
  crew() {},
  resolve(run, dt) {
    if (run.s > run.secs + 1e-6) return
    const w = run.world
    // Alternate the last stroke at crossings to avoid favouring either color.
    const first = (Math.round(run.s / dt) + w.first) % 2
    for (let i = 0; i < 2; i++)
      for (const { p, at } of run.crews[first ^ i].members) {
        const x = clamp(at.x, 22, 338),
          y = clamp(at.y, 62, 354)
        const dx = x - p.wetX,
          dy = y - p.wetY
        const d = Math.hypot(dx, dy)
        if (d < 0.6) continue
        p.turn = Math.atan2(dy, dx)
        if (run.s >= w.rollerAt && Math.hypot(x - 180, y - 208) < 23) {
          p.wideUntil = run.s + 2.2
          w.rollerAt = run.s + 5
          w.taken = run.s
          w.winner = p.team
          if (run.sounds && p.me) {
            tone(930, 0.14, 0.06)
            buzz(27)
          }
        }
        const radius = turfRadius(p, run.s)
        turfStamp(w, p, x, y, radius)
        p.wetX = x
        p.wetY = y
        p.did = Math.min(100, Math.floor(p.dabs / 10))
      }
  },
  result(c, run) {
    return (100 * run.world.count[c.team + 1]) / (turfCols * turfRows)
  },
  place(p, run) {
    return run.crews[p.team].members.some((m) => m.p === p)
      ? [p.x, Math.max(94, p.y + 13)]
      : [-200, -200]
  },
  draw(pen, run, crew, t) {
    const w = run.world,
      me = run.players[run.focus]
    const calm = calmArcade()
    const pulse = calm ? 0 : Math.sin(t * 7)
    const disc = (x, y, r, ink) => {
      pen.fillStyle = ink
      circleAt(pen, x, y, r)
    }
    const box = (x, y, width, height, r, ink) => {
      pen.fillStyle = ink
      roundBox(pen, x, y, width, height, r)
    }
    const ring = (x, y, r, width, ink, portion = 1) => {
      pen.beginPath()
      pen.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * portion)
      pen.strokeStyle = ink
      pen.lineWidth = width
      pen.stroke()
    }
    // The floor accumulates smooth vector strokes on one reusable surface.
    if (!w.paper) {
      const paper =
        pen.canvas.ownerDocument?.createElement('canvas') ??
        new pen.canvas.constructor(672, 624)
      paper.width = 672
      paper.height = 624
      w.paper = paper
      const brush = paper.getContext('2d')
      brush.setTransform(2, 0, 0, 2, -24, -104)
      for (let j = 0; j < 13; j++)
        for (let i = 0; i < 14; i++) {
          brush.fillStyle = (i + j) % 2 ? '#efe8db' : '#fff7e6'
          brush.fillRect(12 + 24 * i, 52 + j * 24, 24, 24)
          brush.fillStyle = '#53496a18'
          circleAt(brush, 12 + 24 * i, 52 + 24 * j, 1.45)
        }
    }
    const brush = w.paper.getContext('2d')
    for (const m of w.marks) {
      const { x, y, radius: r, team: side, turn, fleck: n } = m
      const nx = Math.sin(turn),
        ny = -Math.cos(turn)
      brush.fillStyle = turfInk[side]
      circleAt(brush, x, y, r)
      // Paint a lighter rounded wake behind the tip of the moving brush.
      const backX = x + ny * r * 0.57,
        backY = y - nx * r * 0.57
      brush.fillStyle = turfBody[side]
      circleAt(brush, backX, backY, r * 0.79)
      if (n % 14 < 8) {
        brush.fillStyle = turfLight[side]
        circleAt(brush, backX + nx * r * 0.68, backY + ny * r * 0.68, 1.75)
      }
      if (n % 7 === 0) {
        const a = n % 2 ? 1 : -1,
          offset = (r + 3 + 3 * Math.cos(n)) * a
        brush.fillStyle = turfInk[side]
        circleAt(brush, x + nx * offset, y + ny * offset, 2.5 + Math.sin(n))
        circleAt(
          brush,
          x + nx * (offset + a * 6),
          y + ny * (offset + a * 6),
          1.4,
        )
        brush.fillStyle = '#ffffff90'
        circleAt(brush, backX + nx * r * 0.66, backY + ny * r * 0.66, 1.5)
      }
    }
    w.marks.length = 0
    box(0, 0, 360, 420, 0, '#221836')
    box(6, 48, 348, 326, 16, '#110f28')
    box(7, 46, 346, 324, 16, '#645883')
    box(7, 46, 346, 320, 16, '#aaa1c6')
    pen.save()
    pen.beginPath()
    pen.roundRect(12, 52, 336, 312, 10)
    pen.clip()
    pen.drawImage(w.paper, 12, 52, 336, 312)
    // The local preview never enters the shared area count.
    if (
      me?.me &&
      !me.ghost &&
      run.s < run.t &&
      Math.hypot(me.wetX - me.x, me.wetY - me.y) > 0.6
    ) {
      pen.beginPath()
      pen.moveTo(me.wetX, me.wetY)
      for (let i = me.cursor; i < me.trail.length; i++)
        pen.lineTo(me.trail[i][1], me.trail[i][2])
      pen.lineTo(me.x, me.y)
      pen.lineCap = 'round'
      pen.lineJoin = 'round'
      pen.lineWidth = 2 * turfRadius(me, run.s)
      pen.strokeStyle = turfInk[me.team]
      pen.stroke()
    }
    pen.restore()
    if (run.s >= w.rollerAt) {
      const y = 208 + pulse * 1.7
      disc(180, 211, 21, '#2514454d')
      disc(180, y, 20, '#281345')
      disc(180, y, 17, '#b4fa5c')
      pen.save()
      pen.translate(180, y)
      pen.rotate(0.25)
      box(-2, 4, 5, 10, 2, '#2b1745')
      pen.beginPath()
      pen.moveTo(0, 5)
      pen.lineTo(0, 2)
      pen.lineTo(11, 0)
      pen.lineTo(11, -6)
      pen.lineTo(6, -6)
      pen.strokeStyle = '#2b1745'
      pen.lineWidth = 2
      pen.stroke()
      box(-11, -12, 20, 12, 4, '#29154b')
      box(-9, -10, 16, 8, 2, '#ff479b')
      box(-7, -9, 10, 2, 1, '#ffdfed')
      pen.restore()
      ring(180, y, 22 + 2 * pulse, 2, '#fff')
    } else if (!calm && run.s - w.taken < 0.4) {
      const a = (run.s - w.taken) / 0.4
      ring(180, 208, 22 + 42 * a, 5 * (1 - a), '#fff')
      for (let i = 0; i < 10; i++)
        disc(
          180 + Math.cos(i * 2.5) * a * 54,
          208 + Math.sin(i * 2.5) * a * 54,
          5 * (1 - a),
          turfLight[w.winner],
        )
    }
    for (const c of run.crews)
      for (const { p } of c.members) {
        const x = p.x,
          y = Math.max(81, p.y)
        const rad = turfRadius(p, run.s)
        if (
          !calm &&
          p.dabs &&
          run.s < run.secs &&
          p.turn != null &&
          Math.hypot(x - (p.lastX ?? x), y + 13 - (p.lastY ?? y + 13)) > 0.15
        ) {
          for (let i = 0; i < 5; i++) {
            const u = (t * 2.7 + i * 0.2) % 1
            const angle = p.turn + Math.PI + Math.sin(i * 8) * 1.45
            const d = rad + 17 * u
            disc(
              x + Math.cos(angle) * d,
              y + Math.sin(angle) * d - 15 * Math.sin(u * Math.PI),
              3.7 * (1 - u),
              i % 2 ? turfLight[c.team] : turfInk[c.team],
            )
          }
        }
        disc(x, y + 7, 15, '#170e334d')
        disc(x, y, 17, '#231436')
        disc(x, y, 15, turfInk[c.team])
        if (p.me) {
          ring(x, y, 20 + pulse * 0.7, 5, '#211437')
          ring(x, y, 20 + pulse * 0.7, 3, '#fff')
        }
        if (p.wideUntil > run.s) {
          ring(x, y, rad, 4, '#2a1344')
          ring(x, y, rad, 3, '#bcff6f', (p.wideUntil - run.s) / 2.2)
        }
      }
    for (const c of run.crews) {
      const side = c.team,
        x = side ? 275 : 85,
        score = arcadeCrew(run, side)
      const label = me
        ? side === me.team
          ? 'US'
          : 'RIVALS'
        : side
          ? 'BLUE'
          : 'GOLD'
      box(x - 70, 6, 140, 33, 17, '#100e25')
      box(x - 68, 8, 64, 29, 15, turfInk[side])
      arcadeText(pen, label, x - 36, 29, 17, '#fff', 54)
      arcadeText(pen, score + '%', x + 31, 31, 24, '#fff', 61)
    }
    arcadeText(pen, 'VS', 180, 29, 17, '#f3eaff')
    const left = run.secs - t
    if (left > 5) arcadeText(pen, Math.ceil(left) + 's', 180, 400, 23, '#fff')
    for (const side of [0, 1]) {
      const x = side ? 208 : 12
      const width = 140 * clamp(left / run.secs, 0, 1)
      box(x, 386, 140, 10, 5, '#100c21')
      if (width > 0.1)
        box(
          x + (side ? 0 : 140 - width),
          386,
          width,
          10,
          5,
          left <= 5 ? '#ff655a' : turfInk[side],
        )
    }
  },
})
