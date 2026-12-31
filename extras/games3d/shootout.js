// Shootout. The crew charges through a bank, one set piece after another.
// Touch a target and you shoot it. Every guard wears one hat per crew member,
// in that player's colour, and only goes down once everybody shot theirs off.
//
// The camera always looks straight ahead, so places on screen are easy sums.
// p.x and p.y hold where a player points, from -1 to 1 across the screen.
const shootoutEye = 1.9,
  shootoutWide = 2.354,
  shootoutTall = 2.018,
  shootoutLate = 0.2
const shootoutActs = {
  lobby: [4.5, 'HANDS UP!', 'TAP THE GUARDS'],
  dark: [4.3, 'LIGHTS OUT!', 'RED EYES = SHOOT'],
  shield: [4.5, 'RIOT SHIELDS!', 'WAIT FOR THE PEEK'],
  lamp: [4.3, 'CHANDELIER!', 'BRING IT DOWN'],
  lift: [4.2, 'DING!', 'WATCH THE DOORS'],
  boss: [6, 'BIG BOSS!', 'SHOOT WHAT GLOWS'],
}
const shootoutPleas = ['NOT ME!', 'I TEMP HERE!', 'I HAVE CATS!', 'HELP!']
const shootoutSpots = {
  hat: [0, 4.35],
  left: [-1.75, 2.3],
  right: [1.75, 2.3],
  belt: [0, 1.35],
}
// Where a place in the world lands on a phone, and how big a metre is there.
const shootoutSpot = (x, y, z, cam) => {
  const far = Math.max(0.5, z - cam)
  return [
    180 + (180 * shootoutWide * x) / far,
    210 - (210 * shootoutTall * (y - shootoutEye)) / far,
    (210 * shootoutTall) / far,
  ]
}
const shootoutEase = (n) => {
  n = clamp(n, 0, 1)
  return n * n * (3 - 2 * n)
}
// Every touch counts, even two thumbs at once or a tap shorter than a frame.
globalThis.document?.addEventListener(
  'pointerdown',
  (e) => {
    const canvas = e.target.closest?.('.arena')
    const input = canvas && agentControls()
    if (
      !input ||
      !liveRun.extra ||
      liveRun.game.name !== 'Shootout' ||
      agentClockNow(liveRun) < 0
    )
      return
    input.touch = e.pointerType !== 'mouse'
    const { x, y } = arenaPoint(canvas, e)
    ;(input.spots ??= []).push([x, y])
  },
  true,
)
arcade.push({
  name: 'Shootout',
  how: 'Shoot every guard. Spare the hostages.',
  button: 'TAP the guards',
  pc: 'Click guards or aim with WASD and fire with Space',
  did: 'targets hit',
  roast: 'shot blanks all night.',
  three: true,
  aim: true,
  cursorKeys: true,
  unit: 1000,
  mugFits: (g) => g.kind === 'guard' && !g.lift,
  make(random, secs) {
    const middle = ['dark', 'shield', 'lamp', 'lift']
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[middle[i], middle[j]] = [middle[j], middle[i]]
    }
    const names = ['lobby', ...middle, 'boss']
    const total = names.reduce((sum, name) => sum + shootoutActs[name][0], 0)
    const pace = (secs - 0.4) / total
    const list = [],
      acts = []
    let from = 0
    names.forEach((name, i) => {
      const long = shootoutActs[name][0] * pace
      const act = { name, i, from, to: from + long, cam: i * 8 }
      acts.push(act)
      const flip = random() < 0.5 ? -1 : 1
      // The whole act slows down with the clock, so a long game is a calm one.
      const slow = Math.max(1, pace)
      // Later guards stay a little shorter.
      const stay = 2.5 - 0.16 * i
      const add = (kind, at, x, y, far, more) =>
        list.push({
          act,
          kind,
          i: list.length,
          at: from + at * slow,
          x: x * flip,
          y,
          z: act.cam + far,
          ...more,
          stay: (more?.stay ?? stay) * slow,
          peeks: more?.peeks?.map((peek) => peek.map((n) => n * slow)),
        })
      if (name === 'lobby') {
        add('guard', 0.7, 0, 0, 6)
        add('guard', 1.5, -1.8, 0.9, 7)
        add('hostage', 1.9, 0.2, 2.1, 7.8, { stay: 2.2 })
        add('guard', 2.2, 1.9, 0, 6.5, { stay: 2.2 })
      } else if (name === 'dark') {
        add('guard', 1, -1.6, 0, 6.2)
        add('hostage', 1.3, 1.7, 0, 6.6, { stay: 2.6 })
        add('guard', 1.6, 0.4, 2.1, 7.8)
        add('guard', 2.3, between(random, -0.7, 0.2), 0, 6, { stay: 1.9 })
      } else if (name === 'shield') {
        add('shield', 0.8, -1.35, 0, 6, {
          stay: 3.5,
          peeks: [
            [0.4, 1.5],
            [2.3, 3.7],
          ],
        })
        add('shield', 0.8, 1.35, 0, 6, { stay: 3, peeks: [[1.4, 3.2]] })
        add('guard', 2.1, 0, 2.3, 7.6, { stay: 2.2 })
      } else if (name === 'lamp') {
        add('lamp', 0.8, 0, 4, 7.4, { stay: 2.7 })
        add('guard', 1.9, -1.9, 0.4, 6.4, { stay: 2.2 })
        add('guard', 2.6, 1.9, 0.4, 6.4, { stay: 1.6 })
      } else if (name === 'lift') {
        const lift = (kind, at, x) =>
          add(kind, at, x, 0, 6.9, { stay: 1.45, lift: true })
        lift('guard', 0.8, -2.05)
        lift('hostage', 0.8, 0)
        lift('hostage', 2.75, -2.05)
        lift('guard', 2.75, 0)
        lift('guard', 2.75, 2.05)
      } else {
        const spots = random() < 0.5 ? ['left', 'right'] : ['right', 'left']
        for (const [n, spot] of [...spots, 'hat', 'belt'].entries()) {
          const [x, y] = shootoutSpots[spot]
          add('boss', 0.9 + n * 1.12, x * flip, y, 8.6, { stay: 1.12, spot })
        }
      }
      from += long
    })
    const real = list.filter((g) => g.kind !== 'hostage')
    return { list, acts, count: real.length }
  },
  act: (run, t) =>
    run.world.acts.findLast((act) => t >= act.from) ?? run.world.acts[0],
  // The crew runs on to the next room as each act starts.
  cam(run, t) {
    const { from, i } = this.act(run, t)
    return i ? (i - 1 + shootoutEase((t - from) / 0.75)) * 8 : 0
  },
  target(g, t) {
    const age = t - g.at
    const up = clamp(age * 6, 0, 1) * clamp((g.stay + 0.6 - age) * 5, 0, 1)
    let { x, y } = g
    let open = age > 0.06 && age < g.stay + shootoutLate
    if (g.kind === 'guard' && !g.lift && g.act.i)
      x += Math.sin(age * 3 + g.i) * (0.2 + 0.08 * g.act.i)
    if (g.kind === 'lamp') x += Math.sin(age * 2.2) * 0.85
    if (g.kind === 'shield') {
      open &&= g.peeks.some(([a, b]) => age > a && age < b)
      x += Math.sin(age * 4 + g.i) * 0.06
    }
    return { x, y, z: g.z, up, open, age }
  },
  // How far a touch is from a target. Below 1 is a hit, with room to spare.
  miss(g, t, x, y, cam) {
    const at = this.target(g, t)
    const size = { hostage: [0.55, 1.15], lamp: [1.5, 1.2], boss: [1.2, 1.1] }[
      g.kind
    ] ?? [1, 1.65]
    const middle = { lamp: 0, boss: 0 }[g.kind] ?? 1.35
    const [sx, sy, metre] = shootoutSpot(at.x, at.y + middle, at.z, cam)
    return Math.hypot(
      (x - sx) / Math.max(26, size[0] * metre),
      (y - sy) / Math.max(26, size[1] * metre),
    )
  },
  // What is under a finger. A guard wins from a hostage beside him.
  under(p, run, x, y) {
    let best = null,
      least = 1
    const cam = this.cam(run, run.t)
    for (const g of run.world.list) {
      if (run.t < g.at || run.t > g.at + g.stay + shootoutLate) continue
      if ((p.mask >> g.i) & 1) continue
      const off = this.miss(g, run.t, x, y, cam)
      if (off < least) {
        best = g
        least = off
      }
    }
    return best
  },
  init(p, run) {
    p.x = p.y = 0
    p.of = run.world.count
    p.did = p.wait = p.rest = p.bad = 0
    p.marks = []
    p.dye = []
  },
  shoot(p, run, x, y) {
    if (p.wait > 0 || p.state === 1) return
    p.x = clamp(x / 180 - 1, -1, 1)
    p.y = clamp(1 - y / 210, -1, 1)
    p.wait = 0.11
    p.shots = (p.shots ?? 0) + 1
    p.flash = 1
    if (p.me) {
      tone(95, 0.12, 0.09)
      tone(1900, 0.03, 0.03)
      buzz(12)
      run.shake = Math.max(run.shake, 0.3)
    }
    const mark = (text, color) =>
      p.me && p.marks.push({ x, y, text, color, at: run.t })
    const g = this.under(p, run, x, y)
    if (!g) {
      // A touch on somebody already done, or on the glass, is no crime.
      const cam = this.cam(run, run.t)
      const done = run.world.list.some(
        (g) =>
          run.t > g.at &&
          run.t < g.at + g.stay + 0.9 &&
          this.miss(g, run.t, x, y, cam) < 1,
      )
      if (done) return
      if (this.act(run, run.t).name === 'lamp' && y > 150 && y < 330)
        return mark('BULLETPROOF', '#c9e8ff')
      p.streak = 0
      if (p.bad < 3) mark('MISS', '#c1bbd0')
      // Spraying the whole room jams the gun for a moment.
      if (++p.bad < 4) return
      p.bad = 0
      hurt(p, run, 0.8)
      mark('JAMMED!', '#ff7a6b')
      p.popAt = 9
      return
    }
    if (!this.target(g, run.t).open) {
      if (p.me) tone(1500, 0.12, 0.05)
      return mark('CLANG!', '#c9e8ff')
    }
    p.bad = 0
    if (g.kind === 'hostage') {
      p.mask |= 1 << g.i
      hurt(p, run, 0.7)
      mark('OOPS, KEVIN!', '#ff7a6b')
      p.popAt = 9
      return
    }
    good(p, g.i)
    p.did++
    p.popAt = 9
    if (p.me) run.shake = 0.6
  },
  step(p, run, dt, input) {
    p.wait -= dt
    const { spots, aimer } = input
    // Bots and mice point first. A finger points and fires in one go.
    const look = input.aim ?? input.look
    if (input.cursor) {
      const { x, y } = input.cursor
      const travel = (dt * 335) / Math.max(1, Math.hypot(x, y))
      p.x = clamp(p.x + (travel * x) / 180, -1, 1)
      p.y = clamp(p.y + (travel * y) / 210, -1, 1)
    } else if (look) {
      p.x = clamp(look[0] / 0.75, -1, 1)
      p.y = clamp(1 - (0.4 - look[1]) / 0.325, -1, 1)
    }
    if (spots?.length)
      for (const [x, y] of spots.splice(0)) this.shoot(p, run, x, y)
    else if (input.taps && !input.touch)
      this.shoot(p, run, 180 * (1 + p.x), 210 * (1 - p.y))
    else if (aimer) {
      // Resting a dragged finger on somebody shoots them too.
      p.x = clamp(aimer.x / 180 - 1, -1, 1)
      p.y = clamp(1 - aimer.y / 210, -1, 1)
      const g = this.under(p, run, aimer.x, aimer.y)
      p.rest = g && this.target(g, run.t).open && g === p.over ? p.rest + dt : 0
      // Someone who walks under a finger that lies still is not your fault.
      if (g !== p.over) p.slid = p.x !== p.wasX || p.y !== p.wasY
      p.over = g
      p.wasX = p.x
      p.wasY = p.y
      if (p.rest > 0.16 && (p.slid || g.kind !== 'hostage'))
        this.shoot(p, run, aimer.x, aimer.y)
    }
    if (!p.me) return
    p.marks = p.marks.filter((m) => run.t - m.at < 0.7)
    p.dye = p.dye.filter((d) => run.t - d.at < 0.9)
    // A guard you left standing fires his dye pack at your face.
    for (const g of run.world.list) {
      const end = g.at + g.stay + 0.3
      if (g.kind === 'hostage' || g.kind === 'lamp') continue
      if (run.t < end || run.t - dt >= end || (p.mask >> g.i) & 1) continue
      const [x, y] = [
        Math.random() < 0.5
          ? between(Math.random, 35, 90)
          : between(Math.random, 270, 325),
        between(Math.random, 90, 290),
      ]
      p.dye.push({ x, y, at: run.t, turn: Math.random() * 6 })
      p.dye.splice(0, p.dye.length - 2)
      run.shake = 1
      buzz(50)
      tone(180, 0.18, 0.06)
    }
  },
  guest(p, run) {
    const cam = this.cam(run, run.t)
    p.spot ??= [180, 210]
    p.tried ??= {}
    const g = run.world.list.find((g) => {
      const { age } = this.target(g, run.t)
      if (age < 0.3 || age > g.stay || (p.mask >> g.i) & 1) return false
      if (p.tried[g.i]) return false
      return g.kind !== 'hostage' || !guestNails(p, g.i)
    })
    let taps = 0
    if (g) {
      const at = this.target(g, run.t)
      const middle = g.kind === 'boss' || g.kind === 'lamp' ? 0 : 1.3
      let [x, y] = shootoutSpot(at.x, at.y + middle, at.z, cam)
      // A bad shot goes over his head.
      const bad = g.kind !== 'hostage' && !guestNails(p, g.i)
      if (bad) y = Math.max(12, y - 150)
      const far = Math.hypot(x - p.spot[0], y - p.spot[1])
      const go = Math.min(1, (850 * tickRate) / (far || 1))
      p.spot[0] += (x - p.spot[0]) * go
      p.spot[1] += (y - p.spot[1]) * go
      p.aimed = far < 16 && at.open ? (p.aimed ?? 0) + tickRate : 0
      if (p.aimed > 0.3 - p.skill * 0.15) {
        taps = 1
        p.aimed = 0
        if (bad) p.tried[g.i] = true
      }
    }
    const [x, y] = p.spot
    return { aim: [(x / 180 - 1) * 0.75, 0.4 - (y / 420) * 0.65], taps }
  },
  setup(c) {
    c.hurtBy = c.over = c.row = 0
    c.slow = []
    c.sayAt = -9
  },
  crew(c, run) {
    const note = (text, clean) => {
      // The hud shows these itself, one at a time.
      c.say = text
      c.clean = clean
      c.sayAt = run.s
    }
    for (const g of run.world.list) {
      if (run.s < g.at || (c.over >> g.i) & 1) continue
      const hit = c.members.reduce(
        (sum, m) => sum + m.share * hitBit(m, g.i),
        0,
      )
      const late = run.s > g.at + g.stay + 0.35
      if (g.kind === 'hostage') {
        // Each trigger finger is charged for the same poor man.
        const extra = hit - (g['cost' + c.team] ?? 0)
        if (extra > 0) {
          g['cost' + c.team] = hit
          c.hurtBy += extra
          c.row = 0
          note('HOSTAGE DOWN!', false)
        }
        if (late) c.over |= 1 << g.i
        continue
      }
      const all = hit > 0.999
      if (!all && !late) continue
      c.over |= 1 << g.i
      c.row = all ? c.row + 1 : 0
      if (all) {
        const big = { lamp: 'FLATTENED!', shield: 'SHIELD SMASHED!' }[g.kind]
        if (big) note(big, true)
        else if (g.spot === 'belt') note('PANTS DOWN!', true)
        else if (c.row % 4 === 0) note(c.row + ' IN A ROW!', true)
      } else {
        c.slow = c.members.filter((m) => !hitBit(m, g.i)).map((m) => m.p.seat)
        note('', false)
      }
    }
  },
  view(p, run, t) {
    const cam = this.cam(run, t)
    if (run.focus < 0)
      return [
        [0, 3, cam - 3.4],
        [0, 1.9, cam + 7],
      ]
    const since = t - this.act(run, t).from
    const bob =
      since < 0.75 && cam && !calmArcade() ? Math.sin(since * 17) * 0.06 : 0
    return [
      [0, shootoutEye + bob, cam],
      [0, shootoutEye + bob, cam + 9],
    ]
  },
  sky: '#10363c',
  reach: 75,
  // One person. Tips over around the feet, and can be drawn at any size.
  person(at, kind, tip, big = 1, flash = false, hands = 0, extra = {}) {
    const put = (shape, x, y, z, size, color, shine = 0) => {
      const [dx, dy, dz] = spin3([x * big, y * big, z * big], 0, tip, 0)
      put3(
        shape,
        [at.x + dx, at.y + dy, at.z + dz],
        size.map((n) => n * big),
        flash ? '#ffffff' : color,
        flash ? 1 : shine,
        [0, tip, 0],
      )
    }
    const skin = kind === 'hostage' ? '#ffd3a0' : '#f0b58a'
    if (kind === 'hostage') {
      put('tube', 0, 0.75, 0, [0.7, 1.1, 0.5], '#f7f4ea', 0.4)
      put('box', 0, 0.85, -0.28, [0.14, 0.7, 0.06], '#35b46a')
      put('box', 0, 0.12, 0, [0.6, 0.3, 0.45], '#3d5a80')
      put('ball', 0, 1.62, 0, [0.68, 0.72, 0.66], skin)
      put('ball', 0, 1.86, 0.06, [0.74, 0.42, 0.7], '#8a4b2a')
      put('ball', 0, 1.42, -0.32, [0.2, 0.2 + 0.06 * hands, 0.06], '#5b1f26')
      for (const side of [-1, 1]) {
        put(
          'tube',
          side * 0.55,
          1.65 + hands * 0.1,
          0,
          [0.18, 0.9, 0.18],
          '#f7f4ea',
          0.4,
        )
        put('ball', side * 0.55, 2.2 + hands * 0.1, 0, [0.28, 0.32, 0.2], skin)
        put('ball', side * 0.16, 1.68, -0.3, [0.2, 0.22, 0.1], '#ffffff', 1)
        put('ball', side * 0.16, 1.68, -0.35, [0.07, 0.08, 0.05], '#191822')
      }
      return
    }
    // Guards are round, red and moustached.
    const legs = extra.boxers ? skin : '#7d1230'
    for (const side of [-1, 1])
      put('tube', side * 0.24, 0.2, 0, [0.34, 0.45, 0.36], legs)
    if (extra.boxers) {
      put('tube', 0, 0.52, 0, [0.98, 0.42, 0.78], '#ffffff', 0.5)
      for (const [x, y] of [
        [-0.28, 0.48],
        [0, 0.6],
        [0.28, 0.48],
      ])
        put('ball', x, y, -0.38, [0.14, 0.14, 0.06], '#ff5f8f', 0.8)
      put('tube', 0, 0.08, 0, [0.95, 0.16, 0.7], '#7d1230')
    }
    put('ball', 0, 0.95, 0, [1.15, 1.15, 0.9], '#e8323c', 0.25)
    put('tube', 0, 0.66, 0, [1.08, 0.13, 0.86], '#191822')
    if (!extra.boxers)
      put('box', 0, 0.66, -0.44, [0.26, 0.2, 0.08], '#ffd068', 0.8)
    for (const y of [0.95, 1.2])
      put('ball', 0, y, -0.44, [0.1, 0.1, 0.08], '#ffd068', 0.8)
    put('ball', 0, 1.68, 0, [0.78, 0.74, 0.7], skin)
    put('box', 0, 1.58, -0.36, [0.5, 0.13, 0.12], '#3a2018')
    put('ball', 0, 1.7, -0.38, [0.16, 0.16, 0.14], '#ff8d74')
    for (const side of [-1, 1]) {
      put('ball', side * 0.17, 1.82, -0.31, [0.17, 0.17, 0.08], '#ffffff', 0.7)
      put('ball', side * 0.17, 1.81, -0.36, [0.08, 0.09, 0.04], '#191822')
      if (extra.bags) continue
      put('ball', side * 0.42, 1.05, -0.38, [0.26, 0.26, 0.5], '#c9222f')
    }
    if (!extra.bags) put('box', 0, 1.08, -0.72, [0.16, 0.18, 0.5], '#191822')
  },
  hat(at, y, color, big = 1, turn = no3) {
    tube3(
      [at.x, y, at.z],
      [0.98 * big, 0.07 * big, 0.98 * big],
      color,
      0.5,
      turn,
    )
    tube3(
      [at.x, y + 0.13 * big, at.z],
      [0.62 * big, 0.24 * big, 0.62 * big],
      color,
      0.5,
      turn,
    )
  },
  hall(run, t, cam) {
    const end = run.world.acts[5].cam + 14
    box3([0, -0.05, 30], [24, 0.1, 90], '#d9c69c')
    box3([0, 0.01, 27], [4.4, 0.04, 70], '#17545a')
    for (const side of [-1, 1]) {
      box3([side * 2.3, 0.02, 27], [0.18, 0.05, 70], '#ffd068', 0.4)
      box3([side * 7.4, 4, 30], [0.4, 8, 80], '#2b8a86')
      box3([side * 7.1, 0.5, 30], [0.3, 1, 80], '#1a5a5c')
      box3([side * 7.1, 6.2, 30], [0.3, 0.25, 80], '#ffd068', 0.4)
    }
    box3([0, 8, 30], [16, 0.2, 80], '#174a50')
    const first = Math.floor(cam / 4)
    for (let i = first; i < first + 8; i++) {
      const z = i * 4 + 2
      if (z > end) break
      for (const side of [-1, 1]) {
        tube3([side * 5, 3.7, z], [0.9, 7.4, 0.9], '#f6ead0')
        tube3([side * 5, 0.3, z], [1.3, 0.6, 1.3], '#ffd068', 0.3)
        tube3([side * 5, 7.2, z], [1.4, 0.6, 1.4], '#ffd068', 0.3)
        box3(
          [side * (i % 2 ? 1.1 : 3.4), 0, z],
          [1.1, 0.03, 2],
          i % 2 ? '#1f6b70' : '#c4ad7c',
        )
        // Paintings of dead bankers. A TV draws two halls, so it skips them.
        if (run.focus < 0) continue
        box3([side * 7.12, 3.4, z + 2], [0.1, 2.2, 1.7], '#ffd068', 0.3)
        box3([side * 7.05, 3.4, z + 2], [0.1, 1.8, 1.3], '#6b3b4c')
        ball3([side * 7, 3.6, z + 2], [0.1, 0.7, 0.6], '#f0b58a')
      }
      if (i % 2) box3([0, 7.7, z], [10, 0.4, 0.6], '#f6ead0')
    }
    // The vault they are after. It swings open for the boss.
    const boss = run.world.acts[5]
    const open = shootoutEase((t - boss.from - 0.2) / 0.7)
    box3([0, 4, end], [16, 8.4, 0.6], '#2b8a86')
    tube3([0, 3.2, end - 0.3], [6.6, 0.5, 6.6], '#ffd068', 0.4, [
      0,
      Math.PI / 2,
      0,
    ])
    tube3(
      [0, 3.2, end - 0.45],
      [5.8, 0.5, 5.8],
      open ? '#3a2c12' : '#aab6cb',
      0,
      [0, Math.PI / 2, 0],
    )
    if (open)
      for (let i = 0; i < 12; i++)
        box3(
          [((i % 5) - 2) * 0.85, 0.9 + Math.floor(i / 5) * 0.5, end - 1.2],
          [0.75, 0.42, 0.7],
          i % 2 ? '#ffd068' : '#ffb52e',
          0.9,
        )
    const turn = [open * 1.9, Math.PI / 2, 0]
    const x = -3 * open * 1.5
    tube3([x, 3.2, end - 0.8 - open], [5.4, 0.5, 5.4], '#aab6cb', 0, turn)
    if (!open)
      for (let i = 0; i < 3; i++)
        box3([0, 3.2, end - 1.2], [3, 0.24, 0.24], '#ffd068', 0.4, [
          0,
          0,
          i * 1.05,
        ])
  },
  scene(run, team, t) {
    // Time stops with the whistle, but whoever is falling may finish.
    if (t >= run.secs) t = Math.max(t, run.clock)
    const cam = this.cam(run, t)
    this.hall(run, t, cam)
    const c = run.crews[team]
    const looks = run.looks ?? []
    const color = (m) => looks[m.p.seat]?.color ?? '#ffffff'
    const busy = this.act(run, t)
    const dt = run.beat60 / 60
    const fly = ((run.fly ??= [[], []])[team] = run.fly[team].filter(
      (hat) => (hat.life -= dt) > 0,
    ))
    for (const hat of fly) {
      hat.v[1] -= 14 * dt
      hat.x += hat.v[0] * dt
      hat.y += hat.v[1] * dt
      hat.z += hat.v[2] * dt
      this.hat(hat, hat.y, hat.color, hat.big, [hat.life * 9, hat.life * 11, 0])
    }
    // Desks and lift doors grow out of the floor as their act begins.
    for (const act of run.world.acts) {
      if (t < act.from || t > act.to + 0.3) continue
      const grow =
        shootoutEase((t - act.from - 0.25) * 3) *
        clamp((act.to + 0.3 - t) * 5, 0, 1)
      const z = act.cam
      if (act.name === 'lift')
        for (const side of [-1, 0, 1]) {
          const x = side * 2.05
          const h = 3.5 * grow
          const open = Math.max(
            0,
            ...run.world.list
              .filter((g) => g.act === act && Math.abs(g.x - x) < 0.1)
              .map(
                (g) =>
                  clamp((t - g.at) * 7, 0, 1) *
                  clamp((g.at + g.stay + 0.45 - t) * 6, 0, 1),
              ),
          )
          box3([x, h - 1.75, z + 8], [1.9, 3.5, 0.2], '#5a3b22')
          for (const edge of [-1, 1]) {
            box3(
              [x + edge * 0.98, h - 1.75, z + 6.4],
              [0.16, 3.5, 0.6],
              '#ffd068',
              0.3,
            )
            const slide = 0.45 + open * 0.42
            box3(
              [x + edge * slide, h - 1.85, z + 6.3],
              [0.9 - open * 0.84, 3.3, 0.14],
              '#aebdcc',
            )
          }
          box3([x, h + 0.15, z + 6.4], [2.1, 0.5, 0.7], '#b8862f')
          ball3(
            [x, h + 0.15, z + 6],
            [0.3, 0.3, 0.2],
            open ? '#8df07f' : '#ff5f56',
            1,
          )
        }
      if (act.name === 'lamp') {
        const lamp = run.world.list.find(
          (g) => g.act === act && g.kind === 'lamp',
        )
        const fell = lamp['fall' + team]
        const flat = fell != null && t - fell > 0.38
        if (flat && !lamp['bang' + team]) {
          lamp['bang' + team] = true
          burst3(run, [0, 1, z + 7], ['#ffd068', '#ffffff', '#c9e8ff'], 60, 9)
          run.shake = 1
          if (run.sounds) tone(70, 0.4, 0.1)
        }
        for (const side of [-1, 0, 1]) {
          const laugh = Math.abs(Math.sin(t * 9 + side)) * 0.12
          const at = {
            x: side * 1.05,
            y: (grow - 1) * 2.4 + (flat ? 0 : laugh),
            z: z + 8,
          }
          if (flat) tube3([at.x, 0.12, at.z], [1.4, 0.16, 1.1], '#e8323c')
          else this.person(at, 'guard', 0)
        }
        box3([0, 0.45 * grow, z + 7.2], [4, 0.9 * grow, 0.5], '#7a4b2c')
        if (!flat) {
          for (let i = 0; i < 6; i++)
            box3(
              [-1.95 + i * 0.78, 1.55 * grow, z + 7.2],
              [0.07, 1.4 * grow, 0.07],
              '#dff3ff',
              0.8,
            )
          box3([0, 2.25 * grow, z + 7.2], [4.1, 0.1, 0.1], '#dff3ff', 0.8)
        }
      }
      for (const g of run.world.list) {
        if (g.act !== act || g.lift || !['guard', 'hostage'].includes(g.kind))
          continue
        const h = (g.y + 0.75) * grow
        box3([g.x, h / 2, g.z - 0.85], [2, h, 0.6], '#8a5530')
        box3([g.x, h, g.z - 0.85], [2.2, 0.12, 0.85], '#ffd99a')
        box3([g.x, h * 0.5, g.z - 1.17], [1.4, h * 0.5, 0.05], '#6d4022')
      }
    }
    const boss = run.world.acts[5]
    if (t > boss.from) this.boss(run, c, t, boss, color)
    for (const g of run.world.list) {
      if (t < g.at) continue
      const at = this.target(g, t)
      const need = c.members
      const hits = need.filter((m) => (m.p.mask >> g.i) & 1)
      // The boss loses a piece if at least half the crew was quick enough.
      const half =
        g.kind === 'boss' &&
        t > g.at + g.stay + shootoutLate &&
        hits.length >= need.length / 2
      const down =
        g.kind === 'hostage'
          ? hits.length > 0
          : half || hits.length === need.length
      const fell = (g['fall' + team] ??= down ? t : null)
      const top =
        g.kind === 'shield' || g.kind === 'guard'
          ? at.y + 2.08 + (at.up - 1) * 3
          : at.y
      // Knock a hat off for every new hit.
      const seen = (g['seen' + team] ??= {})
      need.forEach((m) => {
        if (!((m.p.mask >> g.i) & 1) || seen[m.p.seat]) return
        seen[m.p.seat] = true
        g['bump' + team] = t
        const ink = g.kind === 'hostage' ? '#ff5f56' : color(m)
        burst3(
          run,
          [at.x, at.y + (g.kind === 'guard' ? 1.4 : 0.3), at.z - 0.6],
          [ink, '#ffffff', '#ffd068'],
          8,
          5,
        )
        if (g.kind === 'hostage' || calmArcade()) return
        fly.push({
          x: at.x,
          y: top + 0.3,
          z: at.z,
          life: 0.8,
          color: ink,
          big: g.kind === 'boss' ? 1.4 : 1,
          v: [
            (Math.random() - 0.5) * 9,
            5 + Math.random() * 3,
            3 + Math.random() * 4,
          ],
        })
      })
      const bump = Math.max(0, 1 - (t - (g['bump' + team] ?? -9)) * 5)
      if (g.kind === 'boss') continue
      if (g.kind === 'lamp') {
        if (t > g.act.to + 0.3) continue
        const drop = fell == null ? 0 : (t - fell) ** 2 * 26
        const y = Math.max(
          0.4,
          at.y + (1 - shootoutEase(at.age * 3)) * 3 - drop,
        )
        const x = fell == null ? at.x : at.x * Math.max(0, 1 - (t - fell) * 2.6)
        tube3([x, y, at.z], [2.5, 0.16, 2.5], '#ffd068', 0.7)
        tube3([x, y + 0.45, at.z], [1.4, 0.14, 1.4], '#ffd068', 0.7)
        ball3([x, y + 0.1, at.z], [0.7, 0.8, 0.7], '#fff6c9', 1)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283
          tube3(
            [x + Math.cos(a) * 1.15, y + 0.25, at.z + Math.sin(a) * 1.15],
            [0.16, 0.4, 0.16],
            '#ffffff',
            1,
          )
          ball3(
            [x + Math.cos(a) * 1.15, y - 0.2, at.z + Math.sin(a) * 1.15],
            [0.2, 0.34, 0.2],
            '#c9e8ff',
            1,
          )
        }
        need.forEach((m, i) => {
          if ((m.p.mask >> g.i) & 1) return
          const side = (i - (need.length - 1) / 2) * 0.7
          tube3([x + side, y + 2.4, at.z - 0.3], [0.2, 4, 0.2], color(m), 0.8)
        })
        continue
      }
      const gone = fell == null ? 0 : t - fell
      // The doors have closed on him.
      if (g.lift && at.age > g.stay + 0.45) continue
      if (gone > 0.9 || (fell == null && at.up <= 0)) continue
      const body = {
        x: at.x,
        y:
          at.y +
          (g.lift ? 0 : (at.up - 1) * 3) +
          (gone ? gone * 5 - gone * gone * 9 : 0),
        z: at.z + gone * 5 + bump * 0.25,
      }
      const tip = gone * 5 + bump * 0.25
      const white = bump > 0.55
      if (g.kind === 'hostage') {
        this.person(body, 'hostage', gone * 2, 1, white, Math.sin(t * 9 + g.i))
        continue
      }
      this.person(body, 'guard', tip, 1, white)
      if (fell != null) continue
      // The hats still to be shot off.
      let n = 0
      for (const m of need)
        if (!((m.p.mask >> g.i) & 1))
          this.hat(body, body.y + 2.08 + n++ * 0.3, color(m))
      if (g.kind === 'shield') {
        const peek = clamp(
          Math.max(
            ...g.peeks.map(([a, b]) =>
              Math.min((at.age - a) * 6 + 1, (b - at.age) * 6),
            ),
          ),
          0,
          1,
        )
        const x = body.x + peek * 1.05 * Math.sign(g.x)
        const lean = [
          peek * 0.5 * Math.sign(g.x),
          0,
          -peek * 0.25 * Math.sign(g.x),
        ]
        box3(
          [x, body.y + 1, body.z - 0.95],
          [1.5, 2, 0.14],
          '#2f4f86',
          0.2,
          lean,
        )
        box3(
          [x, body.y + 1.55, body.z - 1.05],
          [1, 0.3, 0.08],
          '#bfe6ff',
          0.8,
          lean,
        )
        box3(
          [x, body.y + 0.8, body.z - 1.05],
          [1.1, 0.34, 0.08],
          '#ffd068',
          0.6,
          lean,
        )
      }
    }
  },
  boss(run, c, t, act, color) {
    const { team } = c
    const list = run.world.list.filter((g) => g.kind === 'boss')
    const off = (spot) =>
      list.find((g) => g.spot === spot)['fall' + team] != null
    const come = shootoutEase((t - act.from - 0.2) / 0.8)
    const fells = list.map((g) => g['fall' + team])
    const beaten = off('belt') && fells.filter((n) => n != null).length > 2
    const gone = beaten ? Math.max(0, t - Math.max(...fells) - 0.45) : 0
    const bump = Math.max(
      0,
      ...list.map((g) => 1 - (t - (g['bump' + team] ?? -9)) * 5),
    )
    const x = Math.sin(t * 5) * 0.05
    const z = act.cam + 13 - come * 3.9
    const stomp = come < 1 ? Math.abs(Math.sin(t * 12)) * 0.2 : 0
    const at = { x, y: stomp, z: z + bump * 0.3 + gone * 3 }
    const tip = Math.min(1.5, gone * 3) + bump * 0.1
    const extra = { bags: true, boxers: off('belt') }
    this.person(at, 'guard', tip, 2.05, bump > 0.55, 0, extra)
    if (gone > 0.4 && !act['bang' + team]) {
      act['bang' + team] = true
      burst3(run, [0, 2, z], ['#ffd068', '#ffb52e', '#fff6c9'], 90, 11)
      run.shake = 1
      if (run.sounds) tone(60, 0.5, 0.1)
    }
    if (gone) return
    for (const [spot, side] of [
      ['left', -1],
      ['right', 1],
    ]) {
      ball3(
        [at.x + side * 1.25, 2.35, at.z - 0.3],
        [0.65, 0.65, 0.9],
        '#c9222f',
      )
      // One flip decides which side a bag is on, so ask the bag itself.
      const g = list.find((g) => g.spot === spot)
      if (g['fall' + team] != null) continue
      ball3([g.x, 2.2, at.z - 0.6], [1.15, 1.25, 1.1], '#e6cf94', 0.3)
      ball3([g.x, 2.85, at.z - 0.6], [0.5, 0.4, 0.5], '#b8862f')
      box3([g.x, 2.2, at.z - 1.15], [0.2, 0.7, 0.1], '#3a7d3a', 0.5)
      box3([g.x, 2.2, at.z - 1.13], [0.5, 0.18, 0.1], '#3a7d3a', 0.5)
    }
    if (!off('hat')) {
      tube3([at.x, 4.05, at.z], [2.1, 0.14, 2.1], '#2a2438', 0.3)
      tube3([at.x, 4.65, at.z], [1.35, 1.1, 1.35], '#2a2438', 0.3)
      tube3([at.x, 4.25, at.z], [1.42, 0.24, 1.42], '#ffd068', 0.7)
    }
  },
  body(run, p, look, x, y, z, t) {
    // The heroes' colours are only known here and in the hud.
    ;(run.looks ??= [])[p.seat] = look
    if (p.me) return null
    const cam = this.cam(run, t)
    if (run.focus < 0) {
      const side = (p.idx - (p.size - 1) / 2) * 1.15
      hero3(run, p, look, [side, 0, cam], p.x * 0.4, 0, 0, 'aim')
      return [side, 1.75, cam]
    }
    // Your crew kneels beside you, in the corners.
    const mine = run.players[run.focus]
    const slot = p.idx - (p.idx > mine.idx)
    const side = [-1.2, 1.25, -0.45][slot] ?? 0
    const kick = (p.flash ?? 0) * 0.12
    hero3(run, p, look, [side, -0.35, cam + 3.7 - kick], p.x * 0.5, 0, 0, 'aim')
    return [side, 1.18, cam + 3.7]
  },
  // Darkness with a hole wherever somebody shines a light.
  dark(pen, frame, much, lights) {
    const mask = (this.mask ??= document.createElement('canvas'))
    const w = (mask.width = Math.round(frame.w / 2)),
      h = (mask.height = Math.round(frame.h / 2))
    const ink = mask.getContext('2d')
    ink.fillStyle = `rgba(4,5,16,${0.9 * much})`
    ink.fillRect(0, 0, w, h)
    ink.globalCompositeOperation = 'destination-out'
    for (const [x, y, size, strong = 1] of lights) {
      const [a, b] = [(x - frame.x) / 2, (y - frame.y) / 2]
      const glow = ink.createRadialGradient(a, b, size / 6, a, b, size / 2)
      glow.addColorStop(0, `rgba(0,0,0,${strong})`)
      glow.addColorStop(1, 'rgba(0,0,0,0)')
      ink.fillStyle = glow
      ink.fillRect(0, 0, w, h)
    }
    pen.drawImage(mask, frame.x, frame.y, frame.w, frame.h)
  },
  hud(pen, run, c, frame, looks, spot, me) {
    const t = clamp(
      me || !run.players.some((p) => p.ghost) ? run.clock : run.s,
      0,
      run.secs,
    )
    const act = this.act(run, t)
    const cam = this.cam(run, t)
    const aims = c.members.map(({ p }) => {
      const at = spot([
        (p.x * 8) / shootoutWide,
        shootoutEye + (p.y * 8) / shootoutTall,
        cam + 8,
      ])
      return [p, at ?? [180, frame.y + frame.h / 2]]
    })
    // Only one shout at a time, and never over a title.
    const age = t - act.from - (act.i ? 0 : 0.7)
    const titled = age > 0 && age < 1.25 && run.done == null
    let called = false
    const live = run.world.list.filter(
      (g) => t > g.at && t < g.at + g.stay + shootoutLate,
    )
    const place = (g, more) => {
      const at = this.target(g, t)
      const p = spot([at.x, at.y + more, at.z])
      return p && [...p, (frame.h * shootoutTall) / 2 / p[2]]
    }
    if (act.name === 'dark') {
      const age = t - act.from
      const much = Math.min(
        clamp((age - 0.35) * 5, 0, 1),
        clamp((act.to - t) * 5, 0, 1),
      )
      const lights = aims.map(([p, at]) => [at[0], at[1], p.me ? 105 : 70])
      for (const g of live) {
        const at = place(g, 1.5)
        if (at) lights.push([at[0], at[1], at[2] * 1.7, 0.55])
      }
      this.dark(pen, frame, much, lights)
      for (const g of live) {
        const at = place(g, 1.8)
        if (!at || g['fall' + c.team] != null) continue
        const size = at[3] * 0.13
        for (const side of [-1, 1]) {
          const x = at[0] + side * at[3] * 0.19
          pen.fillStyle = g.kind === 'hostage' ? '#ffffff' : '#ff2f2f'
          circleAt(pen, x, at[1], size)
          pen.fillStyle = g.kind === 'hostage' ? '#191822' : '#ffd0b0'
          circleAt(pen, x, at[1], size * 0.4)
        }
      }
    }
    for (const g of live) {
      if (g['fall' + c.team] != null) continue
      if (g.kind === 'hostage') {
        const at = place(g, 2.75)
        if (!at) continue
        const text = shootoutPleas[g.i % 4]
        const small = me ? 1 : 0.7
        pen.fillStyle = '#ffffff'
        const w = (text.length * 8 + 18) * small
        const x = clamp(
          at[0],
          frame.x + w / 2 + 4,
          frame.x + frame.w - w / 2 - 4,
        )
        roundBox(pen, x - w / 2, at[1] - 22 * small, w, 24 * small, 9)
        pen.beginPath()
        pen.moveTo(at[0] - 6, at[1])
        pen.lineTo(at[0] + 6, at[1])
        pen.lineTo(at[0], at[1] + 9 * small)
        pen.fill()
        pen.fillStyle = '#1b6e42'
        pen.font = `${17 * small}px Big, Impact, sans-serif`
        pen.textAlign = 'center'
        pen.fillText(text, x, at[1] - 4 * small)
        continue
      }
      const body = g.kind === 'guard' || g.kind === 'shield'
      const at = place(g, body ? 1.2 : 0)
      if (!at) continue
      const state = this.target(g, t)
      if (run.mugs.includes(g.i))
        mug(pen, at[0] + at[3] * 0.75, at[1], me ? 1.4 : 0.8)
      const left = clamp(1 - state.age / g.stay, 0, 1)
      const waits = c.members.filter((m) => !((m.p.mask >> g.i) & 1))
      const mine = me && waits.some((m) => m.p.me)
      if (mine && body && state.open) {
        // An arrow in your own colour over everyone you still owe a bullet.
        const high = place(g, 2.35 + waits.length * 0.3)
        const y = Math.max(52, high[1]) + Math.sin(t * 10) * 4
        pen.beginPath()
        pen.moveTo(at[0] - 15, y - 20)
        pen.lineTo(at[0] + 15, y - 20)
        pen.lineTo(at[0], y)
        pen.closePath()
        pen.lineWidth = 6
        pen.strokeStyle = '#100f1a'
        pen.stroke()
        pen.fillStyle = looks[me.seat].color
        pen.fill()
      }
      if (!body) {
        // One slice of ring per crew member, bright until they have hit it.
        const size =
          at[3] * (g.kind === 'boss' ? 1 : 1.45) + Math.sin(t * 9) * 3
        const slice = 6.283 / c.members.length
        c.members.forEach((m, i) => {
          pen.lineWidth = 7
          pen.strokeStyle = waits.includes(m)
            ? looks[m.p.seat].color
            : '#ffffff30'
          pen.beginPath()
          pen.arc(
            at[0],
            at[1],
            size,
            i * slice + 0.1 - 1.57,
            (i + 1) * slice - 0.1 - 1.57,
          )
          pen.stroke()
        })
        if (mine || !me) {
          pen.globalAlpha = 0.35
          pen.fillStyle = '#ffe14d'
          circleAt(pen, at[0], at[1], size * left)
          pen.globalAlpha = 1
        }
      } else if (mine && state.open && left < 0.55) {
        // He is about to fire.
        pen.strokeStyle = '#ff3b3b'
        pen.lineWidth = 4
        pen.beginPath()
        pen.arc(at[0], at[1] - at[3] * 0.1, at[3] * (0.4 + left * 1.1), 0, 7)
        pen.stroke()
      }
      // Yours is off. Shout at whoever is still dawdling.
      if (me && !mine && !called && !titled && waits.length && state.age > 1) {
        called = true
        const who = looks[waits[0].p.seat]
        const high = body ? place(g, 2.75 + waits.length * 0.3)[1] : at[1] + 6
        arcadeText(
          pen,
          who.name + '?!',
          clamp(at[0], 45, 315),
          high,
          22,
          who.color,
        )
      }
    }
    // Shots leave a line in the shooter's colour.
    for (const [p, at] of aims) {
      const ink = looks[p.seat].color
      const flash = p.flash ?? 0
      const slot = p.idx - (me && p.idx > me.idx)
      const from = !me
        ? spot([(p.idx - (p.size - 1) / 2) * 1.15, 1.1, cam + 0.5])
        : p.me
          ? null
          : spot([[-1.2, 1.25, -0.45][slot] ?? 0, 0.6, cam + 4.2])
      if (from && flash > 0.05) {
        pen.globalAlpha = flash
        pen.strokeStyle = ink
        pen.lineWidth = 5 * flash
        pen.beginPath()
        pen.moveTo(from[0], from[1])
        pen.lineTo(at[0], at[1])
        pen.stroke()
        pen.fillStyle = '#ffe28a'
        circleAt(pen, from[0], from[1], 13 * flash)
        pen.globalAlpha = 1
      }
      if (p.me) continue
      pen.strokeStyle = ink
      pen.lineWidth = 3
      pen.beginPath()
      pen.arc(at[0], at[1], me ? 8 : 6, 0, 7)
      pen.stroke()
    }
    if (me) this.gun(pen, run, me, looks[me.seat].color, t)
    // Say what is coming while the crew runs to the next room.
    const [, title, tip] = shootoutActs[act.name]
    if (titled) {
      const slam = Math.max(0, 0.15 - age) * 260
      const y = frame.y + (me ? 205 : 110)
      pen.globalAlpha = clamp((1.25 - age) * 5, 0, 1)
      arcadeText(pen, title, 180, y, (me ? 50 : 34) + slam, '#ffe14d')
      arcadeText(pen, tip, 180, y + (me ? 32 : 22), me ? 25 : 17, '#ffffff')
      pen.globalAlpha = 1
    }
    // Otherwise the latest news, in the same place every time.
    const late = run.s - c.sayAt
    if (c.sayAt > 0 && c.sayAt !== c.heard) {
      c.heard = c.sayAt
      if (run.sounds) tone(c.clean ? 1175 : 98, c.clean ? 0.16 : 0.3, 0.035)
    }
    if (!titled && late < 1.1 && run.done == null) {
      const text =
        c.say ||
        (c.slow.length === c.members.length
          ? 'EVERYBODY'
          : c.slow.map((seat) => looks[seat].name).join(' + ')) + ' MISSED!'
      const size = Math.min(me ? 34 : 26, 520 / text.length)
      const ink = c.say
        ? c.clean
          ? '#8df07f'
          : '#ff7a6b'
        : looks[c.slow[0]].color
      const slam = Math.max(0, 0.14 - late) * 50
      arcadeText(pen, text, 180, frame.y + (me ? 66 : 54), size + slam, ink)
    }
    if (me?.streak > 1)
      arcadeText(pen, '×' + me.streak, 326, 100, 30, '#ffd068')
  },
  gun(pen, run, me, color, t) {
    const x = 180 * (1 + me.x),
      y = 210 * (1 - me.y)
    const flash = me.flash ?? 0
    const from = [205, 432 + flash * 14]
    const turn = Math.atan2(x - from[0], from[1] - y)
    const tip = [from[0] + Math.sin(turn) * 104, from[1] - Math.cos(turn) * 104]
    if (flash > 0.3) {
      pen.globalAlpha = flash
      pen.strokeStyle = '#fff3b0'
      pen.lineWidth = 6 * flash
      pen.beginPath()
      pen.moveTo(...tip)
      pen.lineTo(x, y)
      pen.stroke()
      pen.globalAlpha = 1
    }
    pen.save()
    pen.translate(...from)
    pen.rotate(clamp(turn, -1.1, 1.1))
    if (me.state === 1) pen.rotate(Math.sin(t * 40) * 0.08)
    pen.fillStyle = '#1d1a28'
    roundBox(pen, -17, -100, 34, 100, 7)
    pen.fillStyle = '#4b4663'
    roundBox(pen, -12, -104, 24, 70, 6)
    pen.fillStyle = '#ffd068'
    roundBox(pen, -3, -108, 6, 10, 2)
    pen.fillStyle = color
    roundBox(pen, -32, -40, 64, 56, 20)
    if (flash > 0.4) {
      pen.fillStyle = '#ffe28a'
      circleAt(pen, 0, -112, 24 * flash)
      pen.fillStyle = '#ffffff'
      circleAt(pen, 0, -112, 12 * flash)
    }
    pen.restore()
    // Where you point. A mouse needs it, a finger sees it after a shot.
    const wide = 9 + flash * 10
    pen.strokeStyle = '#ffffff'
    pen.lineWidth = 3
    pen.beginPath()
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      pen.moveTo(x + a * wide, y + b * wide)
      pen.lineTo(x + a * (wide + 9), y + b * (wide + 9))
    }
    pen.stroke()
    for (const m of me.marks) {
      const age = run.t - m.at
      pen.globalAlpha = clamp((0.7 - age) * 4, 0, 1)
      const size =
        (m.color === '#c1bbd0' ? 22 : 32) + Math.max(0, 0.1 - age) * 160
      arcadeText(
        pen,
        m.text,
        clamp(m.x, m.text.length * 8, 360 - m.text.length * 8),
        Math.max(60, m.y - 30 - age * 40),
        size,
        m.color,
      )
      pen.globalAlpha = 1
    }
    // Dye drips down the screen, then clears.
    for (const d of me.dye) {
      const age = run.t - d.at
      pen.globalAlpha = clamp((0.9 - age) * 3, 0, 0.8)
      pen.fillStyle = '#7b3ff2'
      const size = 46 * clamp(age * 12, 0.3, 1)
      circleAt(pen, d.x, d.y, size)
      for (let i = 0; i < 9; i++) {
        const a = d.turn + i * 0.7
        const far = size * (1.05 + 0.35 * Math.sin(i * 2.6))
        circleAt(
          pen,
          d.x + Math.cos(a) * far,
          d.y + Math.sin(a) * far,
          size * (0.2 + 0.1 * (i % 3)),
        )
      }
      for (let i = -1; i < 2; i++)
        roundBox(pen, d.x + i * 24 - 6, d.y, 12, size + age * (34 + 14 * i), 6)
      pen.globalAlpha = 1
    }
  },
})
