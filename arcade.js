// Live crew races. Every phone builds the same course from a
// shared seed and starts it at the same moment.
//
// Your own character reacts at once. Teammates are replayed from the trail
// their phone shares, a beat behind. Whatever a crew moves together (a car, a
// gate, a rope) is worked out at that later moment from everybody's trail, so
// all phones agree on it. It simply feels heavy.
const arcadeW = 360,
  arcadeH = 420,
  frameH = 250,
  crewPanelY = 168,
  floorY = 210,
  tickRate = 1 / 60,
  ghostDelay = 0.6
const crewColors = ['#ffd068', '#8fd3ff']
function arcadeRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}
const clamp = (n, low, high) => Math.max(low, Math.min(high, n))
const between = (random, low, high) => low + random() * (high - low)
const laneX = (p) =>
  180 + (p.idx - (p.size - 1) / 2) * Math.min(84, 300 / p.size)
// A guest decides once per obstacle whether they will get it right.
function guestNails(p, i) {
  p.plan[i] ??= p.random() < 0.3 + p.skill * 0.7
  return p.plan[i]
}
// States every game shares: 0 fine, 1 hurt, 2 finished, 3 working.
function hurt(p, run, seconds) {
  p.streak = 0
  p.state = 1
  p.until = run.t + seconds
  if (!p.me) return
  buzz(60)
  tone(130, 0.2, 0.06)
  run.shake = 1
}
function good(p, i) {
  p.n++
  if (i != null) p.mask |= 1 << i
  p.kick = 1
  p.streak = (p.streak ?? 0) + 1
  p.pop =
    p.streak < 3 ? 'NICE' : (p.streak > 6 ? 'ON FIRE ' : '') + '×' + p.streak
  p.popAt = 0
  // A streak climbs a scale, so you can hear it build.
  const notes = [523, 587, 659, 784, 880, 1047]
  if (p.me) tone(notes[Math.min(p.streak - 1, 5)], 0.08, 0.035)
}
const hitBit = (m, i) => (m.at.mask >> i) & 1
// Drag games: walk toward the finger.
function arcadeFollow(p, dt, input, speed, low, high) {
  if (input.x == null) return
  const reach = speed * dt
  p.x = clamp(p.x + clamp(input.x - p.x, -reach, reach), low, high)
}
// Everyone has to get through. One stumble costs the crew a big share.
function crewClears(c, run, list, slack) {
  const next = list[c.next]
  if (!next || run.s < next.at + slack) return
  const share = c.members.reduce(
    (sum, m) => sum + m.share * hitBit(m, c.next),
    0,
  )
  const all = share > 0.999
  c.sum += all ? 1 : share * 0.6
  c.note = all ? 'ALL CLEAR' : 'TRIPPED UP'
  c.noteAt = run.s
  c.clean = all
  c.next++
}
const crewShare = (c, run) => (100 * c.sum) / run.world.list.length

