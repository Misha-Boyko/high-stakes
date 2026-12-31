// Rooftop Run. Blocks are roofs, and `path` is the order to cross them in.
// The floor lights up where a jump will work. A jump made there is steered to
// the next roof, so all you need is the right moment.
const roofRun = 7.4,
  // How long your legs keep spinning in mid-air before you drop.
  roofHover = 0.2,
  roofZone = 3.5
const roofX = (b, t) =>
  b.x + (b.amp ? b.amp * Math.sin(t * b.rate + b.turn) : 0)
const roofEdge = (b) => b.z + b.d / 2
const roofFront = (b) => b.z - b.d / 2
const roofLeaps = (b) => b && b.how !== 'walk'
// The glowing part gets shorter as the run goes on.
const roofLit = (b) => Math.min(b.lit ?? roofZone, b.d - 0.4)
const roofFell = ['MIND THE GAP', 'GRAVITY WINS', 'SPLAT', 'WRONG WAY: DOWN']
const roofCheer = ['CLEAN', 'SMOOTH', 'FILTHY', 'SHOW-OFF', 'UNREAL']
// What the jump button says right now. Set while drawing.
let roofWord = 'JUMP'
// How far apart two neighbours can run before the chain between them bites.
// Mates are seen about half a second late, so it is long and springy.
const roofSlack = 11
const roofMates = (p, run) =>
  run.crews[p.team].members
    .map((m) => m.p)
    .filter((q) => Math.abs(q.idx - p.idx) === 1)
