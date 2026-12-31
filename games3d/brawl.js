// A swing records the rival seen at release and whether it was charged.
// The shared clock resolves the push on the same rooftop on every phone.
const brawlWide = 5.3,
  brawlDeep = 4.45,
  brawlReach = 2.35,
  brawlHeavy = 0.65
const brawlLeft = (crew) => crew.members.filter((m) => !m.p.fall).length
const brawlDistance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z)
// In uneven matches the smaller crew gets faster recovery and more push.
function brawlPace(p, run) {
  return clamp(
    Math.sqrt(p.size / Math.max(1, run.crews[1 - p.team].members.length)),
    0.78,
    1.25,
  )
}
// The launch is played immediately on all screens. Keep using its landing
// point until the struck player's movement trail has caught up.
function brawlPosition(p, run, sample) {
  const push = p.push
  if (push && run.s < push.start + push.duration) {
    const t = (run.s - push.start) / push.duration
    const amount = t * (2 - t)
    return { x: push.x + amount * push.dx, z: push.z + amount * push.dz }
  }
  if (push && (sample || p.ghost) && run.s < push.start + run.delay + 0.06)
    return { x: push.x + push.dx, z: push.z + push.dz }
  return sample ?? p
}
function brawlTarget(p, run) {
  if (p.fall || run.finishedAt != null) return null
  const here = brawlPosition(p, run)
  let nearest = null,
    distance = brawlReach
  for (const { p: q } of run.crews[1 - p.team].members) {
    if (q.fall) continue
    const d = brawlDistance(here, brawlPosition(q, run))
    if (d < distance) {
      nearest = q
      distance = d
    }
  }
  return nearest
}
const brawlCharge = (p, run) =>
  p.holdAt == null
    ? 0
    : clamp(
        (run.t - p.holdAt) / Math.max(brawlHeavy, p.readyAt - p.holdAt),
        0,
        1,
      )
