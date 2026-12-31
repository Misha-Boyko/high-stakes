// Grapple Swing. Hold to hook the glowing anchor, let go while the rope is
// green. Every good release throws you at the next hook, so the only skill is
// when to let go. `len` is the rope, `pace` how fast it swings, `secs` what a
// clean trip costs. Those three are what make each hook feel different.
const grappleKinds = {
  pole: { len: 9.5, pace: 4, secs: 1.4 },
  crane: { len: 13, pace: 1.7, secs: 1.6, call: 'CRANE! BIG SLOW SWING' },
  line: { len: 6.6, pace: 8.5, secs: 1.15, call: 'LAUNDRY! QUICK ONE' },
  sign: { len: 9, pace: 4.4, secs: 1.35, call: "IT'S BREAKING! DON'T LINGER" },
  heli: { len: 8, pace: 4.6, secs: 2.3, call: 'CHOPPER! HANG ON' },
  wall: { len: 9.5, pace: 4.6, secs: 3, call: 'GLASS! TAKES TWO KICKS' },
}
const grappleTow = 28,
  grappleRide = 1.7,
  grappleSnap = 2,
  grappleKick = 0.62,
  grappleTop = 1.13
// Where an anchor is. The crane drifts, and a helicopter carries whoever hangs
// from it, so each player has their own.
function grappleSpot(p, a, t) {
  if (a.kind === 'crane')
    return [
      a.x + Math.sin(t * 1.1 + a.turn) * 2.2,
      a.y,
      a.z + Math.sin(t * 1.4 + a.turn) * 1.8,
    ]
  if (a.kind === 'heli') {
    const far = clamp((p?.tow?.[a.i] ?? 0) / grappleRide, 0, 1)
    const eased = far * far * (3 - 2 * far)
    return [
      a.x,
      a.y + Math.sin(far * 3.14) * 3 + Math.sin(t * 3) * 0.15,
      a.z + eased * grappleTow,
    ]
  }
  if (a.kind === 'sign' && p?.hook === a.i && p.hung)
    return [a.x, a.y - p.hung * p.hung * 0.9, a.z]
  return [a.x, a.y, a.z]
}
const grappleLane = (p) => (p.idx - (p.size - 1) / 2) * 1.9
// The rope is green while letting go would throw you far.
function grappleGreen(p, a) {
  if (p.hung < 0.2) return false
  if (p.taut) return false
  if (a.kind === 'heli' && (p.tow[a.i] ?? 0) < grappleRide) return false
  if (a.kind === 'wall' && (p.kicks[a.i] ?? 0) < 1) return false
  return p.angle >= (p.spin >= 0 ? a.green : 0.68)
}
// Aim a jump at the place where the next rope is easy to catch.
function grappleThrow(p, run, target, time) {
  const { list, end } = run.world
  const a = list[target]
  let x = grappleLane(p),
    y = 0.5,
    z = end + 7
  if (a) {
    const { len } = a
    const [ax, ay, az] = grappleSpot(p, a, run.t + time)
    x += ax
    y = ay - len * 0.57
    z = az - Math.max(9, len * 0.82)
  }
  p.vx = (x - p.x) / time
  p.vy = (y - p.y) / time + 12 * time
  p.vz = (z - p.z) / time
  p.drop = 24
}
// Your own score is how many of your swings were clean.
function grappleMark(p, clean) {
  p[clean ? 'clean' : 'oops']++
  p.did = (100 * p.clean) / Math.max(5, p.clean + p.oops)
}
function grappleOops(p, run, why) {
  grappleMark(p, false)
  p.why = why
  p.whyAt = run.t
  p.streak = 0
  p.weak = true
  p.drop = 42
  if (p.me) tone(196, 0.18, 0.04)
}
function grappleSmash(p, run, at) {
  if (!p.me) return
  buzz(40)
  tone(1900, 0.12, 0.03)
  tone(90, 0.25, 0.08)
  run.shake = 1
  burst3(run, at, ['#bff4ff', '#ffffff', '#7fdcff'], 45, 10)
}
arcade.push({
  name: 'Grapple Swing',
  how: 'Hold to swing. Let go on green. Your bag follows the last teammate.',
  button: 'HOLD to swing · LET GO to fly',
  did: '% clean swings',
  roast: 'spent the job bouncing on awnings.',
  three: true,
  hold: true,
  unit: 100,
  make(random, secs) {
    const list = []
    let z = 21,
      x = 0,
      left = secs - 0.9
    const bag = []
    const draw = () => {
      if (!bag.length) {
        bag.push('crane', 'line', 'heli', 'sign', 'wall')
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1))
          ;[bag[i], bag[j]] = [bag[j], bag[i]]
        }
      }
      return bag.pop()
    }
    while (list.length < 28) {
      const i = list.length
      const kind = i < 2 || i % 2 ? 'pole' : draw()
      const { secs: cost } = grappleKinds[kind]
      let { len, pace } = grappleKinds[kind]
      // Long and short ropes, so counting to three never works.
      if (kind === 'pole' && i > 1) {
        len = i % 4 === 1 ? 13 : 7
        pace *= (9.5 / len) ** 2
      }
      if (cost > left) break
      left -= cost
      x = clamp(x + between(random, -5, 5), -6, 6)
      list.push({
        i,
        kind,
        len,
        pace,
        x,
        y: 9 + len + between(random, -1, 1),
        z,
        turn: random() * 6.3,
        green: 0.36 + 0.2 * Math.min(1, i / 9),
      })
      z += len * 1.6 + 12 + (kind === 'heli' ? grappleTow : 0)
    }
    return { list, end: z - 2 }
  },
  init(p, run) {
    p.of = 100
    p.did = p.clean = p.oops = 0
    p.x = grappleLane(p)
    p.y = 9
    p.z = 0
    p.goal = 0
    p.hook = null
    p.hung = p.slip = p.air = p.shoot = p.angle = p.spin = 0
    p.tow = {}
    p.kicks = {}
    p.hooks = 0
    p.t0 = false
  },
  // Your crew's combo makes everybody faster, so one clown slows all of you.
  setup(c) {
    c.combo = c.far = c.through = 0
    c.waits = []
    c.down = {}
  },
  step(p, run, dt, input) {
    const { list, end } = run.world
    const crew = run.crews[p.team]
    // After a fall the bag swings about and holds everybody back.
    const heat =
      run.s - (crew.blameAt ?? -9) < 2.5 ? -3 : Math.min(crew.combo, 5)
    if (!p.t0) {
      p.t0 = true
      grappleThrow(p, run, 0, 0.85)
    }
    if (p.state === 2) return
    // The crew has moved on without you, so the rope drags you after them.
    if (p.goal < crew.next) {
      p.goal = crew.next
      p.hook = null
      p.state = 0
      p.green = p.taut = false
      p.shoot = 0
      p.air = 0.12
      grappleOops(p, run, 'DRAGGED!')
      const to = list[p.goal]
      grappleThrow(
        p,
        run,
        p.goal,
        Math.max(0.7, ((to ? to.z : end) - p.z) / 40),
      )
      p.weak = false
    }
    const a = list[p.goal]
    if (p.hook == null) {
      p.air += dt
      p.vy -= p.drop * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (!a) {
        if (p.z < end || p.y > 1) return
        // Straight into the pool.
        p.state = 2
        p.y = 0.2
        if (p.me) {
          tone(1047, 0.3, 0.05)
          buzz(60)
          run.shake = 1
          burst3(run, [p.x, 1, p.z], ['#8fe9ff', '#ffffff'], 60, 11)
        }
        return
      }
      const [ax, ay, az] = grappleSpot(p, a, run.t)
      const near = az - p.z
      // A pane of glass stops anybody who has not broken it.
      if (a.kind === 'wall' && (p.kicks[a.i] ?? 0) < 2) {
        const pane = az + 7
        if (p.z > pane - 0.5) {
          p.z = pane - 0.5
          p.vz = -2
        }
      }
      if (p.y < 0.4) {
        p.y = 0.4
        if (p.state !== 1) {
          hurt(p, run, 0.2)
          if (!p.weak) grappleMark(p, false)
          if (!p.why || run.t - p.whyAt > 1.2) {
            p.why = 'HOLD TO GRAB!'
            p.whyAt = run.t
          }
        }
        // Boing. Back up to where the rope can be caught.
        grappleThrow(p, run, p.goal, 1)
        p.weak = false
        p.air = 0.12
      }
      const reach = near < 18.5 && near > -3.5 && p.y > 2 && !p.weak
      p.shoot = input.down && near > -3.5 ? Math.min(1, p.shoot + dt * 6) : 0
      if (p.shoot >= 1 && reach && p.air > 0.28) {
        const dy = ay - p.y
        p.hook = a.i
        p.hooks++
        p.hung = 0
        p.late = false
        p.rope = Math.max(3, Math.hypot(near, dy))
        p.angle = clamp(Math.atan2(-near, dy), -1.35, 0.2)
        p.spin = clamp(
          (p.vz * Math.cos(p.angle) + p.vy * Math.sin(p.angle)) / p.rope,
          0.5,
          2.6,
        )
        p.state = 3
        if (p.me) {
          tone(740, 0.05, 0.05)
          buzz(12)
        }
      }
      return
    }
    // Hanging. Time runs a little faster when the crew is on a roll.
    const quick = dt * (1 + 0.05 * heat)
    p.hung += quick
    p.rope += clamp(a.len - p.rope, -30 * dt, 9 * dt)
    const towed = a.kind === 'heli' && (p.tow[a.i] ?? 0) < grappleRide
    if (towed) {
      p.tow[a.i] = (p.tow[a.i] ?? 0) + quick
      p.spin += (-9 * (p.angle + 0.25) - 4 * p.spin) * quick
      if (p.tow[a.i] >= grappleRide) {
        // It brakes, and everything hanging from it swings forward.
        p.spin = Math.max(p.spin, 1.7)
        if (p.me) tone(330, 0.12, 0.04)
      }
    } else {
      p.spin -= a.pace * Math.sin(p.angle) * quick * (p.spin < 0 ? 1.7 : 1)
      if (p.spin > 0 && p.angle < 0.4) {
        const want = Math.sqrt(
          Math.max(
            0.6,
            2 * a.pace * (Math.cos(p.angle) - Math.cos(grappleTop)),
          ),
        )
        p.spin += (want - p.spin) * Math.min(1, 7 * quick)
      }
    }
    // One bag, one crew. The rope holds you until everybody is on this hook.
    p.taut =
      !towed && a.i > crew.next && p.angle + p.spin * quick > a.green - 0.06
    if (p.taut) {
      p.spin = 0
      p.hung -= quick
      p.held = true
    } else if (p.held) {
      p.held = false
      p.spin = Math.max(p.spin, 1.1)
      if (p.me) buzz(20)
    }
    p.angle += p.spin * quick
    const kicks = p.kicks[a.i] ?? 0
    const at = grappleSpot(p, a, run.t)
    if (a.kind === 'wall' && kicks < 2 && p.angle > grappleKick) {
      p.kicks[a.i] = kicks + 1
      if (!kicks) p.spin = -2.4
      grappleSmash(p, run, [p.x, p.y, p.z + 0.5])
    }
    p.x += (at[0] + grappleLane(p) - p.x) * Math.min(1, 7 * dt)
    p.y = at[1] - Math.cos(p.angle) * p.rope
    p.z = at[2] + Math.sin(p.angle) * p.rope
    const green = grappleGreen(p, a)
    if (green && !p.green && p.me) tone(988, 0.05, 0.03)
    if (!green && p.green) p.late = true
    if (p.spin > 0 && p.angle < 0) p.late = false
    p.green = green
    const snapped = a.kind === 'sign' && p.hung > grappleSnap
    p.slip = input.down ? 0 : p.slip + dt
    // A thumb that slips for a moment is forgiven, and one that lifts a hair
    // early waits for the green.
    if (!snapped && (input.down || (!green && p.slip < 0.13))) return
    // Letting go.
    const speed = p.rope * p.spin
    p.hook = null
    p.state = 0
    p.air = p.shoot = 0
    p.green = false
    p.weak = false
    if (green && !snapped) {
      if (a.kind === 'wall' && kicks < 2) {
        p.kicks[a.i] = 2
        grappleSmash(p, run, [p.x, p.y, p.z + 1])
      }
      p.goal++
      good(p, a.i)
      grappleMark(p, true)
      p.best = p.angle > 0.8
      if (p.best && p.streak < 3) p.pop = 'PERFECT'
      const next = list[p.goal]
      const gap = (next ? next.z - 7 : end + 7) - p.z
      grappleThrow(
        p,
        run,
        p.goal,
        clamp(gap / 24, 0.5, 0.9) * (1 - 0.05 * heat),
      )
      return
    }
    p.vx = 0
    p.vz = Math.cos(p.angle) * speed * 0.5
    p.vy = Math.sin(p.angle) * speed * 0.5
    const barred =
      (a.kind === 'wall' && kicks < 1) || (a.kind === 'heli' && towed)
    // Barely on the rope yet. That was a slip, so the hook is still yours.
    if (!snapped && p.spin > 0 && p.angle < -0.35 && !p.late) {
      p.vz = Math.max(p.vz, 7)
      p.drop = 24
      return
    }
    if (snapped) grappleOops(p, run, 'SNAP! TOO LATE')
    else if (p.late || p.spin < 0) grappleOops(p, run, 'TOO LATE')
    else {
      grappleOops(p, run, 'TOO SOON')
      // Past the hook but too low. On you go, by way of the awnings.
      if (p.angle > 0.25 && !barred) p.goal++
    }
  },
  guest(p, run) {
    if (p.hook == null) return { down: p.air >= 0.12 && p.state !== 2 }
    const a = run.world.list[p.hook]
    const right = guestNails(p, p.hooks)
    if (right) return { down: !(p.green && p.angle > a.green + 0.08) }
    // Drunk: half the time too soon, otherwise asleep on the rope.
    if (p.hooks % 2) return { down: p.angle < -0.05 || p.hung < 0.3 }
    return { down: !p.late }
  },
  crew(c, run, dt) {
    // Time is up. The winner is about to be called, so nothing may move.
    if (run.s > run.secs) return
    const { list, end } = run.world
    for (const m of c.members) {
      const { seat } = m.p
      if (m.at.state === 1 && !c.down[seat]) {
        c.blame = seat
        c.blameAt = run.s
        c.combo = 0
      }
      c.down[seat] = m.at.state === 1
    }
    // The bag hangs from all of you. It is thrown to the next hook when the
    // last one is through, or later and slower if somebody has to be dragged.
    const a = list[c.next]
    const goal = a ? a.z - 7 : end + 7
    c.far += (goal - c.far) * Math.min(1, 4 * dt)
    if (!a) return
    const past = a.z + 15 + (a.kind === 'heli' ? grappleTow : 0)
    const late = c.members.filter((m) => !hitBit(m, a.i) && m.at.z < past)
    const missing = late.reduce((sum, m) => sum + m.share, 0)
    c.through = 1 - missing
    c.waits = late.length < c.members.length ? late.map((m) => m.p.seat) : []
    if (!c.waits.length && late.length) return
    c.since ??= run.s
    const wait = run.s - c.since
    if (late.length && wait < 1.5 + 1.3 * missing) return
    const clean = !late.length && c.members.every((m) => hitBit(m, a.i))
    c.combo = clean && wait < 0.9 ? c.combo + 1 : 0
    if (late.length) {
      c.blame = late[0].p.seat
      c.blameAt = run.s
    } else {
      c.note = c.combo > 1 ? 'HEAVE! ×' + c.combo : c.combo ? 'HEAVE!' : 'MESSY'
      c.noteAt = run.s
      c.clean = c.combo > 0
    }
    c.next++
    c.through = 0
    c.waits = []
    c.since = null
  },
  result: (c, run) =>
    (100 * (c.next + c.through * 0.5)) / run.world.list.length,
  view(p, run) {
    const ease = Math.min(1, 0.13 * (run.beat60 ?? 1))
    p.eyeY = (p.eyeY ?? p.y) + (p.y - (p.eyeY ?? p.y)) * ease
    p.eyeX = (p.eyeX ?? p.x) + (p.x - (p.eyeX ?? p.x)) * ease * 0.7
    const pace = (p.z - (p.eyeZ ?? p.z)) * 1
    p.eyeZ = (p.eyeZ ?? p.z) + pace * Math.min(1, 0.22 * (run.beat60 ?? 1))
    const z = Math.max(p.eyeZ, p.z - 5)
    return [
      [p.eyeX * 0.85, p.eyeY * 0.85 + 2.4, z - 9],
      [p.eyeX, p.eyeY * 0.75 + 4.2, z + 9],
    ]
  },
  sky: '#2c3a78',
  reach: 125,
  // Whose glass, whose helicopter: the one you are watching.
  viewer(run, team) {
    const me = run.players[run.focus]
    if (me) return me
    const crew = run.players.filter((p) => p.team === team)
    return crew.reduce((a, b) => (b.z > a.z ? b : a), crew[0])
  },
  scene(run, team, t, eye) {
    const { list, end } = run.world
    const me = this.viewer(run, team)
    const z = eye[2]
    city3(z, -26, 18, ['#4a4a92', '#5a4b8f', '#3f5794', '#6a4a86'])
    box3([0, -9, z + 60], [30, 1, 190], '#232a55')
    // Awnings all the way down the street.
    for (let i = Math.floor(z / 9); i < z / 9 + 8; i++) {
      if (i * 9 > end - 4) break
      const boing = me.state === 1 && Math.abs(me.z - i * 9) < 5 ? 0.35 : 0
      const color = ['#e8496a', '#29a5a0', '#e88b2e', '#7a5bd0'][i & 3]
      for (let k = -2; k < 3; k++)
        for (const side of [-1, 1])
          box3(
            [k * 3.1, -0.35 - boing, i * 9 + side * 1.5],
            [3.1, 0.2, 3.3],
            k % 2 ? '#fff4e0' : color,
            0.15,
            [0, side * 0.3, 0],
          )
    }
    for (const a of list) {
      if (a.z < z - 6 - grappleTow || a.z > z + 88) continue
      const own = me.ghost ? null : me
      const [x, y, az] = grappleSpot(own, a, t)
      const goal = me.ghost
        ? a.z > me.z - 5 && a.z < me.z + 24
        : me.goal === a.i
      this.prop(run, a, [x, y, az], t, own)
      const green = goal && me.green
      const size = goal ? 1.7 + Math.sin(t * 9) * 0.25 : 0.9
      ball3(
        [x, y, az],
        [size, size, size],
        green ? '#5dff7a' : goal ? '#ffe04d' : '#c9893c',
        1,
      )
      // The green stretch of the arc is where to let go.
      if (!goal || (own && own.kicks[a.i] == null && a.kind === 'wall'))
        continue
      const { len } = a
      if (a.kind === 'heli' && (own?.tow[a.i] ?? 0) < grappleRide - 0.3)
        continue
      for (let k = 0; k < 7; k++) {
        // Not the ones already behind you, they would block the view.
        if (own && az + Math.sin(a.green + k * 0.12) * len < me.z + 0.5)
          continue
        const turn = a.green + ((grappleTop - a.green) * k) / 6
        const s = green ? 0.62 : 0.42
        ball3(
          [
            x + grappleLane(me),
            y - Math.cos(turn) * len + 0.3,
            az + Math.sin(turn) * len,
          ],
          [s, s, s],
          '#5dff7a',
          1,
        )
      }
    }
    // The end: a rooftop pool.
    if (end < z + 110) {
      box3([0, -1.4, end + 12], [24, 3, 24], '#e9dcc6')
      box3([0, 0.15, end + 9], [15, 0.3, 14], '#3fd0ee', 0.7)
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          tube3([side * 9.6, 1.6, end + 4 + i * 6], [0.2, 3.4, 0.2], '#ffffff')
          ball3(
            [side * 9.6, 3.3, end + 4 + i * 6],
            [3.6, 1, 3.6],
            i % 2 ? '#ffd068' : '#ff7eb6',
            0.4,
          )
        }
      for (let i = 0; i < 9; i++)
        ball3(
          [i * 2.4 - 9.6, 8 - Math.sin((i / 8) * 3.14) * 1.5, end + 1],
          [0.7, 0.7, 0.7],
          confetti[i % 5],
          1,
        )
    }
    // Air rushing past, longer the faster you go.
    const gone = clamp((me.z - (me.airZ ?? me.z)) / (run.beat60 || 1), 0, 0.7)
    me.airZ = me.z
    me.rush = (me.rush ?? 0) * 0.85 + gone * 0.15
    if (me.rush > 0.12 && !calmArcade())
      for (let i = 0; i < 14; i++) {
        const turn = i * 2.4,
          far = 4.5 + (i % 5) * 1.3
        const depth = (((i * 7.3 - me.z * 1.5) % 42) + 42) % 42
        box3(
          [
            me.x + Math.cos(turn) * far,
            me.y + 1 + Math.sin(turn) * far,
            z + depth,
          ],
          [0.045, 0.045, me.rush * 9],
          '#dff0ff',
          1,
        )
      }
    this.loot(run, team, me)
  },
  // Whatever the hook hangs from.
  prop(run, a, [x, y, z], t, me) {
    const dark = '#20203a'
    if (a.kind === 'pole') {
      box3([0, y + 0.7, z], [40, 0.5, 0.5], '#8f94c9', 0.2)
      box3([x, y + 0.35, z], [7, 0.35, 0.7], '#ffb13d', 0.5)
    } else if (a.kind === 'crane') {
      box3([0, y + 5, z], [44, 1, 1], '#ffb01f', 0.4)
      for (let i = -5; i < 6; i++)
        box3([i * 4, y + 5.8, z], [0.25, 1.8, 0.25], '#ffb01f', 0.4, [
          0,
          0,
          i % 2 ? 0.7 : -0.7,
        ])
      box3([x, y + 4.2, z], [2, 0.8, 1.6], '#e0374f', 0.4)
      box3([x, y + 2.3, z], [0.16, 3.6, 0.16], dark)
      box3([x, y + 0.6, z], [6.5, 0.6, 0.8], '#e0374f', 0.4)
    } else if (a.kind === 'line') {
      box3([0, y + 0.1, z], [40, 0.12, 0.12], '#ffffff', 0.7)
      const wash = ['#ff7eb6', '#ffffff', '#8fd3ff', '#d4ff61', '#ffd068']
      for (let i = -5; i < 6; i++) {
        if (Math.abs(i * 2.9 - x) < 2.2) continue
        const sway = Math.sin(t * 3 + i) * 0.25
        const at = [i * 2.9, y - 1, z]
        const color = wash[(i + 10) % 5]
        // Big pants and vests.
        if (i % 2) {
          box3([at[0], y - 0.5, z], [1.9, 0.8, 0.12], color, 0.4, [0, sway, 0])
          for (const side of [-0.5, 0.5])
            box3([at[0] + side, y - 1.2, z], [0.8, 0.8, 0.12], color, 0.4, [
              0,
              sway,
              0,
            ])
        } else box3(at, [1.5, 1.9, 0.12], color, 0.4, [0, sway, 0])
      }
    } else if (a.kind === 'sign') {
      const hung = me?.hook === a.i ? me.hung : 0
      const shake = hung ? Math.sin(t * 34) * 0.05 * hung : 0
      const tilt = -0.1 - hung * 0.16 + shake
      box3([0, y + 5.6, z], [40, 0.5, 0.5], '#6a6fa8', 0.2)
      if (hung < 0.7)
        box3([x - 3.4, y + 4.2, z], [0.12, 3, 0.12], '#c9cbe8', 0.5)
      box3([x + 3.4, y + 4.2, z], [0.12, 3, 0.12], '#c9cbe8', 0.5)
      box3([x, y + 1.7, z], [8.6, 2.6, 0.6], '#3a1030', 0.3, [0, 0, tilt])
      const word = ['101', '111', '110', '101', '111']
      const lit = ['#ff5fa2', '#ffd068'][Math.floor(t * 2) % 2]
      // B A R, in lamps.
      const lamps = [
        ['110', '101', '110', '101', '110'],
        ['010', '101', '111', '101', '101'],
        ['110', '101', '110', '101', '101'],
      ]
      lamps.forEach((rows, n) =>
        rows.forEach((row, j) =>
          [...row].forEach((on, i) => {
            if (on === '0') return
            const dx = (n - 1) * 2.6 + (i - 1) * 0.6,
              dy = (2 - j) * 0.42
            box3(
              [
                x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
                y + 1.7 + dy * Math.cos(tilt) + dx * Math.sin(tilt),
                z - 0.4,
              ],
              [0.5, 0.36, 0.2],
              lit,
              1,
              [0, 0, tilt],
            )
          }),
        ),
      )
    } else if (a.kind === 'heli') this.heli(x, y, z, t)
    else if (a.kind === 'wall') {
      box3([0, y + 0.7, z], [40, 0.5, 0.5], '#8f94c9', 0.2)
      const pane = z + 7
      const kicks = me
        ? (me.kicks[a.i] ?? 0)
        : run.players.some((p) => p.z > pane + 1)
          ? 2
          : 0
      for (const side of [-1, 1])
        box3([side * 8.2, y - 7, pane], [0.6, 17, 0.8], '#ffffff', 0.4)
      box3([0, y + 1.5, pane], [17, 0.6, 0.8], '#ffffff', 0.4)
      if (kicks > 1) return
      for (let i = -2; i < 3; i++)
        for (let j = 0; j < 4; j++)
          box3(
            [i * 3.2, y - 13 + j * 4, pane],
            [3, 3.8, 0.12],
            (i + j) % 2 ? '#6fc3e6' : '#86d3f0',
            0.5,
          )
      const spokes = kicks ? 14 : 0
      for (let i = 0; i < spokes; i++) {
        const turn = i * 0.449,
          far = 1 + (i % 3) * 0.7
        box3(
          [
            (me?.x ?? 0) + Math.cos(turn) * far,
            y - 7.5 + Math.sin(turn) * far,
            pane - 0.15,
          ],
          [far * 1.9, 0.1, 0.1],
          '#ffffff',
          1,
          [0, 0, turn],
        )
      }
    }
  },
  heli(x, y, z, t) {
    const body = '#ffcf3f'
    ball3([x, y + 2.3, z], [3.2, 2.7, 4.6], body, 0.3)
    ball3([x, y + 2.2, z + 1.4], [2.6, 2, 2.6], '#2b3a66', 0.3)
    box3([x, y + 2.7, z - 3.6], [0.6, 0.6, 4.4], body, 0.3)
    box3([x, y + 3.5, z - 5.5], [0.2, 1.9, 0.9], '#e0374f', 0.3)
    for (const side of [-1, 1])
      box3([x + side * 1.4, y + 0.7, z], [0.25, 0.25, 4.6], '#20203a')
    tube3([x, y + 3.9, z], [0.4, 0.8, 0.4], '#20203a')
    for (let i = 0; i < 2; i++)
      box3([x, y + 4.3, z], [11, 0.1, 0.5], '#e8ecff', 0.6, [
        t * 21 + i * 1.571,
        0,
        0,
      ])
  },
  rope(a, b, wide, color) {
    const [x, y, z] = minus3(b, a)
    const flat = Math.hypot(x, z)
    box3(
      a.map((n, i) => (n + b[i]) / 2),
      [wide, wide, Math.hypot(flat, y)],
      color,
      0.9,
      [Math.atan2(x, z), -Math.atan2(y, flat), 0],
    )
  },
  // A bag of cash hangs from the whole crew and trails behind the slow ones.
  loot(run, team, me) {
    const c = run.crews[team]
    const crew = run.players.filter((p) => p.team === team)
    const mine = c.members.find((m) => m.p === me)
    const lag = clamp(c.far - (mine?.at.z ?? me.z), -1, 8)
    c.lag = (c.lag ?? 0) + (lag - (c.lag ?? 0)) * 0.06 * run.beat60
    c.bagY = (c.bagY ?? me.y) + (me.y - (c.bagY ?? me.y)) * 0.12 * run.beat60
    if (me.state === 2) return
    // It swings about wildly after somebody falls.
    const wild =
      Math.sin(run.clock * 6) * clamp(2.5 - run.s + (c.blameAt ?? -9), 0, 1.6)
    const at = [
      me.x * 0.7 + wild,
      Math.max(1.2, c.bagY - 3.6),
      me.z + 2 + c.lag,
    ]
    const swing = Math.sin(run.clock * 4) * 0.2
    ball3(at, [2.3, 2.1, 2.2], '#c69a5b', 0.2, [0, swing, 0])
    ball3([at[0], at[1] + 1.1, at[2]], [0.9, 0.7, 0.9], '#a57b42', 0.2)
    box3([at[0], at[1], at[2] - 1.08], [0.24, 1.15, 0.1], '#3f8f4e', 0.6)
    for (const j of [-1, 0, 1])
      box3(
        [at[0], at[1] + j * 0.36, at[2] - 1.1],
        [0.75, 0.2, 0.1],
        '#3f8f4e',
        0.6,
      )
    for (const p of crew) {
      if (Math.abs(p.z - me.z) > 45) continue
      const slack =
        p.state === 1 || p.taut || (p !== me && c.waits.includes(p.seat))
      this.rope(
        [p.x, p.y - 1.1, p.z],
        [at[0], at[1] + 1.2, at[2]],
        slack ? 0.16 : 0.07,
        slack ? '#ff5f56' : '#e6c98f',
      )
    }
  },
  body(run, p, look, x, y, z, t) {
    const { list } = run.world
    // A mate right in front of the lens would hide everything.
    if (!p.me && p.ghost !== undefined && z < this.viewer(run, p.team).eyeZ - 4)
      return null
    const dy = (y - (p.wasY ?? y)) / (run.beat60 || 1)
    p.wasY = y
    p.lift = (p.lift ?? 0) * 0.8 + dy * 0.2
    if (p.state === 2) {
      const bob = Math.abs(Math.sin(run.clock * 5 + p.seat)) * 0.9
      hero3(run, p, look, [x, y + bob - 0.3, z], 3.14, 0, 0, 'air')
      ball3([x, 0.5, z], [1.7, 0.4, 1.7], '#ff7eb6', 0.5)
      return [x, y + 2.6, z]
    }
    let lean = clamp(0.75 - p.lift * 2.2, 0.2, 1.4)
    let hook = null
    if (p.state === 3) {
      // Ghosts only share where they are, so find the hook they must be on.
      let a = list[p.hook]
      if (p.ghost)
        a = list.find(
          (b) => z < b.z + 13 + (b.kind === 'heli' ? grappleTow : 0),
        )
      if (a) hook = grappleSpot(p.ghost ? null : p, a, t)
      if (hook && p.ghost && a.kind === 'heli') {
        hook[2] = clamp(z + 1.5, a.z, a.z + grappleTow)
        if (hook[2] > a.z + 1) this.heli(hook[0], hook[1], hook[2], t)
      } else if (hook && a.kind === 'heli') {
        const me = this.viewer(run, p.team)
        if (me !== p && Math.abs(hook[2] - grappleSpot(me, a, t)[2]) > 3)
          this.heli(hook[0], hook[1], hook[2], t)
      }
    } else if (p.shoot > 0 && list[p.goal]) {
      // The rope on its way out.
      const to = grappleSpot(p, list[p.goal], t)
      to[0] += grappleLane(p)
      const share = Math.min(p.shoot, 0.92)
      this.rope(
        [x, y, z],
        [x, y, z].map((n, i) => n + (to[i] - n) * share),
        0.1,
        '#fff2c9',
      )
    }
    if (hook) {
      hook[0] += grappleLane(p)
      lean = -Math.atan2(z - hook[2], Math.max(1, hook[1] - y)) * 0.9
      this.rope(
        [x, y, z],
        hook,
        p.green ? 0.24 : 0.13,
        p.green ? '#5dff7a' : '#fff2c9',
      )
    }
    // A somersault after every good release.
    if (p.n > (p.flipN ?? 0)) p.flipAt = run.clock
    p.flipN = p.n
    const flip = run.clock - (p.flipAt ?? -9)
    if (flip < 0.5 && !hook) lean += (flip / 0.5) * 6.283
    if (p.state === 1) lean = run.clock * 14
    p.tilt =
      hook || flip < 0.5 || p.state === 1
        ? lean
        : ((p.tilt ?? lean) % 6.283) * 0.85 + lean * 0.15
    const roll = clamp((x - (p.wasX ?? x)) * -3, -0.5, 0.5)
    p.wasX = x
    const [ox, oy, oz] = spin3([0, 1.45, 0], 0, p.tilt, roll)
    const feet = [x - ox, y - oy, z - oz]
    hero3(run, p, look, feet, 0, p.tilt, roll, 'air')
    // A cape, because of course.
    const flap = Math.sin(run.clock * 13 + p.seat) * 0.15
    const back = spin3([0, 0.75, -0.55], 0, p.tilt, roll)
    box3(
      feet.map((n, i) => n + back[i]),
      [0.75, 1.15, 0.07],
      crewColors[p.team],
      0.4,
      [0, p.tilt + 0.5 + flap, roll],
    )
    return [x, y + 0.9, z]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    const { list, end } = run.world
    // The bag and everybody pulling it, on the way to the pool.
    const y = frame.y + 48
    pen.fillStyle = '#100f1aaa'
    roundBox(pen, 34, y - 4, 292, 8, 4)
    const along = (z) => 38 + clamp(z / end, 0, 1) * 284
    pen.fillStyle = '#ffd068'
    roundBox(pen, 34, y - 4, along(c.far) - 34, 8, 4)
    for (const p of run.players) {
      if (p.team !== c.team) continue
      pen.fillStyle = p.state === 1 ? '#ff5f56' : looks[p.seat].color
      circleAt(pen, along(p.z), y, p.me ? 8 : 6)
      pen.strokeStyle = p.me ? '#fff' : '#100f1a'
      pen.lineWidth = 2
      pen.stroke()
    }
    arcadeText(pen, '💰', along(c.far), y + 23, 15, '#fff')
    if (run.done != null) return
    const sour = run.s - (c.blameAt ?? -9)
    if (sour < 1.3 && c.blame !== me?.seat && run.s - c.noteAt > 0.8)
      arcadeText(
        pen,
        looks[c.blame].name.toUpperCase() + ' IS DEAD WEIGHT!',
        180,
        frame.y + 88,
        19,
        '#ff7a6b',
      )
    if (!me) return
    if (me.state === 2)
      return arcadeText(pen, 'CANNONBALL!', 180, 150, 44, '#8fe9ff')
    const a = list[me.goal]
    // What is coming, while there is still time to think about it.
    const call = a && grappleKinds[a.kind].call
    if (call && me.popAt > 0.55 && run.t - (me.whyAt ?? -9) > 0.9)
      arcadeText(pen, call, 180, frame.y + 138, 25, '#ffd068')
    if (run.t - (me.whyAt ?? -9) < 0.9)
      arcadeText(pen, me.why, 180, 176, 36, '#ff7a6b')
    if (!a) return arcadeText(pen, 'POOL!', 180, 396, 54, '#8fe9ff')
    const beat = 1 + 0.06 * Math.sin(run.clock * 14)
    if (me.hook == null) {
      const at = spot(grappleSpot(me, a, run.t))
      if (at && !me.weak) {
        pen.strokeStyle = '#ffe04d'
        pen.lineWidth = 4
        pen.beginPath()
        pen.arc(at[0], at[1], clamp(330 / at[2], 14, 40) * beat, 0, 7)
        pen.stroke()
      }
      if (!run.input.down)
        arcadeText(pen, 'HOLD', 180, 398, 58 * beat, '#ffe04d')
    } else if (me.taut) {
      const who = c.waits
        .filter((j) => j !== me.seat)
        .map((j) => looks[j].name.toUpperCase())
      arcadeText(
        pen,
        'WAIT FOR ' + (who.length === 1 ? who[0] : 'YOUR CREW'),
        180,
        396,
        32,
        '#ff9d8a',
      )
    } else if (me.green)
      arcadeText(pen, 'LET GO!', 180, 400, 64 * beat, '#5dff7a')
    else
      arcadeText(
        pen,
        me.late ? 'WAIT FOR GREEN' : 'KEEP HOLDING…',
        180,
        396,
        26,
        '#ffffffcc',
      )
  },
})
