// Belly Bump. Fat burglars on a round roof, shoving each other off it.
// A charge is a lane: where it starts, which way it goes and when it fires. All
// of that is shared a full second before it fires, so every phone can draw it
// at the real time. Each phone then checks only its own player against it.
const sumoWind = 1,
  sumoDash = 0.45,
  sumoRest = 0.5,
  sumoLong = 5.8,
  sumoReach = 1.2,
  sumoWalk = 4.7,
  sumoEdges = [7.6, 6.5, 5.4, 4.4, 3.5, 2.7, 2, 1.4],
  sumoTimes = [0.2, 0.31, 0.42, 0.52, 0.62, 0.72, 0.82]
const sumoKegSeat = 8 // Outside player seats 0–7.
const sumoTurn = 512 / (Math.PI * 2)
// How far the roof reaches at time t.
const sumoEdge = (world, t) =>
  sumoEdges[world.falls.filter((at) => at <= t).length]
// Lives, dents and the current charge travel together in two whole numbers.
function sumoPack(p, run) {
  const { go } = p
  const spot = (v) => clamp(Math.round((v + 8.2) * 62), 0, 1023)
  const safe = +(run.t < p.safe || p.drop)
  p.n =
    (go?.tick ?? 0) |
    ((go?.turn ?? 0) << 13) |
    (p.lives << 22) |
    (p.dents << 24) |
    (safe << 28)
  p.mask = spot(go?.x ?? 0) | (spot(go?.z ?? 0) << 10) | (p.by << 20)
}
// The newest thing a player's phone has said.
function sumoSaid(p) {
  const [, x, y, state, n, mask, z] = p.trail.at(-1) ?? p.first
  return {
    x: x / 100,
    y: y / 100,
    z: z / 100,
    out: state === 4,
    tick: n & 8191,
    turn: ((n >> 13) & 511) / sumoTurn,
    lives: (n >> 22) & 3,
    dents: (n >> 24) & 15,
    safe: (n >> 28) & 1,
    fromX: (mask & 1023) / 62 - 8.2,
    fromZ: ((mask >> 10) & 1023) / 62 - 8.2,
    by: (mask >> 20) & 15,
  }
}
// The charge somebody is busy with, or null. It stops at the edge of the roof.
function sumoCharge(run, q) {
  const said = sumoSaid(q)
  if (!said.tick || said.out) return null
  const at = said.tick / 60 + sumoWind
  if (run.t > at + sumoDash + 1.5) return null
  const x = said.fromX,
    z = said.fromZ,
    dx = Math.sin(said.turn),
    dz = Math.cos(said.turn)
  const edge = sumoEdge(run.world, at + sumoDash) - 0.4
  const along = x * dx + z * dz
  const room = along * along - (x * x + z * z - edge * edge)
  const long = room < 0 ? 0.3 : clamp(Math.sqrt(room) - along, 0.3, sumoLong)
  return {
    key: q.seat * 10000 + said.tick,
    seat: q.seat,
    team: q.team,
    turn: said.turn,
    wind: sumoWind,
    took: sumoDash,
    r: sumoReach,
    ...{ at, x, z, dx, dz, long },
  }
}
// How far along its lane a charge is at time t.
function sumoGone(d, t) {
  const share = clamp((t - d.at) / d.took, 0, 1)
  return d.long * (d.keg ? share : 1 - (1 - share) ** 1.6)
}
const sumoHere = (run, q) => !run.away.includes(q.seat) && q.state !== 4
const sumoRivals = (run, p) =>
  run.players.filter((q) => q !== p && sumoHere(run, q))