// The room protocol uses stable game numbers. Retiring a game must not shift later IDs.
const arcade = {
  5: {
    name: 'Balance the Safe',
    how: 'Lean against the wind. Keep the safe in the green.',
    button: 'DRAG to lean together',
    pc: 'A/D or drag to lean',
    did: '% leaning right',
    roast: 'swung the wrong way.',
    late: true,
    leanKeys: true,
    make(random, secs) {
      const list = []
      let way = random() < 0.5 ? -1 : 1
      for (let at = 1; at < secs; at += between(random, 2, 3.2)) {
        list.push({ at, wind: way * between(random, 0.62, 0.86) })
        way *= random() < 0.75 ? -1 : 1
      }
      return { list }
    },
    wind(run, t) {
      let wind = 0
      for (const gust of run.world.list)
        if (gust.at <= t) wind = gust.wind * clamp((t - gust.at) / 0.6, 0.2, 1)
      return wind
    },
    init(p) {
      p.x = laneX(p)
      p.of = 100
    },
    step: (p, run, dt, input) => arcadeFollow(p, dt, input, 420, 24, 336),
    guest(p, run) {
      const c = run.crews[p.team]
      const want = -(this.wind(run, run.t) + (c.pos ?? 0) * 0.9)
      const right = guestNails(p, Math.floor(run.t / 2))
      return { x: 180 + clamp(want, -1, 1) * 150 * (right ? 1 : -1) }
    },
    setup(c) {
      c.pos = 0
      c.fallen = 0
      c.good = 0
    },
    crew(c, run, dt) {
      const wind = this.wind(run, run.s)
      const lean = c.members.reduce(
        (sum, m) => sum + (m.share * (m.at.x - 180)) / 150,
        0,
      )
      c.tilt = lean + wind
      const want = -(wind + c.pos * 0.9)
      for (const m of c.members) {
        m.p.helped ??= 0
        const own = (m.at.x - 180) / 150
        if (Math.abs(want) < 0.2 || own * want > 0.04) m.p.helped += dt
        m.p.did = clamp(Math.round((100 * m.p.helped) / run.secs), 0, 100)
      }
      if (c.fallen > 0) {
        c.fallen -= dt
        if (c.fallen <= 0) c.pos = 0
        return
      }
      c.pos += c.tilt * 1.2 * dt
      if (Math.abs(c.pos) < 0.46) c.good += dt
      if (Math.abs(c.pos) < 1) return
      c.fallen = 1.5
      c.note = 'CRASH!'
      c.clean = false
      c.noteAt = run.s
    },
    result: (c, run) => (100 * c.good) / (run.secs * 0.9),
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, frameH, 236, scenes.roof)
      // Show the wind as it blows right now. Your lean reaches the safe a beat
      // later, exactly when this gust does.
      const wind = this.wind(run, Math.min(run.t, run.secs))
      if (Math.abs(wind) > 0.05) {
        const way = wind > 0 ? 1 : -1
        arcadeText(pen, 'WIND', 180, 44, 14 + Math.abs(wind) * 16, '#9adcff')
        // Use geometry so missing arrow glyphs cannot hide the direction.
        pen.fillStyle = '#9adcff'
        pen.beginPath()
        pen.moveTo(180 + way * 57, 34)
        pen.lineTo(180 + way * 39, 23)
        pen.lineTo(180 + way * 39, 45)
        pen.fill()
        pen.fillStyle = '#9adcff50'
        for (let i = 0; i < 9; i++) {
          const x = (((i * 61 + way * t * 260) % 400) + 400) % 400
          pen.fillRect(x - 20, 60 + ((i * 37) % 100), 26, 2)
        }
      }
      pen.fillStyle = '#7462a3'
      pen.beginPath()
      pen.moveTo(180, 192)
      pen.lineTo(158, 238)
      pen.lineTo(202, 238)
      pen.fill()
      pen.save()
      pen.translate(180, 186)
      pen.rotate(clamp(c.tilt ?? 0, -1, 1) * 0.16)
      pen.fillStyle = '#c79a5b'
      roundBox(pen, -168, -2, 336, 10, 4)
      pen.fillStyle = '#5fd068'
      pen.fillRect(-68, -2, 136, 5)
      if (c.fallen <= 0) {
        const x = c.pos * 148
        pen.fillStyle = '#100f1a'
        roundBox(pen, x - 22, -84, 44, 40, 6)
        pen.fillStyle = '#8d97ad'
        roundBox(pen, x - 19, -81, 38, 34, 5)
        pen.fillStyle = '#ffd068'
        circleAt(pen, x, -64, 8)
      }
      pen.fillStyle = '#ffffff30'
      roundBox(pen, -160, -44, 320, 4, 2)
      pen.restore()
    },
    place(p, run) {
      const tilt = clamp(run.crews[p.team].tilt ?? 0, -1, 1) * 0.16
      return [p.x, 186 + (p.x - 180) * tilt]
    },
  },
  8: {
    name: 'Night Guard',
    how: 'Hold on green. Lift on yellow. Get caught and everyone slides back.',
    button: 'HOLD on green. Lift on yellow',
    desktopGoal:
      'Move on green. If you get caught, your whole team slides back.',
    pc: 'Hold W or Space on green · Release on yellow',
    did: '% of the way',
    roast: 'got caught creeping.',
    linked: true,
    creep: true,
    make(random, secs) {
      const list = []
      let open = 0
      for (let at = 0; at < secs;) {
        const go = between(random, 1.3, 2.7)
        const stop = between(random, 1, 1.8)
        // Sometimes he only scratches his neck.
        const fake = go > 1.9 && random() < 0.6 ? at + go * 0.45 : -9
        list.push({ go: at, warn: at + go - 0.36, stop: at + go, fake })
        open += Math.min(go, secs - at)
        at += go + stop
      }
      return { list, speed: 1 / (0.78 * open) }
    },
    // Which turn the guard is on, and whether he is looking.
    guard(run, t) {
      let i = run.world.list.length - 1
      while (i > 0 && run.world.list[i].go > t) i--
      const turn = run.world.list[i]
      return {
        i,
        looking: t >= turn.stop,
        warning: t >= turn.warn || (t >= turn.fake && t < turn.fake + 0.3),
      }
    },
    init(p) {
      p.x = laneX(p)
      p.y = 0
      p.caught = -1
      p.of = 100
    },
    step(p, run, dt, input) {
      // Each alarm pulls every runner back, even someone already at the door.
      if (p.setback > 0) {
        const slide = Math.min(p.setback, dt * 460)
        p.y = Math.max(0, p.y - slide)
        p.setback -= slide
        p.did = Math.round(p.y / 10)
        if (p.state === 2) p.state = 0
        return
      }
      if (p.state === 2) return
      const { i, looking } = this.guard(run, run.t)
      if (!input.down || p.state === 1) return
      if (looking) {
        // A short grace, so a finger already lifting is never punished.
        if (p.caught === i || run.t < run.world.list[i].stop + 0.17) return
        p.caught = i
        p.mask |= 1 << i
        return hurt(p, run, 0.9)
      }
      p.y = Math.min(1000, p.y + 1000 * run.world.speed * dt)
      p.did = Math.round(p.y / 10)
      if (p.y === 1000) {
        p.state = 2
        if (p.me) fanfare()
      }
    },
    guest(p, run) {
      const { i, looking, warning } = this.guard(run, run.t)
      const right = guestNails(p, i)
      const late = run.t < run.world.list[i].stop + 0.35
      return { down: looking ? !right && late : !(warning && right) }
    },
    setup(c) {
      c.busts = 0
      c.alarms = 0
    },
    crew(c, run) {
      const busts = c.members.reduce(
        (sum, m) =>
          sum + run.world.list.filter((_, i) => hitBit(m, i)).length * m.share,
        0,
      )
      const alarms = c.members.reduce((bits, m) => bits | m.at.mask, 0)
      if (alarms & ~c.alarms) {
        c.alarms |= alarms
        for (const m of c.members) m.p.setback = 110
        c.note = 'TEAM PULLED BACK!'
        c.clean = false
        c.noteAt = run.s
      }
      c.busts = busts
      c.far = c.members.reduce((sum, m) => sum + (m.share * m.at.y) / 10, 0)
    },
    result: (c) => (c.far ?? 0) - 5 * c.busts,
    draw(pen, run, c, t) {
      const { looking, warning } = this.guard(run, t)
      pen.fillStyle = looking ? '#4a1822' : '#1d2b33'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#ffffff0a'
      for (let y = 80; y < frameH; y += 36) pen.fillRect(0, y, arcadeW, 18)
      if (looking) {
        pen.fillStyle = '#ff5f5638'
        pen.beginPath()
        pen.moveTo(180, 44)
        pen.lineTo(-60, frameH)
        pen.lineTo(420, frameH)
        pen.fill()
      }
      pen.fillStyle = '#ffbd50'
      pen.fillRect(0, 76, arcadeW, 5)
      const facing = warning && !looking ? Math.sin(t * 40) * 4 : 0
      pen.fillStyle = '#33415e'
      roundBox(pen, 160 + facing, 42, 40, 32, 9)
      pen.fillStyle = looking || warning ? '#ffd3a0' : '#22304a'
      circleAt(pen, 180 + facing, 34, 15)
      pen.fillStyle = '#22304a'
      roundBox(pen, 162 + facing, 16, 36, 10, 5)
      if (looking) {
        pen.fillStyle = '#ff2f3f'
        circleAt(pen, 174, 34, 3.2)
        circleAt(pen, 186, 34, 3.2)
      }
      const [word, color] = looking
        ? ['FREEZE!', '#ff7a6b']
        : warning
          ? ['LIFT!', '#ffd068']
          : ['HOLD!', '#8df07f']
      arcadeText(pen, word, 288, 58, 25, color)
      arcadeRope(pen, c, (p) => this.place(p))
    },
    place: (p) => [p.x, 240 - (p.y / 1000) * 134],
  },
  9: {
    name: 'Chain Run',
    how: 'Tap over orange. Stay low under red. Drag sideways to pull the team.',
    button: 'Tap to jump · Drag to pull',
    desktopGoal: 'Jump orange obstacles. Stay low under red beams.',
    pc: 'A/D pull · W or Space jumps',
    linked: true,
    tug: true,
    did: 'cleared',
    roast: 'got tied up and loved it.',
    speed: 190,
    make(random, secs) {
      const list = []
      // Jump flight lasts 0.70 s. Keep enough space to land between jumps,
      // but a low beam can follow much closer to catch an extra tap.
      const sequence = (start, beat, pattern) => {
        let at = start
        for (const [i, kind] of pattern.entries()) {
          const high = kind === 'beam'
          const wide = kind === 'crate'
          if (i) {
            const duck = high || list.at(-1).high
            at += (duck ? beat * 0.67 : beat) + between(random, -0.02, 0.02)
          }
          if (at > secs - 0.8) return
          list.push({
            at,
            high,
            radius: wide ? 29 : 17,
            height: wide ? 44 : 30,
          })
        }
      }
      const pick = (...patterns) =>
        patterns[Math.floor(random() * patterns.length)]
      sequence(1.8, 1.05, ['post', 'post', 'beam'])
      sequence(
        4.65,
        0.94,
        pick(
          ['crate', 'post', 'beam'],
          ['post', 'beam', 'crate'],
          ['crate', 'beam', 'post'],
        ),
      )
      sequence(
        7.25,
        0.9,
        pick(
          ['post', 'beam', 'post', 'crate'],
          ['crate', 'post', 'beam', 'post'],
          ['post', 'post', 'beam', 'crate'],
        ),
      )
      sequence(
        10.45,
        0.85,
        pick(
          ['post', 'crate', 'beam', 'post'],
          ['post', 'beam', 'crate', 'post'],
          ['crate', 'beam', 'post', 'post'],
        ),
      )
      sequence(
        13.55,
        0.8,
        pick(
          ['post', 'post', 'beam', 'crate', 'beam', 'post'],
          ['crate', 'beam', 'post', 'post', 'beam', 'crate'],
          ['post', 'beam', 'crate', 'beam', 'post', 'post'],
          ['post', 'beam', 'post', 'crate', 'beam', 'post'],
        ),
      )
      return { list }
    },
    init(p, run) {
      p.home = 150 + p.idx * 36 - (p.size - 1) * 10
      p.x = p.home
      p.y = 0
      p.vy = 0
      p.of = run.world.list.length
    },
    step(p, run, dt, input) {
      // A short flick persists long enough to reach the other phones. The
      // z component of the existing trail carries the player's pull, -100..100.
      if (input.flick) {
        p.flick = input.flick
        p.flickUntil = run.t + 0.18
      }
      const direction = input.pull || (run.t < p.flickUntil ? p.flick : 0)
      const force = p.state === 1 ? 0 : clamp(direction, -1, 1)
      p.z += (100 * force - p.z) * dt * 16
      const c = run.crews[p.team]
      const reach = p.state === 1 ? -9 : p.z * 0.085
      const target = p.home + c.shift + reach
      p.x += clamp((target - p.x) * dt * 19, -dt * 120, dt * 105)
      if (p.y <= 0 && input.taps && (p.state !== 1 || run.t > p.until - 0.3)) {
        p.vy = 500
        if (p.me) tone(390, 0.07, 0.03)
      }
      p.y += p.vy * dt
      p.vy -= 1450 * dt
      if (p.y <= 0) p.y = p.vy = 0
      const next = run.world.list[p.next]
      if (!next) return
      // Where this obstacle stands, measured from the player.
      const gap = (next.at - run.t) * this.speed - (p.x - 150)
      if (
        Math.abs(gap) < next.radius &&
        !p.tripped &&
        (next.high ? p.y > 34 : p.y < next.height)
      ) {
        p.tripped = true
        hurt(p, run, 0.65)
      }
      if (gap < -next.radius) {
        if (!p.tripped) good(p, p.next)
        p.tripped = false
        p.next++
      }
    },
    guest(p, run) {
      const next = run.world.list[p.next]
      if (!next) return {}
      const eta = next.at - run.t - (p.x - 150) / this.speed
      const right = guestNails(p, p.next)
      const lead = next.high || right ? 0.34 : 0.05
      const jump = next.high ? !right : true
      return {
        taps: jump && eta < lead && eta > lead - 0.05 ? 1 : 0,
        pull: right && run.crews[p.team].snag > 0.2 ? 0.36 : 0,
      }
    },
    setup(c) {
      c.shift = 0
      c.speed = 0
      c.snag = 0
    },
    crew(c, run, dt) {
      let pull = 0
      for (const m of c.members) {
        const tripped = m.at.state === 1
        // A stumble catches the chain once. Multiple falls can't pin the crew.
        if (tripped && !m.tripped) c.snag = 1
        m.tripped = tripped
        pull += m.share * clamp(m.at.z / 100, -1, 1)
      }
      c.snag = Math.max(0, c.snag - dt / 0.54)
      c.pull = clamp(pull * 72, -38, 38)
      const target = clamp(c.pull - 50 * Math.min(1, c.snag * 2), -44, 38)
      c.speed = clamp(
        c.speed + ((target - c.shift) * 145 - c.speed * 19) * dt,
        -118,
        99,
      )
      c.shift += dt * c.speed
      crewClears(c, run, run.world.list, 0.66)
    },
    result: crewShare,
    draw(pen, run, c, t) {
      arcadeFloor(pen, t * this.speed, frameH, floorY, scenes.hall)
      for (const { at, high, radius, height } of run.world.list) {
        const x = 150 + (at - t) * this.speed
        if (x < -30 || x > arcadeW + 30) continue
        if (high) {
          pen.fillStyle = '#3a3350'
          pen.fillRect(x - 5, 0, 10, floorY - 95)
          glow(pen, '#ff4d6d', () => pen.fillRect(x - 13, floorY - 98, 26, 40))
        } else {
          const half = radius - 11
          const top = floorY - height
          glow(pen, '#ff9d3c', () =>
            roundBox(pen, x - half, top, half * 2, height, 3),
          )
          if (half > 6) {
            pen.fillStyle = '#bd4c20'
            pen.fillRect(x - half + 3, top + 6, half * 2 - 6, height - 10)
            pen.strokeStyle = '#ff932e'
            pen.lineWidth = 5
            pen.beginPath()
            pen.moveTo(x - half + 4, top + 6)
            pen.lineTo(x + half - 4, floorY - 4)
            pen.moveTo(x + half - 4, top + 6)
            pen.lineTo(x - half + 4, floorY - 4)
            pen.stroke()
          }
          pen.fillStyle = '#ffe19b'
          pen.fillRect(x - half + 1, top + 1, half * 2 - 2, 3)
        }
      }
      drawLinks(
        pen,
        c,
        (p) => this.place(p, run),
        c.snag > 0,
        Math.abs(c.pull) / 38,
      )
      const mine = c.members.find((m) => m.p.me)?.p
      const next = run.world.list[mine?.next]
      // The next beam can be on screen before we land. Keep its warning
      // above the jump arc, clear of names, and give it priority over streaks.
      if (mine) {
        const eta = next && next.at - t - (mine.x - 150) / this.speed
        const warn =
          next &&
          !mine.tripped &&
          (next.high
            ? eta < 0.5 && eta > -0.06
            : mine.y === 0 &&
              // The whole crate has to pass while the runner's feet are clear.
              (next.height > 30
                ? eta < 0.46 && eta > 0.25
                : eta < 0.5 && eta > 0.16))
        if (warn)
          arcadeText(
            pen,
            next.high ? 'STAY LOW' : 'JUMP!',
            mine.x,
            32,
            22,
            next.high ? '#ff899b' : '#ffce75',
          )
        else if (mine.popAt < 0.32 && mine.streak >= 3)
          arcadeText(pen, mine.pop, mine.x, 32, 18, '#ffd068')
      }
      // The stripe follows the chain's real displacement. The notch at
      // center stays fixed so the pull is legible against a moving floor.
      if (Math.abs(c.shift) > 2 || Math.abs(mine?.z ?? 0) > 10) {
        const color = c.snag > 0 ? '#ff8265' : '#ffda76'
        const offset = c.shift
        pen.fillStyle = '#171328'
        roundBox(pen, 130, 230, 100, 6, 3)
        pen.fillStyle = color
        pen.fillRect(180, 230, offset, 6)
        circleAt(pen, 180 + offset, 233, 5)
        pen.fillStyle = '#fff4ce'
        pen.fillRect(179, 227, 2, 12)
      }
    },
    place(p, run) {
      // Don't subtract 600 ms of scrolling from remote runners. That would
      // put a teammate offscreen, a whole obstacle behind the chain.
      const x =
        p.ghost && run.focus >= 0 && p.team === run.players[run.focus]?.team
          ? p.home +
            run.crews[p.team].shift +
            (p.state === 1 ? -9 : clamp(p.z, -100, 100) * 0.085)
          : p.x
      return [x, floorY - p.y]
    },
  },
}

