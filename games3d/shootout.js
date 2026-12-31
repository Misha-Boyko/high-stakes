// Each side faces the other across the vault. A player's z is their
// lateral movement within their lane, in their own camera coordinates.
const gunner = (p) => (p.idx - (p.size - 1) / 2) * 2.35 + p.z
const eyeLine = 1.52
const range3 = 11
const inCover = (p, run) => p.coverUntil > run.s && p.n <= p.coverShot
const marked3 = (p, run) => p.markUntil > run.s
arcade.push({
  name: 'Shootout',
  how: 'Drag to aim. Tap to shoot rivals. Hit a teammate’s marked target for a bonus.',
  button: 'Drag to aim · Tap to fire',
  did: 'rival hits',
  roast: 'shot blanks all night.',
  three: true,
  linked: true,
  aim: true,
  unit: 1000,
  make: (random, secs) => ({ goal: Math.ceil(secs / 0.55) }),
  init(p, run) {
    p.x = p.y = 0
    p.of = run.world.goal
    p.did = p.wait = 0
    p.phase = p.random() * Math.PI * 2
  },
  aimAt(p, q) {
    const dx = -gunner(q) - gunner(p)
    return [
      Math.atan2(dx, range3),
      Math.atan2(1.23 - eyeLine, Math.hypot(dx, range3)),
    ]
  },
  miss(p, q) {
    const [yaw, pitch] = this.aimAt(p, q)
    return Math.hypot((yaw - p.x) / 0.065, (pitch - p.y) / 0.079)
  },
  target(p, run, radius = 1) {
    let best
    for (const { p: q } of run.crews[1 - p.team].members) {
      if (inCover(q, run)) continue
      const off = this.miss(p, q)
      if (off < radius) {
        radius = off
        best = q
      }
    }
    return best
  },
  step(p, run, dt, input) {
    p.wait -= dt
    if (input.aim) {
      p.x += clamp(input.aim[0] - p.x, -1.7 * dt, 1.7 * dt)
      p.y += clamp(input.aim[1] - p.y, -1.7 * dt, 1.7 * dt)
    } else if (input.look) {
      p.x = input.look[0]
      p.y = input.look[1]
    } else if (input.dx || input.dy) {
      const speed = this.target(p, run, 1.5) ? 0.0032 : 0.0056
      p.x += input.dx * speed
      p.y -= input.dy * speed
    }
    p.x = clamp(p.x, -0.75, 0.75)
    p.y = clamp(p.y, -0.25, 0.35)
    // Lean into the aim, sidestep between shots.
    const lean =
      0.46 * Math.sin(run.t * 2.6 + p.phase) + 0.36 * Math.sin(p.x * 4)
    p.z += clamp(lean - p.z, -dt * 1.5, dt * 1.5)
    if (!input.taps || p.wait > 0) return
    p.wait = 0.55
    p.n++
    p.shots = p.n
    p.flash = 1
    // Record exactly the opponent seen at trigger time. Rechecking against
    // their later position on another phone would make a hit disappear.
    const rival = this.target(p, run)
    p.mask = rival ? rival.seat + 1 : 0
    if (p.me) {
      tone(95, 0.12, 0.09)
      tone(1900, 0.03, 0.03)
      buzz(12)
    }
  },
  guest(p, run) {
    const open = run.crews[1 - p.team].members
      .map((m) => m.p)
      .filter((q) => !inCover(q, run))
    if (!open.length) return {}
    const assist = open.find((q) => marked3(q, run) && q.marker !== p)
    const q =
      assist ?? open.find((q) => p.tracking === q) ?? open[p.idx % open.length]
    if (q !== p.tracking) {
      p.tracking = q
      p.aimedAt = run.t
    }
    const aim = this.aimAt(p, q)
    const accurate = guestNails(p, p.n)
    if (!accurate) aim[1] += 0.16
    const ready =
      run.t - p.aimedAt > 0.48 - p.skill * 0.24 &&
      p.wait < -(1 - p.skill) * 0.47
    return { aim, taps: ready && (!accurate || this.miss(p, q) < 0.65) ? 1 : 0 }
  },
  crew() {},
  // Resolve both sides from the same delayed sample. A hit marks a rival.
  // Another player can finish it for a bonus. The rival ducks until their
  // next shot or the short cover timer expires. Nobody loses control.
  resolve(run) {
    for (const c of run.crews) {
      for (const m of c.members) {
        const { at, p } = m
        if (at.n <= (m.seen ?? 0)) continue
        m.seen = at.n
        p.firedAt = run.s
        const rival = run.crews[1 - p.team].members.find(
          ({ p }) => p.seat + 1 === at.mask,
        )
        if (!rival) continue
        const q = rival.p
        const combo = marked3(q, run) && q.marker !== p
        c.sum += m.share * (combo ? 2 : 1)
        p.did++
        q.hitAt = run.s
        q.hitBy = p
        if (combo) {
          q.markUntil = 0
          q.coverUntil = run.s + 1.15
          q.coverShot = rival.at.n
          q.marker.assists = (q.marker.assists ?? 0) + 1
          if (q.marker.me) {
            q.marker.pop = 'ASSIST +1'
            q.marker.popAt = 0
          }
        } else {
          q.marker = p
          q.markUntil = run.s + 1.4
        }
        if (p.me) {
          p.pop = combo ? 'TEAM HIT +2' : 'HIT +1'
          p.popAt = 0
          tone(combo ? 880 : 560, 0.06, 0.04)
        }
        if (q.me) buzz(22)
      }
    }
  },
  result: (c, run) => (100 * c.sum) / (run.world.goal * 1.46),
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
    box3([0, 0.49, 1.3], [16, 0.98, 0.5], '#493452')
    box3([0, 1, 1.3], [16.2, 0.08, 0.8], crewColors[team])
    const enemy = crewColors[1 - team]
    box3([0, 0.29, range3], [14, 0.58, 2.5], '#352b48')
    box3([0, 0.44, range3 - 0.9], [14, 0.88, 0.36], '#363549')
    box3([0, 0.88, range3 - 0.9], [14, 0.08, 0.4], enemy, 0.4)
    for (let x = -6; x <= 6; x += 2) {
      box3([x, 0.42, range3 - 1.12], [1.85, 0.67, 0.14], '#796787')
      box3([x, 0.37, range3 - 1.2], [0.52, 0.09, 0.05], enemy, 0.5)
    }
    for (const { p } of run.crews[1 - team].members) {
      const x = -gunner(p)
      if (inCover(p, run)) continue
      const hit = run.s - p.hitAt < 0.17
      const color = hit ? '#fff5dc' : enemy
      hero3(
        run,
        p,
        { team: p.team, color },
        [x, 0.58, range3],
        Math.PI + p.x,
        0,
        0,
        'aim',
      )
      box3([x, 1.38, range3 - 0.51], [0.18, 0.19, 0.77], '#20192d')
      if (run.s - p.firedAt < 0.12 && !calmArcade()) {
        ball3([x, 1.38, range3 - 1], [0.42, 0.42, 0.42], '#ffb545', 1)
        const dx = -Math.tan(p.x) * range3
        box3(
          [x + dx / 2, 1.38, range3 / 2],
          [0.035, 0.035, Math.hypot(dx, range3) - 2],
          '#ff734b',
          1,
          [p.x, 0, 0],
        )
      }
    }
  },
  body(run, p, look, x) {
    if (p.me || inCover(p, run)) return null
    hero3(run, p, look, [gunner(p), 0, 0], x, 0, 0, 'aim')
    return [gunner(p), 1.8, 0]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    const enemy = crewColors[1 - c.team]
    let guide
    let lastLabel
    for (const { p } of run.crews[1 - c.team].members) {
      const x = -gunner(p)
      const place = spot([x, 2.15, range3])
      if (!place) continue
      const sx = place[0]
      const sy =
        place[1] -
        (lastLabel != null && Math.abs(lastLabel - sx) < (me ? 58 : 26)
          ? 32
          : 0)
      lastLabel = sy === place[1] ? sx : null
      const cover = inCover(p, run)
      const assist = !cover && marked3(p, run) && p.marker !== me
      const color = cover ? '#ccccde' : assist ? '#92ffa8' : enemy
      arcadeText(
        pen,
        looks[p.seat].name,
        sx,
        sy,
        me ? 16 : 12,
        color,
        me ? 58 : 26,
      )
      if (cover || assist)
        arcadeText(pen, cover ? 'COVER' : '+2', sx, sy - 16, 15, color)
      if (!cover && (assist || !guide)) guide = spot([x, 1.23, range3])
    }
    if (me && guide && !this.target(me, run)) guide3(pen, guide, enemy)
    // See where teammates are pointing.
    for (const { p } of c.members) {
      if (p.me) continue
      const place = spot([
        gunner(p) + Math.tan(p.x) * range3,
        eyeLine + Math.tan(p.y) * range3,
        range3,
      ])
      if (!place) continue
      pen.strokeStyle = looks[p.seat].color
      pen.lineWidth = 2.5
      pen.beginPath()
      pen.arc(place[0], place[1], 7, 0, 7)
      pen.stroke()
    }
    if (!me) return
    const cx = frame.x + frame.w / 2,
      cy = frame.y + frame.h / 2
    if (run.s - me.hitAt < 0.45) {
      pen.strokeStyle = '#ff735c'
      pen.lineWidth = 9
      pen.strokeRect(0, 0, frame.w, frame.h)
      arcadeText(
        pen,
        looks[me.hitBy.seat].name + ' HIT YOU',
        cx,
        cy + 73,
        18,
        '#ff927f',
        190,
      )
    }
    const hot = this.target(me, run)
    const wide = 10 + Math.max(me.wait, 0) * 16
    pen.strokeStyle = !hot ? '#ffffff' : '#ff4d4d'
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
    const covered = inCover(me, run)
    arcadeText(
      pen,
      covered ? 'IN COVER · TAP TO FIRE' : 'TEAM UP ON +2 TARGETS',
      cx,
      392,
      17,
      covered ? '#92ffa8' : '#fff2d9',
    )
  },
})