// Every charge and keg that this player should worry about.
function sumoDangers(run, p) {
  const kegs = run.world.kegs.filter(
    (d) => run.t > d.at - d.wind && run.t < d.at + d.took,
  )
  const charges = sumoRivals(run, p).map((q) => sumoCharge(run, q))
  return [...kegs, ...charges.filter(Boolean)]
}
// Where somebody is right now. A charge is known ahead of time, so it is shown
// at the real moment. Everything else about others is a beat old.
function sumoSpot(run, q) {
  const d = q.ghost && sumoCharge(run, q)
  if (d && run.t > d.at - d.wind && run.s < d.at + d.took + 0.1) {
    const gone = sumoGone(d, run.t)
    return { x: d.x + d.dx * gone, y: 0, z: d.z + d.dz * gone, d }
  }
  return { x: q.x, y: q.y, z: q.z, d: null }
}
// How far a spot is from the middle of a lane, and how far along it.
function sumoOff(d, x, z) {
  const along = (x - d.x) * d.dx + (z - d.z) * d.dz
  const side = (x - d.x) * d.dz - (z - d.z) * d.dx
  const past = along - clamp(along, 0, d.long)
  return { along, side, far: Math.hypot(side, past) }
}
// The place on the roof under the mouse.
function sumoMouse(run, look) {
  if (!run.sumoCam) return null
  const { eye, look: to } = run.sumoCam
  const nx =
    (((look[0] / 1.5 + 0.5) * arcadeW + run.pad) / (arcadeW + 2 * run.pad)) *
      2 -
    1
  const ny = 1 - ((0.4 - look[1]) / 0.65) * 2
  const ahead = unit3(minus3(to, eye)),
    right = unit3(cross3([0, 1, 0], ahead)),
    up = cross3(ahead, right)
  const tall = Math.tan(0.46),
    wide = (tall * (arcadeW + 2 * run.pad)) / arcadeH
  const ray = ahead.map((v, i) => v + right[i] * nx * wide + up[i] * ny * tall)
  if (ray[1] > -0.05) return null
  const far = -eye[1] / ray[1]
  return [eye[0] + ray[0] * far, eye[2] + ray[2] * far]
}
const sumoOofs = ['OOF!', 'BOING!', 'RIGHT IN THE GUT!', 'BLUBBERED!']
const sumoYays = ['BOOF!', 'BELLY FLOP!', 'WIDE LOAD!', 'GET BENT!']
arcade.push({
  name: 'Belly Bump',
  how: 'Charge rivals off the roof before they do it to you. The more dents you have, the further you fly. Puff up as you get hit to brace.',
  button: 'LEFT moves · RIGHT bumps',
  pc: 'WASD moves · mouse aims · click bumps',
  roast: 'spent the night falling off a roof.',
  stand: true,
  duel: true,
  three: true,
  stick: 'left',
  right: 'BUMP',
  thumb: 'MOVE',
  aim: true,
  unit: 100,
  sky: '#33265e',
  reach: 120,
  make(random, secs) {
    const falls = sumoTimes.map((share) => share * secs)
    // Runaway kegs keep a careful pair from waiting all night.
    const kegs = []
    const pace = Math.max(0.3, secs / 75)
    for (let at = 0.2 * secs, i = 0; at < secs - 1; i++) {
      const turn = random() * 6.283,
        dx = Math.sin(turn),
        dz = Math.cos(turn)
      const edge = sumoEdges[falls.filter((f) => f <= at).length]
      const off = between(random, -0.4, 0.4) * edge
      const from = edge + 2.5
      kegs.push({
        key: 90000 + i,
        keg: true,
        seat: sumoKegSeat,
        team: -1,
        wind: 1.7,
        took: (from * 2) / 10,
        long: from * 2,
        r: 1.25,
        x: dz * off - dx * from,
        z: -dx * off - dz * from,
        ...{ at, turn, dx, dz },
      })
      at += Math.max(1.3, (6 - i * 0.5) * pace)
    }
    return { falls, kegs, warn: Math.min(3, secs * 0.05) }
  },
  init(p, run) {
    // Each crew starts on its own half.
    const turn = (p.team + (p.idx + 0.5) / p.size) * Math.PI
    p.x = Math.sin(turn) * 4.7
    p.z = Math.cos(turn) * 4.7
    p.fx = -Math.sin(turn)
    p.fz = -Math.cos(turn)
    p.yaw = turn + Math.PI
    Object.assign(p, { vx: 0, vz: 0, vy: 0, kx: 0, kz: 0 })
    Object.assign(p, { dents: 0, by: sumoKegSeat, bumpedAt: -9, safe: 0 })
    Object.assign(p, { go: null, fall: false, drop: false })
    Object.assign(p, { met: {}, saw: {}, kos: 0, wish: -9, lookAt: -9 })
    p.nextGo = 2.5 + p.random() * 2.5
    sumoPack(p, run)
  },
  livesOf: (p) => (p.n >> 22) & 3,
  step(p, run, dt, input) {
    this.move(p, run, dt, input)
    if (p.state !== 4 && !p.fall && !p.drop) this.meet(p, run)
    this.gloat(p, run)
    sumoPack(p, run)
  },
  move(p, run, dt, input) {
    const say = (text, bad) => (p.call = { text, bad, at: run.t })
    const { t } = run
    const edge = sumoEdge(run.world, t)
    if (run.spots.length && !p.fall) takeMugs(p, run, 1.2)
    // A thumb counts the moment it lands, not when it lifts.
    let tap = input.taps > 0
    if (input.aimer && input.aimer.since !== p.thumb) {
      p.thumb = input.aimer.since
      p.thumbAt = t
      tap = true
    } else if (t - (p.thumbAt ?? -9) < 0.45) tap = false
    if (tap) p.wish = t
    // Gone over the edge.
    if (p.fall) {
      p.vy -= 26 * dt
      p.y += p.vy * dt
      p.x += p.vx * dt
      p.z += p.vz * dt
      if (p.y > -7) return
      if (t - p.bumpedAt > 4) p.by = sumoKegSeat
      loseLife(p, run)
      p.fall = false
      p.dents = 0
      if (!p.lives) return
      say(p.lives > 1 ? 'TWO LEFT' : 'LAST LIFE!', true)
      const far = Math.hypot(p.x, p.z) || 1
      const back = sumoEdge(run.world, t + 3) * 0.62
      p.x *= back / far
      p.z *= back / far
      p.y = 13
      p.drop = true
      p.vx = p.vz = p.kx = p.kz = 0
      return
    }
    const size = Math.max(1, Math.hypot(input.mx ?? 0, input.mz ?? 0))
    const mx = (input.mx ?? 0) / size,
      mz = (input.mz ?? 0) / size
    if (Math.hypot(mx, mz) > 0.2) {
      const far = Math.hypot(mx, mz)
      p.fx = mx / far
      p.fz = mz / far
    }
    // A mouse that moved lately does the aiming.
    if (p.me && input.look) {
      const said = input.look.join()
      if (said !== p.lookWas) p.lookAt = t
      p.lookWas = said
      const spot = t - p.lookAt < 4 && sumoMouse(run, input.look)
      const far = spot && Math.hypot(spot[0] - p.x, spot[1] - p.z)
      if (far > 0.3) {
        p.fx = (spot[0] - p.x) / far
        p.fz = (spot[1] - p.z) / far
      }
    }
    if (p.drop) {
      p.y = Math.max(0, p.y - 9 * dt)
      p.x += mx * 3 * dt
      p.z += mz * 3 * dt
      const far = Math.hypot(p.x, p.z)
      const most = sumoEdge(run.world, t + 1.5) * 0.75
      if (far > most) {
        p.x *= most / far
        p.z *= most / far
      }
      if (p.y) return
      p.drop = false
      p.vy = 0
      p.safe = t + 1.6
      if (p.me) {
        tone(90, 0.2, 0.06)
        run.shake = Math.max(run.shake, 0.4)
      }
    }
    const { go } = p
    const since = go ? t - go.tick / 60 : 99
    if (go && since < sumoWind + sumoDash) {
      // Rooted while puffing up, then off down the lane.
      const d = sumoCharge(run, p)
      if (d && d.key % 10000 === go.tick) {
        const gone = sumoGone(d, t)
        p.x = d.x + d.dx * gone
        p.z = d.z + d.dz * gone
      }
      p.vx = p.vz = 0
      p.fx = Math.sin(go.turn / sumoTurn)
      p.fz = Math.cos(go.turn / sumoTurn)
      if (since >= sumoWind && !go.loud) {
        go.loud = true
        if (p.me) tone(330, 0.12, 0.06)
      }
    } else {
      if (go) {
        p.go = null
        p.tired = t + sumoRest
      }
      const shoved = Math.hypot(p.kx, p.kz)
      const free = t >= (p.tired ?? 0) ? 1 : 0.15
      const grip = shoved > 3 || p.y > 0 ? 0.25 : 1
      const ease = Math.min(1, 11 * dt)
      p.vx += (mx * sumoWalk * free * grip - p.vx) * ease
      p.vz += (mz * sumoWalk * free * grip - p.vz) * ease
      const fade = Math.exp(-2.2 * dt)
      p.kx *= fade
      p.kz *= fade
      if (shoved < 0.6) p.kx = p.kz = 0
      p.x += (p.vx + p.kx) * dt
      p.z += (p.vz + p.kz) * dt
      p.vy -= 24 * dt
      p.y = Math.max(0, p.y + p.vy * dt)
      if (!p.y) p.vy = 0
      this.lean(p, run, dt)
      if (t - p.wish < 0.25 && free === 1 && !p.y && shoved < 3)
        this.puff(p, run)
    }
    const far = Math.hypot(p.x, p.z)
    if (p.y > 0.05 || far < edge + 0.12) return
    p.fall = true
    p.go = null
    p.vx = p.vx + p.kx + (p.x / far) * 1.5
    p.vz = p.vz + p.kz + (p.z / far) * 1.5
    p.vy = 2
    say('TIMBER!', true)
    if (p.me) {
      tone(420, 0.15, 0.04)
      tone(210, 0.5, 0.05)
    }
  },
  // Two bellies can't share a spot. Each phone moves only its own.
  lean(p, run, dt) {
    if (run.t < p.safe) return
    for (const q of sumoRivals(run, p)) {
      const at = sumoSpot(run, q)
      if (Math.abs(at.y - p.y) > 1 || at.d) continue
      const dx = p.x - at.x,
        dz = p.z - at.z,
        far = Math.hypot(dx, dz) || 0.01
      if (far > 1.25) continue
      const push = (1.25 - far) * (q.team === p.team ? 5 : 9) * dt
      p.x += (dx / far) * push
      p.z += (dz / far) * push
    }
  },
  // Pick a lane. It leans a little toward the nearest rival in front of you.
  puff(p, run) {
    let turn = Math.atan2(p.fx, p.fz),
      best = 0.45
    for (const q of sumoRivals(run, p)) {
      if (q.team === p.team) continue
      const at = sumoSpot(run, q)
      const dx = at.x - p.x,
        dz = at.z - p.z
      if (Math.hypot(dx, dz) > sumoLong + 1.5 || at.y < -0.5) continue
      const to = Math.atan2(dx, dz)
      const off = Math.abs(Math.atan2(Math.sin(to - turn), Math.cos(to - turn)))
      if (off < best) {
        best = off
        p.aimed = to
      }
    }
    if (best < 0.45) turn = p.aimed
    p.wish = -9
    p.kx = p.kz = 0
    p.go = {
      tick: Math.max(1, Math.round(run.t * 60)),
      turn: Math.round(turn * sumoTurn) & 511,
      x: p.x,
      z: p.z,
    }
    if (p.me) {
      tone(196, 0.25, 0.04)
      tone(262, 0.4, 0.03)
    }
  },
  // Has a belly or a keg just run into this player?
  meet(p, run) {
    const { t } = run
    const say = (text, bad) => (p.call = { text, bad, at: t })
    if (t < p.safe) return
    for (const d of sumoDangers(run, p)) {
      if (t < d.at || t > d.at + d.took || p.met[d.key] || p.y > 1.2) continue
      const was = sumoGone(d, t - tickRate),
        now = sumoGone(d, t)
      const { along, side } = sumoOff(d, p.x, p.z)
      const near = clamp(along, was, now)
      if (Math.hypot(along - near, side) > d.r) continue
      p.met[d.key] = true
      const mate = d.team === p.team
      const since = p.go ? t - p.go.tick / 60 : 99
      const braced = since < sumoWind + sumoDash
      // Mostly down the lane, and a bit off to the side you stood on.
      const slip = clamp(side / d.r, -1, 1) * 0.5
      const far = Math.hypot(1, slip)
      const kx = (d.dx + d.dz * slip) / far,
        kz = (d.dz - d.dx * slip) / far
      let force = mate ? 3.5 : 8 + 2.7 * p.dents
      if (braced && !mate) force *= 0.45
      if (mate && braced) continue
      p.kx = kx * force
      p.kz = kz * force
      p.vx = p.vz = 0
      p.vy = mate ? 2.5 : braced ? 3 : 5 + Math.min(4, p.dents * 0.6)
      p.y = Math.max(p.y, 0.06)
      p.go = null
      if (mate) {
        say('OI! SAME TEAM!', true)
        if (p.me) tone(210, 0.12, 0.05)
        continue
      }
      p.dents = Math.min(15, p.dents + 1)
      p.by = d.seat
      p.bumpedAt = t
      p.tired = t + (braced ? 0.15 : 0.35)
      say(
        braced ? 'BRACED!' : d.keg ? 'KEGGED!' : sumoOofs[p.dents % 4],
        !braced,
      )
      if (!p.me) continue
      buzz(braced ? 30 : 70)
      tone(braced ? 300 : 95, 0.2, 0.08)
      run.shake = Math.max(run.shake, braced ? 0.4 : 0.9)
    }
  },
  // Did somebody else's phone say that you got them?
  gloat(p, run) {
    for (const q of run.players) {
      if (q === p || q.team === p.team) continue
      const { dents, lives, by } = sumoSaid(q)
      const was = p.saw[q.seat] ?? { dents: 0, lives: standLives }
      p.saw[q.seat] = { dents, lives }
      if (by !== p.seat) continue
      const say = (text) => {
        good(p, 99)
        p.popAt = 9
        p.call = { text, at: run.t }
      }
      if (lives < was.lives) {
        say('OFF YOU GO!')
        if (++p.kos < 3 && p.mugs) grabMug(p)
      } else if (dents > was.dents) say(sumoYays[(dents + p.seat) % 4])
    }
  },
  guest(p, run) {
    const { t } = run
    if (p.fall || p.go) return {}
    const smart = p.skill > 0
    const far = Math.hypot(p.x, p.z) || 1
    const edge = sumoEdge(run.world, t + (smart ? 2 : 0))
    const go = (x, z, speed = 1) => {
      const dx = x - p.x,
        dz = z - p.z,
        off = Math.hypot(dx, dz) || 1
      const pace = Math.min(speed, off * 1.5)
      return { mx: (dx / off) * pace, mz: (dz / off) * pace }
    }
    if (p.drop) return go(0, 0)
    for (const d of sumoDangers(run, p)) {
      if (d.team === p.team || p.met[d.key]) continue
      const { side, far: off } = sumoOff(d, p.x, p.z)
      if (off > d.r + 0.3 || t > d.at + d.took) continue
      if (t < d.at - d.wind + 0.75 - 0.3 * p.skill) continue
      // Nobody keeps their wits about them for ever.
      const luck = (p.plan[d.key] ??= p.random())
      if (luck > 0.15 + p.skill * (0.82 - (0.3 * t) / run.secs)) continue
      if (luck < 0.12 && d.at - t < 0.35) return { taps: 1 }
      let way = Math.sign(side) || 1
      if (Math.hypot(p.x + d.dz * way, p.z - d.dx * way) > edge - 0.3)
        way = -way
      return { mx: d.dz * way, mz: -d.dx * way }
    }
    if (smart && far > edge - 0.8) return go(0, 0)
    if (!smart) {
      // This one has had a few and just wanders about.
      if (t > (p.strayAt ?? 0)) {
        const turn = p.random() * 6.283
        const out = Math.sqrt(p.random()) * (edge + 0.9)
        p.stray = [Math.sin(turn) * out, Math.cos(turn) * out]
        p.strayAt = t + 1.5
      }
      const taps = t > p.nextGo ? 1 : 0
      if (taps) p.nextGo = t + 3 + p.random() * 4
      return { ...go(...p.stray, 0.7), taps }
    }
    let best = null
    for (const q of sumoRivals(run, p)) {
      if (q.team === p.team) continue
      const at = sumoSpot(run, q)
      if (at.y < -0.3) continue
      const dx = at.x - p.x,
        dz = at.z - p.z
      const off = Math.hypot(dx, dz) || 1
      const cost =
        off +
        (sumoSaid(q).safe ? 4 : 0) +
        ((q.seat + p.seat) % 3) -
        sumoSaid(q).dents * 0.5
      if (!best || cost < best.cost) best = { ...at, dx, dz, off, cost }
    }
    if (!best) return go(0, 0)
    if (t > p.nextGo && best.off < 4.8) {
      p.nextGo = t + 1.6 + (1.6 - p.skill) * (0.6 + p.random() * 1.6)
      return { mx: best.dx / best.off, mz: best.dz / best.off, taps: 1 }
    }
    // Come at them from the middle, so that they have the drop behind them.
    const rim = Math.hypot(best.x, best.z) || 1
    const lead = Math.min(3.2, rim + 1)
    const sway = Math.sin(t * 0.9 + p.seat * 2) * 1.6
    let x = best.x - (best.x / rim) * lead + (best.z / rim) * sway,
      z = best.z - (best.z / rim) * lead - (best.x / rim) * sway
    // They circle a while before they dare, and they like elbow room.
    if (t < 3) {
      const turn = Math.atan2(p.x, p.z) + 0.4
      x = Math.sin(turn) * 4.7
      z = Math.cos(turn) * 4.7
    }
    for (const q of sumoRivals(run, p)) {
      const dx = p.x - q.x,
        dz = p.z - q.z,
        off = Math.hypot(dx, dz) || 1
      if (off > 2.6) continue
      x += (dx / off) * (2.6 - off) * 1.5
      z += (dz / off) * (2.6 - off) * 1.5
    }
    return go(x, z, 0.8)
  },
  crew() {},
  mugSpots: (world, random) =>
    [0.12, 0.35, 0.58].map((share) => {
      const secs = world.falls[0] / sumoTimes[0]
      const turn = random() * 6.283
      const from = share * secs
      const far = sumoEdge(world, from + 9) * 0.7
      return {
        from,
        to: from + 9,
        x: Math.sin(turn) * far,
        z: Math.cos(turn) * far,
      }
    }),
  // High up behind the ring. It leans toward you and moves in as the roof goes.
  view(lead, run) {
    const mine = run.focus >= 0
    const wide = (arcadeW + 2 * run.pad) / (mine ? arcadeH : 209)
    const want = sumoEdge(run.world, run.t)
    run.rim ??= want
    run.rim += (want - run.rim) * Math.min(1, 0.03 * run.beat60)
    const room = Math.max(3.4, run.rim) + 0.9
    const far = Math.max(room / (0.495 * wide), room * (mine ? 1.72 : 1.55))
    run.lean ??= [0, 0]
    const up = mine && lead.state !== 4 && !lead.fall
    const to = up ? [lead.x * 0.16, lead.z * 0.16] : [0, 0]
    run.lean = run.lean.map((v, i) => v + (to[i] - v) * 0.06 * run.beat60)
    const [x, z] = run.lean
    const eye = [x, far * 0.8, z - far * 0.6 - 0.4]
    const look = [x, 0, z - 0.4]
    run.sumoCam = { eye: eye.slice(), look }
    return [eye, look]
  },
  scene(run) {
    sumoTown()
    sumoRoof(run)
    if (run.focus < 0 || run.players[run.focus].mugs) spots3(run)
    sumoLanes(run)
    for (const q of run.players)
      if (sumoHere(run, q)) sumoMan(run, q, run.looks?.[q.seat])
  },
  // Rivals are on this roof too, so the scene has drawn everybody already.
  body: () => null,
  hud(pen, run, c, frame, looks, spot, me) {
    run.looks = looks
    const { t } = run
    // A TV has room for news beside the roof.
    const y = frame.y - 6,
      newsX = me ? 180 : 180 + run.pad * 1.1
    const name = (seat) => looks[seat].name.toUpperCase()
    const heat = (dents) =>
      dents < 2 ? '#ffffff' : dents < 4 ? '#ffd068' : '#ff7a6b'
    const taken = []
    for (const q of run.players) {
      const at = sumoHere(run, q) && q.spot3 && spot(q.spot3)
      if (!at) continue
      if (q === me) {
        arcadeText(pen, 'YOU', at[0], at[1], 15, '#ffffff')
        continue
      }
      // In a pile-up only one name stays readable.
      if (
        taken.some(
          (s) => Math.abs(s[0] - at[0]) < 38 && Math.abs(s[1] - at[1]) < 14,
        )
      )
        continue
      taken.push(at)
      const dents = (q.n >> 24) & 15
      const size = clamp(230 / at[2], 11, 17)
      const tint = crewColors[q.team]
      arcadeText(pen, looks[q.seat].name, at[0], at[1], size, tint)
      if (dents)
        arcadeText(
          pen,
          dents * 25 + '%',
          at[0],
          at[1] - size,
          size,
          heat(dents),
        )
    }
    // Who knocked whom off.
    for (const q of run.players) {
      const lives = run.lives(q)
      if (lives < (q.livesWas ?? standLives) && c.team === (me?.team ?? 0)) {
        const by = (q.mask >> 20) & 15
        const text = run.players[by]
          ? `${name(by)} BUMPED ${name(q.seat)} OFF`
          : t - (q.bumpedAt ?? 0) < 4 && by === sumoKegSeat
            ? `A KEG GOT ${name(q.seat)}`
            : `${name(q.seat)} FELL OFF`
        run.news = { text, at: t, team: run.players[by]?.team ?? q.team }
      }
      if (c.team === (me?.team ?? 0)) q.livesWas = lives
    }
    const { news } = run
    if (news && t - news.at < 2.4)
      arcadeText(pen, news.text, newsX, y + 66, 17, crewColors[news.team])
    else {
      const next = run.world.falls.find((at) => at > t)
      const keg = run.world.kegs.find((d) => t > d.at - d.wind && t < d.at)
      const sign =
        t < 3
          ? 'BUMP THEM OFF THE ROOF!'
          : next - t < run.world.warn
            ? 'THE EDGE IS GOING!'
            : keg
              ? 'RUNAWAY KEG!'
              : ''
      if (sign && run.ended == null)
        arcadeText(pen, sign, newsX, y + 66, 19, '#ffd068')
    }
    if (run.ended != null && run.winner >= 0)
      arcadeText(
        pen,
        me?.seat === run.winner
          ? 'YOU RULE THE ROOF!'
          : 'KING ' + name(run.winner),
        180,
        y + 100,
        32,
        '#8df07f',
      )
    if (!me) return
    const call = me.call
    const age = call ? t - call.at : 9
    if (age < 0.9 && run.ended == null)
      arcadeText(
        pen,
        call.text,
        180,
        114 - age * 22,
        27 + Math.max(0, 0.14 - age) * 130,
        call.bad ? '#ff7a6b' : '#8df07f',
      )
    if (me.state === 4 && run.ended == null)
      arcadeText(pen, 'YOU ARE PAVEMENT', 180, 384, 24, '#c9c2dd')
    else if (me.state !== 4) {
      arcadeText(pen, 'DENTED', 180, 388, 12, '#c9c2dd')
      const size = me.dents > 3 ? 26 + Math.sin(run.clock * 14) * 2 : 24
      arcadeText(pen, me.dents * 25 + '%', 180, 411, size, heat(me.dents))
    }
  },
})
// Roofs far below, always the same.
function sumoTown() {
  const colors = ['#4a3a7c', '#5b3f78', '#3d3f7a', '#6a4470']
  box3([0, -31, 0], [7, 26, 7], '#57407a', 2)
  box3([0, -17.7, 0], [7.6, 0.8, 7.6], '#8a63a0')
  tube3([0, -9, 0], [1.6, 17, 1.6], '#6d5a92')
  tube3([0, -0.95, 0], [2.6, 0.7, 2.6], '#4b3a70')
  for (let i = -3; i < 4; i++)
    for (let j = -2; j < 6; j++) {
      if (!i && !j) continue
      const n = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758) % 1
      const tall = 16 + n * 22
      box3(
        [i * 15 + n * 4, -44 + tall / 2, j * 15],
        [9.5, tall, 9.5],
        colors[(i + j * 3 + 90) % 4],
        2,
      )
    }
}
// Rings of tiles. A ring flashes, then drops tile by tile.
function sumoRoof(run) {
  const { t, world } = run
  const inner = sumoEdges.at(-1)
  tube3([0, -0.25, 0], [inner * 2, 0.5, inner * 2], '#e8d7b0')
  tube3([0, -0.22, 0], [1.1, 0.5, 1.1], '#c8553d')
  world.falls.forEach((at, i) => {
    if (t > at + 1.6) return
    const wide = sumoEdges[i] - sumoEdges[i + 1],
      mid = (sumoEdges[i] + sumoEdges[i + 1]) / 2
    const count = Math.round((mid * 6.283) / 1.35)
    const left = at - t
    const warns = left < world.warn && left > 0
    const lit = warns && Math.sin(run.clock * (left < 1 ? 26 : 13)) > 0
    for (let j = 0; j < count; j++) {
      const turn = (j / count) * 6.283
      const slip = Math.max(0, t - at - ((j * 7) % 5) * 0.05)
      const y = -9 * slip * slip - (j % 2) * 0.012
      let color = (i + j) % 2 ? '#d9c49a' : '#e8d7b0'
      if (i === 0) color = j % 2 ? '#c8553d' : '#f4ead2'
      if (warns) color = lit ? '#ff5a3c' : '#b98a6a'
      const shake = warns && left < 1 ? Math.sin(run.clock * 50 + j) * 0.04 : 0
      box3(
        [Math.sin(turn) * mid, y - 0.25 + shake, Math.cos(turn) * mid],
        [(sumoEdges[i] * 6.283) / count, 0.5, wide],
        color,
        lit ? 0.8 : 0,
        [turn, slip * (2 + (j % 3)), 0],
      )
    }
  })
}
// The lanes, which fill up as the charge does.
function sumoLanes(run) {
  const { t } = run
  const lane = (d, color, lift) => {
    const flat = (from, to, wide, up, ink, shine = 0.6) => {
      if (to - from < 0.05) return
      const mid = (from + to) / 2
      box3(
        [d.x + d.dx * mid, up, d.z + d.dz * mid],
        [wide, 0.02, to - from],
        ink,
        shine,
        [d.turn, 0, 0],
      )
    }
    const share = clamp((t - d.at + d.wind) / d.wind, 0, 1)
    const wide = d.r * 1.5
    const [from, to] = d.keg ? [2.5, d.long - 2.5] : [0, d.long]
    flat(from, to, wide, 0.03 + lift, '#5a2436', 0.3)
    flat(from, from + (to - from) * share, wide - 0.24, 0.05 + lift, color)
    // Arrowheads point the way.
    for (let far = from + 0.9; far < to; far += 1.5)
      for (const side of [-1, 1])
        box3(
          [
            d.x + d.dx * far + d.dz * side * 0.27,
            0.07 + lift,
            d.z + d.dz * far - d.dx * side * 0.27,
          ],
          [0.17, 0.02, 0.8],
          '#ffffff',
          0.9,
          [d.turn - side * 0.75, 0, 0],
        )
  }
  const me = run.players[run.focus]
  for (const q of run.players) {
    const d = sumoHere(run, q) && sumoCharge(run, q)
    if (!d || t < d.at - d.wind || t > d.at + d.took) continue
    const foe = me && q.team !== me.team
    lane(d, foe ? '#ff4a3a' : crewColors[q.team], q.seat * 0.003)
  }
  for (const d of run.world.kegs) {
    if (t < d.at - d.wind || t > d.at + d.took + 0.6) continue
    if (t < d.at) lane(d, '#ff9a2e', 0.024)
    const over = Math.max(0, t - d.at - d.took)
    const gone = sumoGone(d, t) + over * 10
    const rim = gone > d.long - 2.2 ? Math.max(0, gone - d.long + 2.2) : 0
    const at = [d.x + d.dx * gone, 0.95 - rim * rim * 0.5, d.z + d.dz * gone]
    // A tube stands up, so tip it over and turn it across the lane.
    const turn = [d.turn + Math.PI / 2, Math.PI / 2, 0]
    tube3(at, [1.9, 2.1, 1.9], '#a8632f', 0.1, turn)
    for (const side of [-0.7, 0.7])
      tube3(
        [at[0] + d.dz * side, at[1], at[2] - d.dx * side],
        [2, 0.2, 2],
        '#e2e6ee',
        0.4,
        turn,
      )
    box3(at, [2.25, 0.3, 1.6], '#ffd068', 0.4, [d.turn, gone / 0.95, 0])
  }
}
// One very large burglar.
function sumoMan(run, q, look = { color: '#c9c2dd', team: q.team }) {
  const { t } = run
  const now = sumoSpot(run, q)
  // Switching between the replay and a known charge must not look like a jump.
  if (!!now.d !== !!q.wasD && q.spotWas) {
    q.slipX = q.spotWas.x - now.x
    q.slipZ = q.spotWas.z - now.z
    if (Math.hypot(q.slipX, q.slipZ) > 5) q.slipX = q.slipZ = 0
  }
  q.wasD = now.d
  const keep = Math.max(0, 1 - 0.15 * run.beat60)
  q.slipX = (q.slipX ?? 0) * keep
  q.slipZ = (q.slipZ ?? 0) * keep
  const x = now.x + q.slipX,
    z = now.z + q.slipZ,
    y = now.y
  const dx = x - (q.spotWas?.x ?? x),
    dz = z - (q.spotWas?.z ?? z)
  q.spotWas = { x, z }
  q.spot3 = [x, y + 2.3, z]
  const d = sumoCharge(run, q)
  const busy = d && t < d.at + d.took && t > d.at - d.wind
  let want = q.yaw
  if (busy) want = d.turn
  else if (!q.ghost) want = Math.atan2(q.fx, q.fz)
  else if (Math.hypot(dx, dz) > 0.02 * run.beat60 && y < 0.1)
    want = Math.atan2(dx, dz)
  const off = Math.atan2(Math.sin(want - q.yaw), Math.cos(want - q.yaw))
  q.yaw += off * Math.min(1, 0.25 * run.beat60)
  const dents = (q.n >> 24) & 15
  if (dents > (q.dentsWas ?? 0))
    burst3(run, [x, y + 1, z], ['#ffffff', '#ffd068', look.color], 14, 7)
  q.dentsWas = dents
  // Blinks while nobody can touch it.
  const safe = (q.n >> 28) & 1
  if (safe && y < 0.5 && Math.sin(run.clock * 24) > 0.45) return
  const share = busy ? clamp((t - d.at + d.wind) / d.wind, 0, 1) : 0
  const rush = busy && t > d.at
  const puff = rush
    ? 1.25
    : 1 + share * 0.42 + (share && Math.sin(t * 40) * 0.02)
  const tumble =
    y > 0.15 && !safe ? run.clock * 9 : y < -0.1 ? run.clock * 7 : 0
  const pitch = rush ? 0.45 : tumble ? -tumble : -share * 0.22
  const turn = [q.yaw, pitch, 0]
  const S = 1.25
  const put = (shape, at, size, color, shine = 0) => {
    // It tumbles round its belly, not its feet.
    const [a, b, c] = spin3([at[0] * S, (at[1] - 0.75) * S, at[2] * S], ...turn)
    put3(
      shape,
      [x + a, y + b + 0.75 * S, z + c],
      size.map((v) => v * S),
      color,
      shine,
      turn,
    )
  }
  if (Math.hypot(x, z) < sumoEdge(run.world, t) && y > -0.1) {
    const ring = q.me ? '#ffffff' : crewColors[q.team]
    tube3([x, 0.095, z], [1.75, 0.02, 1.75], ring, 0.7)
    tube3([x, 0.11, z], [1.42, 0.02, 1.42], '#3a2b4e', 0.3)
    // Which way your belly points.
    if (q.me && !busy)
      for (const side of [-1, 1]) {
        const s = Math.sin(q.yaw),
          c = Math.cos(q.yaw)
        box3(
          [x + s * 1.35 + c * side * 0.2, 0.1, z + c * 1.35 - s * side * 0.2],
          [0.16, 0.03, 0.62],
          '#ffffff',
          0.9,
          [q.yaw - side * 0.75, 0, 0],
        )
      }
  }
  const pace = clamp(Math.hypot(dx, dz) * 14, 0, 1)
  const swing = Math.sin(run.clock * 15 + q.seat) * pace
  const skin = look.color
  put('ball', [0, 0.72, 0.05], [1.08 * puff, 0.95 * puff, 1.05 * puff], skin)
  put('tube', [0, 0.42, 0.02], [0.98, 0.24, 0.94], crewColors[q.team], 0.2)
  put('box', [0, 0.32, 0.46], [0.3, 0.4, 0.1], crewColors[q.team], 0.2)
  put('ball', [0, 1.33, 0.04], [0.62, 0.58, 0.58], skin)
  put('tube', [0, 1.38, 0.04], [0.64, 0.17, 0.6], '#191822')
  put('ball', [0, 1.65, -0.05], [0.3, 0.22, 0.3], '#191822')
  for (const side of [-1, 1]) {
    put('ball', [side * 0.14, 1.38, 0.31], [0.15, 0.15, 0.1], '#ffffff', 0.5)
    put(
      'ball',
      [
        side * 0.3,
        0.13 + Math.max(0, swing * side) * 0.18,
        swing * side * 0.25,
      ],
      [0.34, 0.28, 0.46],
      '#191822',
    )
    const back = rush ? -0.45 : 0.1 - swing * side * 0.2
    put(
      'ball',
      [side * (0.56 + 0.2 * (puff - 1)), 0.85, back],
      [0.26, 0.28, 0.5],
      skin,
    )
  }
}