// A run is one game in progress. Players are listed by seat, crews by team.
function arcadeRun(options) {
  const { k, seed, secs, team, me = -1, skills = null } = options
  const { away = [] } = options
  const game = arcade[k]
  const run = { k, secs, game, t: 0, s: 0, focus: me, shake: 0 }
  run.over = false
  // Guests play on this phone, so there is hardly anything to wait for.
  run.delay = options.delay ?? (skills ? 0.1 : ghostDelay)
  run.world = game.make(arcadeRandom(seed), secs)
  run.input = { taps: 0, down: false, x: null, y: null, dx: 0, dy: 0 }
  run.players = team.map((side, seat) => {
    const mates = team
      .map((_, j) => j)
      .filter((j) => team[j] === side && (!away.includes(j) || j === seat))
    const p = { seat, team: side, idx: mates.indexOf(seat), size: mates.length }
    Object.assign(p, { x: 180, y: 0, z: 0, state: 0, n: 0, mask: 0 })
    Object.assign(p, { next: 0, did: null })
    Object.assign(p, { popAt: 9, plan: {}, trail: [], cursor: 0, of: 1 })
    p.me = seat === me
    p.ghost = !p.me && !skills
    p.skill = skills?.[seat] ?? 0
    p.random = arcadeRandom(seed + seat * 7919)
    game.init(p, run)
    p.first = arcadeSample(run, p)
    return p
  })
  run.crews = [0, 1].map((side) => {
    const c = { team: side, next: 0, sum: 0, note: '', noteAt: -9, clean: true }
    const present = run.players.filter(
      (p) => p.team === side && !away.includes(p.seat),
    )
    c.members = present.map((p) => ({
      p,
      share: 1 / present.length,
      at: { x: p.x, y: p.y, z: p.z, state: 0, n: 0, mask: 0 },
    }))
    game.setup?.(c, run)
    return c
  })
  return run
}
// Flat games count in pixels. 3D games count in metres or radians, so their
// trails are sent in finer steps.
function arcadeSample(run, p) {
  const { unit = 1 } = run.game
  const [x, y, z] = [p.x * unit, p.y * unit, p.z * unit]
  return [run.t * 1000, x, y, p.state, p.n, p.mask, z].map(Math.round)
}
function arcadeRecord(run) {
  const done = run.t + tickRate > run.secs
  for (const p of run.players) {
    if (p.ghost) continue
    const last = p.trail.at(-1)
    if (!last || done || run.t * 1000 - last[0] >= 65)
      p.trail.push(arcadeSample(run, p))
  }
}
// Where a player was at time s, from what their phone has shared so far.
function arcadeAt(p, s, out, unit = 1) {
  const at = s * 1000,
    { trail } = p
  while (p.cursor < trail.length && trail[p.cursor][0] <= at) p.cursor++
  const a = trail[p.cursor - 1] ?? p.first,
    b = trail[p.cursor] ?? a
  const share = b[0] > a[0] ? clamp((at - a[0]) / (b[0] - a[0]), 0, 1) : 0
  // Nobody glides back from a fall. They just reappear.
  const jump = Math.abs(b[6] - a[6]) > 300 && unit > 1 ? 0 : share
  out.x = (a[1] + (b[1] - a[1]) * jump) / unit
  out.y = (a[2] + (b[2] - a[2]) * jump) / unit
  out.z = (a[6] + (b[6] - a[6]) * jump) / unit
  out.state = a[3]
  out.n = a[4]
  out.mask = a[5]
}
function arcadeStep(run, to) {
  const { game, input } = run
  while (run.t + tickRate <= Math.min(to, run.secs) + 1e-9) {
    run.t += tickRate
    for (const p of run.players) {
      if (p.ghost) continue
      if (p.state === 1 && run.t >= p.until) p.state = 0
      const moves = p.me
        ? game.three
          ? { ...input, ...stickFor(run) }
          : input
        : game.guest(p, run)
      game.step(p, run, tickRate, { taps: 0, x: null, ...moves })
    }
    input.taps = input.dx = input.dy = input.flick = 0
    input.keyAim = null
    arcadeRecord(run)
    // Tethers and opposing teams feed back into the next local tick. Keep
    // physics in order even when the screen skips a few frames.
    if (game.linked) advanceCrews(run, run.t)
  }
  advanceCrews(run, to)
  // The shared part runs a beat behind, so let it catch up before scoring.
  if (
    run.done == null &&
    (run.finishedAt != null || to >= run.secs + run.delay + 0.7)
  ) {
    const [a, b] = [0, 1].map((side) => arcadeCrew(run, side))
    run.won = a === b ? -1 : +(b > a)
    run.done = to
  }
  // Leave a moment to see who won before the results go out.
  if (to >= run.done + 1.1) run.over = true
}
function advanceCrews(run, to) {
  const { game } = run
  while (run.s + tickRate <= Math.min(to - run.delay, run.secs + 1) + 1e-9) {
    run.s += tickRate
    for (const p of run.players)
      if (p.ghost) {
        const { n, mask } = p
        arcadeAt(p, run.s, p, game.unit)
        if (p.n > n || p.mask > mask) p.kick = 1
      }
    for (const c of run.crews) {
      for (const m of c.members) {
        if (m.p.ghost) Object.assign(m.at, pickMoves(m.p))
        else arcadeAt(m.p, run.s, m.at, game.unit)
      }
      if (c.members.length) game.crew(c, run, tickRate)
    }
    game.resolve?.(run, tickRate)
  }
}
const pickMoves = ({ x, y, z, state, n, mask }) => ({
  x,
  y,
  z,
  state,
  n,
  mask,
})
const arcadeCrew = (run, side) =>
  !run.crews[side].members.length
    ? 0
    : clamp(Math.round(run.game.result(run.crews[side], run)), 0, 100)
