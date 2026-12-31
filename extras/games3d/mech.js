// Mech Fight. Each crew rides one giant robot. Green shows where to punch, red
// is a fist to get away from. Everyone pulls their own lever that way, and the
// glove swells with every pilot who does. The fight is the same script for both
// crews, so a perfect crew never depends on what the other one does.
const mechSlack = 0.3
const mechTurns = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }
const mechFlip = { left: 'right', right: 'left', up: 'down', down: 'up' }
const mechFoe = 6
// What a beat is showing at time t. A feint changes its mind half way.
// A finisher is wound up downwards first, then thrown.
const mechThrow = 0.75
const mechShown = (beat, t) =>
  beat.wind && t < beat.at - mechThrow
    ? 'down'
    : beat.fake && t < beat.at - beat.late
      ? beat.fake
      : beat.dir
const mechPulls = (x, y, dir) => {
  const far = Math.hypot(x, y),
    [dx, dy] = mechTurns[dir]
  return far > 0.4 && (x * dx + y * dy) / far > 0.72
}
const mechNow = (run, t) =>
  run.world.list.find((b) => t < b.at + mechSlack && t >= b.from)
// How well the crew's robot is doing. It only decides how the fight looks.
const mechShare = (c, run) => clamp(c.sum / run.world.list.length, 0, 1)
arcade.push({
  name: 'Mech Fight',
  how: 'You all work one robot. Punch GREEN. Dodge RED.',
  button: 'DRAG where the arrow points',
  pc: 'Press WASD in the direction of the arrow',
  did: 'moves nailed',
  roast: 'was the limp arm of the robot.',
  three: true,
  stick: 'all',
  thumb: 'PULL',
  unit: 100,
  make(random, secs) {
    const list = []
    let at = 2.5,
      last = '',
      bag = []
    const flip = random() < 0.5
    // Teach a punch, then a dodge, then an uppercut. After that, anything goes.
    const lessons = [
      ['hit', 'left'],
      ['dodge', 'right'],
      ['hit', 'up'],
      ['dodge', 'left'],
      ['dodge', 'down'],
    ]
    while (at < secs - 2.4) {
      const i = list.length
      let [kind, dir] = lessons[i] ?? []
      if (kind && flip && dir !== 'up' && dir !== 'down') dir = mechFlip[dir]
      if (!kind) {
        if (!bag.length)
          bag = ['hit left', 'hit right', 'hit up', 'dodge left', 'dodge right']
            .concat('dodge down')
            .map((v) => [random(), v])
            .sort((a, b) => a[0] - b[0])
            .map((v) => v[1])
        const k = bag.findIndex((v) => !v.endsWith(last))
        ;[kind, dir] = bag.splice(Math.max(0, k), 1)[0].split(' ')
      }
      const fake =
        i > 4 && random() < 0.75 && (dir === 'left' || dir === 'right')
          ? mechFlip[dir]
          : null
      if (fake) at += 0.3
      list.push({ i, at, kind, dir, fake, late: 0.68 })
      last = dir
      at += 2.25 - 0.6 * (at / secs)
    }
    at += 0.9
    const spread = (secs - 1.1 - 2.5) / (at - 2.5)
    for (const b of list) b.at = 2.5 + (b.at - 2.5) * spread
    list.push({ i: list.length, at: secs - 1.1, kind: 'hit', dir: 'up' })
    list.at(-1).last = list.at(-1).wind = true
    list.forEach((b, i) => {
      const before = list[i - 1]?.at ?? 0
      b.from = Math.max(
        before + mechSlack + 0.12,
        b.at - (b.wind ? 2.35 : b.fake ? 1.75 : 1.45 - 0.3 * (b.at / secs)),
      )
    })
    return { list }
  },
  init(p, run) {
    Object.assign(p, { x: 0, y: 0, z: 0, hot: 0, idle: 9 })
    p.of = run.world.list.length
  },
  step(p, run, dt, input) {
    const mx = input.mx ?? 0,
      mz = input.mz ?? 0
    p.idle = mx || mz ? 0 : p.idle + dt
    // A quick swipe counts too: the lever stays put for a moment.
    if (p.idle === 0 || p.idle > 0.7) {
      const grip = Math.min(1, 16 * dt)
      p.x = clamp(p.x + (mx - p.x) * grip, -1, 1)
      p.y = clamp(p.y + (mz - p.y) * grip, -1, 1)
    }
    const beat = run.world.list[p.next]
    if (!beat || run.t < beat.from) return
    const shown = mechShown(beat, run.t)
    // Winding up and throwing are two moves, so each starts from nothing.
    if (shown !== p.shownDir) p.hot = 0
    p.shownDir = shown
    p.hot = mechPulls(p.x, p.y, shown) ? p.hot + dt : 0
    if (beat.wind && shown === 'down' && p.hot > 0.2 && p.wound !== beat.i) {
      p.wound = beat.i
      if (p.me) tone(330, 0.15, 0.05)
    }
    if (run.t < beat.at) return
    if (p.hot > 0.2 && (!beat.wind || p.wound === beat.i)) {
      good(p, beat.i)
      p.next++
      p.hot = 0
    } else if (run.t > beat.at + mechSlack - 0.05) {
      hurt(p, run, 0.45)
      p.pop = beat.kind === 'hit' ? 'LIMP!' : 'WRONG WAY!'
      if (Math.hypot(p.x, p.y) < 0.4) p.pop = 'ASLEEP?'
      else if (beat.wind && p.wound !== beat.i) p.pop = 'NO WIND-UP!'
      p.popAt = 0
      p.next++
      p.hot = 0
    }
  },
  guest(p, run) {
    const beat = run.world.list[p.next]
    p.lazy ??= 0.12 + p.random() * 0.16
    if (!beat || run.t < beat.from + p.lazy) return {}
    let dir = mechShown(beat, run.t - p.lazy)
    if (!guestNails(p, beat.i)) dir = mechFlip[dir]
    const [mx, mz] = mechTurns[dir]
    return { mx, mz }
  },
  setup(c) {
    c.sum = 0
    c.last = { at: -9, power: 0, i: -1 }
  },
  crew(c, run) {
    const beat = run.world.list[c.next]
    if (!beat || run.s < beat.at + mechSlack) return
    const power = c.members.reduce(
      (sum, m) => sum + m.share * hitBit(m, c.next),
      0,
    )
    const all = power > 0.999
    c.sum += all ? 1 : power * 0.7
    c.last = { i: beat.i, at: run.s, power, all, beat }
    const words =
      beat.kind === 'hit'
        ? [
            'WHIFF!',
            'WEAK SLAP',
            beat.last
              ? 'KNOCKOUT!'
              : beat.dir === 'up'
                ? 'UPPERCUT!'
                : 'KAPOW!',
          ]
        : ['FACEPLANT!', 'CLIPPED!', 'TOO SLOW, TIN MAN!']
    if (beat.kind === 'dodge')
      words[2] = beat.dir === 'down' ? 'DUCKED!' : 'DODGED!'
    c.note = words[all ? 2 : power > 0 ? 1 : 0]
    c.noteAt = run.s
    c.clean = all
    c.next++
  },
  view(p, run) {
    const { last } = run.crews[p.team]
    const age = run.s - last.at
    const punch = last.all && age < 0.4 ? Math.sin((age / 0.4) * 3.14) : 0
    const x = Math.sin(run.clock * 0.5) * 0.35
    return [
      [x, 6.9, -8.8 + punch * 0.9],
      [0, 3.7, 5],
    ]
  },
  sky: '#3a2a5e',
  reach: 120,
  scene(run, team, t) {
    mechRing(run, t)
    const show = mechPose(run, team, t)
    mechBot(run, show.foe)
    mechBot(run, show.own)
    run.mech ??= []
    run.mech[team] = show
    mechSparks(run, team, show)
  },
  body(run, p, look, x, y, z) {
    const { own } = run.mech[p.team]
    run.looks ??= []
    run.looks[p.seat] = look
    const seats = {
      1: [[0, 4.2]],
      2: [
        [-1.9, 2.7],
        [1.9, 2.7],
      ],
      3: [
        [-2, 2.7],
        [0, 4.2],
        [2, 2.7],
      ],
      4: [
        [-2.5, 2.7],
        [-0.75, 4.2],
        [0.75, 4.2],
        [2.5, 2.7],
      ],
    }[clamp(p.size, 1, 4)]
    const [sx, sy] = seats[p.idx % seats.length]
    const at = own.place([sx, sy, -0.2])
    p.seatAt = at
    // The pilot throws their whole body at the lever.
    const lean = clamp(x, -1, 1),
      lift = clamp(y, -1, 1)
    const hop = Math.max(0, lift) * (0.25 + 0.12 * Math.sin(run.clock * 22))
    hero3(
      run,
      p,
      look,
      [at[0] + lean * 0.25, at[1] + hop - Math.max(0, -lift) * 0.3, at[2]],
      0,
      p.state === 1 ? Math.sin(run.clock * 25) * 0.4 : 0,
      own.turn[2] - lean * 0.6,
      lift > 0.4 ? 'air' : 'run',
      0,
    )
    return [at[0], at[1] + 1.75, at[2]]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    mechHud(pen, run, c, frame, spot, me)
  },
})