const roofHangs = (q) => q.mask === 5
const roofMouse = () => matchMedia('(pointer: fine)').matches
const roofSay = (p, text) => {
  p.pop = text
  p.popAt = 0
}
// Fly from here to a point, arriving after a time that suits the distance.
function roofLaunch(p, i, kind, x, y, z, slow = 7.4, fast = 11.5) {
  const far = Math.max(0.3, z - p.z)
  const time = Math.max(0.36, far / clamp(far / 0.8, slow, fast))
  p.leap = { i, kind, x, left: time }
  p.vz = far / time
  p.vy = (y - p.y) / time + 11 * time
  p.ground = false
  p.wall = p.resist = p.hover = 0
  p.sprung = true
  p.kick = 1
}
// Jump for the next thing on the path. Says no if it is out of reach.
function roofJump(p, run, again) {
  const { path } = run.world
  const b = path[p.at + 1]
  if (!b) return false
  const front = roofFront(b)
  const z = Math.min(b.z, front + 1.5)
  if (z - p.z > 15 || p.y < b.top - 3) return false
  if (b.how === 'double' && !again) {
    // Too far for one jump. This gets you half way.
    p.leap = { i: p.at + 1, kind: 'mid', x: b.x, left: 1.3 }
    p.vy = 8.6
    p.vz = 8.6
    p.ground = false
    p.sprung = true
    p.kick = 1
    p.resist = p.hover = 0
  } else if (b.how === 'wall' && !p.wall && p.z < roofEdge(b.wall) - 2) {
    const start = Math.max(p.z + 1.5, roofFront(b.wall) + 1)
    roofLaunch(p, p.at + 1, 'wall', b.wall.x - b.side * 0.6, p.y + 1.2, start)
  } else if (b.how === 'pad' && p.z < roofEdge(path[p.at]) - 0.8)
    roofLaunch(p, p.at + 1, 'pad', p.x, p.y, roofEdge(path[p.at]) - 0.7)
  else if (b.how === 'climb')
    roofLaunch(p, p.at + 1, 'roof', b.x, b.top - 0.9, front - 0.2, 4)
  else {
    roofLaunch(p, p.at + 1, 'roof', 0, b.top + 0.05, z)
    // Aim for where a moving roof is going to be.
    p.leap.x = clamp(
      p.x,
      roofX(b, run.t + p.leap.left) - b.w * 0.22,
      roofX(b, run.t + p.leap.left) + b.w * 0.22,
    )
  }
  return true
}
arcade.push({
  name: 'Rooftop Run',
  how: 'You are chained together. Jump on the glow, all at once!',
  button: 'LEFT runs · RIGHT jumps',
  did: '% done without a rescue',
  roast: 'went down on every single roof.',
  three: true,
  stick: 'left',
  unit: 100,
  make(random, secs) {
    const blocks = [{ x: 0, z: 1, w: 8, d: 12, top: 0, how: 'run' }]
    const path = [blocks[0]]
    const gates = []
    const goal = secs * 8
    const shades = ['#6b5b95', '#4f6d9a', '#94617f', '#a0705a', '#7a6f52']
    const add = (gap, how, more = {}) => {
      const last = path.at(-1)
      const d = more.d ?? between(random, 7.5, 9.5)
      const block = {
        w: 6.6,
        top: clamp(last.top + between(random, -0.9, 0.7), -4, 9),
        x: clamp(last.x + between(random, -2.4, 2.4), -5, 5),
        ...more,
        d,
        how,
        z: roofEdge(last) + gap + d / 2,
      }
      blocks.push(block)
      path.push(block)
      return block
    }
    const parts = {
      gap: () => add(between(random, 4, 5.2), 'jump'),
      double: () =>
        add(between(random, 9, 9.8), 'double', {
          top: path.at(-1).top - 0.3,
        }),
      climb: () => add(1.8, 'climb', { top: path.at(-1).top + 2.7 }),
      pillars() {
        const from = path.at(-1)
        const side = random() < 0.5 ? 1 : -1
        for (let i = 0; i < 2; i++)
          add(3, 'jump', {
            w: 3,
            d: 3.4,
            x: clamp(from.x + side * (i % 2 ? -1.6 : 1.6), -5, 5),
            top: path.at(-1).top + 0.35,
          })
        add(3.2, 'jump')
      },
      beam() {
        const { x, top } = path.at(-1)
        add(0, 'walk', { w: 1.5, d: 9, x, top, beam: true })
        add(0, 'walk', { x, top, d: 7.5 })
      },
      wall() {
        const last = path.at(-1)
        const side = random() < 0.5 ? 1 : -1
        const next = add(12, 'wall', { x: last.x, top: last.top - 0.3, side })
        const long = 10
        next.wall = {
          x: last.x + side * 2.4,
          z: roofEdge(last) + 0.8 + long / 2,
          w: 0.7,
          d: long,
          top: last.top + 4.6,
          tall: 6,
          slab: true,
        }
        blocks.push(next.wall)
      },
      bounce() {
        const last = path.at(-1)
        last.pad = true
        add(3.4, 'pad', { top: last.top + 3.6, x: last.x })
      },
      mover() {
        const { x, top } = path.at(-1)
        add(3.2, 'jump', {
          x,
          top,
          w: 3.8,
          d: 4,
          amp: 2,
          rate: 1.5,
          turn: random() * 6,
          tall: 0.8,
        })
        add(3.2, 'jump', { x, top })
      },
      hurdles() {
        const roof = add(4, 'jump', { d: 15, top: path.at(-1).top })
        roof.bars = [-0.5].map((shift) => {
          const bar = {
            x: roof.x,
            z: roof.z + shift,
            w: roof.w,
            d: 0.5,
            top: roof.top + 0.9,
            tall: 0.9,
            bar: true,
          }
          blocks.push(bar)
          return bar
        })
      },
    }
    // Chimneys too tall to hop. Steer past them on the open side.
    parts.vents = () => {
      const roof = add(4, 'jump', { d: 17, w: 7.6, top: path.at(-1).top })
      const first = random() < 0.5 ? 1 : -1
      roof.vents = [-3.2, 2.8].map((shift, i) => {
        const side = i ? -first : first
        const vent = {
          x: roof.x + side * 1.9,
          z: roof.z + shift,
          w: 3.8,
          d: 1.4,
          top: roof.top + 2.2,
          tall: 2.2,
          way: roof.x - side * 1.9,
          vent: true,
        }
        blocks.push(vent)
        return vent
      })
    }
    // Two plain jumps to learn on, then everything else in a shuffled order.
    parts.gap()
    parts.gap()
    let bag = ['bounce', 'double', 'vents', 'wall']
    while (roofEdge(path.at(-1)) < goal) {
      const share = roofEdge(path.at(-1)) / goal
      if (gates.length < 2 && share > [0.3, 0.68][gates.length]) {
        // Everybody on the plate, and it throws the crew over a whole roof.
        const roof = add(4, 'jump', { d: 11, w: 7.5, x: 0 })
        const gate = { n: gates.length, at: path.length - 1, roof }
        Object.assign(gate, { from: roofEdge(roof) - 6.6 })
        gate.z = roofEdge(roof) - 0.9
        gates.push(gate)
        roof.gate = gate
        add(5, 'jump', { d: 7.5 })
        add(5, 'jump', { d: 9 })
        continue
      }
      if (!bag.length)
        bag = Object.keys(parts)
          .map((k) => [random(), k])
          .sort((a, b) => a[0] - b[0])
          .map(([, k]) => k)
      parts[bag.pop()]()
    }
    const end = add(4, 'jump', { d: 15, w: 9, x: 0 })
    blocks.forEach((b, i) => {
      b.color = shades[i % shades.length]
      b.tall ??= 40
      b.lit = roofZone - 1.5 * clamp(b.z / goal, 0, 1)
    })
    return { list: [], blocks, path, gates, end: end.z - 2 }
  },
  init(p) {
    p.x = (p.idx - (p.size - 1) / 2) * 1.5
    Object.assign(p, { z: 0, y: 0, vx: 0, vy: 0, vz: 0, of: 100, did: 0 })
    Object.assign(p, { ground: true, air: 0, buffer: 0, far: 0, at: 0 })
    Object.assign(p, { falls: 0, again: 0, hover: 0, resist: 0, flow: 0 })
    p.missed = 0
    Object.assign(p, { spam: 0, wall: 0, tapped: -9, pushed: -9 })
    p.safe = [p.x, 0, 0]
  },
  step(p, run, dt, input) {
    const { blocks, path, gates, end } = run.world
    const c = run.crews[p.team]
    if (p.state === 2) return
    const place = path[p.at]
    // After a fall you dangle from the chain until your crew hauls you up.
    if (p.fell) {
      p.down += dt
      p.mask = 5
      if (p.down < 0.25) {
        p.y -= 6 * dt
        p.from = [p.x, p.y, p.z]
        return
      }
      if (p.haul < 1) {
        // Every mate on their feet makes it quicker. Alone it takes longest.
        const hands = c.members.filter((m) => m.p !== p && m.p.state !== 1)
        p.haul += (0.48 + 0.38 * Math.min(2, hands.length)) * dt
        p.y = p.from[1] + 0.8 * p.haul
        p.x = p.from[0] + Math.sin(p.down * 7) * 0.5
        if (p.haul >= 1) p.from = [p.x, p.y, p.z]
        return
      }
      p.rise += dt
      const share = Math.min(1, p.rise / 0.45)
      const ease = share * share * (3 - 2 * share)
      ;[p.x, p.y, p.z] = p.from.map((n, i) => n + (p.safe[i] - n) * ease)
      p.y += Math.sin(share * Math.PI) * 2
      if (share < 1) return
      ;[p.x, p.y, p.z] = p.safe
      p.vx = p.vy = p.vz = p.state = p.mask = 0
      p.fell = p.sprung = p.twice = false
      p.at = p.back
      p.ground = true
      return
    }
    if (p.climb > 0) {
      // Pull yourself up onto a ledge you only just reached.
      p.climb -= dt
      p.y += (p.ledge + 0.02 - p.y) * Math.min(1, 12 * dt)
      p.z += 2.6 * dt
      if (p.climb <= 0) {
        p.y = p.ledge
        p.vz = 5
      }
      return
    }
    const tripped = p.state === 1
    // Lean the stick roughly forward and you run straight.
    let mz = tripped ? 0 : (input.mz ?? 0)
    let mx = tripped ? 0 : (input.mx ?? 0)
    if (p.me && !tripped) {
      // A thumb resting anywhere on the left means run. Lifting it for a
      // moment to get a better grip costs nothing.
      const still = Math.hypot(mx, mz) < 0.3
      if (still && run.input.stick) mz = 1
      else if (still && run.t < p.pushed + 0.35) mz = 1
      if (!still || run.input.stick) p.pushed = run.t
    }
    if (mz > 0.25) mz = Math.min(1, Math.hypot(mx, mz) * 1.15)
    mx = Math.sign(mx) * Math.max(0, (Math.min(1, Math.abs(mx)) - 0.2) / 0.8)
    const next = path[p.at + 1]
    const top = roofRun * (1 + 0.025 * Math.min(p.flow, 5))

    // Hammering the button ties your legs in a knot.
    p.spam = Math.max(0, p.spam - 1.6 * dt)
    if (input.taps && !tripped) {
      p.spam += 1
      p.buffer = 0.22
      if (p.spam > 2.7) {
        p.spam = p.buffer = p.flow = 0
        p.leap = null
        p.twice = true
        hurt(p, run, 0.7)
        roofSay(p, 'EASY, TIGER')
        return
      }
    } else p.buffer -= dt

    // The chain: it holds you back from slow mates and drags you after fast
    // ones. Somebody dangling is dead weight.
    let drag = 0,
      hold = 1
    p.tight = -1
    for (const q of roofMates(p, run)) {
      const gap = q.z - p.z
      if (roofHangs(q)) {
        hold = Math.min(hold, 0.5)
        p.tight = q.seat
        if (!(p.yanks ?? {})[q.seat] && p.ground) {
          p.vz = Math.min(p.vz, -1)
          p.kick = 1
          if (p.me) {
            buzz(30)
            tone(160, 0.12, 0.05)
          }
        }
      }
      ;(p.yanks ??= {})[q.seat] = roofHangs(q)
      if (gap < -roofSlack) {
        const over = -gap - roofSlack
        hold = Math.min(hold, clamp(1 - over / 6, 0.15, 1))
        if (over > 2) p.tight = q.seat
      } else if (gap > roofSlack)
        drag = Math.max(drag, Math.min(5, (gap - roofSlack) * 1.3))
    }
    // Leaping together gives the whole chain a kick forward.
    if (c.sync !== p.synced) {
      p.synced = c.sync
      if (c.sync) p.rush = 1.2
    }
    p.rush = Math.max(0, (p.rush ?? 0) - dt)

    const steady = p.ground || p.hover > 0
    if (p.leap) {
      // Steered through the air, unless you really fight it.
      const { leap } = p
      leap.left -= dt
      const want = clamp((leap.x - p.x) / Math.max(leap.left, 0.12), -9, 9)
      p.vx += (want + mx * 2 - p.vx) * Math.min(1, 14 * dt)
      const fights = Math.abs(mx) > 0.8 || mz < -0.5
      p.resist = fights ? p.resist + dt : Math.max(0, p.resist - 2 * dt)
      if (p.resist > 0.35 || leap.left < -0.3) p.leap = null
    } else if (!p.wall) {
      const grip = Math.min(1, (p.ground ? 11 : 4) * dt)
      let pull = 0
      if (next && steady && mz > 0.25) {
        const room = Math.max(0, place.w / 2 - 0.9)
        const line =
          next.how === 'walk' || place.beam
            ? next.x
            : clamp(roofX(next, run.t + 0.5), place.x - room, place.x + room)
        const vent = place.vents?.find((v) => v.z > p.z - 0.6)
        const near = clamp(1.6 - (roofEdge(place) - p.z) / 9, 0.4, 1.6)
        pull = clamp((line - p.x) * 2.2, -3.4, 3.4) * near
        // Mates spread out until the roof gets narrow.
        if (place.d > 6 && !place.beam && next.how !== 'walk')
          pull = Math.abs(line - p.x) < 1.2 ? 0 : pull
        // Only a nudge toward the open side. The steering is up to you.
        if (vent) pull = clamp(vent.way - p.x, -1.1, 1.1)
      }
      p.vx += (mx * 5 + pull - p.vx) * grip
      // Nobody runs well on thin air.
      const speed = p.hover > 0 ? 3.4 : p.beamy ? 6.4 : top
      const rush = p.rush > 0 ? 1.15 : 1
      const pace = p.ground ? mz * speed * hold * rush + drag : mz * speed
      p.vz += (Math.min(pace, 10) - p.vz) * grip
      // Being dragged along is not running.
      if (p.ground && drag && mz < 0.25) p.missed += Math.max(0, p.vz) * dt
    }

    const gate = place.gate
    const opened = gate && c.opened > gate.n
    if (gate && opened && p.ground && p.z > gate.from && !tripped) {
      // The plate throws you. With the whole crew on board it throws further.
      const whole = c.whole[gate.n]
      const i = Math.min(p.at + (whole ? 2 : 1), path.length - 1)
      const b = path[i]
      const x = b.x + (p.idx - (p.size - 1) / 2) * 1.2
      roofLaunch(p, i, 'roof', x, b.top + 0.05, roofFront(b) + 2, 9, 19)
      p.thrown = run.t
      p.twice = true
      if (p.me) {
        tone(260, 0.3, 0.05)
        roofSay(p, whole ? 'WEEEEEE!' : 'WEAK LAUNCH')
      }
      p.flow = whole ? 5 : p.flow
    } else if (p.buffer > 0) {
      let jumped = false
      const bar = place.bars?.find((bar) => bar.z > p.z)
      if (p.wall) {
        // An early tap waits until the kick will work.
        if (p.z > roofEdge(next.wall) - 5) {
          jumped = roofJump(p, run, true)
          p.twice = false
        } else p.buffer = 0.2
      } else if (steady) {
        if (bar && bar.z - p.z < 4.6 && p.ground)
          roofLaunch(p, p.at, 'hop', p.x, p.y, bar.z + 1.6, 7.4, 9)
        else if (
          (gate && !opened) ||
          !roofLeaps(next) ||
          roofEdge(place) - p.z > roofLit(place) ||
          !roofJump(p, run, false)
        ) {
          // An ordinary hop, for when there is nothing to jump to.
          p.vy = 7
          p.sprung = true
          p.ground = false
          p.hover = 0
          p.kick = 1
        }
        jumped = true
        p.twice = false
      } else if (!p.twice && p.air > 0.16) {
        if (!p.leap || p.leap.kind === 'mid') roofJump(p, run, true)
        p.twice = jumped = true
        p.kick = 1
      }
      if (jumped) {
        p.buffer = 0
        if (p.me) tone(p.twice ? 620 : 420, 0.08, 0.035)
      }
    }

    p.air = p.ground ? 0 : p.air + dt
    if (p.wall) p.vy = Math.max(p.vy - 3.4 * dt, -1.6)
    else if (p.hover > 0) {
      p.hover -= dt
      p.vy = 0
    } else p.vy -= 22 * dt
    const near = blocks.filter((b) => Math.abs(b.z - p.z) < b.d / 2 + 2)
    const over = (b, skin) =>
      Math.abs(p.x - roofX(b, run.t)) < b.w / 2 + skin &&
      Math.abs(p.z - b.z) < b.d / 2 + skin
    // Up and down first, then sideways, so an edge never swallows you.
    const was = p.y
    const stood = p.ground
    p.y += p.vy * dt
    p.ground = false
    let floor = null
    if (!(p.hover > 0))
      for (const b of near)
        if (
          p.vy <= 0 &&
          was >= b.top - 0.12 &&
          p.y <= b.top &&
          over(b, 0.28) &&
          !(floor?.top > b.top)
        )
          floor = b
    if (floor) {
      p.y = floor.top
      p.vy = 0
      p.ground = true
      if (floor.amp) p.x += roofX(floor, run.t) - roofX(floor, run.t - dt)
      const i = path.indexOf(floor)
      if (i > p.at) {
        if (p.leap?.kind === 'roof') {
          p.flow++
          if (p.me && i > 0) {
            roofSay(p, roofCheer[Math.min(p.flow, 5) - 1])
            tone([523, 587, 659, 784, 880][Math.min(p.flow, 5) - 1], 0.08, 0.03)
          }
        }
        p.again = 0
      }
      if (i >= 0) p.at = i
      if (!stood) {
        p.vz = Math.min(p.vz, floor.d < 5 ? 4.6 : top)
        p.vx *= 0.3
      }
      p.leap = null
      p.twice = p.sprung = false
      p.beamy = floor.beam
      if (floor.pad && p.z > roofEdge(floor) - 1.6) {
        const b = path[p.at + 1]
        roofLaunch(p, p.at + 1, 'roof', b.x, b.top + 0.05, roofFront(b) + 1.5)
        p.vy = Math.max(p.vy, 13)
        // Hang up there for as long as the higher bounce takes.
        const time =
          (p.vy + Math.sqrt(Math.max(1, p.vy ** 2 - 44 * (b.top - p.y)))) / 22
        p.vz = (roofFront(b) + 1.5 - p.z) / time
        p.leap.left = time
        p.twice = true
        if (p.me) {
          tone(300, 0.2, 0.05)
          roofSay(p, 'BOING')
        }
      }
    } else if (stood && !p.sprung && !p.leap) {
      // Ran off the edge. There is still a moment to save it.
      p.hover = roofHover - 0.08 * (p.z / end)
      p.vy = 0
      p.y = was
    }
    p.x += p.vx * dt
    p.z += p.vz * dt
    if (p.ground && floor && !floor.beam) {
      // A kerb along the sides. You only ever fall off the end.
      const room = floor.w / 2 - 0.35
      const x = roofX(floor, run.t)
      p.x = clamp(p.x, x - room, x + room)
      if (floor.how !== 'walk') p.z = Math.max(p.z, roofFront(floor) + 0.2)
    }
    const held = p.wall
    p.wall = 0
    for (const b of near) {
      if (p.y > b.top - 0.06 || p.y + 1.5 < b.top - b.tall || !over(b, 0.3))
        continue
      const bx = roofX(b, run.t)
      const sideways = b.w / 2 + 0.3 - Math.abs(p.x - bx),
        along = b.d / 2 + 0.3 - Math.abs(p.z - b.z)
      if (
        along < sideways &&
        p.z < b.z &&
        p.vz > 0.5 &&
        b.top - p.y < (p.sprung ? 2.4 : 0.95) &&
        !b.slab &&
        !b.vent
      ) {
        // Grab the ledge. Walking into a hurdle costs more than hopping it.
        p.climb = b.bar ? 0.5 : 0.3
        p.ledge = b.top
        p.vy = p.vx = 0
        p.leap = null
        p.ground = true
        if (b.bar && p.me) roofSay(p, 'OOF')
        if (b.bar) p.flow = 0
        else if (p.me) tone(330, 0.08, 0.03)
        return
      }
      if (sideways < along) {
        const side = p.x < bx ? 1 : -1
        p.x -= side * sideways
        p.vx = 0
        if (b.slab && !p.ground && p.sprung && !tripped) {
          p.wall = side
          p.twice = false
          p.leap = null
          p.vz = 8.6
          if (!held) p.vy = 1.7
          p.resist = mx * side < -0.8 ? p.resist + dt : 0
          if (p.resist > 0.35) p.x -= side * 0.4
        }
      } else {
        p.z += (p.z < b.z ? -1 : 1) * along
        if (b.vent && p.z < b.z && !tripped) {
          // Bounce off toward the open side, a bit dazed.
          p.vz = -3
          p.vx = Math.sign(b.way - p.x) * 7
          p.flow = 0
          hurt(p, run, 0.4)
          roofSay(p, 'BONK')
        } else p.vz = 0
      }
    }
    // Stay on the wall until it ends, then hang there for a moment.
    if (p.wall) p.x += p.wall * 0.02
    else if (held && p.sprung && !p.leap && next?.wall) {
      if (p.z > roofEdge(next.wall)) p.hover = roofHover
    }
    if (gate && !opened) p.z = Math.min(p.z, gate.z - 0.5)
    p.far = Math.max(p.far, p.ground ? p.z : 0)
    p.did = clamp(Math.round((100 * (p.far - p.missed)) / end), 0, 100)
    p.n = p.did
    // What the others see you doing.
    p.mask = p.wall ? (p.wall > 0 ? 1 : 2) : p.hover > 0 ? 4 : 0
    if (!p.mask && !p.ground && p.twice) p.mask = 3
    if (p.ground && p.z >= end) {
      p.state = 2
      p.did = clamp(Math.round(100 - (100 * p.missed) / end), 0, 100)
      p.n = p.did
      if (p.me) fanfare()
    } else if (p.y < Math.min(place.top, next?.top ?? 99) - 4) {
      p.falls++
      p.again++
      p.fell = true
      p.down = p.haul = p.rise = p.flow = p.hover = p.spam = 0
      p.leap = null
      // A mate further on hauls you over. So does a second fall in one place.
      const ahead = c.members.some(
        (m) => m.p !== p && next && m.at.z > roofFront(next),
      )
      p.back = p.at + (next && (ahead || p.again > 1) ? 1 : 0)
      const b = path[p.back]
      // Ground you were carried over is not ground you covered.
      if (p.back > p.at) p.missed += b.z - place.z
      p.safe = [
        roofX(b, run.t + 0.9),
        b.top,
        p.back > p.at
          ? Math.min(b.z, roofFront(b) + 1.2)
          : Math.max(roofFront(b) + 0.6, roofEdge(b) - 6),
      ]
      hurt(p, run, 9)
      roofSay(
        p,
        ahead && p.back > p.at
          ? 'DEAD WEIGHT'
          : roofFell[p.falls % roofFell.length],
      )
    }
  },
  guest(p, run) {
    const { path } = run.world
    const a = path[p.at],
      b = path[p.at + 1]
    if (!b || p.climb > 0) return { mz: 1 }
    const right = guestNails(p, p.at * 9 + Math.min(p.falls, 8))
    // One press at a time, like a person.
    const press = (yes) => {
      if (!yes || !right || run.t < p.tapped + 0.42) return 0
      p.tapped = run.t
      return 1
    }
    const lean = (x) => clamp((x - p.x) * 0.8, -0.6, 0.6)
    if (p.wall)
      return { mx: 0, mz: 1, taps: press(p.z > roofEdge(b.wall) - 4.4) }
    const toEdge = roofEdge(a) - p.z
    const pace = 0.8 + clamp(p.skill, 0, 1) * 0.2
    if (a.gate && run.crews[p.team].opened <= a.gate.n) {
      // Wait on the plate. Somebody clumsy stops just short of it.
      const stop = p.skill < 0 && !right ? a.gate.from - 0.5 : a.gate.from + 2.5
      return { mx: 0, mz: p.z < stop ? pace : 0 }
    }
    if (p.ground || p.hover > 0) {
      const vent = a.vents?.find((v) => v.z > p.z - 0.6)
      if (vent) {
        const way = right ? vent.way : 2 * a.x - vent.way
        return { mx: clamp((way - p.x) * 0.9, -1, 1), mz: pace }
      }
      const bar = a.bars?.find((bar) => bar.z > p.z)
      const hop = bar && bar.z - p.z < 3.8
      const jump =
        toEdge < Math.min(3.4, roofLit(a) - 0.1) &&
        roofLeaps(b) &&
        b.how !== 'pad'
      return {
        mx: a.beam || b.beam ? lean(b.x) : 0,
        mz: pace,
        taps: press(hop || jump),
      }
    }
    // In the air: press again half way over a wide gap, or to save a bad one.
    const wide = p.leap?.kind === 'mid' && p.vy < 4.5
    const short = !p.leap && p.vy < -1 && p.z > roofEdge(a) - 0.5
    return { mx: 0, mz: 1, taps: press(!p.twice && (wide || short)) }
  },
  setup(c) {
    c.opened = c.sync = 0
    c.hops = {}
    c.whole = []
    c.there = []
  },
  crew(c, run) {
    const { gates, end } = run.world
    const gate = gates[c.opened]
    if (gate) {
      c.there = c.members
        .filter((m) => m.at.z > gate.from && m.at.state !== 1)
        .map((m) => m.p.seat)
      if (c.there.length) {
        c.first ??= run.s
        const all = c.there.length === c.members.length
        // Nobody waits forever for a no-show.
        if (all || run.s > c.first + 3) {
          c.whole[gate.n] = all
          c.opened++
          c.first = null
          c.clean = all
          c.note = all ? 'ALL ABOARD' : 'LEFT BEHIND!'
          c.noteAt = run.s
        }
      }
    }
    // Leaving a roof at the same moment counts as jumping together.
    const { path } = run.world
    for (const m of c.members) {
      m.far = Math.max(m.far ?? 0, m.at.n)
      m.z = Math.max(m.z ?? 0, m.at.z)
      if (m.at.state === 2) m.home ??= run.s
      m.edge ??= 0
      while (path[m.edge + 1] && m.at.z > roofEdge(path[m.edge])) {
        const i = m.edge++
        if (!roofLeaps(path[i + 1]) || m.at.state === 1) continue
        const hop = (c.hops[i] ??= [])
        hop.push(run.s)
        if (hop.length !== Math.max(2, c.members.length - 1)) continue
        if (run.s - hop[0] > 0.45) continue
        c.sync++
        c.note = 'IN SYNC!'
        c.clean = true
        c.noteAt = run.s
      }
    }
    // The crew has only got as far as its last runner. What each of them did
    // on their own feet, leaping together and finishing early fill the rest.
    const last = Math.min(...c.members.map((m) => m.z)) / end
    const own = c.members.reduce((sum, m) => sum + m.share * m.far, 0)
    const homes = c.members.map((m) => m.home ?? run.secs)
    const early = clamp((run.secs - Math.max(...homes)) / 4, 0, 1)
    c.sum =
      55 * clamp(last, 0, 1) + 0.33 * own + Math.min(8, c.sync) + 4 * early
  },
  result: (c) => c.sum,
  view(p, run) {
    const { path } = run.world
    const ease = Math.min(1, 0.11 * run.beat60)
    const next = path.find((b) => roofFront(b) > p.z + 0.5) ?? path.at(-1)
    const here = path.findLast((b) => roofFront(b) <= p.z + 0.5) ?? path[0]
    // Look down at yourself while you dangle.
    const low = Math.min(here.top, next.top) - (roofHangs(p) ? 6 : 1.5)
    p.camY = (p.camY ?? p.y) + (Math.max(p.y, low) - (p.camY ?? p.y)) * ease
    p.camX ??= p.x
    // Swing out from a wall, to see the arrows on it.
    const out = p.mask === 1 ? -2 : p.mask === 2 ? 2 : 0
    p.camX += (p.x * 0.75 + next.x * 0.25 + out - p.camX) * ease
    p.camZ ??= p.z
    p.camZ += (p.z - p.camZ) * Math.min(1, 0.3 * run.beat60)
    // Look far enough ahead to see where the next jump lands.
    return [
      [p.camX, p.camY + 4.4, p.camZ - 6.6],
      [p.camX, p.camY * 0.7 + next.top * 0.3 + 0.5, p.camZ + 6.5],
    ]
  },
  sky: '#f0956b',
  reach: 105,
  scene(run, team, t, eye) {
    const { blocks, path, gates, end } = run.world
    run.eyeZ = eye[2]
    const c = run.crews[team]
    const crew = run.players.filter((p) => p.team === team)
    const star =
      run.players[run.focus] ?? crew.reduce((a, b) => (b.z > a.z ? b : a))
    const seen = (b) =>
      roofEdge(b) > eye[2] + (b.vent ? 4 : -4) && roofFront(b) < eye[2] + 85
    city3(eye[2], -42, 17, ['#5b3f6e', '#6c4670', '#4b3b69', '#7a4c68'])
    ball3([-40, 24, eye[2] + 170], [40, 40, 40], '#ffe2a0', 1)
    for (const b of blocks) {
      if (!seen(b)) continue
      const x = roofX(b, t)
      const color = b.vent
        ? '#d9534f'
        : b.slab
          ? '#3fa7a0'
          : b.bar
            ? '#ffb13d'
            : b.beam || b.amp
              ? '#ffd068'
              : b.color
      const skin = b.vent || b.slab || b.bar || b.beam || b.amp ? 0 : 2
      box3([x, b.top - b.tall / 2, b.z], [b.w, b.tall, b.d], color, skin)
      if (skin) {
        box3([x, b.top - 0.06, b.z], [b.w + 0.25, 0.16, b.d + 0.25], '#efe3d0')
        box3([x, b.top + 0.03, b.z], [b.w - 0.4, 0.02, b.d - 0.4], '#c9b7a6')
        for (const side of [-1, 1])
          box3(
            [x + side * (b.w / 2), b.top + 0.12, b.z],
            [0.2, 0.3, b.d],
            '#efe3d0',
          )
      }
      if (b.vent) {
        box3([x, b.top, b.z], [b.w + 0.3, 0.3, b.d + 0.3], '#fff3e0', 0.4)
        box3([x, b.top - 1.1, b.z], [b.w + 0.04, 0.5, b.d + 0.04], '#fff3e0')
      }
      if (b.pad)
        for (const [size, lift, color] of [
          [2.6, 0.12, '#ff5fa2'],
          [1.7, 0.2, '#ffd6e8'],
          [0.8, 0.28, '#ff5fa2'],
        ])
          tube3(
            [x, b.top + lift, roofEdge(b) - 0.8],
            [size, 0.2, 1.6],
            color,
            1,
          )
    }
    // Arrows run along everything you can jump from. Green means now.
    const arrow = (x, y, z, color, size = 1) => {
      for (const side of [-1, 1])
        box3(
          [x + side * 0.42 * size, y, z],
          [1.25 * size, 0.05, 0.36 * size],
          color,
          1,
          [side * 0.6, 0, 0],
        )
    }
    for (const [i, b] of path.entries()) {
      const next = path[i + 1]
      if (!next || !seen(b)) continue
      const x = roofX(b, t)
      const bars = b.bars ?? []
      for (const bar of bars)
        for (let k = 0; k < 2; k++)
          arrow(x, b.top + 0.08, bar.z - 3.2 + k * 1.2, '#8df07f', 0.9)
      for (const vent of b.vents ?? [])
        for (let k = 0; k < 2; k++)
          arrow(vent.way, b.top + 0.08, vent.z - 1.8 + k * 1.3, '#8df07f', 0.9)
      if (!roofLeaps(next) || b.pad || b.gate) continue
      const lit = roofLit(b)
      const now = star.z > roofEdge(b) - lit - 0.3 && star.z < roofEdge(b) + 1
      box3(
        [x, b.top + 0.05, roofEdge(b) - lit / 2],
        [b.w - 0.4, 0.03, lit],
        now ? '#5fe05a' : '#7fae6d',
        now ? 1 : 0.5,
      )
      const count = lit > 3.5 ? 3 : 2
      for (let k = 0; k < count; k++) {
        const slide = (((k + t * 1.8) % count) / count) * (lit - 0.8)
        const color = now ? '#ffffff' : '#d9ffd0'
        arrow(x, b.top + 0.1, roofEdge(b) - lit + 0.4 + slide, color)
      }
      if (next.wall) {
        const w = next.wall
        const face = w.x - next.side * (w.d ? w.w / 2 + 0.03 : 0)
        const kick = star.z > roofEdge(w) - 5.2
        for (let k = 0; k < 5; k++) {
          const z = roofFront(w) + 1 + k * 2
          const late = k > 2
          const color = late ? (kick ? '#5fe05a' : '#8df07f') : '#d7fff4'
          for (const up of [-1, 1])
            box3(
              [face, b.top + 1.5 + up * 0.34, z],
              [0.06, 0.3, 1.15],
              color,
              1,
              [0, up * 0.6, 0],
            )
        }
      }
    }
    // A spinning ring where the next jump comes down.
    const goal = path.find((b) => roofFront(b) > star.z - 0.5)
    if (goal && roofLeaps(goal)) {
      const z = Math.min(goal.z, roofFront(goal) + 1.5)
      const size = 0.95 + 0.12 * Math.sin(t * 7)
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * 6.2832 + t * 2
        box3(
          [
            roofX(goal, t) + Math.cos(a) * size,
            goal.top + 0.12,
            z + Math.sin(a) * size,
          ],
          [0.16, 0.08, 0.42],
          '#ffffff',
          1,
          [-a, 0, 0],
        )
      }
    }
    for (const gate of gates) {
      const { roof } = gate
      if (!seen(roof)) continue
      const open = c.opened > gate.n
      const there = c.opened === gate.n ? c.there : []
      const size = c.members.length
      const z = (gate.from + gate.z) / 2
      const deep = gate.z - gate.from
      box3([roof.x, roof.top + 0.06, z], [7, 0.08, deep], '#3a2f55')
      // One tile each. It lights up when its owner is standing there.
      c.members.forEach((m, i) => {
        const on = open || there.includes(m.p.seat)
        const beat = 0.5 + 0.5 * Math.sin(t * 8)
        box3(
          [roof.x + (i - (size - 1) / 2) * (6.6 / size), roof.top + 0.12, z],
          [6.2 / size, 0.08, deep - 0.5],
          on ? '#ffd068' : '#6b5fa0',
          on ? 1 : 0.35 + beat * 0.4,
        )
      })
      if (!open)
        for (let i = -4; i < 5; i++)
          box3(
            [roof.x + i * 0.9, roof.top + 0.9, gate.z],
            [0.16, 1.8, 0.16],
            '#ff4d6d',
            1,
          )
    }
    // The chain, sagging between neighbours. Red means it is biting.
    const line = [...crew].sort((a, b) => a.idx - b.idx)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z
      const far = Math.hypot(dx, dy, dz)
      const tight = far > roofSlack || roofHangs(a) || roofHangs(b)
      const sag = tight ? 0.05 : clamp((roofSlack - far) * 0.12, 0.1, 0.55)
      const count = clamp(Math.round(far * 1.6), 5, 16)
      const turn = [Math.atan2(dx, dz), -Math.atan2(dy, Math.hypot(dx, dz)), 0]
      for (let k = 0; k <= count; k++) {
        const u = k / count
        const long = Math.max(0.3, (far / count) * 0.8)
        box3(
          [
            a.x + dx * u,
            a.y + dy * u + 0.7 - 4 * sag * u * (1 - u),
            a.z + dz * u,
          ],
          k % 2 ? [0.2, 0.09, long] : [0.09, 0.2, long],
          tight ? '#ff3f4a' : k % 2 ? '#f4f1ff' : '#b9b4cc',
          0.75,
          turn,
        )
      }
    }
    const last = blocks.at(-1)
    for (const side of [-1, 1])
      box3([side * 3.6, last.top + 2, end], [0.3, 4, 0.3], '#ffffff')
    for (let i = 0; i < 9; i++)
      box3(
        [-3.2 + i * 0.8, last.top + 4 - (i % 2) * 0.4, end],
        [0.8, 0.4, 0.2],
        i % 2 ? '#191822' : '#ffffff',
        0.6,
      )
  },
  body(run, p, look, x, y, z) {
    const { blocks } = run.world
    const dx = x - (p.wasX ?? x),
      dz = z - (p.wasZ ?? z)
    p.wasX = x
    p.wasZ = z
    const moving = Math.hypot(dx, dz) > 0.012
    if (moving && p.state !== 1)
      p.yaw =
        (p.yaw ?? 0) +
        clamp(Math.atan2(dx, Math.max(dz, 0.05)) - (p.yaw ?? 0), -0.2, 0.2)
    let ground = -99
    for (const b of blocks)
      if (
        Math.abs(b.z - z) < b.d / 2 + 0.2 &&
        Math.abs(roofX(b, run.s) - x) < b.w / 2 + 0.2 &&
        b.top < y + 0.4
      )
        ground = Math.max(ground, b.top)
    const [wall, flips, spins, hung] = [
      p.mask === 1 ? 1 : p.mask === 2 ? -1 : 0,
      p.mask === 3,
      p.mask === 4,
      p.mask === 5,
    ]
    const flying = y > ground + 0.12 && !spins && !wall
    if (p.flew && !flying && !hung && ground > -90)
      burst3(run, [x, y + 0.1, z], ['#efe3d0', '#c9b7a6'], 5, 3)
    p.flew = flying
    // The shadow is what tells you where you will land.
    if (ground > -90) {
      const size = clamp(1 - (y - ground) * 0.12, 0.35, 1)
      tube3(
        [x, ground + 0.13, z],
        [0.95 * size, 0.02, 0.95 * size],
        p.me ? '#1d1626' : '#5c5060',
      )
    }
    if (hung && p.size < 2 && z > run.eyeZ + 3.5) {
      // The rescue drone, and the rope you dangle from.
      box3([x, y + 3, z], [0.07, 2.6, 0.07], '#ffffff', 1)
      box3([x, y + 4.3, z], [1.1, 0.35, 0.8], '#ffd068', 0.5)
      for (const side of [-1, 1])
        box3([x + side * 0.9, y + 4.6, z], [1, 0.06, 0.16], '#191822', 0, [
          run.clock * 25,
          0,
          0,
        ])
    }
    const calm = calmArcade()
    const pitch =
      flips && !calm
        ? (run.clock * 11) % 6.28
        : p.state === 1
          ? hung
            ? Math.sin(run.clock * 9) * 0.6
            : 1.3
          : moving
            ? 0.15
            : 0
    const hop = p.state === 2 ? Math.abs(Math.sin(run.clock * 7 + p.seat)) : 0
    hero3(
      run,
      p,
      look,
      [x, y + hop * 0.7, z],
      p.yaw ?? 0,
      pitch,
      wall * -0.45,
      flying ? 'air' : 'run',
      spins || wall ? 1.6 : moving ? 1 : 0,
    )
    return [x, y + 1.75 + hop * 0.7, z]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    // How far everybody has got.
    const { end, path, gates } = run.world
    const top = frame.y + 58,
      tall = frame.h - 150
    if (tall > 90) {
      pen.fillStyle = '#100f1a88'
      roundBox(pen, 345, top, 6, tall, 3)
      pen.fillStyle = '#ff4d6d'
      for (const gate of gates)
        pen.fillRect(341, top + tall * (1 - gate.z / end), 14, 2)
      for (const p of run.players) {
        pen.fillStyle = looks[p.seat].color
        circleAt(
          pen,
          348,
          top + tall * (1 - clamp(p.z / end, 0, 1)),
          p.me ? 6 : 4,
        )
        if (!p.me) continue
        pen.strokeStyle = '#fff'
        pen.lineWidth = 2
        pen.stroke()
      }
    }
    if (c.first != null && gates[c.opened]) {
      const missing = c.members.filter((m) => !c.there.includes(m.p.seat))
      const names = missing.map((m) =>
        m.p === me ? 'YOU' : looks[m.p.seat].name.toUpperCase(),
      )
      const size = c.members.length
      const y = frame.y + 74
      arcadeText(pen, `${c.there.length}/${size} ON BOARD`, 172, y, 26, '#fff')
      if (names.length)
        arcadeText(
          pen,
          names.includes('YOU')
            ? 'GET ON THE PLATE!'
            : 'YELL AT ' + names.join(' & ') + '!',
          172,
          y + 26,
          20,
          '#ffd068',
        )
    }
    const hanging = c.members.filter((m) => m.p !== me && roofHangs(m.p))
    if (me && run.done == null && !(c.first != null && gates[c.opened])) {
      const call = roofHangs(me)
        ? 'HANG ON!'
        : hanging.length
          ? 'HEAVE! ' + looks[hanging[0].p.seat].name.toUpperCase() + ' FELL'
          : me.tight >= 0
            ? 'WAIT FOR ' + looks[me.tight].name.toUpperCase()
            : ''
      if (call) arcadeText(pen, call, 172, 66, 24, '#ff8a7a')
    }
    if (!me) return
    const mine = spot([me.x, me.y + 1.9, me.z])
    if (mine) arcadeText(pen, '▼', mine[0], mine[1], 18, '#fff')
    roofWord = 'JUMP'
    if (run.done != null || me.state) return
    const here = path[me.at],
      next = path[me.at + 1]
    if (!next) return
    const left = roofEdge(here) - me.z
    const bar = here.bars?.find((b) => b.z > me.z)
    const again = me.leap?.kind === 'mid' && !me.twice && me.air > 0.12
    const waits = here.gate && c.opened <= here.gate.n
    const now =
      again ||
      me.hover > 0 ||
      (me.wall && me.z > roofEdge(next.wall) - 5) ||
      (me.ground &&
        ((bar && bar.z - me.z < 4.6) ||
          (roofLeaps(next) && !here.pad && !waits && left < roofLit(here))))
    if (again) roofWord = 'AGAIN'
    if (now) {
      // The button itself lights up, right under the thumb.
      pen.fillStyle = '#4fd64a'
      circleAt(pen, 290, 345, 46)
      pen.strokeStyle = '#ffffff'
      pen.lineWidth = 4
      pen.stroke()
      // Spell it out until you have got the idea, or when it is urgent.
      if (run.t < 7 || again || me.wall || me.hover > 0)
        arcadeText(
          pen,
          again
            ? 'AGAIN!'
            : me.wall
              ? 'KICK OFF!'
              : roofMouse()
                ? 'SPACE!'
                : 'JUMP!',
          180,
          96,
          36,
          '#8df07f',
        )
    } else if (waits && me.z < here.gate.from)
      arcadeText(pen, 'GET ON THE PLATE', 180, 192, 24, '#ffd068')
    // Somebody who has not found the stick yet.
    me.idle = Math.abs(me.vz) < 0.5 && !waits ? (me.idle ?? 0) + run.beat60 : 0
    if (me.idle > 70)
      arcadeText(
        pen,
        roofMouse() ? 'HOLD W TO RUN' : '◀ HOLD LEFT TO RUN',
        180,
        128,
        28,
        '#ffffff',
      )
  },
  get right() {
    return roofWord
  },
})
