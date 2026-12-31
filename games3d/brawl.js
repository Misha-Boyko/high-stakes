// Two crews, one rooftop. A punch records the opponent seen on the
// attacker's screen. Resolve each swing once on the shared trail clock.
const brawlWide = 5.4,
  brawlDeep = 4.7,
  brawlReach = 2.35
const brawlAlive = (p, run) => run.s >= p.backAt
const brawlOpen = (p, run) => run.s >= p.safeUntil
const brawlDistance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z)
// A smaller crew recovers between punches a little faster, so both sides
// have similar punching capacity without changing anyone's health.
function brawlPace(p, run) {
  const rivals = run.crews[1 - p.team].members.length
  return clamp(Math.sqrt(p.size / Math.max(1, rivals)), 0.78, 1.25)
}
function brawlTarget(p, run) {
  if (!brawlOpen(p, run)) return null
  let nearest = null,
    distance = brawlReach
  for (const { p: q } of run.crews[1 - p.team].members) {
    if (!brawlOpen(q, run)) continue
    const d = brawlDistance(p, q)
    if (d < distance) {
      nearest = q
      distance = d
    }
  }
  return nearest
}
function brawlHome(p) {
  p.x = p.team ? 4.25 : -4.25
  p.z = (p.idx - (p.size - 1) / 2) * 2.12
  p.vx = p.vz = 0
  p.yaw = p.team ? -Math.PI / 2 : Math.PI / 2
}
arcade[20] = {
  name: 'Bar Brawl',
  how: 'Move with your left thumb. Tap right to punch. Three hits per KO. Most KOs wins!',
  button: 'Left thumb moves · Right punches',
  did: 'hits landed',
  roast: 'mostly fought the air.',
  three: true,
  sharedArena: true,
  linked: true,
  demoSeconds: 24,
  stick: 'left',
  thumb: 'MOVE',
  right: 'PUNCH',
  unit: 100,
  make: () => ({}),
  init(p, run) {
    brawlHome(p)
    p.hp = 3
    p.backAt = p.safeUntil = p.readyAt = p.did = 0
    p.hitAt = p.swungAt = -10
    p.of = Math.ceil(run.secs / 0.55)
    p.y = 0
  },
  setup(c) {
    for (const m of c.members) {
      m.swing = 0
      m.p.reaction = 0.21 + m.p.random() * 0.17
    }
  },
  step(p, run, dt, input) {
    if (!brawlAlive(p, run)) {
      brawlHome(p)
      return
    }
    const mx = input.mx ?? 0,
      mz = input.mz ?? 0
    const norm = Math.max(1, Math.hypot(mx, mz))
    const ease = Math.min(1, dt * 11)
    p.vx += ((mx * 5.6) / norm - p.vx) * ease
    p.vz += ((mz * 5.6) / norm - p.vz) * ease
    // Slide around other fighters instead of stacking them in one spot.
    for (const team of run.crews)
      for (const { p: q } of team.members) {
        if (q === p || !brawlAlive(q, run)) continue
        const d = brawlDistance(p, q)
        if (d >= 1.36) continue
        const push = (1.36 - d) * dt * 14
        p.x += push * (d ? (p.x - q.x) / d : p.seat < q.seat ? -1 : 1)
        if (d) p.z += (push * (p.z - q.z)) / d
      }
    p.z = clamp(p.z + p.vz * dt, -3.9, 4.1)
    const edge = brawlWide + Math.min(0, p.z) * 0.25
    p.x = clamp(p.x + p.vx * dt, -edge, edge)
    if (!input.taps || run.t < p.readyAt || !brawlOpen(p, run)) return
    const rival = brawlTarget(p, run)
    p.readyAt = run.t + (rival ? 0.65 : 0.8) * brawlPace(p, run)
    p.n++
    p.mask = rival ? rival.seat + 1 : 0
    p.swungAt = run.t
    if (rival) p.swingYaw = Math.atan2(rival.x - p.x, rival.z - p.z)
    else p.swingYaw = p.yaw
    if (p.me) tone(210, 0.05, 0.025)
  },
  guest(p, run) {
    if (!brawlAlive(p, run)) return {}
    const rivals = run.crews[1 - p.team].members
    let best,
      cost = Infinity
    for (const { p: q } of rivals) {
      if (!brawlOpen(q, run)) continue
      const rating =
        brawlDistance(p, q) + q.hp * 0.42 - (p.mark === q.seat ? 0.65 : 0)
      if (rating < cost) {
        cost = rating
        best = q
      }
    }
    if (!best) return { mx: -p.x * 0.35, mz: -p.z * 0.35 }
    p.mark = best.seat
    const d = brawlDistance(p, best) || 0.01
    const dx = (best.x - p.x) / d,
      dz = (best.z - p.z) / d
    const skill = clamp(p.skill, 0, 1)
    const flank = Math.sin(p.seat * 3 + run.t * 2.2) * 0.42
    const speed = d > 1.75 ? 0.43 + skill * 0.34 : -0.5
    const swing =
      run.t >
        p.readyAt + brawlPace(p, run) * (p.reaction + (1 - skill) * 0.85) &&
      d < 2.12
    if (swing && !guestNails(p, Math.floor(run.t * 2))) p.readyAt = run.t + 0.2
    return {
      mx: speed * dx - flank * dz,
      mz: speed * dz + flank * dx,
      taps: swing ? 1 : 0,
    }
  },
  crew() {},
  resolve(run) {
    const { s } = run
    // Gather both sides first. Players swinging on the same tick can trade KOs.
    const blows = []
    for (const c of run.crews)
      for (const m of c.members) {
        const { p, at } = m
        if (!p.hp && brawlAlive(p, run)) p.hp = 3
        if (at.n <= m.swing) continue
        m.swing = at.n
        if (!brawlAlive(p, run)) continue
        const target = run.crews[1 - c.team].members.find(
          (other) => other.p.seat + 1 === at.mask,
        )
        if (p.ghost) {
          p.swungAt = s
          p.swingYaw = target
            ? Math.atan2(target.at.x - at.x, target.at.z - at.z)
            : p.yaw
        }
        if (target && brawlOpen(target.p, run)) blows.push({ c, m, target })
      }
    for (const { c, m, target } of blows) {
      const q = target.p,
        p = m.p
      if (!q.hp) continue
      const dx = target.at.x - m.at.x,
        dz = target.at.z - m.at.z
      const d = Math.hypot(dx, dz)
      const nx = d ? dx / d : p.team ? -1 : 1,
        nz = d ? dz / d : 0
      p.did++
      q.hitAt = s
      q.hp--
      // The struck player's phone carries recoil in its next position samples.
      q.vx = nx * 13
      q.vz = nz * 13
      if (p.me || q.me) {
        buzz(q.hp ? 16 : 38)
        tone(q.hp ? 130 : 78, 0.1, 0.065)
      }
      if (q.hp) continue
      c.sum++
      q.fall = { at: s, x: target.at.x, z: target.at.z, nx, nz }
      q.backAt = s + 1.45
      q.safeUntil = q.backAt + 0.55
      if (p.me) tone(730, 0.11, 0.04)
    }
  },
  result: (c) => c.sum,
  view: () => [
    [0, 11.25, -7.5],
    [0, 0.3, -0.45],
  ],
  sky: '#2b2352',
  reach: 55,
  scene(run) {
    // A dozen towers round the back. Drawing a whole city would be wasteful.
    const towers = ['#46407a', '#54407a', '#39457d', '#5d3f6e']
    for (let i = 0; i < 13; i++) {
      const turn = -1.75 + i * 0.29,
        out = 27 + (i % 3) * 9,
        tall = 30 + ((i * 7) % 5) * 3
      box3(
        [Math.sin(turn) * out, tall / 2 - 46, Math.cos(turn) * out],
        [10, tall, 10],
        towers[i % 4],
        2,
      )
    }
    const w = brawlWide * 2 + 1.4,
      d = brawlDeep * 2 + 1.4
    box3([0, -1.3, 0], [w, 2.4, d], '#4a2f3d')
    for (let i = 0; i < 7; i++)
      box3(
        [0, -0.06, ((i - 3) * d) / 7],
        [w, 0.12, d / 7 - 0.05],
        i % 2 ? '#8a5f56' : '#9c6e60',
      )
    // A low rail with gaps, some bulbs, and a bar along the back.
    for (const side of [-1, 1]) {
      for (let i = -2; i < 3; i++) {
        box3([(side * w) / 2, 0.3, i * 2.3], [0.14, 0.6, 0.14], '#e9d6b0')
        ball3(
          [(side * w) / 2, 0.72, i * 2.3],
          [0.26, 0.26, 0.26],
          i % 2 ? '#ff7eb6' : '#ffd068',
          1,
        )
      }
      box3([side * 3.9, 0.55, d / 2 - 0.1], [3.4, 1.1, 0.6], '#b8433f')
      box3([side * 3.9, 1.13, d / 2 - 0.1], [3.6, 0.12, 0.8], '#ffcf8a')
      for (let i = -2; i < 3; i++)
        tube3(
          [side * 3.9 + i * 0.6, 1.42, d / 2 - 0.1],
          [0.16, 0.5, 0.16],
          ['#59c98b', '#8fd3ff', '#ffb13d'][(i + 5) % 3],
          0.6,
        )
    }

    // Each crew starts at its own end of the bar.
    for (const side of [-1, 1])
      box3(
        [side * 5.68, 0.004, 0],
        [0.11, 0.015, 10.3],
        crewColors[side > 0 ? 1 : 0],
        0.7,
      )
    const me = run.players[run.focus]
    const target = me && run.done == null ? brawlTarget(me, run) : null
    run.world.target = target
    if (target) {
      tube3([target.x, 0.023, target.z], [1.78, 0.035, 1.78], '#c6ff48', 1)
      tube3([target.x, 0.044, target.z], [1.49, 0.035, 1.49], '#353524', 0.3)
    }
  },
  body(run, p, look, x, y, z) {
    const side = p.team
    const color = side ? '#429ff6' : '#f6a531'
    const down = !brawlAlive(p, run)
    const age = run.s - p.hitAt
    const time = p.ghost ? run.s : run.t
    const jab = clamp((time - p.swungAt) / 0.28, 0, 1)
    const dx = x - (p.wasX ?? x),
      dz = z - (p.wasZ ?? z)
    p.wasX = x
    p.wasZ = z
    const moving = Math.hypot(dx, dz) > 0.01
    const want = jab < 1 ? p.swingYaw : moving ? Math.atan2(dx, dz) : p.yaw
    const angle = want - p.yaw
    p.yaw +=
      Math.atan2(Math.sin(angle), Math.cos(angle)) *
      Math.min(1, run.beat60 * (jab < 1 ? 0.76 : 0.24))
    const yaw = p.yaw
    const paint = age < 0.1 ? '#fff2d9' : color
    const fighter = { ...look, color: paint }
    if (down) {
      const f = p.fall
      const t = (run.s - f.at) / 0.6
      if (t >= 1) return
      hero3(
        run,
        p,
        fighter,
        [
          f.x + t * f.nx * 5,
          Math.sin(t * Math.PI) * 2.6 - t * t * 2,
          f.z + t * f.nz * 5,
        ],
        yaw,
        4.5 * t,
        0,
        'air',
      )
      return
    }
    if (p.me) tube3([x, 0.05, z], [1.4, 0.045, 1.4], '#fffaf1', 1)
    tube3(
      [x, 0.075, z],
      [1.15, 0.04, 1.15],
      brawlOpen(p, run) ? '#382534' : crewColors[side],
      0.45,
    )
    const hit = Math.sin(jab * Math.PI)
    const recoil = age < 0.24 ? Math.sin((age * Math.PI) / 0.24) : 0
    const lean = hit * 0.26
    x += Math.sin(yaw) * lean
    z += Math.cos(yaw) * lean
    hero3(
      run,
      p,
      fighter,
      [x, 0.26 * recoil, z],
      yaw,
      hit * 0.27 - recoil * 0.52,
      0,
      'run',
      moving ? 1 : 0,
    )
    for (const hand of [-1, 1]) {
      const punch = hand === (p.n % 2 ? 1 : -1) ? hit : 0
      const glove = spin3(
        [hand * (0.48 - 0.3 * punch), 0.82 + 0.22 * punch, 0.3 + 1.11 * punch],
        yaw,
        0,
        0,
      )
      const r = 0.46 + 0.25 * punch
      ball3(
        [x + glove[0], glove[1], z + glove[2]],
        [r, r, r],
        crewColors[side],
        0.55,
      )
    }
  },
  hud(pen, run, c, frame, looks, spot, me) {
    // Keep team totals separate from the tiny three-hit health strips.
    pen.fillStyle = '#18132ddd'
    roundBox(pen, 57, 8, 246, 36, 18)
    for (const crew of run.crews) {
      const t = crew.team
      arcadeText(pen, crews3[t], t ? 260 : 100, 33, 19, crewColors[t], 62)
      arcadeText(pen, String(crew.sum), t ? 211 : 149, 34, 24, '#fff2da', 32)
    }
    arcadeText(pen, 'KO', 180, 31, 16, '#d8cced')
    const taken = []
    const fighters = run.crews.flatMap((side) => side.members.map((m) => m.p))
    const rank = (p) => (p.me ? 0 : p === run.world.target ? 1 : 2)
    for (const p of fighters.sort((a, b) => rank(a) - rank(b))) {
      if (!brawlAlive(p, run)) {
        const age = run.s - p.fall.at
        if (age < 0.48) {
          const pos = spot([p.fall.x, 1.75 + age * 2, p.fall.z])
          if (pos)
            arcadeText(
              pen,
              'KO!',
              clamp(pos[0], 22, 338),
              pos[1],
              21,
              '#fff2da',
            )
        }
        continue
      }
      const pos = spot([p.x, 1.68, p.z])
      if (!pos) continue
      const x = clamp(pos[0], 22, 338),
        y = pos[1]
      const crowded = taken.some(
        ([a, b]) => Math.abs(x - a) < 45 && Math.abs(y - b) < 26,
      )
      if (!crowded) {
        taken.push([x, y])
        arcadeText(
          pen,
          p.me ? 'YOU' : looks[p.seat].name,
          x,
          y - 9,
          14,
          p.me ? '#ffffff' : crewColors[p.team],
          43,
        )
      }
      pen.fillStyle = '#201427'
      roundBox(pen, x - 15, y - 7, 30, 8, 4)
      pen.fillStyle = p === run.world.target ? '#c6ff48' : crewColors[p.team]
      for (let i = 0; i < p.hp; i++)
        roundBox(pen, x - 13 + i * 9, y - 5, 8, 4, 1)
      if (p.me) {
        pen.fillStyle = '#fff'
        pen.beginPath()
        pen.moveTo(x - 5, y)
        pen.lineTo(x + 5, y)
        pen.lineTo(x, y + 6)
        pen.fill()
      }
    }
    if (me && !brawlAlive(me, run) && run.done == null)
      arcadeText(
        pen,
        'Back in ' + Math.ceil(me.backAt - run.s) + 's',
        180,
        77,
        21,
        '#fff2d9',
      )
  },
}
