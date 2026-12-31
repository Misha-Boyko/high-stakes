// Bar Brawl. A rooftop bar, a keg of beer and a lot of goons who want it.
// Where a goon walks depends only on the seed and the clock, so every phone
// sees him in the same place, right now. Bit i of a mask means "I have just
// hit goon i". Small goons need one hit. Big ones need two people whose bits
// are up together. The bouncer at the end needs a pile of hits.
const brawlWide = 5.4,
  brawlDeep = 4.7,
  brawlKeg = 1
const brawlKinds = {
  small: { size: 1, worth: 1, lit: 99, stay: 1.7, need: 1 },
  big: { size: 1.75, worth: 4, lit: 3.4, stay: 3.2, need: 2 },
  boss: { size: 2.5, worth: 8, lit: 0.6, stay: 9, need: 6 },
}
const brawlWords = [
  'POW!',
  'BONK!',
  'WALLOP!',
  'SPLAT!',
  'TO THE MOON!',
  'OOF!',
]
// The second big one of a pair takes three, so a crew of three needs everybody.
const brawlNeed = (g, size) =>
  g.kind === 'boss'
    ? Math.round(size * 2.5)
    : g.kind === 'big' && g.j
      ? 3
      : g.need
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
    if (c.down[g.i] || p.flung[g.i]) continue
    const at = brawlSpot(g, t)
    if (!at || at.y < -0.9 || at.phase === 'out') continue
    list.push({ g, at, far: Math.hypot(at.x - p.x, at.z - p.z) - g.size * 0.4 })
  }
  return list.sort((a, b) => a.far - b.far)
}
// Everything that is about to land on the floor, as rings and lanes.
function brawlDangers(run, team, t, ahead) {
  const c = run.crews[team]
  return [...run.world.lanes, ...run.world.slams, ...c.drops].filter(
    (d) => t > d.at - ahead && t < d.at + 0.05,
  )
}
const brawlInside = (d, x, z, room = 0) =>
  d.lane
    ? Math.abs(z - d.z) < d.r + room
    : Math.hypot(x - d.x, z - d.z) < d.r + room