function arcadeOutcome(run, p) {
  const n = clamp(Math.round(p.did ?? p.n), 0, 999)
  const of = clamp(Math.round(p.of), 0, 999)
  const score = of ? clamp(Math.round((100 * n) / of), 0, 100) : 100
  return { score, n: Math.min(n, of || n), of, crew: arcadeCrew(run, p.team) }
}
function arcadeReceive(run, live) {
  for (const [seat, moves] of Object.entries(live)) {
    const p = run.players[seat]
    if (!p?.ghost) continue
    p.seen = true
    const last = p.trail.at(-1)?.[0] ?? -1
    p.trail.push(...moves.filter((m) => m[0] > last))
  }
}

function arcadeText(pen, text, x, y, size, color, width = arcadeW) {
  pen.font = `${size}px Big, Impact, sans-serif`
  pen.textAlign = 'center'
  pen.lineWidth = Math.max(3, size / 6)
  pen.lineJoin = 'round'
  pen.strokeStyle = '#100f1acc'
  pen.strokeText(text, x, y, width)
  pen.fillStyle = color
  pen.fillText(text, x, y, width)
}
function circleAt(pen, x, y, size) {
  pen.beginPath()
  pen.arc(x, y, size, 0, 7)
  pen.fill()
}
function roundBox(pen, x, y, w, h, corner) {
  pen.beginPath()
  pen.roundRect(x, y, w, h, corner)
  pen.fill()
}
function glow(pen, color, shape) {
  pen.save()
  pen.shadowColor = color
  pen.shadowBlur = 14
  pen.fillStyle = color
  shape()
  pen.restore()
}
// [sky, shapes behind, ground, ground edge, what stands behind]
const scenes = {
  arena: ['#43264a', '#5a3560', '#4e7a3e', '#69a052', 'lights'],
  bank: ['#173438', '#21494d', '#2f6a62', '#4b9486', 'pillars'],
  alley: ['#1c2140', '#2b3260', '#4a4f73', '#666c98', 'city'],
  street: ['#35204a', '#4d2f63', '#53455f', '#8a7398', 'city'],
  roof: ['#14284a', '#1f3a66', '#5b6480', '#838fb0', 'city'],
  hall: ['#2b2444', '#3a3158', '#5a4a80', '#8b75c4', 'pillars'],
}
function arcadeFloor(pen, scroll, height, floor, scene) {
  const [sky, back, ground, edge, kind] = scene
  pen.fillStyle = sky
  pen.fillRect(0, 0, arcadeW, height)
  const drift = scroll * 0.4
  if (kind === 'lights')
    for (let i = 0; i < 4; i++) {
      pen.fillStyle = '#ffffff0b'
      pen.beginPath()
      pen.moveTo(45 + i * 90, 0)
      pen.lineTo(i * 90 - 30, floor)
      pen.lineTo(i * 90 + 120, floor)
      pen.fill()
    }
  if (kind === 'city') {
    pen.fillStyle = '#fff3c4'
    circleAt(pen, 318, 48, 17)
    for (let i = 0; i < 8; i++) {
      const tall = 60 + ((i * 53) % 75)
      const x = i * 48 - 8
      pen.fillStyle = back
      pen.fillRect(x, floor - tall, 42, tall)
      pen.fillStyle = '#ffd06838'
      for (let w = 0; w < 6; w++)
        if ((i * 7 + w * 5) % 3)
          pen.fillRect(
            x + 8 + (w % 2) * 16,
            floor - tall + 12 + (w >> 1) * 20,
            9,
            10,
          )
    }
  }
  if (kind === 'pillars')
    for (let i = -1; i < 6; i++) {
      const x = i * 90 - (drift % 90)
      pen.fillStyle = back
      pen.fillRect(x + 12, 0, 32, floor)
      pen.fillRect(x + 4, floor - 16, 48, 16)
    }
  pen.fillStyle = ground
  pen.fillRect(0, floor, arcadeW, height)
  pen.fillStyle = edge
  pen.fillRect(0, floor, arcadeW, 4)
  for (let i = -1; i < 9; i++)
    pen.fillRect(i * 48 - (scroll % 48), floor + 14, 24, 4)
}
// Belts sag between nearby players and straighten under load.
function drawLinks(pen, c, place, caught = false, load = 0) {
  pen.save()
  pen.lineCap = 'round'
  pen.lineJoin = 'round'
  for (let i = 1; i < c.members.length; i++) {
    const a = c.members[i - 1].p,
      b = c.members[i].p
    const [x, y] = place(a),
      [u, v] = place(b)
    const stretch = clamp(
      Math.max(load, (Math.hypot(u - x, v - y) - 38) / 38),
      0,
      1,
    )
    const snag = caught || a.state === 1 || b.state === 1
    const bend = snag ? 0 : (1 - stretch) * 14
    pen.beginPath()
    pen.moveTo(x, y - 11)
    pen.quadraticCurveTo((x + u) / 2, (y + v) / 2 - 11 + bend, u, v - 11)
    pen.strokeStyle = '#141222'
    pen.lineWidth = 7
    pen.stroke()
    pen.strokeStyle = snag ? '#ff704f' : stretch > 0.32 ? '#ffbd3e' : '#c0cae1'
    pen.lineWidth = 3.8
    pen.stroke()
    pen.setLineDash([2, 5])
    pen.lineWidth = 1.6
    pen.strokeStyle = snag ? '#ffdbc6' : '#fff7dd'
    pen.stroke()
    pen.setLineDash([])
  }
  pen.restore()
}
function arcadeRope(pen, c, place) {
  pen.strokeStyle = '#d8b06f'
  pen.lineWidth = 3
  pen.beginPath()
  c.members.forEach(({ p }, i) => {
    const [x, y] = place(p)
    if (i) pen.lineTo(x, y - 9)
    else pen.moveTo(x, y - 9)
  })
  pen.stroke()
}
const calmArcade = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function spray(run, team, x, y, colors, count, speed = 150) {
  if (calmArcade()) return
  run.bits ??= []
  for (let i = 0; i < count && run.bits.length < 220; i++) {
    const turn = Math.random() * 6.3,
      force = speed * (0.3 + Math.random() * 0.7)
    run.bits.push({
      team,
      x,
      y,
      vx: Math.cos(turn) * force,
      vy: Math.sin(turn) * force - speed * 0.6,
      life: 0.5 + Math.random() * 0.5,
      size: 3 + Math.random() * 4,
      color: colors[i % colors.length],
    })
  }
}
function drawBits(pen, run, team) {
  if (!run.bits) return
  for (const b of run.bits) {
    if (b.team !== team) continue
    b.life -= run.beat60 / 60
    b.vy += (420 * run.beat60) / 60
    b.x += (b.vx * run.beat60) / 60
    b.y += (b.vy * run.beat60) / 60
    pen.globalAlpha = clamp(b.life * 3, 0, 1)
    pen.fillStyle = b.color
    pen.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size * 0.7)
  }
  pen.globalAlpha = 1
  run.bits = run.bits.filter((b) => b.life > 0)
}
const confetti = ['#d4ff61', '#ffd068', '#ff7eb6', '#8fd3ff', '#fff']
// Compare with the last frame, so ghosts set off the same fireworks you do.
function arcadeJuice(run, frame, inside, spots, own) {
  inside.forEach((p, i) => {
    const [x, y] = spots[i]
    if (p.n > (p.shownN ?? 0)) {
      spray(run, frame.team, x, y - 14, [crewColors[p.team], '#fff'], 6)
    }
    if (p.state === 1 && p.shownState !== 1)
      spray(run, frame.team, x, y - 20, ['#ff7a6b', '#ffd068'], 9, 190)
    if (p.state === 2 && p.shownState !== 2)
      spray(run, frame.team, x, y - 20, confetti, 24, 230)
    p.shownN = p.n
    p.shownState = p.state
  })
  for (const c of run.crews) {
    if (frame.team >= 0 && c.team !== frame.team) continue
    if (c.noteAt === c.shownAt || c.noteAt < 0) continue
    const quiet = !c.note || c.noteAt < (c.loudAt ?? -9) + 0.7
    c.shownAt = c.noteAt
    if (quiet) continue
    c.loudAt = c.noteAt
    const mine = run.focus < 0 || run.players[run.focus].team === c.team
    if (c.clean) {
      c.cheer = 1
      const x = run.game.whole ? (c.team ? 280 : 80) : 180
      spray(run, frame.team, x, run.game.whole ? 300 : 80, confetti, 18, 220)
    } else {
      c.flash = 1
      if (own && mine) run.shake = 1
    }
    if (mine && run.sounds)
      tone(c.clean ? 1175 : 98, c.clean ? 0.16 : 0.3, 0.035)
  }
}
// One little burglar. Feet stand on y.
function arcadeHero(pen, run, p, x, y, look, named, mood) {
  const down = p.state === 1
  const now = run.clock + p.seat * 0.7
  const kick = p.kick ?? 0
  p.kick = Math.max(0, kick - 0.12 * run.beat60)
  // How it moves on screen decides where it looks and whether it runs.
  const dx = clamp(x - (p.lastX ?? x), -8, 8)
  const dy = y - (p.lastY ?? y)
  p.lastX = x
  p.lastY = y
  p.face = (p.face ?? 0) * 0.8 + clamp(dx, -3, 3) * 0.2
  const running =
    Math.abs(dx) + Math.abs(dy) > 0.35 || (run.k === 9 && y > floorY - 2)
  const hop = mood > 0 && !down ? Math.abs(Math.sin(now * 11)) * 13 * mood : 0
  const squash =
    1 + kick * 0.16 + (mood < 0 ? 0.18 : 0) + Math.sin(now * 5) * 0.025
  pen.save()
  if ((p.ghost && !p.seen) || (!p.me && !named)) pen.globalAlpha = 0.65
  pen.translate(x, y - hop)
  if (down) pen.rotate(Math.sin(run.clock * 18) * 0.35)
  else pen.rotate(clamp(p.face * 0.07, -0.2, 0.2))
  // Feet
  const stride = running ? Math.sin(now * 22) * 4 : 0
  pen.fillStyle = '#100f1a'
  roundBox(pen, -10, -4 + Math.min(0, stride), 8, 6, 3)
  roundBox(pen, 2, -4 + Math.min(0, -stride), 8, 6, 3)
  pen.translate(0, -2)
  pen.scale(squash, 1 / squash)
  pen.strokeStyle = '#0d0c1a'
  pen.lineWidth = p.me ? 8 : 3
  pen.beginPath()
  pen.roundRect(-12, -29, 24, 29, 10)
  pen.stroke()
  if (p.me) {
    pen.strokeStyle = '#fff'
    pen.lineWidth = 5
    pen.stroke()
  }
  pen.fillStyle = look.color
  roundBox(pen, -12, -29, 24, 29, 10)
  pen.fillStyle = '#ffffff40'
  roundBox(pen, -8, -27, 9, 3, 1.5)
  pen.fillStyle = '#191822'
  pen.fillRect(-12, -22, 24, 8)
  pen.fillStyle = crewColors[look.team]
  pen.fillRect(-12, -6, 24, 4)
  if (down) arcadeText(pen, '× ×', 0, -13, 12, '#fff')
  else {
    const look = clamp(p.face, -2, 2)
    const lid = now % 3.1 < 0.1 ? 0.4 : 2.9
    pen.fillStyle = '#fff'
    for (const eye of [-4.5, 5]) {
      pen.beginPath()
      pen.ellipse(eye + look, -18, 2.9, lid, 0, 0, 7)
      pen.fill()
    }
  }
  // Mouth: grinning, gritting or gutted.
  pen.strokeStyle = '#191822'
  pen.lineWidth = 2
  pen.beginPath()
  if (down || mood < 0) pen.arc(0, -7, 3, 3.5, 5.9)
  else if (p.state === 3) {
    pen.moveTo(-3, -10)
    pen.lineTo(3, -10)
  } else pen.arc(0, -12, 3.4, 0.3, 2.85)
  pen.stroke()
  pen.restore()
  if (!named) return
  const label = p.me ? 'YOU' : look.name
  const tint = p.me ? '#fff' : crewColors[look.team]
  const textY = y + (p.labelBelow ? 34 : -36) - hop
  const inset = p.me ? 19 : 26
  const textX = clamp(x, inset, arcadeW - inset)
  // Keep the local label on screen and out of the way of the bag.
  if (p.me || textY > 13)
    arcadeText(
      pen,
      label,
      textX,
      textY < 15 ? y + 18 : textY,
      p.me ? 16 : 14,
      tint,
      p.me ? 34 : 50,
    )
  p.popAt += run.beat60 / 60
  if (!p.me || run.game.tug || p.popAt > 0.45 || textY < 44) return
  const hot = p.streak > 2
  arcadeText(
    pen,
    p.pop,
    clamp(x, 38, arcadeW - 38),
    y - 52 - p.popAt * 34,
    hot ? 20 : 15,
    hot ? '#ffd068' : '#8df07f',
  )
}
// Your crew gets the big picture and the rivals a smaller one above it. A TV
// shows both crews the same size.
function arcadeFrames(run) {
  if (run.game.whole) return [{ team: -1, x: 0, y: 0, scale: 1 }]
  if (run.focus < 0)
    return [0, 1].map((team) => ({ team, x: 31, y: team * 211, scale: 0.828 }))
  const own = run.players[run.focus].team
  return [
    { team: 1 - own, x: 81, y: 0, scale: 0.55 },
    { team: own, x: 0, y: crewPanelY, scale: 1 },
  ]
}
// Keep hit targets clear. Put crew feedback in the strip between arenas.
function arcadeMeters(pen, run, clock) {
  const mine = run.players[run.focus].team
  const c = run.crews[mine]
  for (const side of [0, 1]) {
    const team = side ? 1 - mine : mine
    const x = side ? 319 : 40
    const color = crewColors[team]
    const score = arcadeCrew(run, team)
    arcadeText(pen, side ? 'RIVALS' : 'US', x, 51, 16, color)
    arcadeText(pen, score + '%', x, 81, 28, '#fff2d9', 72)
    pen.fillStyle = '#393549'
    roundBox(pen, x - 28, 90, 56, 6, 3)
    pen.fillStyle = color
    if (score) roundBox(pen, x - 28, 90, score * 0.56, 6, 3)
  }
  const left = Math.ceil(run.secs - clock)
  const cue = c.note && run.s - c.noteAt < 0.65 ? c.note : ''
  arcadeText(
    pen,
    cue || (run.desktop ? run.game.pc : run.game.button),
    180,
    159,
    19,
    !cue ? '#fff2d9' : c.clean ? '#95f388' : '#ff9175',
    336,
  )
  if (left > 0 && left <= 5)
    arcadeText(pen, left + 's', 321, 128, 24, '#ff987f')
}
function arcadeDraw(pen, run, clock, looks) {
  const { game } = run
  // Frames since the last draw, so a 120 Hz phone animates at the same speed.
  run.beat60 = clamp((clock - (run.clock ?? clock)) * 60, 0, 4)
  run.clock = clock
  const live = run.players.some((p) => p.ghost)
  pen.fillStyle = '#100f1a'
  pen.fillRect(0, 0, arcadeW, arcadeH)
  if (game.three) arcadeDraw3(pen, run, clock, looks)
  for (const frame of game.three ? [] : arcadeFrames(run)) {
    const inside = run.players
      .filter((p) => frame.team < 0 || p.team === frame.team)
      .sort((a, b) => !!a.me - !!b.me)
    // A crew nobody here belongs to is shown entirely at the later moment.
    const own = inside.some((p) => p.me) || !live
    const t = clamp(own && !game.late ? clock : run.s, 0, run.secs)
    const late = own && live && !game.late ? run.delay : 0
    const c = run.crews[Math.max(0, frame.team)]
    pen.save()
    pen.translate(frame.x, frame.y)
    pen.scale(frame.scale, frame.scale)
    pen.beginPath()
    pen.rect(0, 0, arcadeW, game.whole ? arcadeH : frameH)
    pen.clip()
    if (run.shake > 0 && own && !calmArcade()) {
      pen.translate(Math.sin(clock * 90) * 5 * run.shake, 0)
      run.shake = Math.max(0, run.shake - 0.05 * run.beat60)
    }
    game.draw(pen, run, c, t, late)
    const spots = inside.map((p) => game.place(p, run, p.ghost ? late : 0))
    arcadeJuice(run, frame, inside, spots, own)
    inside.forEach((p, i) => {
      const [x, y] = spots[i]
      const crew = run.crews[p.team]
      // Hopping would fight the controls in the two jumping games.
      let mood = game.speed ? 0 : (crew.cheer ?? 0)
      if (run.done != null && run.won >= 0) mood = run.won === p.team ? 1 : -1
      // Never let teammate labels cover your avatar. Hide names in a
      // crowd and keep the rival overview free of tiny text.
      const named =
        p.me ||
        (frame.scale > 0.7 &&
          !spots.some(
            ([a, b], j) =>
              j !== i &&
              Math.abs(a - x) < 48 &&
              ((j > i && Math.abs(b - y) < 34) || (b < y && b > y - 54)),
          ))
      arcadeHero(pen, run, p, x, y, looks[p.seat], named, mood)
    })
    if (
      run.done != null &&
      run.won === c.team &&
      !game.whole &&
      Math.random() < 0.3
    )
      spray(run, frame.team, 40 + Math.random() * 280, 40, confetti, 4, 160)
    for (const crew of run.crews)
      if (frame.team < 0 || crew === c)
        crew.cheer = Math.max(0, (crew.cheer ?? 0) - 0.025 * run.beat60)
    drawBits(pen, run, frame.team)
    game.drawAim?.(pen, run)
    if (c.flash > 0 && !game.whole) {
      pen.fillStyle = '#ff3f4a'
      pen.globalAlpha = c.flash * 0.28
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.globalAlpha = 1
      c.flash = Math.max(0, c.flash - 0.06 * run.beat60)
    }
    if (!game.whole && run.focus < 0 && run.done == null) {
      const age = run.s - c.noteAt
      if (c.note && age < 0.9)
        arcadeText(
          pen,
          c.note,
          180,
          68 - age * 14,
          // Slams in, then settles.
          34 + Math.max(0, 0.14 - age) * 160,
          c.clean ? '#8df07f' : '#ff7a6b',
        )
      arcadeText(
        pen,
        arcadeCrew(run, frame.team) + '%',
        30,
        22,
        19,
        crewColors[frame.team],
      )
    }
    pen.restore()
  }
  if (!game.whole && !game.three && run.focus >= 0) {
    arcadeMeters(pen, run, clock)
    return
  }
  const left = run.secs - clock
  if (!game.ownClock && run.done == null && left > 0 && left <= 5) {
    if (game.whole)
      arcadeText(pen, Math.ceil(left) + 's', 180, 399, 26, '#ff987f')
    else arcadeText(pen, String(Math.ceil(left)), 330, 42, 36, '#ff7a6b')
  }
}