arcade[20] = {
  name: 'Bar Brawl',
  how: 'Knock rivals off the roof. Tap to jab. Hold Punch, then release for a heavy hit. No respawns.',
  button: 'Left thumb steers · Hold Punch',
  desktopGoal: 'Knock the other team off the roof. No respawns.',
  pc: 'WASD move · Tap Space to jab · Hold for heavy',
  charge: brawlCharge,
  did: 'hits landed',
  roast: 'mostly fought the air.',
  three: true,
  sharedArena: true,
  linked: true,
  demoSeconds: 24,
  stick: 'left',
  thumb: 'MOVE',
  right: 'PUNCH',
  hold: true,
  unit: 100,
  make: () => ({}),
  init(p, run) {
    p.x = p.team ? 3.6 : -3.6
    p.z = (p.idx - (p.size - 1) / 2) * 2.05
    p.yaw = p.team ? -Math.PI / 2 : Math.PI / 2
    p.vx = p.vz = p.y = p.readyAt = p.did = 0
    p.hitAt = p.swungAt = -10
    p.of = Math.ceil(run.secs / 0.55)
  },
  setup(c) {
    for (const m of c.members) {
      m.swing = 0
      m.p.reaction = 0.22 + m.p.random() * 0.28
      m.p.planHeavy = false
    }
  },
  step(p, run, dt, input) {
    if (p.fall || run.finishedAt != null) return
    // Movement stays responsive while winding up. Walking alone can't
    // take you off the roof, only a rival's punch can do that.
    if (!p.push || run.s >= p.push.start + p.push.duration) {
      const mx = input.mx ?? 0,
        mz = input.mz ?? 0
      const speed = (input.down ? 3.9 : 5.6) / Math.max(1, Math.hypot(mx, mz))
      const ease = Math.min(1, dt * 11)
      p.vx += (mx * speed - p.vx) * ease
      p.vz += (mz * speed - p.vz) * ease
      for (const team of run.crews)
        for (const { p: q } of team.members) {
          if (q === p || q.fall) continue
          const other = brawlPosition(q, run)
          const d = brawlDistance(p, other)
          if (d >= 1.36) continue
          const push = (1.36 - d) * dt * 14
          p.x += push * (d ? (p.x - other.x) / d : p.seat < q.seat ? -1 : 1)
          if (d) p.z += (push * (p.z - other.z)) / d
        }
      p.z = clamp(p.z + p.vz * dt, -brawlDeep + 0.12, brawlDeep - 0.12)
      p.x = clamp(p.x + p.vx * dt, -brawlWide + 0.12, brawlWide - 0.12)
    }
    if (input.down) {
      p.holdAt ??= run.t
      const full = brawlCharge(p, run) >= 1
      if (full && p.state !== 4 && p.me) buzz(14)
      p.state = full ? 4 : 3
      return
    }
    const release = p.holdAt != null || input.taps
    const heavy = brawlCharge(p, run) >= 1
    p.holdAt = null
    p.state = 0
    if (!release || run.t < p.readyAt) return
    const rival = brawlTarget(p, run)
    p.readyAt = run.t + (heavy ? 0.86 : rival ? 0.53 : 0.68) * brawlPace(p, run)
    p.n++
    if (!p.me) p.planHeavy = p.random() < 0.44
    // Zero means miss. Four bits hold seats 1–8, separate from the heavy flag.
    p.mask = (rival ? rival.seat + 1 : 0) | (heavy ? 16 : 0)
    p.swungAt = run.t
    p.heavy = heavy
    const here = brawlPosition(p, run)
    const there = rival && brawlPosition(rival, run)
    p.swingYaw = there ? Math.atan2(there.x - here.x, there.z - here.z) : p.yaw
    if (p.me) tone(heavy ? 130 : 210, 0.05, 0.025)
  },
  guest(p, run) {
    if (p.fall || run.finishedAt != null) return {}
    const here = brawlPosition(p, run)
    let best,
      cost = Infinity
    for (const { p: q } of run.crews[1 - p.team].members) {
      if (q.fall) continue
      const at = brawlPosition(q, run)
      const rating = brawlDistance(here, at) - (p.mark === q.seat ? 0.65 : 0)
      if (rating < cost) {
        cost = rating
        best = q
      }
    }
    if (!best) return {}
    p.mark = best.seat
    const at = brawlPosition(best, run)
    const d = brawlDistance(here, at) || 0.01
    const dx = (at.x - here.x) / d,
      dz = (at.z - here.z) / d
    const skill = clamp(p.skill, 0, 1)
    const flank = Math.sin(p.seat * 3 + run.t * 2.2) * 0.42
    const speed = d > 1.65 ? 0.43 + skill * 0.34 : -0.35
    const move = { mx: speed * dx - flank * dz, mz: speed * dz + flank * dx }
    if (p.holdAt != null) {
      move.down = brawlCharge(p, run) < 1 || d > 2.18
    } else if (
      run.t >
        p.readyAt + brawlPace(p, run) * (p.reaction + (1 - skill) * 0.85) &&
      d < 3.5
    ) {
      if (!guestNails(p, Math.floor(run.t * 2))) p.readyAt = run.t + 0.2
      else if (p.planHeavy) move.down = true
      else if (d < 2.15) move.taps = 1
    }
    return move
  },
  crew() {},
  resolve(run) {
    if (run.finishedAt != null) return
    const { s } = run
    // Combine hits before moving anyone so both sides can land a trade.
    const pushes = new Map()
    for (const c of run.crews)
      for (const m of c.members) {
        const { p, at } = m
        if (at.n <= m.swing) continue
        m.swing = at.n
        if (p.fall) continue
        const heavy = !!(at.mask & 16)
        const target = run.crews[1 - c.team].members.find(
          (other) => !other.p.fall && other.p.seat + 1 === (at.mask & 15),
        )
        if (p.ghost) {
          p.swungAt = s
          p.heavy = heavy
          p.swingYaw = target
            ? Math.atan2(target.at.x - at.x, target.at.z - at.z)
            : p.yaw
        }
        if (!target) continue
        const q = target.p
        const a = brawlPosition(p, run, at),
          b = brawlPosition(q, run, target.at)
        const d = brawlDistance(a, b)
        const reach = (heavy ? 3.35 : 1.2) / brawlPace(p, run)
        const push = pushes.get(q) ?? {
          x: b.x,
          z: b.z,
          dx: 0,
          dz: 0,
          start: s,
          duration: 0.22,
        }
        push.dx += reach * (d ? (b.x - a.x) / d : p.team ? -1 : 1)
        if (d) push.dz += (reach * (b.z - a.z)) / d
        if (heavy) push.duration = 0.35
        pushes.set(q, push)
        p.did++
        if (p.me || q.me) {
          buzz(heavy ? 32 : 14)
          tone(heavy ? 78 : 130, 0.1, 0.065)
        }
      }
    for (const [q, push] of pushes) {
      const { x, z, dx, dz } = push
      q.hitAt = s
      q.vx = q.vz = 0
      if (Math.abs(x + dx) >= brawlWide || Math.abs(z + dz) >= brawlDeep) {
        const d = Math.hypot(dx, dz)
        q.fall = { at: s, x, z, nx: dx / d, nz: dz / d }
        q.holdAt = null
        if (q.me) buzz(45)
      } else {
        q.push = push
        if (!q.ghost) {
          q.x = x + dx
          q.z = z + dz
        }
      }
    }
    if (run.crews.some((c) => !brawlLeft(c))) run.finishedAt = s
  },
  result: brawlLeft,
  view: () => [
    [0, 12.7, -7.6],
    [0, 0.25, -0.2],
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

    const w = brawlWide * 2,
      d = brawlDeep * 2
    box3([0, -1.3, 0], [w, 2.4, d], '#4a2f3d')
    for (let i = 0; i < 7; i++)
      box3(
        [0, -0.06, ((i - 3) * d) / 7],
        [w, 0.12, d / 7 - 0.04],
        i % 2 ? '#895d55' : '#986b5e',
      )
    for (const side of [-1, 1]) {
      box3(
        [side * (brawlWide - 0.09), 0.013, 0],
        [0.18, 0.025, d],
        '#ff915c',
        0.82,
      )
      box3(
        [0, 0.013, side * (brawlDeep - 0.09)],
        [w, 0.025, 0.18],
        '#ff915c',
        0.82,
      )
      box3([side * 3.9, -0.5, d / 2 + 1.7], [3.55, 1.2, 1.7], '#392835')
      box3([side * 3.9, 0.55, d / 2 + 1.7], [3.4, 1.1, 0.6], '#b8433f')
      box3([side * 3.9, 1.13, d / 2 + 1.7], [3.6, 0.12, 0.8], '#ffcf8a')
      for (let i = -2; i < 3; i++)
        tube3(
          [side * 3.9 + i * 0.6, 1.42, d / 2 + 1.7],
          [0.16, 0.5, 0.16],
          ['#59c98b', '#8fd3ff', '#ffb13d'][(i + 5) % 3],
          0.6,
        )
    }

    const me = run.players[run.focus]
    const target = me && run.done == null ? brawlTarget(me, run) : null
    run.world.target = target
    if (target) {
      const at = brawlPosition(target, run)
      tube3([at.x, 0.023, at.z], [1.78, 0.035, 1.78], '#c6ff48', 1)
      tube3([at.x, 0.044, at.z], [1.49, 0.035, 1.49], '#353524', 0.3)
    }
  },
  body(run, p, look) {
    const { x: bx, z: bz } = brawlPosition(p, run)
    let x = bx,
      z = bz
    const side = p.team,
      color = side ? '#429ff6' : '#f6a531'
    const down = !!p.fall
    const age = run.s - p.hitAt
    const time = p.ghost ? run.s : run.t
    const jab = clamp((time - p.swungAt) / (p.heavy ? 0.38 : 0.25), 0, 1)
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
    tube3([x, 0.075, z], [1.15, 0.04, 1.15], '#382534', 0.45)
    const hit = Math.sin(jab * Math.PI)
    const recoil = age < 0.24 ? Math.sin((age * Math.PI) / 0.24) : 0
    const lean = hit * (p.heavy ? 0.55 : 0.26)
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
      const full = p.state === 4
      const r = 0.46 + (p.heavy ? 0.48 : 0.25) * punch + (full ? 0.18 : 0)
      ball3(
        [x + glove[0], glove[1], z + glove[2]],
        [r, r, r],
        full || (p.heavy && hit > 0.1) ? '#ff7147' : crewColors[side],
        0.55,
      )
    }
  },
  hud(pen, run, c, frame, looks, spot, me) {
    pen.fillStyle = '#18132ddd'
    roundBox(pen, 54, 8, 252, 36, 18)
    for (const crew of run.crews) {
      const t = crew.team
      arcadeText(pen, crews3[t], t ? 265 : 95, 33, 19, crewColors[t], 62)
      arcadeText(
        pen,
        String(brawlLeft(crew)),
        t ? 215 : 145,
        34,
        24,
        '#fff2da',
        32,
      )
    }
    arcadeText(pen, 'LEFT', 180, 31, 15, '#d8cced')
    const taken = []
    const fighters = run.crews.flatMap((side) => side.members.map((m) => m.p))
    const rank = (p) => (p.me ? 0 : p === run.world.target ? 1 : 2)
    for (const p of fighters.sort((a, b) => rank(a) - rank(b))) {
      if (p.fall) continue
      const at = brawlPosition(p, run)
      const pos = spot([at.x, 1.68, at.z])
      if (!pos) continue
      const x = clamp(pos[0], 22, 338),
        y = pos[1]
      const crowded = taken.some(
        ([a, b]) => Math.abs(x - a) < 45 && Math.abs(y - b) < 18,
      )
      if (!crowded) {
        taken.push([x, y])
        arcadeText(
          pen,
          p.me ? 'YOU' : looks[p.seat].name,
          x,
          y - 5,
          15,
          p.me ? '#ffffff' : crewColors[p.team],
          43,
        )
      }
      if (p.me) {
        pen.fillStyle = '#fff'
        pen.beginPath()
        pen.moveTo(x - 5, y - 3)
        pen.lineTo(x + 5, y - 3)
        pen.lineTo(x, y + 3)
        pen.fill()
      }
    }
    if (run.done != null)
      arcadeText(
        pen,
        run.won < 0 ? 'DRAW!' : crews3[run.won] + ' WIN!',
        180,
        74,
        25,
        '#fff2d9',
      )
    else if (me?.fall)
      arcadeText(pen, 'OUT · WATCHING', 180, 352, 21, '#fff2d9')
  },
}
