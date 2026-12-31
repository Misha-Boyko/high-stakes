// Balance Beam. The crew runs along a plank on top of a spire. Every few
// seconds something lands on one end, and everybody has to run uphill.
// Tilt and loads are positive when the right end is heavy.
const balanceHalf = 5.6
const balanceSpot = 4.9
const balanceTop = 0.36
const balanceKinds = {
  pigeon: ['FAT PIGEON', 0.5, 0.6],
  piano: ['PIANO!', 0.68, 0.78],
  keg: ['LOOSE KEG', 0.5, 0.66],
  chopper: ['CHOPPER', 0.5, 0.66],
  bees: ['BEES!', 0.46, 0.56],
  gust: ['GUST!', 0.52, 0.66],
  balloon: ['PARTY BALLOONS', 0.5, 0.62],
  mama: ["PIGEON'S MOM", 0.72, 0.78],
}
// Light versions for the second half. If the whole crew runs to one end for
// these, the plank tips the other way, so they have to split up.
const balanceTiny = {
  pigeon: 'BABY PIGEON',
  piano: 'TINY PIANO',
  chopper: 'TINY CHOPPER',
  gust: 'LIGHT BREEZE',
  balloon: 'SAD BALLOON',
}
// What weighs on the plank at time t. It eases from one event to the next.
function balanceLoad(run, t) {
  const { list } = run.world
  let i = -1
  while (list[i + 1]?.at <= t) i++
  if (i < 0) return 0
  const e = list[i],
    before = list[i - 1]?.load ?? 0
  const share = clamp((t - e.at) / 0.6, 0, 1)
  return before + (e.load - before) * share + Math.sin(t * 2.3) * 0.08
}
const balanceNow = (run, t) => run.world.list.findLast((e) => e.at <= t)
// Where one player should stand, from -1 to 1.
const balanceWant = (run, c, t) =>
  clamp(-balanceLoad(run, t) - (c.tilt ?? 0) * 0.4, -0.95, 0.95)
// Is somebody at x pulling their weight against this load? Standing near the
// middle counts for nothing.
const balanceHelp = (x, load) => {
  const there = (-Math.sign(load) * x) / balanceHalf
  return clamp((there / Math.max(Math.abs(load), 0.55) - 0.35) / 0.35, 0, 1)
}
const balanceInk = (tilt) =>
  Math.abs(tilt) < 0.34
    ? '#6dff7a'
    : Math.abs(tilt) < 0.68
      ? '#ffd23d'
      : '#ff4b4b'
// The picture runs between the player's clock and the crew's, so a landing
// looks right next to both your own feet and the shared plank.
const balanceClock = (run, t) =>
  run.focus < 0 && run.players.some((p) => p.ghost) ? t : t - run.delay / 2
// The angle of the plank. Your own steps count at once on your own phone.
function balanceAngle(run, c) {
  if (c.fallen > 0) {
    const a = 1 - c.fallen
    return -c.side * (0.5 * (1 - a) + 0.75 * Math.sin(Math.PI * a))
  }
  let tilt = c.tilt
  const mine = c.members.find((m) => m.p.me)
  if (mine)
    tilt += clamp(
      ((mine.p.x - mine.at.x) / balanceHalf) * mine.share * 0.5,
      -0.2,
      0.2,
    )
  // Small tilts show more than they weigh, so nobody feels safe.
  return -Math.sign(tilt) * Math.min(1.1, Math.abs(tilt)) ** 0.8 * 0.5
}
const balancePlace = (angle, x, y, z = 0) => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [x * c - y * s, x * s + y * c, z]
}

