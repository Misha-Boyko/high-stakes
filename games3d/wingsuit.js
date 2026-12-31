// Wingsuit. Everyone flies at the same speed, so only x and y are free. The
// flight is a list of gates to hit, with a surprise in between, and it ends in
// a rooftop pool.
const windSpeed = 27
const windRoof = -8.2
const windWarn = {
  gust: 'WIND!',
  birds: 'PIGEONS!',
  squeeze: 'SQUEEZE IN!',
  board: 'FIND YOUR HOLE',
  heli: 'IT MOVES!',
  pool: 'POOL! BOMB IT!',
}
// How far along everyone is. The pool brings them to a stop.
function windZ(run, t) {
  const { end } = run.world
  const past = Math.max(0, t - end)
  return Math.min(t, end) * windSpeed + 5 * (1 - Math.exp(-past * 5.4))
}
// The middle of a gate for one player. On a billboard everyone has their own.
function windMid(gate, p, t) {
  if (gate.kind === 'board') {
    const slot = (p.idx + gate.turn) % p.size
    return [(slot - (p.size - 1) / 2) * windWide(p.size), gate.tall[slot], slot]
  }
  const sway = gate.kind === 'heli' ? Math.sin(t * 1.7 + gate.turn) * 2.4 : 0
  return [gate.x + sway, gate.y]
}
const windWide = (size) => (size > 3 ? 4.7 : 5.4)
// How far outside the gate a player is. Zero or less is in.
function windOff(gate, p, t) {
  const [x, y] = windMid(gate, p, t)
  const dx = Math.abs(p.x - x),
    dy = Math.abs(p.y - y)
  if (gate.kind === 'squeeze' || gate.kind === 'pool') return dx - gate.size
  if (gate.kind === 'board')
    return Math.max(dx - windWide(p.size) / 2 + 0.2, dy - 2.2)
  return Math.hypot(dx, dy) - gate.size
}
// Where to fly now. The bots, the demo and the arrow all follow this.
function windAim(p, run, wrong) {
  const gate = run.world.list[p.next]
  if (!gate) return null
  let [x, y] = windMid(gate, p, Math.min(gate.at, run.t + 0.4))
  if (gate.kind === 'squeeze' || gate.kind === 'pool') y = p.y
  if (wrong) return [x > 0 ? x - 7 : x + 7, y > 0 ? y - 5 : y + 5]
  const flock = run.world.flocks.find((f) => f.at > run.t && f.at < gate.at)
  if (flock) {
    // Go round the pigeons on the nearer side.
    const side = p.y > flock.y ? 1 : -1
    y = flock.y + side * 3.9
    x = p.x + (x - p.x) * 0.5
    return [x, y, Math.hypot(p.x - flock.x, p.y - flock.y) < 3.3]
  }
  return [x, y]
}
const windGust = (run, t) =>
  run.world.gusts.find((g) => t > g.from - 1.1 && t < g.to)

