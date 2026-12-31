// Shootout. Aim is yaw and pitch, in radians.
const gunner = (p) => (p.idx - (p.size - 1) / 2) * 1.5
const eyeLine = 1.75
arcade.push({
  name: 'Shootout',
  how: 'Drag to aim, lift and tap to fire. Hit red guards together. Spare white.',
  button: 'Drag to aim · Tap to fire',
  did: 'guards hit',
  roast: 'shot blanks all night.',
  three: true,
  aim: true,
  unit: 1000,
  make(random, secs) {
    const list = []
    let side = 1
    for (let at = 1.6, i = 0; at < secs - 2 && i < 26; i++) {
      const hostage = i > 2 && random() < 0.22
      const z = between(random, 9, 21)
      side = random() < 0.8 ? -side : side
      const x = side * between(random, 0.06, 0.4) * z
      const moves = !hostage && i > 3 && random() < 0.55
      list.push({
        at,
        i,
        hostage,
        x,
        z,
        y: random() < 0.35 ? between(random, 2.4, 3.6) : 0,
        slide: moves ? -side * between(random, 1.4, 2.6) : 0,
        stay: Math.min(2.65 - 0.6 * (at / secs), secs - 0.15 - at),
      })
      at += between(random, 0.95, 1.35) - 0.25 * (at / secs)
    }
    return { list, guards: list.filter((g) => !g.hostage).length }
  },
  // Where a target is, and how far up it has popped.
  target(g, t) {
    const age = t - g.at
    const up = clamp(age * 7, 0, 1) * clamp((g.stay - age) * 7, 0, 1)
    return {
      x: g.x + g.slide * clamp(age, 0, g.stay),
      y: g.y + (up - 1) * 1.9,
      z: g.z,
      up,
    }
  },
  // How far off the crosshair a target is, as a share of its size.
  miss(p, g, t) {
    const at = this.target(g, t)
    if (at.up < 0.4) return 99
    const flat = Math.hypot(at.x - gunner(p), at.z)
    const yaw = Math.atan2(at.x - gunner(p), at.z)
    const pitch = Math.atan2(at.y + 0.95 - eyeLine, flat)
    // Distant targets still need a usable touch window.
    const extra = g.hostage ? 0 : Math.max(0, flat - 8) * 0.025
    return Math.hypot(
      ((yaw - p.x) * flat) / (0.62 + extra),
      ((pitch - p.y) * flat) / (1.05 + extra),
    )
  },
  init(p, run) {
    p.x = p.y = 0
    p.of = run.world.guards
    p.did = 0
    p.wait = 0
  },
  step(p, run, dt, input) {
    p.wait -= dt
    if (input.aim) {
      p.x += clamp(input.aim[0] - p.x, -2.6 * dt, 2.6 * dt)
      p.y += clamp(input.aim[1] - p.y, -2.6 * dt, 2.6 * dt)
    } else if (input.look) {
      p.x = input.look[0]
      p.y = input.look[1]
    } else if (input.dx || input.dy) {
      // The aim slows down over a target, which is all the help a thumb needs.
      const close = run.world.list.some(
        (g) =>
          !g.hostage && !((p.mask >> g.i) & 1) && this.miss(p, g, run.t) < 1.5,
      )
      const speed = close ? 0.0032 : 0.0056
      p.x += input.dx * speed
      p.y -= input.dy * speed
    }
    p.x = clamp(p.x, -0.75, 0.75)
    p.y = clamp(p.y, -0.3, 0.45)
    if (!input.taps || p.wait > 0) return
    p.wait = 0.2
    p.shots = (p.shots ?? 0) + 1
    p.flash = 1
    if (p.me) {
      tone(95, 0.12, 0.09)
      tone(1900, 0.03, 0.03)
      buzz(12)
    }
    let best = null
    for (const g of run.world.list) {
      if ((p.mask >> g.i) & 1) continue
      const off = this.miss(p, g, run.t)
      if (off < 1 && (!best || g.z < best.z)) best = g
    }
    if (!best) return void (p.streak = 0)
    if (best.hostage) {
      p.mask |= 1 << best.i
      hurt(p, run, 0.7)
      p.pop = 'HOSTAGE!'
      p.popAt = 0
      return
    }
    good(p, best.i)
    p.did++
    const at = this.target(best, run.t)
    const pitch = Math.atan2(
      at.y + 1.5 - eyeLine,
      Math.hypot(at.x - gunner(p), at.z),
    )
    if (p.y > pitch - 0.012) p.pop = 'HEADSHOT'
  },
  guest(p, run) {
    const open = run.world.list.filter(
      (g) =>
        run.t > g.at + 0.12 &&
        run.t < g.at + g.stay - 0.1 &&
        !((p.mask >> g.i) & 1),
    )
    const g = open.find((g) => (guestNails(p, g.i) ? !g.hostage : g.hostage))
    if (!g) return { aim: [p.x, p.y] }
    const at = this.target(g, run.t)
    const yaw = Math.atan2(at.x - gunner(p), at.z)
    const pitch = Math.atan2(
      at.y + 1 - eyeLine,
      Math.hypot(at.x - gunner(p), at.z),
    )
    p.aimed = p.target === g.i ? (p.aimed ?? 0) + tickRate : 0
    p.target = g.i
    return {
      aim: [yaw, pitch],
      taps:
        p.aimed > 0.38 - p.skill * 0.15 && this.miss(p, g, run.t) < 0.6 ? 1 : 0,
    }
  },
  setup: (c) => (c.hurtBy = 0),
  crew(c, run) {
    for (const m of c.members) {
      const fresh = m.at.mask & ~(m.known ?? 0)
      m.known = m.at.mask
      for (const g of run.world.list)
        if ((fresh >> g.i) & 1 && g.hostage) {
          c.hurtBy += m.share
          c.note = 'HOSTAGE DOWN!'
          c.clean = false
          c.noteAt = run.s
        }
    }
    const g = run.world.list[c.next]
    if (!g || run.s < g.at + g.stay + 0.1) return
    c.next++
    if (g.hostage) return
    const share = c.members.reduce(
      (sum, m) => sum + m.share * hitBit(m, g.i),
      0,
    )
    c.sum += share > 0.999 ? 1 : share * 0.6
    if (share < 0.999 && share > 0) return
    c.note = share ? 'TAKEN DOWN' : 'HE GOT AWAY!'
    c.clean = share > 0
    c.noteAt = run.s
  },
  result: (c, run) => (100 * c.sum) / run.world.guards - 22 * c.hurtBy,
  view(p, run) {
    const kick = calmArcade() ? 0 : (p.flash ?? 0) * 0.02
    const eye = [gunner(p), eyeLine, 0]
    const pitch = p.y + kick
    return [
      eye,
      [
        eye[0] + Math.sin(p.x) * Math.cos(pitch),
        eye[1] + Math.sin(pitch),
        Math.cos(p.x) * Math.cos(pitch),
      ],
    ]
  },
  // A TV looks over the crew's shoulders.
  far: () => [
    [0, 3.4, -5.4],
    [0, 1.4, 9],
  ],
  sky: '#3b2f5c',
  reach: 70,
  scene(run, team, t) {
    box3([0, -0.05, 14], [60, 0.1, 60], '#4a3d63')
    for (let i = -5; i < 6; i++)
      for (let k = 0; k < 7; k++)
        if ((i + k) % 2) box3([i * 3, 0.01, 1 + k * 4], [3, 0.02, 4], '#57496f')
    box3([0, 5, 27], [40, 12, 1], '#6e5a8c')
    for (let i = -4; i < 5; i++)
      tube3([i * 4.4, 5, 26], [1.1, 12, 1.1], '#e6d3b0')
    box3([0, 3.1, 23.6], [34, 0.4, 5], '#8b75a8')
    box3([0, 10.4, 25.6], [22, 1.6, 0.5], '#ffd068', 0.6)
    // The vault door they are guarding.
    tube3([0, 5.9, 26.2], [5, 0.7, 5], '#aab6cb', 0, [0, Math.PI / 2, 0])
    tube3([0, 5.9, 25.7], [1.3, 0.7, 1.3], '#ffd068', 0.3, [0, Math.PI / 2, 0])
    for (const [x, z] of [
      [-6, 12],
      [6.5, 15],
      [-2.5, 18],
      [2, 10],
    ]) {
      box3([x, 0.45, z], [2.6, 0.9, 0.7], '#a9713f')
      box3([x, 0.93, z], [2.8, 0.1, 0.9], '#e9c98d')
    }
    box3([0, 0.5, 1.3], [16, 1, 0.5], '#7a4b6b')
    box3([0, 1.02, 1.3], [16.2, 0.1, 0.8], '#f0c987')
    const c = run.crews[team]
    for (const g of run.world.list) {
      if (t < g.at || t > g.at + g.stay + 0.5) continue
      const at = this.target(g, Math.min(t, g.at + g.stay))
      const hits = c.members.filter((m) => (m.p.mask >> g.i) & 1)
      // Each player resolves their own hit. Never hide a hostage that
      // can still be hit on this phone after a teammate tags them.
      const down = hits.length === c.members.length
      if (down && g['fall' + team] == null) {
        g['fall' + team] = t
        const bits = g.hostage ? ['#ff5f56', '#ffffff'] : ['#ffd068', '#c0304a']
        burst3(run, [at.x, at.y + 1.2, at.z], bits, 16, 5)
      }
      const fall = down ? clamp((t - g['fall' + team]) * 5, 0, 1) : 0
      if (fall >= 1 || (!down && at.up <= 0)) continue
      const tip = -fall * 1.5
      const put = (
        shape,
        y,
        size,
        color,
        forward = 0,
        sideways = 0,
        shine = 0,
      ) => {
        const [, dy, dz] = spin3([0, y, forward], 0, tip, 0)
        put3(
          shape,
          [at.x + sideways, at.y + dy, at.z + dz],
          size,
          color,
          shine,
          [0, tip, 0],
        )
      }
      if (g.y) box3([at.x, g.y - 0.15, at.z], [2, 0.2, 1.2], '#c9b3dd')
      if (g.hostage) {
        put('tube', 0.7, [0.75, 1.2, 0.5], '#ffffff')
        put('ball', 1.6, [0.6, 0.65, 0.6], '#ffd3a0')
        put('ball', 1.82, [0.64, 0.4, 0.64], '#8a4b2a')
        for (const side of [-1, 1])
          put('tube', 1.7, [0.17, 0.9, 0.17], '#ffd3a0', 0, side * 0.5)
        put('box', 0.8, [0.12, 0.8, 0.1], '#ff7eb6', -0.27)
      } else {
        const hurtNow = hits.length && !calmArcade() && Math.sin(t * 14) > 0.4
        put('tube', 0.7, [0.95, 1.3, 0.6], hurtNow ? '#ffa092' : '#ff3345')
        put('ball', 1.6, [0.66, 0.68, 0.66], '#e8b48a')
        put('tube', 1.88, [0.74, 0.22, 0.74], '#1d2440')
        put('box', 1.6, [0.56, 0.15, 0.1], '#191822', -0.32)
        put('box', 1.05, [0.16, 0.16, 0.9], '#191822', -0.6, 0.25)
      }
    }
  },
  body(run, p, look, x, y) {
    if (p.me) return null
    hero3(run, p, look, [gunner(p), 0, 0], x, 0, 0, 'aim')
    return [gunner(p), 1.8, 0]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    // Point to the oldest untagged guard if they are beyond the phone edge.
    // A no-entry marker identifies hostages even before aiming at them.
    let guided = false
    for (const g of run.world.list) {
      const t = me ? run.clock : run.s
      if (t < g.at || t > g.at + g.stay) continue
      const at = this.target(g, t)
      const place = spot([at.x, at.y + 2.3, at.z])
      if (!place || at.up < 0.5 || g['fall' + c.team] != null) continue
      const [x, y] = place
      if (g.hostage) {
        pen.fillStyle = '#123457'
        circleAt(pen, x, y, 10)
        pen.fillStyle = '#bdeaff'
        roundBox(pen, x - 6, y - 2, 12, 4, 2)
        continue
      }
      if (me && !guided && !((me.mask >> g.i) & 1)) {
        const tip = spot([at.x, at.y + 0.95, at.z])
        if (tip) {
          guided = true
          guide3(pen, tip, '#ff735c')
        }
      }
      c.members.forEach((m, i) => {
        const x = place[0] + (i - (c.members.length - 1) / 2) * 11
        pen.fillStyle = '#100f1acc'
        circleAt(pen, x, place[1], 5.5)
        pen.fillStyle =
          (m.p.mask >> g.i) & 1 ? looks[m.p.seat].color : '#ffffff40'
        circleAt(pen, x, place[1], 3.8)
      })
    }
    // See where your teammates are pointing.
    for (const { p } of c.members) {
      if (p.me) continue
      const far = 14
      const place = spot([
        gunner(p) + Math.tan(p.x) * far,
        eyeLine + Math.tan(p.y) * far,
        far,
      ])
      if (!place) continue
      pen.strokeStyle = looks[p.seat].color
      pen.lineWidth = 2.5
      pen.beginPath()
      pen.arc(place[0], place[1], 7, 0, 7)
      pen.stroke()
      if ((p.flash ?? 0) > 0) {
        pen.globalAlpha = p.flash
        pen.fillStyle = looks[p.seat].color
        circleAt(pen, place[0], place[1], 7)
        pen.globalAlpha = 1
      }
    }
    if (!me) return
    const cx = frame.x + frame.w / 2,
      cy = frame.y + frame.h / 2
    const hot = run.world.list
      .filter((g) => !((me.mask >> g.i) & 1) && this.miss(me, g, run.clock) < 1)
      .sort((a, b) => a.z - b.z)[0]
    const wide = 11 + (me.flash ?? 0) * 9
    pen.strokeStyle = !hot ? '#ffffff' : hot.hostage ? '#8fd3ff' : '#ff4d4d'
    pen.lineWidth = 3
    pen.beginPath()
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      pen.moveTo(cx + a * wide, cy + b * wide)
      pen.lineTo(cx + a * (wide + 9), cy + b * (wide + 9))
    }
    pen.stroke()
    pen.fillStyle = pen.strokeStyle
    circleAt(pen, cx, cy, 2)
    // The gun.
    const kick = calmArcade() ? 0 : (me.flash ?? 0) * 16
    pen.fillStyle = '#23202e'
    roundBox(pen, 236, frame.y + frame.h - 92 + kick, 30, 100, 6)
    pen.fillStyle = '#45405a'
    roundBox(pen, 240, frame.y + frame.h - 98 + kick, 22, 60, 5)
    pen.fillStyle = looks[me.seat].color
    roundBox(pen, 222, frame.y + frame.h - 34 + kick, 58, 50, 18)
    if (me.flash > 0.4 && !calmArcade()) {
      pen.fillStyle = '#ffe28a'
      circleAt(pen, 251, frame.y + frame.h - 106, 20 * me.flash)
      pen.fillStyle = '#fff'
      circleAt(pen, 251, frame.y + frame.h - 106, 10 * me.flash)
    }
    if (hot?.hostage) arcadeText(pen, 'HOSTAGE', cx, cy - 34, 16, '#8fd3ff')
  },
})