arcade.push({
  name: 'Balance Beam',
  how: 'Drag uphill to level the beam. Split up for light loads.',
  button: 'Drag to run uphill',
  did: '% on the right side',
  roast: 'ran straight to the heavy end.',
  three: true,
  stick: 'all',
  unit: 100,
  make(random, secs) {
    const list = []
    let way = random() < 0.5 ? -1 : 1,
      bag = []
    const add = (kind, at) => {
      const [title, low, high] = balanceKinds[kind]
      const light =
        at > secs * 0.42 &&
        kind in balanceTiny &&
        (!list.at(-1).light || random() < 0.4)
      const name = light ? balanceTiny[kind] : title
      let size = between(random, low, high)
      // Two heavy things in a row on one end still have to change the balance.
      const before = list.at(-1)
      if (light) size = between(random, 0.24, 0.32)
      else if (before?.way === way)
        size = Math.abs(before.load) < 0.6 ? 0.82 : 0.4
      const load = way * size
      // Balloons lift their own end, so the heavy end is the other one.
      const side = kind === 'balloon' ? -way : way
      list.push({ i: list.length, at, kind, name, load, way, side, light })
      way *= random() < 0.85 ? -1 : 1
    }
    const last = secs - 3.6
    let at = 1.8
    add('pigeon', at)
    for (;;) {
      at += 3.1 - 0.6 * (at / secs)
      if (at > last - 1.6) break
      if (!bag.length)
        bag = ['piano', 'keg', 'chopper', 'bees', 'gust', 'balloon']
          .map((kind) => [random(), kind])
          .sort((a, b) => a[0] - b[0])
      add(bag.pop()[1], at)
    }
    // The finale always comes from the other side.
    way = -list.at(-1).way
    add('mama', last)
    return { list }
  },
  init(p) {
    p.home = (p.idx - (p.size - 1) / 2) * 0.9
    p.x = p.home
    p.y = p.z = p.vx = 0
    p.of = 100
    p.spill = 0
  },
  step(p, run, dt, input) {
    const c = run.crews[p.team]
    if (c.fallen > 0) {
      if (p.spill !== c.spills) {
        p.spill = c.spills
        hurt(p, run, c.fallen)
      }
      p.vx = 0
      p.x += (p.home - p.x) * Math.min(1, 6 * dt)
      return
    }
    const e = balanceNow(run, run.t)
    const free = p.state !== 1
    p.vx +=
      ((free ? (input.mx ?? 0) : 0) * 7.4 - p.vx) *
      Math.min(1, (free ? 10 : 3) * dt)
    let slide = Math.abs(c.tilt) > 0.35 ? c.tilt * 0.9 : 0
    if (e?.kind === 'gust') slide += e.way * 1.3
    // Slope and wind only push people who run, so lifting a thumb is safe.
    slide *= Math.min(1, Math.abs(p.vx) / 3)
    p.x = clamp(p.x + (p.vx + slide) * dt, -balanceHalf, balanceHalf)
    if (!e) return
    if (
      e.kind === 'bees' &&
      free &&
      Math.abs(p.x - e.side * balanceSpot) < 2.4
    ) {
      hurt(p, run, 0.45)
      p.vx = -e.side * 9
    }
    // Were you there in time? This is the quick thumbs up on your own phone.
    if (p.next <= e.i && run.t > e.at + 0.95) {
      p.next = e.i + 1
      if (e.light) return
      if (balanceHelp(p.x, e.load) > 0.7) good(p, e.i)
      else {
        p.streak = 0
        if (p.me) tone(150, 0.18, 0.04)
      }
    }
    if (run.t > run.secs - 0.05) p.state = 2
  },
  guest(p, run) {
    const c = run.crews[p.team]
    const at = run.t + 0.35
    const e = balanceNow(run, at)
    if (!e) return { mx: 0 }
    let want = balanceWant(run, c, at)
    // Going the wrong way looks like somebody who lost track of left and right.
    if (!guestNails(p, e.i)) want = Math.sign(e.load) * 0.6
    return { mx: clamp((want * balanceHalf - p.x) * 0.5, -1, 1) }
  },
  setup(c) {
    c.tilt = c.fallen = c.side = c.spills = 0
    c.level = c.together = 0
  },
  crew(c, run, dt) {
    const load = balanceLoad(run, run.s)
    const e = balanceNow(run, run.s)
    // Every landing jolts the plank, however well the crew is standing.
    if (e && c.hit !== e.i) {
      c.hit = e.i
      c.tilt +=
        e.way *
        (e.kind === 'mama' || e.kind === 'piano' ? 0.6 : e.light ? 0.3 : 0.5)
    }
    const tipping = Math.abs(c.tilt) > 0.35 && c.fallen <= 0
    if (e && run.s > e.at + 0.7 && run.s <= run.secs && (!e.light || tipping))
      for (const m of c.members) {
        m.p.asked = (m.p.asked ?? 0) + dt
        // Leaning on the heavy end costs a little, so camping on one end fails.
        // With a light load, the heavy end is whichever one is down right now.
        const down = e.light ? c.tilt : load
        const harm = 0.4 * balanceHelp(-m.at.x, down)
        const help = balanceHelp(m.at.x, down) - harm
        m.p.helped = (m.p.helped ?? 0) + dt * help
        const share = (100 * m.p.helped) / m.p.asked
        m.p.did = clamp(Math.round(share), 0, 100)
      }
    if (e?.light && c.next <= e.i && run.s > e.at + 1.5) {
      c.next = e.i + 1
      c.missing = []
      c.clean = Math.abs(c.tilt) < 0.45 && c.fallen <= 0
      c.together += c.clean ? 1 : 0.3
      const over = c.tilt * e.way < 0
      c.note = c.clean ? 'NICE SPLIT!' : over ? 'TOO MANY!' : 'NEED ONE MORE!'
      c.noteAt = run.s
    } else if (e && c.next <= e.i && run.s > e.at + 1.1) {
      c.next = e.i + 1
      c.missing = c.members.filter((m) => !hitBit(m, e.i)).map((m) => m.p.seat)
      c.missedAt = run.s
      c.clean = !c.missing.length
      // One person missing costs the crew more than their own share.
      const share = c.members.reduce(
        (sum, m) => sum + m.share * hitBit(m, e.i),
        0,
      )
      c.together += c.clean ? 1 : share * 0.45
      if (c.clean) {
        c.note = 'TEAMWORK!'
        c.noteAt = run.s
      }
    }
    if (c.fallen > 0) {
      c.fallen -= dt
      if (c.fallen <= 0) c.tilt = c.fallen = 0
      return
    }
    const crew = c.members.reduce(
      (sum, m) => sum + (m.share * m.at.x) / balanceHalf,
      0,
    )
    c.tilt += ((load + crew) * 1.8 - c.tilt) * 1.5 * dt
    if (run.s > 1.8 && run.s <= run.secs)
      c.level += dt * clamp((0.7 - Math.abs(c.tilt)) / 0.4, 0, 1)
    if (Math.abs(c.tilt) < 1 || run.s > run.secs) return
    c.fallen = 1
    c.spills++
    c.side = Math.sign(c.tilt)
    c.note = ['WHEEEE!', 'MAN DOWN!', 'OH NO!'][c.spills % 3]
    c.noteAt = run.s
    c.clean = false
  },
  result: (c, run) =>
    (72 * c.level) / ((run.secs - 1.8) * 0.97) +
    (28 * c.together) / run.world.list.length,
  view(p, run) {
    const x = run.focus < 0 ? 0 : p.x * 0.05
    const far = run.focus < 0 ? -9.6 : -13
    return [
      [x, 3.4, far],
      [x, run.focus < 0 ? 1.4 : 1.3, 0],
    ]
  },
  sky: '#54408a',
  reach: 190,
  scene(run, team, t) {
    const c = run.crews[team]
    // Teammates who run to the same balance point stand shoulder to shoulder.
    // Fit the row to the plank, without changing anyone's weight in the sim.
    const row = c.members
      .map((m) => m.p)
      .sort((a, b) => a.x - b.x || a.idx - b.idx)
    const gap = 1.13
    let edge = -balanceHalf
    for (let i = 0; i < row.length; i++) {
      const p = row[i]
      let x = p.x
      for (let j = i + 1; j < row.length; j++) {
        let sum = 0
        for (let n = i; n <= j; n++) sum += row[n].x - (n - i) * gap
        x = Math.min(x, sum / (j - i + 1))
      }
      const next = clamp(x, edge, balanceHalf - (row.length - i - 1) * gap)
      edge = next + gap
      p.drawX =
        (p.drawX ?? next) +
        (next - (p.drawX ?? next)) * Math.min(1, run.beat60 * 0.27)
    }
    const q = balanceClock(run, t)
    const angle = balanceAngle(run, c)
    const turn = [0, 0, angle]
    const color = balanceInk(c.fallen > 0 ? 1 : c.tilt)
    const on = (shape, x, y, z, size, ink, shine = 0) =>
      put3(shape, balancePlace(angle, x, y, z), size, ink, shine, turn)
    city3(6, -46, 15, ['#3d3270', '#4a3a7c', '#35306a', '#5a3f7e'])
    ball3([-26, 30, 120], [26, 26, 26], '#9a86cf', 1)
    // The spire, a long way up.
    box3([0, -42, 3], [13, 40, 13], '#6a5596', 2)
    box3([0, -21.9, 3], [13.6, 0.5, 13.6], '#8b7bc0')
    box3([0, -17, 1], [5, 10, 5], '#5d4a8c', 2)
    box3([0, -11.9, 1], [5.4, 0.4, 5.4], '#a595dc')
    tube3([0, -9.5, 0], [1.7, 5, 1.7], '#6a5596')
    tube3([0, -4.6, 0], [2.4, 4.4, 2.4], '#8b7bc0')
    tube3([0, -1.9, 0], [1.3, 2, 1.3], '#a595dc')
    ball3([0, -0.75, 0], [1.1, 1.1, 1.1], '#ffd068', 0.6)
    // The plank, with a giant spirit level on its front.
    on('box', 0, 0, 0, [12.8, 0.7, 2.3], '#b9763f')
    on('box', 0, 0.33, 0, [12.8, 0.08, 2.34], color, 0.7)
    for (const side of [-1, 1]) {
      on('box', side * 6.2, 0, 0, [0.5, 0.86, 2.5], color, 1)
      on('box', side * 4.4, 0, -1.17, [0.14, 0.7, 0.06], '#7a4722')
    }
    on('box', 0, 0, -1.2, [6.4, 0.86, 0.12], '#26203c')
    on('box', 0, 0, -1.26, [6.1, 0.62, 0.1], color, 1)
    for (const side of [-1, 1])
      on('box', side * 0.62, 0, -1.33, [0.1, 0.66, 0.06], '#26203c')
    const drift = c.fallen > 0 ? c.side : clamp(c.tilt, -1, 1)
    on('ball', -drift * 2.5, 0, -1.34, [0.95, 0.56, 0.3], '#ffffff', 1)

    const { list } = run.world
    let keg = 0
    if (Math.abs(c.tilt) > 0.72 && team === run.players[run.focus]?.team)
      run.shake = Math.max(run.shake, 0.4)
    for (const e of list) {
      const next = list[e.i + 1]?.at ?? 99
      const here = clamp((q - e.at + 1.2) / 1.2, 0, 1),
        gone = clamp((q - next) / 0.8, 0, 1)
      if (e.kind === 'keg') {
        // It shivers first, then rolls.
        if (q > e.at - 0.8 && q < e.at) keg = Math.sin(q * 45) * 0.12
        if (q >= e.at)
          keg =
            e.side * balanceSpot * clamp((q - e.at) / 0.5, 0, 1) * (1 - gone)
        continue
      }
      if (here <= 0 || gone >= 1) continue
      balanceThing(run, e, here, gone, q, angle, on)
      const key = 'hit' + team
      if (q >= e.at && !e[key]) {
        e[key] = true
        if (q < e.at + 0.3 && e.kind !== 'gust') {
          const at = balancePlace(angle, e.side * balanceSpot, 0.6)
          const heavy = e.kind === 'piano' || e.kind === 'mama'
          burst3(run, at, ['#ffffff', '#ffd068'], heavy ? 22 : 9, 6)
          if (heavy) run.shake = 1
          if (run.sounds) tone(heavy ? 70 : 220, heavy ? 0.4 : 0.12, 0.06)
        }
      }
    }
    // The keg lives in the middle, behind the crew.
    const drop = c.fallen > 0 ? Math.sin(Math.PI * c.fallen) * 5 : 0
    on('tube', keg, balanceTop + 0.75 + drop, 0.75, [1.2, 1.5, 0.9], '#d98a35')
    for (const y of [0.25, 0.75, 1.25])
      on(
        'tube',
        keg,
        balanceTop + y + drop,
        0.75,
        [1.26, 0.13, 0.96],
        '#59606f',
      )
    on(
      'ball',
      keg,
      balanceTop + 1.6 + drop,
      0.75,
      [1.1, 0.5, 0.8],
      '#fff6dc',
      1,
    )
  },
  body(run, p, look, x) {
    const c = run.crews[p.team]
    const angle = balanceAngle(run, c)
    const z = (p.idx - (p.size - 1) / 2) * 0.4 - 0.3
    const weightX = x
    x = p.drawX ?? x
    const dx = x - (p.wasX ?? x)
    p.wasX = x
    p.speed = (p.speed ?? 0) * 0.8 + dx * 0.2
    const moving = Math.abs(p.speed) > 0.012
    const face = Math.PI - (moving ? Math.sign(p.speed) * 1.1 : 0)
    p.yaw = (p.yaw ?? Math.PI) + (face - (p.yaw ?? Math.PI)) * 0.25
    if (c.fallen > 0) {
      // Everybody wears a bungee.
      const a = 1 - c.fallen,
        arc = Math.sin(Math.PI * a)
      const at = [x + c.side * 2.5 * arc, balanceTop - 5.5 * arc, z - arc]
      box3([at[0], at[1] + 11, at[2]], [0.09, 20, 0.09], '#ff7eb6', 0.8)
      hero3(run, p, look, at, Math.PI, a * 12.57, 0, 'air')
      return [at[0], at[1] + 1.8, at[2]]
    }
    const at = balancePlace(angle, x, balanceTop, z)
    const when = p.ghost ? run.s : run.t
    const light = balanceNow(run, when)?.light
    const load = light ? c.tilt : balanceLoad(run, when)
    const ink =
      Math.abs(load) < (light ? 0.35 : 0.2)
        ? '#ffffff'
        : balanceHelp(weightX, load) > 0.5
          ? '#1fae4b'
          : '#ff2f3d'
    const ring = balancePlace(angle, x, balanceTop + 0.04, z)
    tube3(ring, [1.25, 0.06, 0.8], ink, 0.8, [0, 0, angle])
    hero3(
      run,
      p,
      look,
      at,
      p.yaw,
      p.state === 1 ? Math.sin(run.clock * 30) * 0.3 : 0,
      -angle * 0.6,
      p.state === 2 ? 'air' : 'run',
      moving ? 1 : 0,
    )
    return balancePlace(angle, x, balanceTop + 1.75, z)
  },
  hud(pen, run, c, frame, looks, spot, me) {
    if (run.done != null) return
    const t = me ? run.t : run.s
    const q = balanceClock(run, me ? run.clock : run.s)
    const e = run.world.list.find((e) => q > e.at - 1.2 && q < e.at + 0.5)
    if (e) {
      const x = 180 + e.side * 62
      const grow = 1 + 0.12 * Math.sin(q * 12)
      arcadeText(pen, e.name, x, frame.y + 56, 27 * grow, '#ffffff')
    }
    const small = run.world.list.find((e) => q > e.at - 1.2 && q < e.at + 1)
    if (small?.light) {
      arcadeText(pen, 'NOT ALL OF YOU!', 180, frame.y + 84, 23, '#ffd068')
    }
    // Only name people who are still on the heavy end. Your own arrow tells you.
    const load = balanceLoad(run, run.s)
    const lost = (c.missing ?? []).filter(
      (j) => j !== run.focus && balanceHelp(run.players[j].x, load) < 0.4,
    )
    if (lost.length && run.s < c.missedAt + 1.3 && c.fallen <= 0) {
      const who = lost.map((j) => looks[j].name.toUpperCase()).join(' & ')
      const line = 'WRONG SIDE: ' + who
      arcadeText(pen, line, 180, frame.y + 94, 20, '#ff7a6b')
    }
    if (!me || c.fallen > 0) return
    // A fat arrow over your head whenever you should be somewhere else.
    const need = balanceWant(run, c, t + 0.35) - me.x / balanceHalf
    me.arrow = Math.abs(need) > (me.arrow ? 0.16 : 0.26) ? Math.sign(need) : 0
    // The arrow teaches the first two. Later it only helps whoever is lost.
    const now = balanceNow(run, t + 0.35)
    const astray =
      now && t > now.at + 1 && need * me.arrow > 0.45 && need * me.x < 0
    const at = spot(
      balancePlace(balanceAngle(run, c), me.x, balanceTop + 2.3, -0.3),
    )
    if (!at) return
    if (!now || (now.i > 1 && !astray)) {
      arcadeText(pen, 'YOU', at[0], at[1], 22, '#ffffff')
      return
    }
    if (!me.arrow) {
      arcadeText(pen, 'HOLD', at[0], at[1], 20, '#8df07f')
      return
    }
    const hop = (run.clock * 60) % 14
    pen.save()
    pen.translate(clamp(at[0], 50, 310) + me.arrow * hop, at[1] - 14)
    pen.scale(me.arrow, 1)
    pen.fillStyle = '#ffe04d'
    pen.strokeStyle = '#100f1a'
    pen.lineWidth = 5
    pen.lineJoin = 'round'
    pen.beginPath()
    for (const [x, y] of [
      [-34, -11],
      [4, -11],
      [4, -27],
      [38, 0],
      [4, 27],
      [4, 11],
      [-34, 11],
    ])
      pen.lineTo(x, y)
    pen.closePath()
    pen.stroke()
    pen.fill()
    pen.restore()
  },
})