arcade.push({
  name: 'Wingsuit',
  how: 'Follow the arrow. Stay close to tow your crew through gates. Split up at the billboard!',
  button: 'DRAG to fly',
  did: 'gates hit',
  roast: 'could not find the hole.',
  three: true,
  stick: 'all',
  linked: true,
  demoSeconds: 24,
  thumb: 'FLY',
  unit: 100,
  make(random, secs) {
    const list = [],
      flocks = [],
      gusts = [],
      events = []
    const end = secs - 1.3
    let x = 0,
      y = 0,
      at = 2.6,
      side = random() < 0.5 ? 1 : -1
    // Each gate is a fair distance from the last, and mostly across the sky.
    const gate = (kind = 'ring', more = {}) => {
      side = Math.abs(x) > 3.5 ? -Math.sign(x) : random() < 0.7 ? -side : side
      x = clamp(x + side * between(random, 3.2, 5.2), -5.5, 5.5)
      y = clamp(y + between(random, -3.4, 3.4), -3.6, 3.8)
      const size = 2.9 - 0.8 * (at / secs)
      list.push({ at, i: list.length, kind, x, y, size, ...more })
    }
    gate()
    at += 1.55
    gate()
    const acts = {
      gust: [
        3.1,
        (k) => {
          const dir = -side
          const from = at + 0.9 * k
          at += 1.65 * k
          gate()
          at += 1.45 * k
          gate()
          gusts.push({ from, to: at, dir })
          events.push({ at: from - 0.9, kind: 'gust', dir })
        },
      ],
      birds: [
        2.5,
        (k) => {
          const [fromX, fromY] = [x, y]
          events.push({ at: at + 0.15, kind: 'birds' })
          const middle = at + 1.25 * k
          at += 2.5 * k
          gate()
          flocks.push({
            at: middle,
            x: (x + fromX) / 2,
            y: clamp((y + fromY) / 2, -2, 2),
          })
        },
      ],
      squeeze: [
        3.6,
        (k) => {
          events.push({ at: at + 0.25, kind: 'squeeze' })
          at += 1.8 * k
          gate('squeeze', { size: 1.8 })
          at += 1.8 * k
          gate()
        },
      ],
      board: [
        3.6,
        (k) => {
          events.push({ at: at + 0.15, kind: 'board' })
          at += 2.05 * k
          const tall = [0, 1, 2, 3].map(() => between(random, -3, 3))
          gate('board', { turn: Math.floor(random() * 12), tall })
          x = 0
          at += 1.55 * k
          gate()
        },
      ],
      heli: [
        3.4,
        (k) => {
          events.push({ at: at + 0.15, kind: 'heli' })
          at += 1.9 * k
          gate('heli', { turn: random() * 6.3 })
          at += 1.5 * k
          gate()
        },
      ],
    }
    const order = Object.values(acts)
      .map((act) => [random(), act])
      .sort((a, b) => a[0] - b[0])
      .map((a) => a[1])
    // Play as many acts as fit, then stretch them to end at the pool.
    const room = end - at - 2.3
    let total = 0
    const chosen = order.filter(([long]) => {
      if (total + long > room) return false
      total += long
      return true
    })
    const stretch = clamp(room / (total || 1), 1, 1.2)
    for (const [, play] of chosen) play(stretch)
    events.push({ at: at + 0.1, kind: 'pool' })
    at = end
    gate('pool', { size: 3.3 })
    return {
      list,
      flocks,
      gusts,
      events,
      end,
      board: list.find((g) => g.kind === 'board'),
    }
  },
  init(p, run) {
    p.x = (p.idx - (p.size - 1) / 2) * 2
    p.y = 0
    p.vx = p.vy = 0
    p.of = run.world.list.length
    p.flock = 0
    p.popAt = 9
  },
  step(p, run, dt, input) {
    const { list, flocks, end } = run.world
    const gate = list[p.next]
    if (run.t > end + 0.02) return
    const free = p.state !== 1
    const mx = free ? (input.mx ?? 0) : 0,
      mz = free ? (input.mz ?? 0) : 0
    const gust = windGust(run, run.t)
    const wind = gust && run.t > gust.from ? gust.dir * 4 : 0
    // Letting go stops sooner than pushing starts, which forgives late thumbs.
    const grip = (m) => Math.min(1, (m ? 7 : 10) * dt)
    p.vx += (mx * 9.5 + wind - p.vx) * grip(mx)
    p.vy += (mz * 8.5 - p.vy) * grip(mz)
    // Close counts: the last moment before a gate nudges you in, if you are
    // flying at all and not pushing away.
    if (mx || mz) p.steered = [run.t, mx, mz]
    // Lifting a thumb to put it down again keeps that help.
    const [when, sx, sy] = p.steered ?? [-9, 0, 0]
    if (gate && free && run.t - when < 0.6 && gate.at - run.t < 0.45) {
      const off = windOff(gate, p, run.t)
      if (off > -0.4 && off < 1.1) {
        const [x, y] = windMid(gate, p, run.t)
        const flat = gate.kind === 'squeeze' || gate.kind === 'pool'
        const dx = x - p.x,
          dy = flat ? 0 : y - p.y
        if (dx * sx + dy * sy > -0.5) {
          const far = Math.hypot(dx, dy) || 1
          p.x += (dx / far) * 2 * dt
          p.y += (dy / far) * 2 * dt
        }
      }
    }
    p.x = clamp(p.x + (p.vx + (p.towX ?? 0)) * dt, -10, 10)
    p.y = clamp(p.y + (p.vy + (p.towY ?? 0)) * dt, -6, 6.5)
    // The last second is a dive.
    const left = end - run.t
    if (left < 1.1) {
      p.dive ??= p.y
      const down = 1 - clamp(left / 1.1, 0, 1)
      p.y = p.dive + (windRoof + 0.1 - p.dive) * down * down
    }
    // Between the towers there is nowhere else to go.
    const walls = list[p.next - 1]
    if (walls?.kind === 'squeeze' && run.t < walls.at + 0.62) {
      const x = clamp(p.x, walls.x - 1.4, walls.x + 1.4)
      p.x += (x - p.x) * Math.min(1, 25 * dt)
    }
    const flock = flocks[p.flock]
    if (flock && run.t >= flock.at) {
      p.flock++
      if (Math.hypot(p.x - flock.x, p.y - flock.y) < 2.5) {
        hurt(p, run, 0.5)
        p.oops = 'PIGEON!'
        p.bad = p.splat = run.t
      }
    }
    if (!gate || run.t < gate.at) return
    p.next++
    if (windOff(gate, p, run.t) <= 0) {
      good(p, gate.i)
      if (gate.kind === 'pool') p.state = 2
      return
    }
    p.streak = 0
    const { kind } = gate
    if (kind === 'ring' || kind === 'heli') {
      p.oops = 'MISSED'
    } else {
      hurt(p, run, kind === 'pool' ? 2 : 0.65)
      const lost =
        kind === 'board' &&
        Array.from({ length: p.size }).some(
          (_, i) => windOff(gate, { ...p, idx: i }, run.t) <= 0,
        )
      p.oops = lost
        ? 'WRONG HOLE!'
        : { squeeze: 'OUCH!', board: 'SPLAT!', pool: 'SPLAT!' }[kind]
    }
    p.bad = run.t
  },
  guest(p, run) {
    const gate = run.world.list[p.next]
    if (!gate) return {}
    const wrong = !guestNails(p, gate.i)
    const aim = windAim(p, run, wrong)
    const flat = gate.kind === 'board' ? 0 : (p.idx - (p.size - 1) / 2) * 0.6
    // Ease off early, as people do once they feel the drift.
    const pull = (to, at, speed) => clamp((to - at - speed * 0.3) * 0.42, -1, 1)
    return { mx: pull(aim[0] + flat, p.x, p.vx), mz: pull(aim[1], p.y, p.vy) }
  },
  crew(c, run, dt) {
    // A billboard requires everyone to take separate lanes. Pay out the
    // line on approach, then reel it in again after the last suit passes.
    const { board } = run.world
    const slack =
      board && run.s >= board.at - 2.1 && run.s < board.at + 0.15 ? 16 : 1.68
    c.slack = slack
    for (const { p } of c.members) p.fx = p.fy = 0
    for (let i = 1; i < c.members.length; i++) {
      const a = c.members[i - 1],
        b = c.members[i]
      const dx = b.at.x - a.at.x,
        dy = b.at.y - a.at.y
      const length = Math.hypot(dx, dy)
      const tension = clamp((length - slack) * 2.05, 0, 4.5)
      const k = tension / Math.max(length, 0.01)
      // Give the wings a little clearance when the team bunches up.
      const x = dx * k - 2.5 * Math.max(0, 1.05 - length)
      a.p.fx += x
      b.p.fx -= x
      a.p.fy += dy * k
      b.p.fy -= dy * k
    }
    for (const { p } of c.members) {
      const cap = Math.max(1, Math.hypot(p.fx, p.fy) / 6)
      p.towX = (p.towX ?? 0) + (p.fx / cap - (p.towX ?? 0)) * dt * 15
      p.towY = (p.towY ?? 0) + (p.fy / cap - (p.towY ?? 0)) * dt * 15
    }
    const gate = run.world.list[c.next]
    if (!gate || run.s < gate.at + 0.3) return
    crewClears(c, run, run.world.list, 0.3)
    c.hits = c.members.map((m) => hitBit(m, gate.i))
    const missed = c.hits.filter((hit) => !hit).length
    c.run = missed ? 0 : (c.run ?? 0) + 1
    if (gate.kind === 'pool')
      c.note = missed ? missed + ' MISSED THE POOL' : 'CANNONBALL!'
    // The hud names whoever missed. A blank note still plays the sound.
    else c.note = missed || c.run % 3 ? ' ' : 'ALL IN ×' + c.run
  },
  result: crewShare,
  view(p, run, t) {
    const z = windZ(run, t)
    let { x, y } = p
    if (run.focus < 0) {
      // A TV frames the whole crew.
      const crew = run.players.filter((q) => q.team === p.team)
      x = crew.reduce((sum, q) => sum + q.x, 0) / crew.length
      y = crew.reduce((sum, q) => sum + q.y, 0) / crew.length
    }
    // Every gate gives a kick of speed.
    const kick = Math.max(0, 0.35 - (p.popAt ?? 9)) * 5
    const rush = p.state === 1 ? 0 : kick
    const low = clamp((t - run.world.end + 1.1) / 1.1, 0, 1)
    return [
      [x * 0.8, y * 0.8 + 1.9 + low * 2.2, z - 9 - rush],
      [x * 0.88, y * 0.86 + 0.4 - low * 1.5, z + 10],
    ]
  },
  sky: '#7cc4e8',
  reach: 170,
  scene(run, team, t, eye) {
    const z = windZ(run, t)
    const c = run.crews[team]
    const crew = run.players.filter((p) => p.team === team)
    const { list, flocks, gusts, end } = run.world
    run.windT = t
    // Keep it light for phones.
    if (run.chips?.length > 60) run.chips.length = 60
    city3(z, -46, 19, ['#5f7fa8', '#7d90b8', '#54719c', '#8f86b5'])
    box3([0, -46, z + 60], [220, 1, 260], '#4d6480')
    for (let i = Math.floor(z / 45); i < z / 45 + 4; i++) {
      const side = i % 2 ? 1 : -1
      for (const [dx, dy, size] of [
        [0, 0, 5],
        [3, 0.6, 4],
        [-3, -0.3, 3.6],
      ])
        ball3(
          [side * (15 + (i % 3) * 2) + dx, 12 + (i % 4) * 2 + dy, i * 45],
          [size * 1.4, size * 0.7, size],
          '#ffffff',
          0.5,
        )
    }
    const next = list.find((gate) => gate.at > t)
    for (const gate of list) {
      const far = (gate.at - t) * windSpeed
      if ((far < -20 && gate.kind !== 'pool') || far > 120) continue
      const at = gate.at * windSpeed
      const hot = gate === next
      // Once passed, a gate keeps the colours it had.
      const lined = (p) =>
        far < 0
          ? ((gate.was ??= {})[p.seat] ??= windOff(gate, p, gate.at) <= 0)
          : windOff(gate, p, t) <= 0
      const [x, y] = windMid(gate, crew[0], Math.min(t, gate.at))
      if (gate.kind === 'ring' || gate.kind === 'heli') {
        // One arc for each of the crew. It turns green while they are in line.
        const open = Math.max(0, -far)
        if (open > 7) continue
        const size = gate.size + 0.25 + open * 0.5
        const thick = (hot ? 0.62 : 0.4) * (1 - open / 7)
        const parts = hot || open ? 24 : 12
        for (let k = 0; k < parts; k++) {
          const a = ((k + 0.5) / parts) * 6.2832
          const p = crew[Math.floor((k / parts) * crew.length)]
          box3(
            [x + Math.cos(a) * size, y + Math.sin(a) * size, at],
            [thick, (size * 6.1) / parts, 0.6],
            open || hot ? (lined(p) ? '#6dff6a' : '#ffe04d') : '#ffffff',
            hot ? 1 : 0.7,
            [0, 0, a],
          )
        }
        if (gate.kind === 'heli' && !open) {
          const top = y + size
          box3([x, top + 1.2, at], [0.12, 2.4, 0.12], '#2a2c38')
          ball3([x, top + 3.4, at], [3, 2.4, 4.6], '#e0374f')
          ball3([x, top + 3.5, at - 1.5], [2, 1.6, 2], '#bfe9ff', 0.7)
          box3([x, top + 3.7, at + 3.6], [0.5, 0.5, 4], '#e0374f')
          box3([x, top + 4.8, at], [9, 0.12, 0.5], '#2a2c38', 0, [t * 16, 0, 0])
        }
      }
      if (gate.kind === 'squeeze') {
        // The towers close in as you get there.
        const half = 2.7 + clamp(gate.at - t - 0.3, 0, 3) * 2.6
        for (const side of [-1, 1]) {
          box3(
            [gate.x + side * (half + 9), 0, at + 8],
            [18, 92, 16],
            side > 0 ? '#8a5f8f' : '#a0626a',
            2,
          )
          for (let k = -5; k < 6 && far > 0; k++)
            box3(
              [gate.x + side * (half + 0.5), k * 2.6, at - 0.1],
              [1, 1.5, 0.4],
              hot ? (k % 2 ? '#ffe04d' : '#191822') : '#ffffff',
              0.9,
            )
        }
      }
      if (gate.kind === 'board' && far > -1.5) {
        const size = crew[0].size,
          wide = windWide(size)
        for (const p of crew) {
          const [hx, hy] = windMid(gate, p, t)
          const top = hy + 2.4,
            low = hy - 2.4
          const paint = p.idx % 2 ? '#d83f87' : '#b8307a'
          box3([hx, (9 + top) / 2, at], [wide, 9 - top, 0.6], paint, 0.5)
          box3([hx, (low - 9) / 2, at], [wide, low + 9, 0.6], paint, 0.5)
          const mine = p.me || run.focus < 0
          const color = lined(p) ? '#6dff6a' : mine ? '#ffe04d' : '#ffffff'
          const thick = mine ? 0.5 : 0.22
          for (const side of [-1, 1]) {
            box3(
              [hx + (side * (wide - thick)) / 2, hy, at - 0.3],
              [thick, 4.8, 0.5],
              color,
              1,
            )
            box3([hx, hy + side * 2.3, at - 0.3], [wide, thick, 0.5], color, 1)
          }
        }
        for (const side of [-1, 1])
          box3([side * wide * 0.4 * size, -28, at], [0.8, 38, 0.8], '#3a3158')
      }
      if (gate.kind === 'pool') {
        const base = at + 8
        box3([0, windRoof - 20.6, base], [27, 40, 26], '#c98a5b', 2)
        box3([0, windRoof - 0.3, base], [27, 0.6, 26], '#f0dcb8', 0.3)
        const wide = gate.size * 2
        box3([gate.x, windRoof, base - 2], [wide + 1.4, 0.3, 17], '#ffffff', 1)
        box3([gate.x, windRoof + 0.06, base - 2], [wide, 0.4, 16], '#19c8ff', 1)
        for (let k = 0; k < 4; k++)
          box3(
            [
              gate.x + Math.sin(t * 2 + k) * 0.5,
              windRoof + 0.27,
              base - 7 + k * 4,
            ],
            [wide * 0.6, 0.04, 0.35],
            '#bff3ff',
            1,
          )
        // Loungers, umbrellas and a rubber ring.
        for (const side of [-1, 1])
          for (let k = 0; k < 3; k++) {
            const px = side * 11.5,
              pz = base - 9 + k * 7
            tube3([px, windRoof + 1.3, pz], [0.15, 2.6, 0.15], '#ffffff')
            tube3(
              [px, windRoof + 2.6, pz],
              [3.2, 0.35, 3.2],
              k % 2 ? '#ff7eb6' : '#d4ff61',
              0.4,
            )
          }
        ball3([gate.x + 1.8, windRoof + 0.5, base + 3], [2, 0.7, 2], '#ff7eb6')
        // Each splash is one of the crew landing.
        for (const p of crew) {
          if (!((p.mask >> gate.i) & 1)) continue
          p.wet ??= run.clock
          const age = run.clock - p.wet
          if (age > 0.8) continue
          const high = Math.sin((age / 0.8) * 3.14) * 5
          for (let k = 0; k < 6; k++) {
            const a = k * 1.05,
              r = 0.7 + age * 2.4
            ball3(
              [
                p.x + Math.cos(a) * r,
                windRoof + high * 0.5,
                z + Math.sin(a) * r,
              ],
              [0.8, high, 0.8],
              k % 2 ? '#ffffff' : '#9beaff',
              0.9,
            )
          }
        }
      }
    }
    // Pigeons fly at you and flap.
    for (const flock of flocks) {
      const left = flock.at - t
      if (left < -0.3 || left > 3.5) continue
      for (let k = 0; k < 15; k++) {
        const a = k * 2.4,
          r = 0.55 * Math.sqrt(k + 0.4)
        const x = flock.x + Math.cos(a + t) * r,
          y = flock.y + Math.sin(a + t) * r,
          pz = flock.at * windSpeed + left * 7 + Math.sin(k * 5) * 1.2
        ball3([x, y, pz], [0.65, 0.6, 1.1], k % 3 ? '#4a4f73' : '#f4f4ff')
        const flap = Math.sin(t * 19 + k) * 0.7
        for (const side of [-1, 1])
          box3(
            [x + side * 0.6, y + 0.1 + Math.abs(flap) * 0.2, pz],
            [1.05, 0.1, 0.55],
            k % 3 ? '#6d76a3' : '#ffffff',
            0.3,
            [0, 0, side * flap],
          )
      }
    }
    // Wind carries somebody's laundry across.
    const gust = gusts.find((g) => t > g.from - 1.1 && t < g.to + 0.4)
    if (gust)
      for (let k = 0; k < 12; k++) {
        const across = (((k * 9.7 + (t - gust.from) * 24) % 34) + 34) % 34
        const at = [
          gust.dir * (across - 17),
          Math.sin(k * 7.3) * 7 + Math.sin(t * 5 + k),
          z + 3 + (k % 6) * 4,
        ]
        if (k % 3) box3(at, [5, 0.07, 0.07], '#ffffff', 1)
        else {
          const turn = [t * 3 + k, 0, Math.sin(t * 6 + k) * 0.6]
          const color = ['#ff7eb6', '#d4ff61', '#ffffff', '#ff9d3c'][k / 3]
          box3(at, [1.2, 0.5, 0.12], color, 0.6, turn)
          for (const side of [-1, 1])
            box3(
              [at[0] + side * 0.35, at[1] - 0.45, at[2]],
              [0.5, 0.6, 0.12],
              color,
              0.6,
            )
        }
      }
    if (t < end) {
      // Two-tone segmented tethers sit at the actual waist of the flyers.
      // A relaxed link sags. A taut one straightens and turns amber.
      for (let i = 1; i < c.members.length; i++) {
        const a = c.members[i - 1].p,
          b = c.members[i].p
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy)
        if (d < 0.5) continue
        const loose = (c.slack ?? 1.68) + 0.47
        const sag = clamp((loose - d) * 0.65, 0, 0.55)
        const color =
          a.state === 1 || b.state === 1
            ? '#ff5448'
            : d > loose
              ? '#ffbe34'
              : '#fff0c8'
        const pieces = clamp(Math.ceil(d * 4), 5, 36)
        let x = a.x,
          y = a.y - 0.08
        for (let j = 1; j <= pieces; j++) {
          const u = j / pieces
          const nx = a.x + dx * u,
            ny = a.y + dy * u - 0.08 - 4 * sag * u * (1 - u)
          const angle = Math.atan2(ny - y, nx - x)
          const width = Math.hypot(nx - x, ny - y)
          const cx = (x + nx) / 2,
            cy = (y + ny) / 2
          box3(
            [cx, cy, z - 0.12],
            [width + 0.03, 0.112, 0.075],
            '#26314c',
            0.2,
            [0, 0, angle],
          )
          box3([cx, cy, z - 0.17], [width * 0.84, 0.063, 0.044], color, 0.95, [
            0,
            0,
            angle,
          ])
          x = nx
          y = ny
        }
      }
    }
    // Streaks of air, so the speed shows. More of them on a crew streak.
    const fast = t < end ? Math.min(34, 22 + (c.run ?? 0) * 3) : 0
    for (let i = 0; i < fast; i++) {
      const turn = i * 2.4,
        r = 4.5 + ((i * 3.7) % 6)
      const depth = (((i * 17.3 - t * 70) % 60) + 60) % 60
      box3(
        [
          eye[0] + Math.cos(turn) * r,
          eye[1] + Math.sin(turn) * r,
          z + depth - 8,
        ],
        [0.045, 0.045, 4],
        c.run > 2 && i % 2 ? '#ffe04d' : '#ffffff',
        1,
      )
    }
  },
  body(run, p, look, x, y, z, t) {
    const ahead = windZ(run, t)
    const lean = clamp((x - (p.wasX ?? x)) * -5, -0.8, 0.8)
    p.wasX = x
    p.lean = (p.lean ?? 0) * 0.85 + lean * 0.15
    if (t > run.world.end) {
      // In the pool, or flat on the tiles.
      const wet = (p.mask >> (run.world.list.length - 1)) & 1
      const bob = Math.sin(run.clock * 5 + p.seat) * 0.12
      if (wet)
        hero3(run, p, look, [x, y - 0.4 + bob, ahead], 3.14, 0, bob, 'air')
      else hero3(run, p, look, [x, windRoof + 0.45, ahead], 0, 1.57, 0, 'fly')
      return [x, windRoof + 2, ahead]
    }
    const roll = p.state === 1 && !calmArcade() ? run.clock * 12 : p.lean
    hero3(run, p, look, [x, y - 0.2, ahead - 0.6], 0, 1.35, roll, 'fly')
    if (p.state !== 1)
      for (const side of [-1, 1])
        box3(
          [
            x + side * Math.cos(roll) * 1,
            y + 0.05 + side * Math.sin(roll) * 1,
            ahead - 2.2,
          ],
          [0.07, 0.07, 3],
          crewColors[p.team],
          1,
        )
    return [x, y + 0.8, ahead]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    const t = run.windT
    const { list, events, end } = run.world
    const small = !me
    // The crew list: who is in line right now, and who just missed.
    const gate = list.find((g) => g.at > t)
    const fresh = c.hits && (run.s - c.noteAt < 0.9 || t > end + 0.9)
    c.members.forEach((m, i) => {
      const { p } = m
      const x = 16,
        y = frame.y + (small ? 44 : 54) + i * (small ? 22 : 27)
      const inLine = gate && windOff(gate, p, t) <= 0
      const mark = fresh ? (c.hits[i] ? '✓' : '✗') : ''
      const ok = fresh ? c.hits[i] : inLine
      pen.fillStyle = '#100f1a'
      circleAt(pen, x, y, 11)
      pen.fillStyle = ok ? '#6dff6a' : fresh ? '#ff5f56' : looks[p.seat].color
      circleAt(pen, x, y, ok || fresh ? 9.5 : 7)
      if (mark) arcadeText(pen, mark, x, y + 6, 16, '#fff')
      pen.save()
      const name = p.me ? 'YOU' : looks[p.seat].name
      pen.font = '17px Big, Impact, sans-serif'
      pen.translate(x + 15 + pen.measureText(name).width / 2, y + 6)
      const tint = ok ? '#b8ffb0' : fresh ? '#ff9a90' : '#ffffff'
      arcadeText(pen, name, 0, 0, 17, tint)
      pen.restore()
    })
    // Name and shame.
    const lost = c.members.filter((m, i) => fresh && !c.hits[i] && !m.p.me)
    if (lost.length && t < end) {
      const names = lost.map((m) => looks[m.p.seat].name)
      const text = names.length > 2 ? names.length + '' : names.join(' + ')
      const y = small ? frame.y + frame.h - 10 : 98
      arcadeText(pen, text + ' MISSED', 200, y, small ? 19 : 22, '#ff7a6b')
    }
    // What is coming, a beat before it matters.
    const event = events.find((e) => t > e.at && t < e.at + 1.25)
    if (event && run.done == null) {
      const age = t - event.at
      const size = (small ? 25 : 33) + Math.max(0, 0.15 - age) * 120
      const wind = event.kind === 'gust'
      const arrows = wind ? (event.dir > 0 ? ' >>>' : '<<< ') : ''
      const text = windWarn[event.kind]
      arcadeText(
        pen,
        event.dir > 0 ? text + arrows : arrows + text,
        200,
        frame.y + (small ? 52 : 66),
        size,
        '#ffffff',
      )
    }
    if (!me) return
    const sore = t - (me.bad ?? -9)
    if (sore < 0.7)
      arcadeText(pen, me.oops, 180, 150 - sore * 25, 34, '#ff7a6b')
    // Pigeons leave something behind.
    const mess = t - (me.splat ?? -9)
    if (mess < 1.3) {
      pen.globalAlpha = 0.85 * clamp((1.3 - mess) * 2, 0, 1)
      pen.fillStyle = '#f7f7ea'
      for (const [x, y, size] of [
        [248, 135, 25],
        [116, 185, 17],
        [282, 245, 13],
      ]) {
        circleAt(pen, x, y, size)
        circleAt(pen, x + size, y - size * 0.6, size * 0.45)
        roundBox(pen, x - size / 4, y, size / 2, size + mess * 60, size / 4)
      }
      pen.globalAlpha = 1
    }
    if (!gate) return
    // A hoop shrinks onto the next gate. When they touch, you are there.
    const left = gate.at - t
    const [gx, gy] = windMid(gate, me, t)
    const flat = gate.kind === 'squeeze' || gate.kind === 'pool'
    const ty = gate.kind === 'pool' ? windRoof : flat ? me.y : gy
    const mid = spot([gx, ty, gate.at * windSpeed])
    const rim = spot([gx + gate.size, ty, gate.at * windSpeed])
    if (
      mid &&
      rim &&
      left > 0.12 &&
      left < 1.5 &&
      !flat &&
      gate.kind !== 'board'
    ) {
      pen.strokeStyle = '#ffffffb0'
      pen.lineWidth = 3
      pen.beginPath()
      pen.arc(mid[0], mid[1], (rim[0] - mid[0]) * (1.1 + left * 1.3), 0, 7)
      pen.stroke()
    }
    // Your arrow: drag the way it points.
    const aim = windAim(me, run)
    const from = spot([me.x, me.y + 0.3, windZ(run, t)])
    if (!aim || !from || me.state === 1) return
    const dx = aim[0] - me.x,
      dy = aim[1] - me.y
    const far = Math.hypot(dx, dy)
    const inLine = windOff(gate, me, t) <= -0.5
    if (aim[2] !== undefined ? !aim[2] : inLine) return
    const long = 22 + Math.min(34, far * 7)
    pen.save()
    pen.translate(from[0], from[1])
    pen.rotate(Math.atan2(-dy, dx))
    pen.translate(40 + Math.sin(run.clock * 9) * 3, 0)
    pen.beginPath()
    pen.moveTo(0, -7)
    pen.lineTo(long - 18, -7)
    pen.lineTo(long - 18, -18)
    pen.lineTo(long + 6, 0)
    pen.lineTo(long - 18, 18)
    pen.lineTo(long - 18, 7)
    pen.lineTo(0, 7)
    pen.closePath()
    pen.lineJoin = 'round'
    pen.lineWidth = 6
    pen.strokeStyle = '#100f1a'
    pen.stroke()
    pen.fillStyle = aim[2] ? '#ff7a6b' : '#ffe04d'
    pen.fill()
    pen.restore()
  },
})