arcade.push({
  name: 'Bar Brawl',
  how: 'Move on the left. Tap right to punch. Team up on big goons.',
  button: 'LEFT moves · RIGHT punches',
  did: 'goons walloped',
  roast: 'mostly fought the air.',
  three: true,
  stick: 'left',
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
      for (let j = 0; j < 4; j++)
        add('small', at + j * 0.25, walk, from((slip + j * 0.381) % 1), j)
    }
    // Most of the points are in the big ones, who need two of you. Crews of
    // three or more get a second one each time.
    const pair = (at, walk) => {
      const side = random() < 0.5 ? 0.05 : 0.6
      add('big', at, walk, from(side + random() * 0.3), 0)
      add('big', at + 1.1, walk, from(0.65 - side + random() * 0.3), 2)
    }
    wave(0.1, 2.6)
    pair(2.6, 2.8)
    wave(5.4, 2.6)
    pair(7.6, 2.7)
    wave(10, 2.4)
    pair(11.6, 2.6)
    wave(13.6, 2.3)
    pair(14.4, 2.5)
    const boss = secs - 6.8
    add('boss', boss, 2, from(0.35 + random() * 0.3), 0)
    const him = brawlSpot(goons.at(-1), boss + 2.5)
    const lane = (at, z) => ({
      lane: true,
      at,
      z,
      r: 0.95,
      way: random() < 0.5 ? 1 : -1,
    })
    const z = random() < 0.5 ? 2.1 : -2.1
    return {
      goons,
      boss,
      lanes: [lane(8.2, z), lane(14.9, z), lane(15.2, -z)],
      slams: [{ slam: true, at: boss + 3.6, x: him.x, z: him.z, r: 2.7 }],
      // Bottles are thrown at wherever people stand a moment before.
      volleys: [4.9, 11.4, 16.9, secs - 1.6],
      dark: [12.2, 15.6],
      // Somebody gets jumped on. Only a mate can punch the goon off.
      grabs: [6, 10.3, 16.4].map((at) => ({ at, pick: random() })),
      signs: [
        [0.3, 'SAVE THE BEER!'],
        [3, 'BIG ONES! HIT TOGETHER!'],
        [6.7, 'LOOSE BULL!'],
        [12.2, 'LIGHTS OUT!'],
        [13.6, 'TWO BULLS!'],
        [boss, 'THE BOUNCER! EVERYONE!'],
      ],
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
    p.saw = {}
    p.cool = p.swing = p.wild = p.wobble = 0
    p.wildAt = -9
    p.hits = p.waste = 0
    // Six waves, two big ones and two goes at the bouncer.
    p.of = 14
  },
  step(p, run, dt, input) {
    const c = run.crews[p.team]
    // One big callout at a time, so the hud picks which of these to show.
    const say = (text, bad) => {
      p.call = { text, bad, at: run.t }
      p.popAt = 9
    }
    const oops = (text) => say(text, true)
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
    p.x = clamp(p.x + p.vx * dt, -brawlWide, brawlWide)
    p.z = clamp(p.z + p.vz * dt, -brawlDeep, brawlDeep)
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
    // A mate swinging right next to you sends you staggering.
    for (const q of run.players) {
      if (q === p || q.team !== p.team) continue
      const swings = q.state > 2 && q.state < 6
      if (swings && !p.saw[q.seat] && free) {
        const dx = p.x - q.x,
          dz = p.z - q.z,
          far = Math.hypot(dx, dz) || 1
        const [goon] = brawlLive(q, run)
        const facing =
          !goon || goon.far > 2.4
            ? 1
            : ((goon.at.x - q.x) * dx + (goon.at.z - q.z) * dz) /
              (far * Math.hypot(goon.at.x - q.x, goon.at.z - q.z) || 1)
        if (far < 1.35 && facing > 0.75) {
          p.vx += (dx / far) * 9
          p.vz += (dz / far) * 9
          p.wobble = 0.4
          oops('OI! WATCH IT')
          if (p.me) tone(210, 0.12, 0.05)
        }
      }
      p.saw[q.seat] = swings
    }
    for (const d of brawlDangers(run, p.team, run.t, 0)) {
      if (d.at <= run.t - dt || !brawlInside(d, p.x, p.z) || !free) continue
      hurt(p, run, 0.85)
      p.swing = 0
      p.vy = d.lane ? 8.5 : 6
      if (d.lane) p.vx = d.way * 7
      else {
        const far = Math.hypot(p.x - d.x, p.z - d.z) || 1
        p.vx = ((p.x - d.x) / far) * (d.slam ? 8 : 3)
        p.vz = ((p.z - d.z) / far) * (d.slam ? 8 : 3)
      }
      oops(d.lane ? 'BULLDOZED!' : d.slam ? 'SQUASHED!' : 'BOTTLED!')
    }
    if (p.state === 1 || held) return
    p.cool -= dt
    if (p.cool <= 0 && p.state > 2) p.state = 0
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
        p.swing = p.wild = 0
        p.saved = { ...p.saved, [grab.at]: true }
        p.hits++
        p.did = Math.max(0, p.hits - p.waste)
        good(p)
        say('SAVED!')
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
        this.land(p, run, c, near, say)
        return
      }
    }
    if (p.swing) return
    // Nobody there. Hitting the keg spills it, and flailing makes you dizzy.
    p.wild = run.t - p.wildAt < 1.6 ? p.wild + 1 : 1
    p.wildAt = run.t
    if (Math.hypot(p.x, p.z) < 2) {
      p.state = 4
      p.cool = 0.45
      p.waste += 0.5
      oops('YOU SPILT IT!')
      if (p.me) tone(180, 0.25, 0.05)
    } else {
      p.state = 5
      p.waste += 0.5
      p.cool = 0.4
      oops('MISSED')
    }
    p.did = Math.max(0, p.hits - p.waste)
    if (p.wild > 1) {
      hurt(p, run, 0.9)
      p.wild = 0
      p.vy = 4
      oops('TOO DIZZY!')
    }
  },
  // A punch that connects.
  land(p, run, c, { g, at }, say) {
    p.swing = 0
    p.wild = 0
    const again = (p.mask >> g.i) & 1
    const need = brawlNeed(g, p.size)
    if (g.kind !== 'small') p.lit[g.i] = run.t + g.lit
    if (again) p.mask |= 1 << g.i
    else good(p, g.i)
    // The bouncer takes several goes, so one go counts for less.
    if (!again) p.hits += g.kind === 'boss' ? 0.6 : 1
    p.did = Math.max(0, p.hits - p.waste)
    if (p.me) {
      buzz(25)
      run.shake = Math.max(run.shake, 0.45)
      tone(95, 0.12, 0.08)
    }
    const others = run.players.filter(
      (q) => q !== p && q.team === p.team && (q.mask >> g.i) & 1,
    ).length
    if (g.kind === 'small' || (g.kind === 'big' && others + 1 >= need)) {
      p.flung[g.i] = { at: run.t, x: at.x, z: at.z, dx: p.fx, dz: p.fz }
      p.popAt = 9
      if (g.kind === 'big') say('TAG TEAM!')
      return
    }
    p.bonk = { i: g.i, at: run.t }
    // You bounce off a big belly.
    p.vx = -p.fx * (g.kind === 'boss' ? 9 : 5)
    p.vz = -p.fz * (g.kind === 'boss' ? 9 : 5)
    p.vy = 4
    p.wobble = 0.25
    say(g.kind === 'boss' ? 'BOING! AGAIN!' : 'NEEDS A MATE!')
  },
  guest(p, run) {
    const { t } = run
    const c = run.crews[p.team]
    const go = (x, z) => {
      const dx = x - p.x,
        dz = z - p.z
      return { mx: clamp(dx * 1.4, -1, 1), mz: clamp(dz * 1.4, -1, 1) }
    }
    const seen = brawlDangers(run, p.team, t, 1.05).find((d) =>
      brawlInside(d, p.x, p.z, 0.45),
    )
    if (seen && guestNails(p, 200 + Math.round(seen.at * 3))) {
      if (seen.lane)
        return {
          mz:
            p.z > seen.z === seen.z > 0 || Math.abs(seen.z) > 9
              ? Math.sign(p.z - seen.z)
              : Math.sign(p.z - seen.z) || 1,
        }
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
      if (g.kind === 'big' && p.lit[g.i] > t + 0.4) continue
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
    c.drops = []
    c.volley = 0
    c.grabs = []
    c.total += run.world.grabs.length * 4
    c.lost = 0
    c.spills = 0
    for (const m of c.members) m.was = { mask: 0, state: 0 }
  },
  crew(c, run) {
    const { s } = run
    const shout = (text, clean) => {
      c.call = { text, bad: !clean, at: s }
    }
    const at = run.world.volleys[c.volley]
    if (at != null && s > at - 1.9) {
      c.volley++
      // Once the bouncer has gone, everyone gets to watch him go.
      if (!c.felled)
        for (const m of c.members)
          c.drops.push({ at, x: m.at.x, z: m.at.z, r: 1.05, i: m.p.idx })
    }
    const jump = run.world.grabs[c.grabs.length]
    if (jump && s > jump.at - 1.9) {
      // Never the same one twice running.
      const n = c.members.length
      const last = c.grabs.at(-1)?.i ?? -1
      let i = Math.floor(jump.pick * n)
      if (i === last) i = (i + 1) % n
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
      const fresh = lit.filter((m) => !((m.was.mask >> g.i) & 1))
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
        if (g.kind === 'boss') {
          c.felled = true
          shout('TIMBERRR!', true)
        }
      } else if (!spot || (g.kind === 'boss' && s >= run.secs - 0.02)) {
        c.down[g.i] = { at: s, gone: true }
        c.lost += g.worth
        // Keep quiet once the bouncer fills the screen.
        if (g.kind === 'boss') shout('HE TOOK THE BEER!', false)
        else if (s < run.world.boss) shout('HE NICKED A PINT!', false)
      }
    }
    for (const m of c.members) {
      if (m.at.state === 4 && m.was.state !== 4) {
        c.spills++
        c.spillAt = s
      }
      m.was = { mask: m.at.mask, state: m.at.state }
    }
  },
  result: (c) => (100 * (c.sum - c.spills * 0.8)) / c.total,
  view(p, run, t) {
    // Close behind you, further back for the bouncer, and up to watch him fly.
    const c = run.crews[p.team]
    const ease = Math.min(1, 0.05 * run.beat60)
    p.back =
      (p.back ?? 0) + ((t > run.world.boss ? 1 : 0) - (p.back ?? 0)) * ease
    p.up = (p.up ?? 0) + ((c.felled ? 1 : 0) - (p.up ?? 0)) * ease
    const x = p.x * 0.72,
      z = p.z * 0.72
    return [
      [x, 4.9 + p.back * 0.8, z - 5.5 - p.back * 1.4],
      [x, 0.5 + p.up * 1.6, z + 0.5],
    ]
  },
  far: () => [
    [0, 8.6, -8],
    [0, 0.1, -0.2],
  ],
  sky: '#2b2352',
  reach: 95,
  scene(run, team, t) {
    const c = run.crews[team]
    const me = run.players[run.focus]
    const { dark, lanes, slams } = run.world
    // The lights fail with two slow blinks.
    const off =
      t > dark[0] && t < dark[1] && !(t < dark[0] + 0.7 && t > dark[0] + 0.35)
    this.reach = off ? 17.5 : 95
    this.sky = off ? '#0d0a20' : '#2b2352'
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
    // What is about to hurt, painted on the floor.
    const blink = 0.55 + 0.45 * Math.sin(t * 15)
    for (const lane of lanes) {
      const left = lane.at - t
      if (left > 1.5 || left < -0.5) continue
      if (left > -0.05) {
        box3([0, 0.02, lane.z], [w, 0.04, lane.r * 2], '#e5383b', blink)
        for (let i = 0; i < 7; i++) {
          const x = (((i * 1.8 + t * 5) % 12.6) - 6.3) * lane.way
          for (const s of [-1, 1])
            box3(
              [x, 0.05, lane.z + s * 0.3],
              [0.24, 0.05, 0.95],
              '#ffffff',
              1,
              [-s * lane.way * 0.75, 0, 0],
            )
        }
      }
      if (left < 0.55) this.bull(lane, t, -lane.way * left * 17)
    }
    for (const ring of [...slams, ...c.drops]) {
      const left = ring.at - t
      if (left > 1.4 || left < -0.35) continue
      const size = ring.r * 2
      if (left > 0) {
        tube3([ring.x, 0.025, ring.z], [size, 0.05, size], '#e5383b', blink)
        const fill = size * clamp(1 - left / 1.4, 0.1, 1)
        tube3([ring.x, 0.05, ring.z], [fill, 0.05, fill], '#ffb13d', 1)
        if (!ring.slam)
          tube3(
            [ring.x + left * 3, 0.4 + left * 8, ring.z + left * 5],
            [0.36, 0.95, 0.36],
            '#59e08b',
            0.8,
            [0, t * 13, 0],
          )
      } else if (!ring.burst) {
        ring.burst = true
        burst3(
          run,
          [ring.x, 0.3, ring.z],
          ['#59e08b', '#ffffff', '#ffb13d'],
          14,
        )
        if (me && ring.slam) run.shake = 1
      }
    }
    this.keg(run, c, t)
    // The goon your fist would find next wears a ring.
    const [target] =
      me && me.state !== 1 && run.done == null ? brawlLive(me, run) : []
    const slam = slams[0]
    const braced = target?.g.kind === 'boss' && t > slam.at - 1.4 && t < slam.at
    if (target && !braced && target.far < 6 && target.at.y > -0.4) {
      const size = 1.5 * target.g.size
      tube3(
        [target.at.x, 0.04, target.at.z],
        [size, 0.06, size],
        target.far < 3.7 ? '#d4ff61' : '#ffffff',
        1,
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
        const size = 2.3 + 0.3 * Math.sin(t * 9)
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
    c.shown = []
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
            g.kind === 'small' ? 7 : 22,
            7,
          )
          if (g.kind === 'boss') burst3(run, [0, 2, 1], confetti, 50, 9)
          if (g.kind !== 'small' && me) run.shake = 1
        }
        this.goon(
          g,
          [x, y, z],
          Math.atan2(-fall.dx, -fall.dz),
          -age * (g.kind === 'boss' ? 2.6 : 9),
          t,
          'fly',
        )
        if (age < 0.55)
          c.shown.push({ g, x: last.x, z: last.z, age, pow: true })
        continue
      }
      const at = brawlSpot(g, t)
      if (!at) continue
      const bonk = me?.bonk?.i === g.i ? t - me.bonk.at : 9
      const lit = c.hits[g.i]?.length ?? 0
      // A big one who has been hit once reels, so a mate can finish him.
      const reel = bonk < 0.4 ? -0.5 * (1 - bonk / 0.4) : 0
      const wind = slams[0]
      const lift =
        g.kind === 'boss' && t > wind.at - 0.7 && t < wind.at
          ? Math.sin(((t - wind.at + 0.7) / 0.7) * 3.14) * 2.2
          : 0
      const dizzy = g.kind === 'big' && lit ? Math.sin(t * 13) * 0.22 : 0
      this.goon(g, [at.x, at.y + lift, at.z], at.yaw, reel, t, at.phase, dizzy)
      if (g.kind !== 'small')
        c.shown.push({ g, x: at.x, z: at.z, y: at.y + lift })
    }
  },
  bull(lane, t, x) {
    const hop = Math.abs(Math.sin(t * 14)) * 0.25
    const put = (dx, dy, dz, size, color) =>
      box3([x + dx * lane.way, dy + hop, lane.z + dz], size, color)
    put(0, 1, 0, [2, 1, 1], '#6b3f2a')
    put(1.2, 1.35, 0, [0.8, 0.8, 0.8], '#54301f')
    put(1.65, 1.15, 0, [0.3, 0.4, 0.55], '#ffb3a7')
    for (const s of [-1, 1]) {
      put(1.3, 1.85, s * 0.55, [0.2, 0.5, 0.2], '#fff3d6')
      put(1.6, 1.5, s * 0.25, [0.12, 0.16, 0.16], '#ffffff')
      put(-0.7, 0.3, s * 0.35, [0.28, 0.7, 0.28], '#54301f')
      put(0.7, 0.3, s * 0.35, [0.28, 0.7, 0.28], '#54301f')
    }
    put(-0.1, 1.55, 0, [0.9, 0.15, 1.1], '#e5383b')
  },
  // The keg. The gold part is the beer you still have.
  keg(run, c, t) {
    const full = clamp(1 - (c.lost + c.spills * 0.8) / (c.total * 0.6), 0.05, 1)
    c.full = (c.full ?? 1) + (full - (c.full ?? 1)) * 0.1
    const spill = run.s - (c.spillAt ?? -9) < 0.4
    const tilt = spill ? Math.sin(t * 25) * 0.15 : 0
    const tall = 1.5,
      lean = [0, 0, tilt]
    // The glass, the beer in it, the foam on top and a handle.
    tube3([0, tall / 2, 0], [1.5, tall, 1.5], '#7f8fb5', 0.3, lean)
    tube3(
      [0, (tall * c.full) / 2, 0],
      [1.58, tall * c.full, 1.58],
      '#ffb01c',
      0.8,
      lean,
    )
    for (const y of [0.08, tall])
      tube3([0, y, 0], [1.72, 0.16, 1.72], '#e8f1ff', 0.6, lean)
    ball3([0, tall + 0.1, 0], [1.6, 0.75, 1.6], '#fffdf2', 0.6)
    ball3([-0.6, tall - 0.05, -0.55], [0.5, 0.75, 0.4], '#fffdf2', 0.6)
    for (const [y, high] of [
      [0.35, 0.2],
      [1.2, 0.2],
    ])
      box3([1.05, y, 0], [0.7, high, 0.26], '#e8f1ff', 0.6)
    box3([1.35, 0.78, 0], [0.2, 1.05, 0.26], '#e8f1ff', 0.6)
    if (spill && run.spillShown !== c.spillAt) {
      run.spillShown = c.spillAt
      burst3(run, [0, 1.8, 0], ['#ffb81f', '#fffbe8'], 16, 6)
    }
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
    const swings = p.state > 2 && p.state < 6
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
    // A miss spins you right round.
    const yaw = p.yaw + (p.state === 5 ? run.clock * 16 : 0)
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
    const t = me ? run.clock : run.s
    const sign = run.world.signs.findLast(([at]) => t > at && t < at + 1.5)
    // Big ones: one glove for every hit they need.
    for (const it of c.shown ?? []) {
      const { g } = it
      const at = spot([it.x, (it.y ?? 0) + g.size * 1.6 + 0.35, it.z])
      if (!at) continue
      if (it.pow) {
        // Only your own hits get a word, right where they landed.
        if (me?.flung[g.i] && g.kind === 'small')
          arcadeText(
            pen,
            brawlWords[(g.i * 5) % 6],
            clamp(at[0], 70, 280),
            Math.max(at[1] - it.age * 30, frame.y + 122),
            24 + 50 * Math.max(0, 0.2 - it.age),
            '#d4ff61',
          )
        continue
      }
      const need = brawlNeed(g, c.members.length)
      const hits = (c.hits[g.i] ?? []).slice()
      // Your own hit shows at once.
      if (me && g.kind === 'big' && me.lit[g.i] && !hits.includes(me.seat))
        hits.push(me.seat)
      const step = need > 4 ? 22 : 32,
        r = step * 0.42
      const y =
        g.kind === 'boss'
          ? frame.y + 52
          : Math.max(at[1], frame.y + (sign ? 122 : 52))
      for (let i = 0; i < need; i++) {
        const x =
          clamp(at[0], 20 + (need * step) / 2, 316 - (need * step) / 2) +
          (i - (need - 1) / 2) * step
        const on = hits[i] != null
        const beat = on ? 1 : 1 + 0.12 * Math.sin(t * 9)
        pen.fillStyle = '#100f1a'
        circleAt(pen, x, y, r * beat + 3)
        pen.fillStyle = on ? looks[hits[i]].color : '#ffffff'
        circleAt(pen, x, y, r * beat)
        circleAt(pen, x - r * 0.95, y + r * 0.1, r * 0.42)
        if (!on) {
          pen.fillStyle = '#4b4560'
          circleAt(pen, x, y, r * beat - 3)
        }
      }
    }
    // One hit in: the marker wears the colour of whoever still has to swing.
    for (const { g, x, y, z, pow } of c.shown ?? []) {
      if (pow || g.kind !== 'big') continue
      const done = (c.hits[g.i] ?? []).slice()
      if (me?.lit[g.i]) done.push(me.seat)
      if (!done.length) continue
      const left = c.members
        .map((m) => m.p)
        .filter((q) => !done.includes(q.seat))
        .sort(
          (a, b) =>
            !!b.me - !!a.me ||
            Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z),
        )
      const at = spot([x, y + g.size * 0.75, z])
      if (!left.length || !at) continue
      const name = left[0].me ? 'FINISH HIM!' : looks[left[0].seat].name + '!'
      arcadeText(
        pen,
        name.toUpperCase(),
        clamp(at[0], 80, 280),
        clamp(at[1], frame.y + 118, frame.y + frame.h - 40),
        26 + 3 * Math.sin(t * 9),
        looks[left[0].seat].color,
      )
    }
    if (me && t < 2.6) {
      const at = spot([me.x, me.y + 2.1, me.z])
      const hop = Math.sin(t * 12) * 4
      if (at) arcadeText(pen, 'YOU ▼', at[0], at[1] + hop, 20, '#ffffff')
    }
    // Who has been doing the work.
    c.members.forEach(({ p }, i) => {
      const x = 344,
        y = frame.y + 56 + i * 24
      pen.fillStyle = p.me ? '#ffffff' : '#100f1a'
      circleAt(pen, x, y, 10)
      pen.fillStyle = looks[p.seat].color
      circleAt(pen, x, y, 8)
      arcadeText(pen, String(p.n), x - 20, y + 6, 15, '#fff')
    })
    // A red arrow for each thief you cannot see.
    if (me && run.done == null)
      for (const { at } of brawlLive(me, run)) {
        const on = spot([at.x, 0.8, at.z])
        if (!on || (on[0] > 8 && on[0] < 352)) continue
        const right = on[0] > 180
        arcadeText(
          pen,
          right ? '▶' : '◀',
          right ? 340 : 20,
          clamp(on[1], 150, 270),
          26 + 4 * Math.sin(t * 10),
          '#ff5f56',
        )
      }
    if (c.call && c.call !== c.heard) {
      c.heard = c.call
      if (run.sounds) tone(c.call.bad ? 98 : 1175, 0.25, 0.035)
    }
    if (run.done != null) return
    // The one big callout: your own blunder, then news, then your crew.
    const fresh = (call, now) => call && now - call.at < 0.9 && call
    const mine = me && fresh(me.call, t)
    const news = sign && { text: sign[1], at: sign[0], sign: true }
    const theirs = fresh(c.call, run.s)
    const grab = brawlGrab(c, t, 0.9)
    const help = grab && {
      text:
        grab.who === me?.seat
          ? 'GRABBED! YELL FOR HELP!'
          : 'SAVE ' + looks[grab.who].name.toUpperCase() + '!',
      at: grab.at - 0.9,
      color: '#ff7eb6',
    }
    const call =
      (help && !me?.saved?.[grab.at] && help) ||
      (c.felled && theirs) ||
      (mine?.bad && mine) ||
      news ||
      theirs ||
      mine
    if (!call) return
    const age = (call === theirs ? run.s : t) - call.at
    const size =
      Math.min(34, 560 / call.text.length) + Math.max(0, 0.15 - age) * 120
    const color =
      call.color ?? (call.sign ? '#ffffff' : call.bad ? '#ff7a6b' : '#8df07f')
    arcadeText(pen, call.text, 180, frame.y + 92, size, color)
  },
})