// The things that turn up. `here` grows to 1 as one arrives, and `gone` grows
// to 1 as it leaves.
function balanceThing(run, e, here, gone, q, angle, on) {
  const { kind, side } = e
  const rest = balancePlace(angle, side * balanceSpot, balanceTop, 0.4)
  const near = here * here * (3 - 2 * here)
  // Free things live in the world, not on the plank.
  const put = (base, size) => (shape, x, y, z, s, ink, shine) =>
    put3(
      shape,
      [base[0] + x * size, base[1] + y * size, base[2] + z * size],
      s.map((n) => n * size),
      ink,
      shine,
    )
  // Mark the end that is about to get it.
  if (here < 1 && kind !== 'gust')
    on(
      'box',
      side * balanceSpot,
      balanceTop + 0.03,
      0,
      [2.4, 0.05, 2.2],
      kind === 'balloon' ? '#ff7eb6' : '#ff2f3d',
      1,
    )
  if (kind === 'pigeon' || kind === 'mama') {
    const size = kind === 'mama' ? 1.75 : e.light ? 0.6 : 1.05
    const away = (1 - near) * 9 + gone * 12
    const bird = put(
      [rest[0] + side * away * 0.8, rest[1] + away * 0.8, rest[2]],
      size,
    )
    const flap = here < 1 || gone > 0 ? Math.sin(q * 24) * 0.7 : 0
    const nod = here >= 1 ? Math.max(0, Math.sin(q * 6)) * 0.14 : 0
    bird('ball', 0, 0.75, 0, [1.7, 1.45, 1.4], '#8f9bb8')
    bird('ball', 0, 0.55, -0.35, [1.3, 1, 0.9], '#c5cde0')
    bird('ball', -side * 0.45, 1.6 - nod, -0.3, [0.75, 0.75, 0.75], '#5fae9d')
    for (const s of [-1, 1]) {
      const x = -side * 0.45 + s * 0.17
      bird('ball', x, 1.72 - nod, -0.62, [0.26, 0.28, 0.16], '#ffffff')
      bird('ball', x, 1.7 - nod, -0.7, [0.11, 0.13, 0.08], '#191822')
      bird('ball', s * 0.85, 0.85 + flap * 0.6, 0, [0.5, 0.9, 1.1], '#6d7896')
      bird('box', s * 0.25, 0.03, -0.3, [0.2, 0.1, 0.4], '#ff9d3c')
    }
    bird('box', -side * 0.45, 1.52 - nod, -0.75, [0.2, 0.14, 0.34], '#ff9d3c')
    if (kind === 'mama') {
      bird(
        'box',
        -side * 0.45 - 0.2,
        2.02 - nod,
        -0.3,
        [0.35, 0.3, 0.2],
        '#ff5fa2',
      )
      bird(
        'box',
        -side * 0.45 + 0.2,
        2.02 - nod,
        -0.3,
        [0.35, 0.3, 0.2],
        '#ff5fa2',
      )
      bird('ball', -side * 0.45, 2.02 - nod, -0.34, [0.2, 0.2, 0.24], '#ffd068')
    }
  }
  if (kind === 'piano') {
    const high = (1 - here * here) * 12
    const x = side * (balanceSpot + gone * 5),
      y = balanceTop + high - gone * gone * 14
    const squash = here >= 1 ? 1 - 0.25 * Math.max(0, 1 - (q - e.at) * 5) : 1
    const k = e.light ? 0.5 : 1
    const part = (shape, dx, dy, z, size, ink, shine) =>
      on(
        shape,
        x + dx * k,
        y + dy * k,
        z * k,
        size.map((n) => n * k),
        ink,
        shine,
      )
    part('box', 0, 0.95 * squash, 0.5, [2.3, 1.5 * squash, 1], '#2a2233')
    part('box', 0, 0.85 * squash, -0.2, [2.3, 0.22, 0.6], '#2a2233')
    part('box', 0, 0.99 * squash, -0.25, [2.1, 0.08, 0.5], '#ffffff', 0.6)
    for (let j = -3; j < 4; j++)
      part('box', j * 0.29, 1.05 * squash, -0.15, [0.12, 0.08, 0.3], '#191822')
    for (const s of [-1, 1])
      part('box', s, 0.35, -0.3, [0.2, 0.7, 0.2], '#2a2233')
    part('box', 0, 1.75 * squash, 0.5, [2.5, 0.12, 1.2], '#c0304a')
  }
  if (kind === 'chopper') {
    const away = 1 - near + gone
    const base = [
      side * (balanceSpot - 0.3 + away * 9),
      5.4 + away * 4 + Math.sin(q * 3) * 0.2,
      0.6,
    ]
    const part = put(base, e.light ? 0.6 : 1.1)
    part('ball', 0, 0, 0, [2, 1.4, 1.4], '#ff5f56')
    part('ball', -side * 0.5, 0.1, -0.2, [1.1, 0.9, 1.2], '#bfefff', 0.8)
    part('box', side * 1.6, 0.15, 0, [2, 0.28, 0.28], '#ff5f56')
    part('box', side * 2.5, 0.5, 0, [0.35, 0.9, 0.15], '#ffd068')
    part('box', 0, -0.85, -0.4, [1.9, 0.1, 0.12], '#efe3d0')
    part('box', 0, 0.85, 0, [0.15, 0.4, 0.15], '#efe3d0')
    put3(
      'box',
      [base[0], base[1] + (e.light ? 0.63 : 1.15), base[2]],
      [e.light ? 2.5 : 4.6, 0.07, 0.3],
      '#ffffff',
      0.7,
      [q * 13, 0, 0],
    )
    if (here >= 1 && !gone)
      for (let k = 0; k < 12; k++) {
        const down = (q * 2.4 + k * 0.37) % 1
        box3(
          [
            base[0] + Math.sin(k * 7.1) * 1.4,
            base[1] - 1 - down * (base[1] - rest[1] - 1),
            Math.cos(k * 4.3),
          ],
          [0.08, 0.9, 0.08],
          '#ffffff',
          1,
        )
      }
  }
  if (kind === 'bees') {
    const high = (1 - here * here) * 10
    const x = side * (balanceSpot + gone * 5),
      y = balanceTop + high - gone * gone * 14
    for (const [up, wide] of [
      [0.3, 1.3],
      [0.75, 1.5],
      [1.2, 1.2],
      [1.55, 0.7],
    ])
      on(
        'ball',
        x,
        y + up,
        0.5,
        [wide, 0.62, wide],
        up % 0.5 > 0.27 ? '#e8a531' : '#ffc94d',
      )
    on('ball', x, y + 0.6, -0.2, [0.4, 0.4, 0.2], '#3b2410')
    const wide = here < 1 ? 1 : 2.1
    for (let k = 0; k < 18; k++) {
      const a = q * (3 + (k % 3)) + k * 1.9
      const at = balancePlace(
        angle,
        x + Math.cos(a) * wide * (0.5 + (k % 4) * 0.17),
        y + 1.1 + Math.sin(a * 1.7 + k) * 0.9,
        -0.4 + Math.sin(a) * 0.9,
      )
      ball3(at, [0.34, 0.26, 0.26], k % 2 ? '#ffe04d' : '#191822', 0.7)
      ball3([at[0], at[1] + 0.16, at[2]], [0.3, 0.1, 0.16], '#ffffff', 1)
    }
  }
  if (kind === 'balloon') {
    const lift = (1 - near) * -9 + gone * 13
    const inks = [
      '#ff5fa2',
      '#ffd068',
      '#5fd0ff',
      '#8df07f',
      '#ff7a6b',
      '#b98cff',
      '#ffffff',
    ]
    const [x, y] = [rest[0], rest[1] + lift]
    inks.forEach((ink, k) => {
      if (e.light && k < 6) return
      const a = k * 1.05
      const r = k === 6 ? 0 : 0.85
      const bx = x + Math.cos(a) * r + Math.sin(q * 2 + k) * 0.08,
        by = y + 3.9 + Math.sin(a) * r
      ball3([bx, by, 0.6 - (k === 6 ? 0.4 : 0)], [1.05, 1.25, 1.05], ink, 0.35)
    })
    box3([x, y + 1.5, 0.6], [0.07, 3, 0.07], '#ffffff', 0.8)
  }
  if (kind === 'gust') {
    const blow = near * (1 - gone)
    for (let k = 0; k < 26; k++) {
      const run = (((k * 5.3 + e.way * q * 24) % 26) + 26) % 26
      box3(
        [run - 13, -1.5 + ((k * 2.7) % 8), -1.5 + (k % 5)],
        [2.6 * blow, 0.09, 0.09],
        '#d5f4ff',
        1,
      )
    }
    // Something has to blow past. A cow, say.
    const fly = (q - e.at + 0.9) / 1.9
    if (fly > 0 && fly < 1) {
      const at = [e.way * (fly * 24 - 12), 5 + Math.sin(fly * 3) * 1.5, 2]
      const spin = -e.way * q * 4
      const cow = (shape, x, y, z, size, ink) => {
        const [a, b, d] = spin3([x, y, z], 0, 0, spin)
        put3(shape, [at[0] + a, at[1] + b, at[2] + d], size, ink, 0.2, [
          0,
          0,
          spin,
        ])
      }
      cow('box', 0, 0, 0, [2, 1.1, 1], '#ffffff')
      cow('box', 0.3, 0.2, -0.05, [0.7, 0.6, 1], '#191822')
      cow('box', 1.25, 0.4, 0, [0.7, 0.7, 0.7], '#ffffff')
      cow('box', 1.62, 0.25, 0, [0.2, 0.4, 0.6], '#ff9fc8')
      for (const x of [-0.75, 0.75])
        cow('box', x, -0.85, 0, [0.25, 0.7, 0.7], '#ffffff')
    }
  }
}
