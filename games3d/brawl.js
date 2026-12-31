// Bar Brawl. A rooftop bar, a keg of beer and a lot of goons who want it.
// Where a goon walks depends only on the seed and the clock, so every phone
// sees him in the same place, right now. Bit i of a mask means "I have just
// hit goon i". Small goons need one hit. Each teammate tags the big ones once.
// The bouncer at the end needs repeated hits.
const brawlWide = 5.4,
  brawlDeep = 4.7,
  brawlKeg = 1
const brawlKinds = {
  small: { size: 1, worth: 1, lit: 99, stay: 1.7, need: 1 },
  big: { size: 1.65, worth: 4, lit: 6, stay: 1.8 },
  boss: { size: 2.2, worth: 8, lit: 0.6, stay: 9 },
}
const brawlNeed = (g, size) =>
  g.kind === 'boss' ? Math.round(size * 2.5) : g.kind === 'big' ? size : g.need
const brawlList = (run, size) => run.world.goons.filter((g) => g.j < size)
// Where goon g is at time t, or null when he is not on the roof.
function brawlSpot(g, t) {
  const age = t - g.at
  if (age < 0) return null
  const sway = Math.sin(t * 2.6 + g.turn * 3)
  const far = 8.2,
    near = 1.35 + g.size * 0.45
  let r = near,
    phase = 'sip'
  if (age < g.walk) {
    r = far + (near - far) * (age / g.walk)
    phase = 'in'
  } else if (age > g.walk + g.stay) {
    r = near + (age - g.walk - g.stay) * 6
    phase = 'out'
    if (r > far + 1) return null
  }
  const side = phase === 'sip' ? 0.12 * sway : 0.45 * sway * (1 - near / r)
  const [s, c] = [Math.sin(g.turn), Math.cos(g.turn)]
  // They haul themselves up over the edge.
  const y = r > 6.6 ? (6.6 - r) * 1.3 : 0
  return {
    x: s * r + c * side,
    y,
    z: (c * r - s * side) * 0.9,
    yaw: phase === 'out' ? g.turn : g.turn + Math.PI,
    phase,
  }
}
// The mate, if any, who has a goon on their back right now.
const brawlGrab = (c, t, before = 0) =>
  c.grabs.find((b) => t >= b.at - before && t < b.at + 2 && b.freed == null)
// Goons this player can still hit.
function brawlLive(p, run, t = run.t) {
  const c = run.crews[p.team]
  const list = []
  for (const g of p.goons) {
    if (
      c.down[g.i] ||
      p.flung[g.i] ||
      (g.kind === 'big' && (p.mask >> g.i) & 1)
    )
      continue
    const at = brawlSpot(g, t)
    if (!at || at.y < -0.9 || at.phase === 'out') continue
    list.push({ g, at, far: Math.hypot(at.x - p.x, at.z - p.z) - g.size * 0.4 })
  }
  return list.sort((a, b) => a.far - b.far)
}
const brawlInside = (d, x, z, room = 0) =>
  Math.hypot(x - d.x, z - d.z) < d.r + room