// Where both robots are and what they are doing, seen from one crew's side.
// Results come in late, so punches wind up slowly and land as they are known.
function mechPose(run, team, t) {
  const { list } = run.world
  const c = run.crews[team],
    them = run.crews[1 - team]
  const lag = Math.max(0, t - run.s)
  const age = run.s - c.last.at
  // The robot is slow. It finishes one move before it starts the next, even
  // when the next order is already up.
  const reeling = age < 0.34 && c.last.beat
  const next = list[c.next]
  const pending = !reeling && next && t >= next.from ? next : null
  const act = pending ?? (age < 0.75 || c.last.beat?.last ? c.last.beat : null)
  const landed = !pending && act ? age : -1
  const begun = act ? Math.max(act.from, c.last.at + lag + 0.34) : 0
  // Average of everybody's levers. It freezes while a move plays out.
  let x = 0,
    y = 0,
    power = 0
  const dir = pending && mechShown(pending, t)
  for (const m of c.members) {
    x += m.share * m.p.x
    y += m.share * m.p.y
    if (dir && mechPulls(m.p.x, m.p.y, dir)) power += m.share
  }
  const s = (run.mechSoft ??= [{}, {}])[team]
  if (act?.kind === 'dodge' && (landed >= 0 || t > act.at + mechSlack)) {
    const [dx, dy] = mechTurns[act.dir]
    const share = landed >= 0 ? c.last.power : (s.power ?? 0)
    x = dx * share
    y = dy * share
  } else if (pending) s.power = power
  // What was wound up stays in the glove until it is thrown.
  if (pending?.wind) {
    power = s.power = dir === 'down' ? power : Math.max(power, s.wound ?? 0)
    if (dir === 'down') s.wound = power
  }
  if (landed >= 0) power = c.last.power
  else if (pending && t > pending.at + mechSlack) power = s.power ?? power
  const ease = Math.min(1, 0.16 * (run.beat60 ?? 1))
  s.x = (s.x ?? 0) + (x - (s.x ?? 0)) * ease
  s.y = (s.y ?? 0) + (y - (s.y ?? 0)) * ease
  s.glove =
    (s.glove ?? 0) + ((act?.kind === 'hit' ? power : 0) - (s.glove ?? 0)) * ease

  const hurtOwn = mechShare(them, run),
    hurtFoe = mechShare(c, run)
  const bob = Math.sin(run.clock * 4) * 0.08
  const color = crewColors[team],
    rival = crewColors[1 - team]
  const own = {
    at: [s.x * 1.5, 0, 0],
    k: 0.56,
    yaw: 0,
    lean: s.x * 0.42,
    duck: clamp(-s.y, 0, 1) * 0.8,
    lift: clamp(s.y, 0, 1) * 0.35,
    pitch: 0.08,
    color,
    worn: hurtOwn,
    bob,
    team,
  }
  const foe = {
    at: [0, 0, mechFoe],
    k: 1.2,
    yaw: Math.PI,
    lean: -bob,
    duck: 0,
    lift: 0,
    pitch: 0,
    color: rival,
    worn: hurtFoe,
    bob: -bob,
    team: 1 - team,
  }
  own.fists = [-1, 1].map((side) => [
    own.at[0] + side * 1.75,
    2.1 + bob - own.duck * 0.7,
    1.5,
  ])
  foe.fists = [-1, 1].map((side) => [side * 2.3, 5.4 - bob, mechFoe - 2.2])
  own.sizes = [0.85, 0.85]
  foe.sizes = [1.5, 1.5]
  own.hot = [0, 0]
  foe.hot = [0, 0]
  // From 0 at the wind-up to 1 when it lands.
  const hitAt = act ? act.at + mechSlack + lag : 0
  const fly = landed >= 0 ? 1 : act ? clamp((t - hitAt + 0.2) / 0.2, 0, 1) : 0
  const back = landed > 0.16 ? clamp((landed - 0.16) / 0.4, 0, 1) : 0
  const mix = (a, b, k) => a.map((n, i) => n + (b[i] - n) * k)
  let target = null
  if (act?.kind === 'hit') {
    const shown = pending && !act.wind ? dir : act.dir
    const i = shown === 'left' ? 0 : 1
    const side = i ? 1 : -1
    target =
      shown === 'up' ? [0, 6.1, mechFoe - 1.5] : [side * 2, 5.1, mechFoe - 1.4]
    // It drops its guard on the side that is open.
    if (shown === 'up') {
      foe.fists[0] = [-3.6, 4, mechFoe - 0.8]
      foe.fists[1] = [3.6, 4, mechFoe - 0.8]
      foe.pitch = -0.12
    } else foe.fists[i] = [side * 3.7, 3, mechFoe - 0.4]
    const ready = landed >= 0 ? 1 : clamp((t - begun) / 0.3, 0, 1)
    const shake = Math.sin(run.clock * 40) * 0.09 * power
    const wind = [own.at[0] + side * (2.4 + power * 0.7), 1.7 + shake, -0.7]
    const reach = power > 0 ? 1 : 0.55
    let fist = mix(own.fists[i], wind, landed >= 0 ? 1 : ready)
    const end = mix(own.fists[i], target, reach)
    if (!power && fly === 1) end[1] -= 1.6
    const start = own.fists[i]
    fist = mix(fist, end, fly * fly)
    if (shown === 'up') fist[1] -= Math.sin(fly * 3.14) * 1.8
    own.fists[i] = back ? mix(end, start, back) : fist
    own.sizes[i] = 0.85 + s.glove * (act.wind ? 2.8 : 1.9)
    own.hot[i] = power
    own.lean += (fly - back) * -side * 0.12
    own.pitch += (fly - back) * 0.3 - (landed < 0 ? ready * 0.12 : 0)
    if (landed >= 0) {
      const kick = c.last.power * Math.max(0, 1 - landed / 0.7)
      if (shown === 'up') {
        foe.lift =
          Math.sin(Math.min(1, landed / 0.6) * 3.14) * 1.5 * c.last.power
        foe.pitch = -0.55 * kick
        foe.pop = kick * 1.1
      } else {
        foe.lean = -side * 0.5 * kick
        foe.at[0] = -side * 1.1 * kick
        foe.pop = kick * 0.5
      }
      foe.at[2] += kick * 1.4
      if (act.wind && !(run.done != null && run.won === foe.team)) {
        // Off its feet and down the ring. The last one stays there.
        const go = clamp(landed / 0.3, 0, 1) * c.last.power
        const up = act.last ? 1 : 1 - clamp((landed - 0.3) / 0.45, 0, 1)
        foe.at[2] += 4.2 * go * up
        foe.pitch -= 0.6 * go * up
      }
      foe.dizzy = c.last.all
    }
  }
  if (act?.kind === 'dodge') {
    const shown = pending ? dir : act.dir
    const ready = landed >= 0 ? 1 : clamp((t - begun) / 0.3, 0, 1)
    const low = shown === 'down'
    const i = shown === 'left' ? 1 : 0
    const side = i ? 1 : -1
    const shake = Math.sin(run.clock * 45) * 0.12 * ready
    if (low) {
      // A wide haymaker over the top. It sweeps across in front of you.
      const sweep = fly - back * 0.2
      const wind = [-4.4 + shake, 5.6, mechFoe - 2.4]
      const end = [4.6, 3.6, 1]
      const over = mix(mix(foe.fists[0], wind, ready), end, sweep)
      if (fly > 0 && fly < 1) over[2] = mechFoe - 2.4 - Math.sin(fly * 3.14) * 5
      foe.fists[0] = mix(over, foe.fists[0], back)
      foe.lean = -0.25 * ready + fly * 0.5 - back * 0.25
      target = wind
    } else {
      const wind = [side * 3.3 + shake, 7.4, mechFoe - 1.5]
      const end = [side * 1.5, 1, 0.4]
      const fist = mix(mix(foe.fists[i], wind, ready), end, fly * fly)
      foe.lean = side * (0.22 * ready - 0.15 * fly)
      foe.fists[i] = mix(fist, [side * 2.3, 5.4, mechFoe - 2.2], back)
      foe.pitch = fly * 0.25 - back * 0.25
      target = wind
    }
    foe.sizes[low ? 0 : i] = 1.6 + 0.7 * ready * (1 - back)
    // Red only while there is still time to move.
    foe.hot[low ? 0 : i] = pending && t < act.at + mechSlack ? -ready : 0
    if (landed >= 0) {
      const pain = (1 - c.last.power) * Math.max(0, 1 - landed / 0.75)
      own.squash = pain
      own.lean += pain * -side * 0.7
      own.pitch -= pain * 0.5
      own.pop = pain * 0.8
      own.dizzy = pain > 0.1
    }
  }
  if (run.done != null) {
    // The loser's head comes clean off. In a tie, both do.
    const gone = run.clock - run.done
    for (const bot of [own, foe])
      if (run.won !== bot.team) bot.off = gone
      else
        bot.fists = bot.fists.map((f, i) => [
          bot.at[0] + (i ? 1 : -1) * 2.6 * bot.k,
          7.4 * bot.k + Math.abs(Math.sin(gone * 9)) * 0.8,
          f[2],
        ])
  }
  // Ease between poses, so nothing snaps from one move into the next.
  const quick = Math.min(1, (fly > 0 && !back ? 0.75 : 0.3) * (run.beat60 ?? 1))
  for (const [bot, name] of [
    [own, 'own'],
    [foe, 'foe'],
  ]) {
    const old = s[name]
    if (old) {
      bot.fists = bot.fists.map((f, i) => mix(old.fists[i], f, quick))
      for (const key of ['lean', 'pitch', 'lift'])
        bot[key] = old[key] + (bot[key] - old[key]) * quick
      bot.at = mix(old.at, bot.at, quick)
    }
    s[name] = {
      fists: bot.fists,
      at: bot.at,
      lean: bot.lean,
      pitch: bot.pitch,
      lift: bot.lift,
    }
    mechFrame(bot)
  }
  return { own, foe, last: c.last }
}
// Local places on the robot become places in the ring.
function mechFrame(bot) {
  const { k, yaw, at } = bot
  const flat = 1 - (bot.squash ?? 0) * 0.45
  const hip = 2.2 * k * (1 - bot.duck * 0.6) * flat + bot.lift
  bot.turn = [yaw, bot.pitch, -bot.lean * Math.cos(yaw)]
  bot.hip = [at[0], hip, at[2]]
  bot.flat = flat
  bot.place = ([x, y, z]) => {
    const [a, b, c] = spin3([x * k, y * k * flat, z * k], ...bot.turn)
    return [bot.hip[0] + a, bot.hip[1] + b, bot.hip[2] + c]
  }
}
function mechBot(run, bot) {
  const { k, turn, place, color, worn, flat } = bot
  const put = (shape, at, size, paint, shine = 0) =>
    put3(
      shape,
      place(at),
      [size[0] * k, size[1] * k * flat, size[2] * k],
      paint,
      shine,
      turn,
    )
  const steel = worn > 0.6 ? '#6d6676' : worn > 0.3 ? '#8b8799' : '#aeb2c6'
  const dark = '#2a2636'
  tube3([bot.at[0], 0.06, bot.at[2]], [4.4 * k, 0.04, 3.4 * k], '#241c38')
  for (const side of [-1, 1]) {
    const x = bot.at[0] + side * 1.15 * k
    const foot = Math.max(0, bot.lift - 0.2)
    const tall = Math.max(0.2, bot.hip[1] - foot)
    tube3([x, foot + tall / 2, bot.at[2]], [0.75 * k, tall, 0.75 * k], dark)
    ball3([x, foot + tall * 0.5, bot.at[2]], [1.05 * k, k, 1.05 * k], steel)
    box3(
      [x, foot + 0.3 * k, bot.at[2] + Math.cos(bot.yaw) * 0.25 * k],
      [1.3 * k, 0.6 * k, 2 * k],
      color,
    )
  }
  put('box', [0, 0.1, 0], [2, 0.8, 1.5], dark)
  put('box', [0, 1.45, 0], [3.4, 2.2, 2], steel)
  put('box', [0, 1.6, 1.03], [2.4, 1.3, 0.12], color)
  put('box', [0, 1.6, -1.1], [2.2, 1.5, 0.4], color)
  for (const side of [-0.6, 0.6])
    put('tube', [side, 1.6, -1.35], [0.5, 1.2, 0.5], dark)
  put(
    'ball',
    [0, 1.6, 1.1],
    [0.8, 0.8, 0.3],
    worn > 0.7 ? '#ff5f56' : '#d8fff6',
    1,
  )
  // Bandages and dents pile up as it takes a beating.
  if (worn > 0.25) put('box', [0.8, 2, 1.12], [1.1, 0.25, 0.1], '#fff2d9')
  if (worn > 0.45) put('box', [-0.9, 1, 1.12], [0.9, 0.25, 0.1], '#fff2d9')
  for (const side of [-1, 1])
    put('ball', [side * 2, 2.1, 0], [1.4, 1.4, 1.5], color)

  // The head sits on a spring, and at the end it doesn't.
  const off = bot.off
  const pop = bot.pop ?? 0
  const put2 = (shape, at, size, paint, shine = 0) => {
    if (off == null)
      return put(
        shape,
        [at[0], at[1] + pop, at[2] - pop * 0.6],
        size,
        paint,
        shine,
      )
    const spin = [bot.yaw + off * 5, off * 9, 0]
    const [a, b, c] = spin3([at[0] * k, (at[1] - 3.4) * k, at[2] * k], ...spin)
    const [x, y, z] = place([0, 3.4, 0])
    const rise = Math.max(1 - y, 12 * off - 9 * off * off)
    put3(
      shape,
      [x + a + off * 1.6, y + b + rise, z + c],
      size.map((n) => n * k),
      paint,
      shine,
      spin,
    )
  }
  const loose = pop > 0.05 ? 4 : 2
  for (let i = 0; i < (off == null ? loose : 4); i++)
    put(
      'tube',
      [
        Math.sin(run.clock * 20 + i) * pop * 0.2,
        2.6 + (i / loose) * (0.4 + pop),
        -pop * 0.3,
      ],
      [0.8, 0.14, 0.8],
      i % 2 ? '#ffffff' : dark,
    )
  put2('box', [0, 3.5, 0], [2.1, 1.5, 1.7], steel)
  put2('box', [0, 4.2, 0], [2.2, 0.2, 1.8], color)
  put2('box', [0, 3.62, 0.86], [1.8, 0.62, 0.1], dark)
  for (const side of [-1, 1]) {
    const shut = worn > 0.55 && side > 0
    const size = shut ? [0.6, 0.12, 0.15] : [0.5, bot.dizzy ? 0.18 : 0.46, 0.15]
    put2(
      'ball',
      [side * 0.45, 3.62, 0.93],
      size,
      shut || worn > 0.5 ? '#ff7a6b' : '#fff7c9',
      1,
    )
    put2('tube', [side * 1.15, 3.6, 0], [0.4, 0.4, 0.4], color)
  }
  for (let i = -1; i < 2; i++)
    put2(
      'box',
      [i * 0.38, 3.05, 0.87],
      [0.3, 0.26, 0.08],
      i || worn < 0.4 ? '#ffffff' : dark,
      0.5,
    )
  if (off != null)
    for (let i = 0; i < 3; i++)
      put(
        'ball',
        [Math.sin(i * 9) * 0.3, 2.9 + ((off * 3 + i / 3) % 1), 0],
        [0.3, 0.3, 0.3],
        '#ffd068',
        1,
      )

  // Arms are springs with a boxing glove on the end.
  bot.fists.forEach((fist, i) => {
    const side = i ? 1 : -1
    const from = place([side * 2.2 * Math.cos(bot.yaw), 2, 0])
    const gap = minus3(fist, from)
    const far = Math.hypot(...gap)
    const links = clamp(Math.round(far / (0.5 * k)), 3, 9)
    const point = [
      Math.atan2(gap[0], gap[2]),
      Math.acos(clamp(gap[1] / (far || 1), -1, 1)),
      0,
    ]
    for (let j = 1; j < links; j++) {
      const wide = (j % 2 ? 0.62 : 0.4) * k
      put3(
        'tube',
        from.map((n, a) => n + (gap[a] * j) / links),
        [wide, (far / links) * 0.8, wide],
        j % 2 ? '#d5d9ea' : dark,
        0,
        point,
      )
    }
    const hot = bot.hot[i]
    const size = bot.sizes[i]
    const beat = 0.5 + 0.5 * Math.sin(run.clock * 14)
    const paint = hot < -0.3 ? '#ff3b30' : hot > 0.99 ? '#8df07f' : color
    const shine = hot < -0.3 ? 0.4 + beat * 0.5 : hot > 0.99 ? 0.6 : 0.1
    ball3(fist, [size, size * 0.95, size * 1.1], paint, shine)
    ball3(
      [fist[0] - side * size * 0.42, fist[1] + size * 0.12, fist[2]],
      [size * 0.42, size * 0.5, size * 0.6],
      paint,
      shine,
    )
  })
  // Smoke for a robot in trouble.
  const puffs = worn > 0.75 ? 5 : worn > 0.5 ? 3 : 0
  for (let i = 0; i < puffs; i++) {
    const age = (run.clock * 0.7 + i / puffs) % 1
    const size = (0.4 + age) * k * (1 - age * 0.6)
    const [x, y, z] = place([1.3, 2.8, -0.6])
    ball3([x + age * 0.8, y + age * 3 * k, z], [size, size, size], '#5b5366')
  }
  // Stars for a dizzy one.
  if (bot.dizzy && off == null)
    for (let i = 0; i < 5; i++) {
      const a = run.clock * 7 + i * 1.257
      const [x, y, z] = place([Math.cos(a) * 1.7, 4.9 + pop, Math.sin(a) * 1.7])
      box3([x, y, z], [0.3 * k, 0.3 * k, 0.3 * k], '#ffd068', 1, [a, a, 0])
    }
}
// A boxing ring on top of a tower, with the city a long way down.
function mechRing(run, t) {
  // Just the towers this camera can see.
  for (let i = 0; i < 14; i++) {
    const tall = 26 + ((i * 37) % 23)
    box3(
      [(i - 6.5) * 9, tall / 2 - 30 + Math.abs(i - 6.5) * 2, 46 + (i % 3) * 13],
      [8, tall + 14, 9],
      ['#4b3a7a', '#5c4386', '#3f3570', '#6a4a80'][i % 4],
      2,
    )
  }
  ball3([-26, 26, 90], [18, 18, 18], '#ffe2b8', 1)
  box3([0, -0.5, 3], [17, 1, 18], '#4f7fa8')
  box3([0, -0.45, 3], [18, 0.7, 19], '#2c2444')
  box3([0, 0.02, 3], [9, 0.03, 9], '#6c9cc4')
  box3([0, -20, 3], [13, 38, 14], '#54427f', 2)
  for (const x of [-8.3, 8.3])
    for (const z of [-5.6, 11.6]) {
      if (z < 0) continue
      box3([x, 1.8, z], [0.6, 3.8, 0.6], x < 0 ? '#ff5fa2' : '#5fd7ff', 0.4)
    }
  for (let i = 0; i < 3; i++) {
    const paint = ['#ff5f56', '#ffffff', '#5fa8ff'][i]
    const y = 1.2 + i * 1.1
    box3([0, y, 11.6], [16.6, 0.13, 0.13], paint, 0.4)
    for (const x of [-8.3, 8.3]) box3([x, y, 5], [0.13, 0.13, 13], paint, 0.4)
  }
  // Drones full of fans bounce about behind the ropes.
  for (let i = 0; i < 6; i++) {
    const x = -12.5 + i * 5,
      hop = Math.abs(Math.sin(run.clock * 3 + i * 1.3)) * 0.8
    box3([x, 3.2 + hop, 18], [3.4, 0.5, 1.4], '#2c2444')
    for (const side of [-0.9, 0.9])
      ball3(
        [x + side, 4 + hop, 18],
        [0.9, 1.1, 0.9],
        crewColors[(i + (side > 0 ? 1 : 0)) % 2],
      )
  }
}
// Fireworks for what just landed. Drawing only, so chance is fine here.
function mechSparks(run, team, show) {
  const seen = (run.mechSeen ??= [-1, -1])
  const { last, own, foe } = show
  if (last.i > seen[team]) {
    seen[team] = last.i
    const mine = run.focus >= 0
    if (last.beat.kind === 'hit') {
      const at =
        last.beat.dir === 'up'
          ? [0, 6.6, mechFoe - 1.4]
          : [last.beat.dir === 'left' ? -2 : 2, 5.2, mechFoe - 1.4]
      if (last.power)
        burst3(
          run,
          at,
          ['#ffd068', '#ffffff', '#ff9d3c'],
          Math.round(6 + last.power * 16),
          4 + last.power * 7,
        )
      if (mine) run.shake = Math.max(run.shake, last.power * 1.3)
    } else if (!last.all) {
      burst3(
        run,
        own.place([0, 3, 0]),
        ['#ff5f56', '#ffd068', '#c9cbe0'],
        Math.round(18 * (1 - last.power)),
        9,
      )
      if (mine) run.shake = 1.5
    } else {
      burst3(
        run,
        last.beat.dir === 'down'
          ? [4, 3.5, 1]
          : [last.beat.dir === 'left' ? 1.5 : -1.5, 0.3, 0.6],
        ['#a9c4dc', '#6c9cc4'],
        12,
        5,
      )
      if (mine) run.shake = 0.5
    }
    if (run.sounds && (mine || run.focus < 0))
      tone(last.power ? 70 : 180, 0.22, 0.08)
  }
  if (run.done != null && !run.mechOver?.[team]) {
    ;(run.mechOver ??= [])[team] = true
    for (const bot of [own, foe])
      if (run.won !== bot.team)
        burst3(run, bot.place([0, 3, 0]), confetti, 30, 11)
  }
}
function mechArrow(pen, x, y, dir, size, color, edge = '#100f1a') {
  const [dx, dy] = mechTurns[dir]
  pen.save()
  pen.translate(x, y)
  pen.rotate(Math.atan2(-dy, dx))
  pen.scale(size / 20, size / 20)
  pen.beginPath()
  for (const [a, b] of [
    [20, 0],
    [2, -18],
    [2, -8],
    [-18, -8],
    [-18, 8],
    [2, 8],
    [2, 18],
  ])
    pen.lineTo(a, b)
  pen.closePath()
  pen.lineJoin = 'round'
  pen.lineWidth = 5
  pen.strokeStyle = edge
  pen.stroke()
  pen.fillStyle = color
  pen.fill()
  pen.restore()
}
function mechHud(pen, run, c, frame, spot, me) {
  const show = run.mech[c.team]
  const { foe, own } = show
  const big = me ? 1 : 0.72
  const t = clamp(
    me
      ? run.clock
      : Math.min(run.clock, run.s + (run.players.some((p) => p.ghost) ? 0 : 9)),
    0,
    run.secs,
  )
  // Health over each head. Your score is the damage you have done.
  for (const bot of [own, foe]) {
    const mine = bot === own
    if (!me && mine) continue
    const [x, w] = mine ? [10, 84] : [108, 144],
      y = frame.y + 33
    const left = clamp(1 - bot.worn, 0, 1)
    pen.fillStyle = '#100f1acc'
    roundBox(pen, x, y, w, 12, 6)
    pen.fillStyle = left > 0.5 ? '#8df07f' : left > 0.25 ? '#ffd068' : '#ff5f56'
    roundBox(pen, x + 2, y + 2, Math.max(8, (w - 4) * left), 8, 4)
  }
  // Orders follow the script, not the slower robot.
  const pending = t < run.secs ? mechNow(run, t) : null
  const dir = pending && mechShown(pending, t)
  // Who is pulling, and which way.
  for (const { p } of c.members) {
    if (!p.seatAt) continue
    const far = Math.hypot(p.x, p.y)
    const at = spot(p.seatAt)
    if (!at) continue
    const right = pending && dir && mechPulls(p.x, p.y, dir)
    if (pending && far > 0.4) {
      const way =
        Math.abs(p.x) > Math.abs(p.y)
          ? p.x > 0
            ? 'right'
            : 'left'
          : p.y > 0
            ? 'up'
            : 'down'
      mechArrow(
        pen,
        at[0],
        at[1] - 14 * big,
        way,
        11 * big,
        right ? '#8df07f' : '#ff5f56',
      )
    }
  }
  if (!pending || !dir) return
  const winding = pending.wind && dir === 'down'
  const left = pending.at - (winding ? mechThrow : 0) - t
  // The mark sits where the punch goes, or on the fist that is coming.
  const side = dir === 'left' ? -1 : 1
  const target =
    pending.kind === 'hit'
      ? dir === 'up' || pending.wind
        ? [0, 6.6, mechFoe - 1.5]
        : [side * 2.1, 5.3, mechFoe - 1.4]
      : dir === 'down'
        ? [-4.3, 5.6, mechFoe - 2.4]
        : [-side * 3.3, 7.1, mechFoe - 1.5]
  const at = spot(target)
  if (!at || left < -mechSlack) return
  if (run.mugs.includes(pending.i)) mug(pen, at[0], at[1] - 58 * big, 1.4 * big)
  const hit = pending.kind === 'hit'
  const color = hit ? '#8df07f' : '#ff5f56'
  const pulse = 1 + Math.sin(run.clock * 13) * 0.07
  const size = 32 * big * pulse
  pen.lineWidth = 6 * big
  pen.strokeStyle = '#100f1a99'
  pen.beginPath()
  pen.arc(at[0], at[1], size + 2, 0, 7)
  pen.stroke()
  pen.lineWidth = 5 * big
  pen.strokeStyle = color
  pen.beginPath()
  pen.arc(at[0], at[1], size, 0, 7)
  pen.stroke()
  if (!hit) {
    pen.fillStyle = '#e0302880'
    circleAt(pen, at[0], at[1], size - 3)
  }
  if (left > 0) {
    pen.lineWidth = 3 * big
    pen.strokeStyle = '#ffffff'
    pen.beginPath()
    pen.arc(at[0], at[1], size + Math.min(left, 1.1) * 45 * big, 0, 7)
    pen.stroke()
  }
  if (hit) mechArrow(pen, at[0], at[1], dir, 24 * big * pulse, color)
  else {
    arcadeText(pen, '!', at[0], at[1] + 16 * big, 46 * big, '#ffffff')
    // Early on, an arrow also shows the way out.
    if (pending.i < 5) {
      const [dx, dy] = mechTurns[dir]
      const from = spot(own.place([0, 2, 0]))
      if (from)
        mechArrow(
          pen,
          clamp(from[0] + (dx || 0.95) * 105 * big, 44, 316),
          from[1],
          dir,
          30 * big * pulse,
          '#8df07f',
        )
    }
  }
  const word = winding
    ? 'WIND UP! ' + Math.max(1, Math.ceil(left / 0.8))
    : pending.wind
      ? 'THROW IT!'
      : hit
        ? 'PUNCH!'
        : dir === 'down'
          ? 'DUCK!'
          : 'DODGE!'
  arcadeText(
    pen,
    word,
    clamp(at[0], 62, 298),
    at[1] + size + 26 * big,
    27 * big,
    color,
  )
}