arcade.push({
  name: 'Bar Brawl',
  how: 'Guard the beer. Punch the green target. Everyone hits the big guys.',
  button: 'LEFT moves · RIGHT punches',
  did: 'goons walloped',
  roast: 'mostly fought the air.',
  three: true,
  demoSeconds: 24,
  stick: 'left',
  thumb: 'MOVE',
  right: 'PUNCH',
  unit: 100,
  make(random, secs) {
    const goons = []
    const add = (kind, at, walk, turn, j) =>
      goons.push({
        ...brawlKinds[kind],
        kind,
        at,
        walk: walk * (kind === 'boss' ? 1 : 0.9),
        turn,
        j,
        i: goons.length,
      })
    // Nobody comes from the camera's side, where thumbs hide them.
    const from = (share) => -2.3 + 4.6 * share
    const wave = (at, walk) => {
      const slip = random()
      for (let j = 0; j < 3; j++)
        add('small', at + j * 0.5, walk, from((slip + j * 0.381) % 1), j)
    }
    // Alternate a small wave and a single team target. Leave a break for
    // one rescue so it never competes with a fresh team target.
    const big = (at) => add('big', at, 2.65, from(0.15 + random() * 0.7), 0)
    wave(0.1, 2.6)
    big(2.7)
    wave(5.1, 2.5)
    big(9.6)
    wave(12, 2.4)
    big(13.8)
    const boss = secs - 6
    add('boss', boss, 2, from(0.35 + random() * 0.3), 0)
    const him = brawlSpot(goons.at(-1), boss + 2.5)
    return {
      goons,
      boss,
      slam: { at: boss + 3.6, x: him.x, z: him.z, r: 2.7 },
      grabs: [{ at: 7.8, pick: random() }],
    }
  },
  init(p, run) {
    const turn = (p.idx / p.size) * 6.283 + 0.8
    p.x = Math.sin(turn) * 2.4
    p.z = Math.cos(turn) * 2.2
    p.vx = p.vz = p.vy = 0
    p.fx = Math.sin(turn)
    p.fz = Math.cos(turn)
    p.goons = brawlList(run, p.size)
    p.flung = {}
    p.lit = {}
    p.cool = p.swing = p.wobble = p.hits = 0
    // Three waves, three team hits and several swings at the bouncer.
    p.of = 9
  },
  step(p, run, dt, input) {
    const c = run.crews[p.team]
    const grab = brawlGrab(c, run.t)
    const held = grab?.who === p.seat
    if (held) p.state = 6
    else if (p.state === 6) p.state = 0
    const free = p.state !== 1 && !held
    const size = Math.max(1, Math.hypot(input.mx ?? 0, input.mz ?? 0))
    const mx = free ? (input.mx ?? 0) / size : 0,
      mz = free ? (input.mz ?? 0) / size : 0
    if (Math.hypot(mx, mz) > 0.2) {
      p.fx = mx
      p.fz = mz
    }
    p.wobble = Math.max(0, p.wobble - dt)
    const grip = Math.min(1, (p.wobble || !free ? 3 : 13) * dt)
    p.vx += (mx * 5.6 - p.vx) * grip
    p.vz += (mz * 5.6 - p.vz) * grip
    // Leave the front corners clear for the thumb controls.
    p.z = clamp(p.z + p.vz * dt, -3.9, brawlDeep)
    const edge = brawlWide + Math.min(0, p.z) * 0.25
    p.x = clamp(p.x + p.vx * dt, -edge, edge)
    p.vy -= 24 * dt
    p.y = Math.max(0, p.y + p.vy * dt)
    if (!p.y) p.vy = 0
    const mid = Math.hypot(p.x, p.z) || 1
    if (mid < brawlKeg + 0.35) {
      p.x *= (brawlKeg + 0.35) / mid
      p.z *= (brawlKeg + 0.35) / mid
    }
    for (const i in p.lit)
      if (run.t > p.lit[i]) {
        p.mask &= ~(1 << i)
        delete p.lit[i]
      }
    // Only the bouncer has an area attack, signalled by one expanding disc.
    const slam = run.world.slam
    if (
      !c.felled &&
      free &&
      run.t >= slam.at &&
      run.t - dt < slam.at &&
      brawlInside(slam, p.x, p.z)
    ) {
      hurt(p, run, 0.7)
      if (p.me) run.shake = 0
      p.swing = 0
      p.vy = 5
      const far = Math.hypot(p.x - slam.x, p.z - slam.z) || 1
      p.vx = ((p.x - slam.x) / far) * 6
      p.vz = ((p.z - slam.z) / far) * 6
    }
    if (p.state === 1 || held) return
    p.cool -= dt
    if (p.cool <= 0 && p.state === 3) p.state = 0
    if (input.taps && p.cool <= 0 && !p.swing) {
      p.swing = 0.3
      p.state = 3
      p.cool = 0.34
      p.kick = 1
      if (p.me) tone(260, 0.05, 0.03)
    }
    if (!p.swing) return
    // The fist stays out for a moment and pulls you toward the nearest goon.
    p.swing = Math.max(0, p.swing - dt)
    const mate = grab && !held && !p.saved?.[grab.at] && run.players[grab.who]
    const gap = mate ? Math.hypot(mate.x - p.x, mate.z - p.z) : 9
    if (gap < 4.4) {
      // A mate in trouble comes first.
      p.fx = (mate.x - p.x) / (gap || 1)
      p.fz = (mate.z - p.z) / (gap || 1)
      if (gap > 1.3) {
        p.vx = p.fx * 12
        p.vz = p.fz * 12
        p.swing = Math.max(p.swing, 0.02)
      } else {
        p.swing = 0
        p.saved = { ...p.saved, [grab.at]: true }
        p.hits++
        p.did = p.hits
        good(p)
        p.popAt = 9
        // Stay in the pose long enough for every phone to see it.
        p.cool = 0.34
      }
      return
    }
    const [near] = brawlLive(p, run)
    if (near && near.far < 3.8) {
      const dx = near.at.x - p.x,
        dz = near.at.z - p.z,
        far = Math.hypot(dx, dz) || 1
      p.fx = dx / far
      p.fz = dz / far
      if (near.far > 1.75) {
        p.vx = p.fx * 11
        p.vz = p.fz * 11
      } else {
        this.land(p, run, near)
        return
      }
    }
    // A miss costs a short recovery, with no extra stun or score change.
    if (!p.swing) p.cool = 0.35
  },
  land(p, run, { g, at }) {
    p.swing = 0
    const again = (p.mask >> g.i) & 1
    const need = brawlNeed(g, p.size)
    if (!again) {
      if (g.kind !== 'small') p.lit[g.i] = run.t + g.lit
      good(p, g.i)
    }
    // The bouncer takes several goes, so one go counts for less.
    p.popAt = 9
    if (!again) p.hits += g.kind === 'boss' ? 0.6 : 1
    p.did = p.hits
    if (p.me) {
      buzz(25)
      tone(95, 0.12, 0.08)
    }
    const others = run.players.filter(
      (q) => q !== p && q.team === p.team && (q.mask >> g.i) & 1,
    ).length
    if (g.kind === 'small' || (g.kind === 'big' && others + 1 >= need)) {
      p.flung[g.i] = { at: run.t, x: at.x, z: at.z, dx: p.fx, dz: p.fz }
      return
    }
    p.bonk = { i: g.i, at: run.t }
    // You bounce off a big belly.
    p.vx = -p.fx * (g.kind === 'boss' ? 9 : 5)
    p.vz = -p.fz * (g.kind === 'boss' ? 9 : 5)
    p.vy = 4
    p.wobble = 0.25
  },
  guest(p, run) {
    const { t } = run
    const c = run.crews[p.team]
    const go = (x, z) => {
      const dx = x - p.x,
        dz = z - p.z
      return { mx: clamp(dx * 1.4, -1, 1), mz: clamp(dz * 1.4, -1, 1) }
    }
    const seen = run.world.slam
    if (
      !c.felled &&
      t > seen.at - 1.05 &&
      t < seen.at &&
      brawlInside(seen, p.x, p.z, 0.45) &&
      guestNails(p, 200)
    ) {
      const far = Math.hypot(p.x - seen.x, p.z - seen.z) || 1
      // Not into the railing.
      let dx = (p.x - seen.x) / far || 0.7,
        dz = (p.z - seen.z) / far || 0.7
      if (Math.abs(p.x) > brawlWide - 0.3) dx = -Math.sign(p.x)
      if (Math.abs(p.z) > brawlDeep - 0.3) dz = -Math.sign(p.z)
      return { mx: dx, mz: dz }
    }
    const grab = brawlGrab(c, t, 0.7)
    if (
      grab &&
      grab.who !== p.seat &&
      !p.saved?.[grab.at] &&
      guestNails(p, 300 + Math.round(grab.at))
    ) {
      const mate = run.players[grab.who]
      const gap = Math.hypot(mate.x - p.x, mate.z - p.z)
      return {
        ...go(mate.x, mate.z),
        taps: t > grab.at && gap < 4 && p.cool <= 0 ? 1 : 0,
      }
    }
    const mates = c.members.map((m) => m.p).filter((q) => q !== p)
    let best = null
    for (const it of brawlLive(p, run)) {
      const { g, at } = it
      if (at.y < -0.5) continue
      // Stand-ins need a moment to notice him, as people do.
      if (!p.me && t < g.at + 0.8 + (1 - clamp(p.skill, 0.7, 1)) * 3) continue
      const taken =
        g.kind === 'small' &&
        mates.some(
          (q) => Math.hypot(q.x - at.x, q.z - at.z) < it.far + g.size * 0.4,
        )
      const cost =
        it.far +
        (taken ? 5 : 0) -
        (at.phase === 'sip' ? 1.5 : 0) -
        (g.kind === 'small' ? 0 : c.hits[g.i]?.length ? 5 : 2)
      if (!best || cost < best.cost) best = { ...it, cost }
    }
    if (!best) {
      const turn = (p.idx / p.size) * 6.283 + t * 0.5
      return go(Math.sin(turn) * 2.9, Math.cos(turn) * 2.7)
    }
    if (!guestNails(p, best.g.i)) {
      // A clumsy one hangs round the keg and swings at the wrong time.
      const turn = Math.atan2(best.at.x, best.at.z) + 3.1
      return {
        ...go(Math.sin(turn) * 1.8, Math.cos(turn) * 1.8),
        taps: best.far > 4.4 && p.random() < 0.03 ? 1 : 0,
      }
    }
    const { g, at } = best
    const back = g.kind === 'boss' && p.lit[g.i] > t
    // Walk round the keg, not into it.
    let { x, z } = at
    if (
      (x * p.x + z * p.z) / (Math.hypot(x, z) * Math.hypot(p.x, p.z) || 1) <
      -0.2
    ) {
      const way = Math.sign(p.x * z - p.z * x) || 1
      const turn = Math.atan2(p.x, p.z) - way * 1.1
      x = Math.sin(turn) * 2.4
      z = Math.cos(turn) * 2.4
    }
    return {
      ...go(x, z),
      taps: !back && best.far < 3 && p.cool <= 0 ? 1 : 0,
    }
  },
  setup(c, run) {
    c.goons = brawlList(run, c.members.length)
    c.total = c.goons.reduce((sum, g) => sum + g.worth, 0)
    c.down = {}
    c.hits = {}
    c.grabs = []
    c.total += run.world.grabs.length * 4
    c.lost = 0
    for (const m of c.members) m.was = 0
  },
  crew(c, run) {
    const { s } = run
    const jump = run.world.grabs[c.grabs.length]
    if (jump && s > jump.at - 1.9) {
      const i = Math.floor(jump.pick * c.members.length)
      c.grabs.push({ at: jump.at, i, who: c.members[i].p.seat })
    }
    const grab = brawlGrab(c, s)
    if (grab) {
      const him = c.members[grab.i].at
      const hero = c.members.find(
        (m, i) =>
          i !== grab.i &&
          m.at.state === 3 &&
          Math.hypot(m.at.x - him.x, m.at.z - him.z) < 1.9,
      )
      if (hero) {
        const far = Math.hypot(him.x - hero.at.x, him.z - hero.at.z) || 1
        grab.freed = s
        grab.dx = (him.x - hero.at.x) / far
        grab.dz = (him.z - hero.at.z) / far
        c.sum += 4
      }
    }
    for (const b of c.grabs)
      if (b.freed == null && !b.lost && s >= b.at + 2) {
        b.lost = true
        c.lost += 4
      }
    for (const g of c.goons) {
      if (c.down[g.i] || s < g.at) continue
      const lit = c.members.filter((m) => hitBit(m, g.i))
      const fresh = lit.filter((m) => !((m.was >> g.i) & 1))
      const hits = (c.hits[g.i] ??= [])
      if (g.kind === 'boss') hits.push(...fresh.map((m) => m.p.seat))
      else c.hits[g.i] = lit.map((m) => m.p.seat)
      const size = c.members.length
      const spot = brawlSpot(g, s)
      if (c.hits[g.i].length >= brawlNeed(g, size)) {
        const by = fresh[0] ?? lit[0]
        const dx = (spot?.x ?? 0) - by.at.x,
          dz = (spot?.z ?? 0) - by.at.z,
          far = Math.hypot(dx, dz) || 1
        c.down[g.i] = {
          at: s,
          x: spot?.x ?? 0,
          z: spot?.z ?? 0,
          dx: dx / far,
          dz: dz / far,
        }
        // Full marks for stopping him before he has had a proper drink.
        const wait = s - g.at - g.walk
        const late =
          g.kind === 'boss'
            ? clamp((wait - 3) / 1.5, 0, 0.8)
            : clamp((wait - 0.1) / g.stay, 0, 0.8)
        c.sum += g.worth * (1 - late)
        if (g.kind === 'boss') c.felled = true
      } else if (!spot || (g.kind === 'boss' && s >= run.secs - 0.02)) {
        c.down[g.i] = { at: s, gone: true }
        c.lost += g.worth
      }
    }
    for (const m of c.members) m.was = m.at.mask
  },
  result: (c) => (100 * c.sum) / c.total,
  // Keep the bar fixed in the frame while players dash between targets.
  view: () => [
    [0, 11.25, -7.5],
    [0, 0.3, -0.45],
  ],
  far: () => [
    [0, 8.6, -8],
    [0, 0.1, -0.2],
  ],
  sky: '#2b2352',
  reach: 55,
  scene(run, team, t) {
    const c = run.crews[team]
    const me = run.players[run.focus]
    const { slam } = run.world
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
    const left = slam.at - t
    const braced = !c.felled && left > 0 && left < 1.4
    if (braced) {
      const size = slam.r * 2
      const fill = size * clamp(1 - left / 1.4, 0.06, 1)
      tube3([slam.x, 0.025, slam.z], [size, 0.05, size], '#e5383b', 0.8)
      tube3([slam.x, 0.05, slam.z], [fill, 0.05, fill], '#ffb13d', 1)
    }
    this.keg(c)
    // Highlight only the opponent a punch can actually reach.
    const grab = brawlGrab(c, t)
    const mate = grab && run.players[grab.who]
    const rescuing =
      mate &&
      me &&
      !me.saved?.[grab.at] &&
      Math.hypot(mate.x - me.x, mate.z - me.z) < 4.4
    const [target] =
      me && !rescuing && me.state !== 1 && run.done == null
        ? brawlLive(me, run, t)
        : []
    if (target && !braced && target.far < 3.8) {
      const size = 1.65 * target.g.size
      tube3([target.at.x, 0.04, target.at.z], [size, 0.06, size], '#c6ff48', 1)
      tube3(
        [target.at.x, 0.075, target.at.z],
        [size - 0.36, 0.04, size - 0.36],
        '#414128',
        0.3,
      )
    }
    // The goon who jumps on somebody's back.
    for (const b of c.grabs) {
      const him = run.players[b.who]
      const drop = b.at - t
      if (drop > 1.3) continue
      const small = { size: 0.9, kind: 'grab', i: 3 }
      if (b.freed != null) {
        b.shown ??= t
        const age = t - b.shown
        if (age > 1.6) continue
        b.from ??= [him.x, him.z]
        this.goon(
          small,
          [
            b.from[0] + b.dx * 12 * age,
            1 + 9 * age - 11 * age * age,
            b.from[1] + b.dz * 12 * age,
          ],
          0,
          -age * 9,
          t,
          'fly',
        )
      } else if (t < b.at + 2) {
        const size = 2.25
        tube3([him.x, 0.035, him.z], [size, 0.06, size], '#ff7eb6', 1)
        const turn = him.yaw ?? 0
        this.goon(
          small,
          [
            him.x - Math.sin(turn) * 0.35,
            0.55 + Math.max(0, drop) * 9,
            him.z - Math.cos(turn) * 0.35,
          ],
          turn,
          0.25,
          t * 1.6,
          'in',
        )
      }
    }
    c.teamTarget = null
    for (const g of c.goons) {
      const own = me?.flung[g.i]
      const down = c.down[g.i]
      if (down?.gone) continue
      const fall = own ?? down
      if (fall) {
        // News from other phones is a beat old. Start the flight when it lands.
        fall.shown ??= own ? own.at : t
        const last = brawlSpot(g, fall.shown) ?? fall
        const age = t - fall.shown
        if (age > (g.kind === 'boss' ? 5 : 1.9)) continue
        let x = last.x + fall.dx * 12 * age,
          z = last.z + fall.dz * 12 * age,
          y = 0.2 + 9 * age - 11 * age * age
        if (g.kind === 'boss') {
          // Slow motion, always out over the bar, where all can see him go.
          const slow = age * 0.55
          x = last.x + fall.dx * 2.5 * slow
          z = last.z + 11 * slow
          y = 0.2 + 7.5 * slow - 5 * slow * slow
        }
        if (!fall.burst) {
          fall.burst = true
          burst3(
            run,
            [last.x, g.size, last.z],
            ['#ffd068', '#ffffff', '#ff7a6b'],
            g.kind === 'small' ? 3 : 7,
            7,
          )
          if (g.kind === 'boss') burst3(run, [0, 2, 1], confetti, 14, 7)
        }
        this.goon(
          g,
          [x, y, z],
          Math.atan2(-fall.dx, -fall.dz),
          -age * (g.kind === 'boss' ? 2.6 : 9),
          t,
          'fly',
        )
        continue
      }
      const at = brawlSpot(g, t)
      if (!at) continue
      const bonk = me?.bonk?.i === g.i ? t - me.bonk.at : 9
      const lit = c.hits[g.i]?.length ?? 0
      // A big one who has been hit once reels, so a mate can finish him.
      const reel = bonk < 0.4 ? -0.5 * (1 - bonk / 0.4) : 0
      const wind = slam
      const lift =
        g.kind === 'boss' && t > wind.at - 0.7 && t < wind.at
          ? Math.sin(((t - wind.at + 0.7) / 0.7) * 3.14) * 2.2
          : 0
      const dizzy = g.kind === 'big' && lit ? Math.sin(t * 13) * 0.22 : 0
      this.goon(g, [at.x, at.y + lift, at.z], at.yaw, reel, t, at.phase, dizzy)
      if (g.kind !== 'small' && at.y > -0.5 && at.phase !== 'out')
        c.teamTarget = g
    }
  },
  keg(c) {
    const full = clamp(1 - c.lost / (c.total * 0.6), 0.05, 1)
    // Keep the foam below the fighters' faces.
    tube3([0, 0.55, 0], [1.42, 1.1, 1.42], '#7f8fb5', 0.25)
    tube3([0, 0.55 * full, 0], [1.48, 1.1 * full, 1.48], '#ffaf25', 0.65)
    for (const y of [0.08, 1.1])
      tube3([0, y, 0], [1.56, 0.14, 1.56], '#e8f1ff', 0.5)
    ball3([0, 1.12, 0], [1.48, 0.46, 1.48], '#fffdf2', 0.5)
    ball3([-0.55, 1, -0.4], [0.4, 0.5, 0.4], '#fffdf2', 0.5)
    for (const y of [0.2, 0.92])
      box3([0.93, y, 0], [0.55, 0.15, 0.24], '#e8f1ff', 0.55)
    box3([1.15, 0.56, 0], [0.15, 0.85, 0.24], '#e8f1ff', 0.55)
  },
  // Rubber limbs and a bad temper.
  goon(g, at, yaw, pitch, t, phase, roll = 0) {
    const s = g.size
    const boss = g.kind === 'boss'
    const now = t * (phase === 'fly' ? 22 : 9 / Math.sqrt(s)) + g.i
    const sway = roll + (phase === 'fly' ? 0 : Math.sin(now * 0.5) * 0.13)
    const turn = [yaw, pitch, sway]
    const put = (shape, [x, y, z], size, color, shine = 0, lean = 0) => {
      const o = spin3([x * s, y * s, z * s], ...turn)
      put3(
        shape,
        [at[0] + o[0], at[1] + o[1], at[2] + o[2]],
        size.map((n) => n * s),
        color,
        shine,
        [yaw, pitch + lean, sway],
      )
    }
    const shirt = boss
      ? '#20202c'
      : g.kind === 'big'
        ? '#8e2de2'
        : g.kind === 'grab'
          ? '#ff4fa0'
          : '#e5383b'
    const skin = '#ffc9a3'
    put('ball', [0, 0.68, 0], [boss ? 0.95 : 0.78, 0.85, 0.7], shirt)
    if (boss) {
      put('box', [0, 0.75, 0.31], [0.24, 0.45, 0.1], '#ffffff')
      put('box', [0, 0.72, 0.36], [0.09, 0.4, 0.08], '#e5383b')
    } else put('ball', [0, 0.52, 0.12], [0.6, 0.4, 0.55], '#ffffff')
    put('ball', [0, 1.22, 0.04], [0.5, 0.5, 0.5], skin)
    if (boss) put('box', [0, 1.28, 0.26], [0.46, 0.13, 0.1], '#100f1a')
    for (const side of [-1, 1]) {
      if (!boss) {
        put('ball', [side * 0.11, 1.27, 0.25], [0.15, 0.17, 0.1], '#ffffff', 1)
        put('box', [side * 0.11, 1.38, 0.27], [0.2, 0.06, 0.08], '#3a1c1c')
      }
      const flap = Math.sin(now + side * 1.6)
      // Arms out for the beer, or everywhere at once in the air.
      const reach = phase === 'fly' ? flap * 0.4 : 0.35
      const lift = phase === 'fly' ? 1.1 + flap * 0.3 : 0.88 + flap * 0.12
      put('ball', [side * 0.45, lift, reach * 0.8], [0.25, 0.25, 0.55], skin)
      const kick = phase === 'sip' ? 0 : flap
      put(
        'ball',
        [side * 0.2, 0.14 + Math.max(0, kick) * 0.16, kick * 0.26],
        [0.25, 0.3, 0.4],
        '#191822',
      )
    }
    if (phase === 'sip' || phase === 'out') {
      put('tube', [0.3, 1.1, 0.5], [0.24, 0.32, 0.24], '#ffb81f', 0.8)
      put('ball', [0.3, 1.29, 0.5], [0.27, 0.14, 0.27], '#fffbe8', 0.8)
    }
  },
  body(run, p, look, x, y, z) {
    const dx = x - (p.wasX ?? x),
      dz = z - (p.wasZ ?? z)
    p.wasX = x
    p.wasZ = z
    const moving = Math.hypot(dx, dz) > 0.012
    let want = moving ? Math.atan2(dx, dz) : (p.yaw ?? 0)
    const swings = p.state === 3
    if (swings && p.shownSwing !== p.state) p.jab = 1
    p.shownSwing = swings ? p.state : 0
    p.jab = Math.max(0, (p.jab ?? 0) - 0.065 * run.beat60)
    if (p.jab > 0) {
      if (p.ghost) {
        const [goon] = brawlLive(p, run, run.s)
        if (goon?.far < 3) p.aimYaw = Math.atan2(goon.at.x - x, goon.at.z - z)
      } else p.aimYaw = Math.atan2(p.fx, p.fz)
      want = p.aimYaw ?? want
    }
    const off = Math.atan2(
      Math.sin(want - (p.yaw ?? 0)),
      Math.cos(want - (p.yaw ?? 0)),
    )
    p.yaw =
      (p.yaw ?? 0) + off * Math.min(1, (p.jab > 0 ? 0.6 : 0.25) * run.beat60)
    const yaw = p.yaw
    if (p.me) tube3([x, 0.03, z], [1.35, 0.05, 1.35], '#ffffff', 1)
    tube3(
      [x, 0.05, z],
      [1.1, 0.05, 1.1],
      p.me ? look.color : '#3a2630',
      p.me ? 0.6 : 0,
    )
    const down = p.state === 1
    hero3(
      run,
      p,
      look,
      [x, y + (down ? 0.3 : 0), z],
      yaw,
      down ? run.clock * 11 : moving ? 0.15 : 0,
      p.wobble > 0 ? Math.sin(run.clock * 20) * 0.3 : 0,
      y > 0.1 ? 'air' : 'run',
      moving ? 1 : 0,
    )
    if (!down)
      for (const side of [-1, 1]) {
        const hit = side > 0 ? Math.sin(p.jab * 3.14) : 0
        const size = 0.42 + hit * 0.45
        const o = spin3(
          [side * (0.5 - hit * 0.3), 0.75 + hit * 0.2, 0.3 + hit * 1.25],
          yaw,
          0,
          0,
        )
        ball3(
          [x + o[0], y + o[1], z + o[2]],
          [size, size, size],
          look.color,
          0.55,
        )
        const cuff = spin3(
          [side * (0.5 - hit * 0.3), 0.75 + hit * 0.2, 0.08 + hit * 1.0],
          yaw,
          0,
          0,
        )
        ball3(
          [x + cuff[0], y + cuff[1], z + cuff[2]],
          [size * 0.7, size * 0.7, size * 0.5],
          '#ffffff',
          0.4,
          [yaw, 0, 0],
        )
      }
    return [x, y + 1.75, z]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    if (run.done != null) return
    const t = me ? run.clock : run.s
    if (me) {
      const pos = spot([me.x, me.y + 1.85, me.z])
      if (pos) {
        const [x, y] = pos
        pen.beginPath()
        pen.moveTo(x - 7, y - 8)
        pen.lineTo(x + 7, y - 8)
        pen.lineTo(x, y)
        pen.closePath()
        pen.lineWidth = 3
        pen.strokeStyle = '#1b102d'
        pen.stroke()
        pen.fillStyle = '#fff'
        pen.fill()
      }
    }
    // One steady cue in the same place, clear of the fight and thumb controls.
    const cue = (message, color = '#fff2d9') =>
      arcadeText(
        pen,
        message,
        180,
        frame.y + (me ? 59 : 24),
        me ? 21 : 15,
        color,
        me ? 280 : 146,
      )
    const grab = brawlGrab(c, t, 0.55)
    const g = c.teamTarget
    if (grab && !me?.saved?.[grab.at]) {
      cue(
        grab.who === me?.seat
          ? 'Call for help!'
          : 'Save ' + looks[grab.who].name + '!',
        '#ff9ac9',
      )
    } else if (g?.kind === 'boss') {
      const left = run.world.slam.at - t
      const dodge = left > 0 && left < 1.4
      cue(dodge ? 'Dodge!' : 'Bouncer', dodge ? '#ff986f' : '#fff2d9')
      const remaining =
        1 - (c.hits[g.i]?.length ?? 0) / brawlNeed(g, c.members.length)
      const y = frame.y + (me ? 66 : 30)
      pen.fillStyle = '#160f24'
      roundBox(pen, 118, y, 124, 9, 4)
      pen.fillStyle = '#ff816b'
      roundBox(pen, 120, y + 2, Math.max(0, 120 * remaining), 5, 3)
    } else if (g) {
      const hits = c.hits[g.i] ?? []
      const mine = me && (me.lit[g.i] || hits.includes(me.seat))
      cue(
        mine ? 'Hit landed!' : 'Hit the big guy!',
        mine ? '#ffcf72' : '#ceff78',
      )
    } else if (t < 2.3) cue('Guard the beer!')
  },
})
