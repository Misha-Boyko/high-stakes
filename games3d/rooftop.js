// Rooftop Run. Blocks are roofs, and `path` is the order to cross them in.
const roofX = (b, t) =>
  b.x + (b.amp ? b.amp * Math.sin(t * b.rate + b.turn) : 0)
const roofEdge = (b) => b.z + b.d / 2
arcade.push({
  name: 'Rooftop Run',
  how: 'You run automatically. Jump on the yellow stripes. Tap again in the air for a long jump.',
  button: 'Tap to jump · Tap again to double jump',
  did: '% of the way',
  roast: 'went down on every single roof.',
  three: true,
  unit: 100,
  make(random, secs) {
    const blocks = [{ x: 0, z: 1, w: 7, d: 12, top: 0, how: 'run' }]
    const path = [blocks[0]]
    const goal = secs * 3.8
    const shades = ['#6b5b95', '#4f6d9a', '#94617f', '#4b7f83', '#8a6d4f']
    const add = (gap, how, more = {}) => {
      const last = path.at(-1)
      const d = more.d ?? between(random, 8, 10)
      const block = {
        w: 6.3,
        top: clamp(last.top + between(random, -0.9, 0.7), -4, 9),
        x: clamp(last.x + between(random, -2.2, 2.2), -5, 5),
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
      gap: () => add(between(random, 2.8, 3.5), 'jump'),
      leap: () =>
        add(between(random, 6, 6.6), 'double', {
          top: path.at(-1).top - 0.4,
        }),
      pillars() {
        const from = path.at(-1)
        const side = random() < 0.5 ? 1 : -1
        for (let i = 0; i < 2; i++)
          add(between(random, 2.2, 2.8), 'jump', {
            w: 3.2,
            d: 5.2,
            x: clamp(from.x + side * (i % 2 ? -1.5 : 1.5), -5, 5),
            top: path.at(-1).top + 0.35,
          })
        add(2.8, 'jump')
      },
      beam() {
        const { x, top } = path.at(-1)
        add(0, 'walk', { w: 2.1, d: 8, x, top, beam: true })
        add(0, 'walk', { x, top })
      },
      wall() {
        const last = path.at(-1)
        const side = random() < 0.5 ? 1 : -1
        const next = add(8.5, 'wall', { x: last.x, top: last.top - 0.3, side })
        const long = 7.6
        next.wall = {
          x: last.x + side * 2.5,
          z: roofEdge(last) + 0.6 + long / 2,
          w: 0.7,
          d: long,
          top: last.top + 4.6,
          tall: 6,
          wall: true,
        }
        blocks.push(next.wall)
      },
      bounce() {
        // A hurdle near the edge would carry you straight over the pad.
        if (path.at(-1).bars || path.at(-1).w < 4) add(3, 'jump')
        const last = path.at(-1)
        last.pad = true
        add(2.6, 'pad', { top: last.top + 3.5, x: last.x })
      },
      mover() {
        const { x, top } = path.at(-1)
        add(2.6, 'jump', {
          x,
          top,
          w: 4.2,
          d: 6.3,
          amp: 1.3,
          rate: 1.5,
          turn: random() * 6,
          tall: 0.8,
        })
        add(2.6, 'jump', { x, top })
      },
      hurdles() {
        const roof = add(3.2, 'jump', { d: 16, top: path.at(-1).top })
        const bar = {
          x: roof.x,
          z: roof.z,
          w: roof.w,
          d: 0.5,
          top: roof.top + 0.8,
          tall: 0.8,
          bar: true,
        }
        blocks.push(bar)
        roof.bars = [bar]
      },
    }
    // Give everyone a clean, easy first gap before adding moving targets.
    add(2.6, 'jump', { x: 0, top: 0, d: 10 })
    let bag = [],
      door = null
    while (roofEdge(path.at(-1)) < goal) {
      if (!door && roofEdge(path.at(-1)) > goal * 0.5) {
        const roof = add(3, 'jump', { d: 9, x: 0 })
        door = roof.door = roof.z + 1.5
        continue
      }
      bag = bag.length
        ? bag
        : Object.keys(parts)
            .map((k) => [random(), k])
            .sort((a, b) => a[0] - b[0])
      const [, part] = bag.pop()
      // A part never lands on a pad meant for the jump before it.
      parts[part]()
    }
    const end = add(3, 'jump', { d: 14, w: 9, x: 0 })
    path.forEach((b, i) => {
      const next = path[i + 1]
      if (next && !['walk', 'pad'].includes(next.how)) b.takeoff = next.how
    })
    blocks.forEach((b, i) => {
      b.color = shades[i % shades.length]
      b.tall ??= 40
    })
    return { list: [], blocks, path, door, end: end.z - 3 }
  },
  init(p) {
    p.x = (p.idx - (p.size - 1) / 2) * 1.3
    Object.assign(p, { z: 0, y: 0, vx: 0, vy: 0, vz: 0, of: 100, did: 0 })
    Object.assign(p, {
      ground: true,
      air: 0,
      buffer: 0,
      far: 0,
      at: 0,
      falls: 0,
    })
    p.safe = [p.x, 0, 0]
  },
  step(p, run, dt, input) {
    const { blocks, path, door, end } = run.world
    if (p.state === 2) return
    if (p.fell && p.state === 0) {
      ;[p.x, p.y, p.z] = p.safe
      p.vx = p.vy = p.vz = 0
      p.fell = false
      p.at = p.checkpoint ?? 0
      p.ground = true
      p.air = p.buffer = p.wall = 0
      p.twice = p.sprung = false
    }
    if (p.state === 1) {
      if (p.fell) p.y -= 9 * dt
      return
    }
    if (p.climb > 0) {
      // Pull yourself up onto a ledge you only just reached.
      p.climb -= dt
      p.y += (p.ledge + 0.02 - p.y) * Math.min(1, 14 * dt)
      p.z += 2.6 * dt
      if (p.climb <= 0) {
        p.y = p.ledge
        p.vz = 4
      }
      return
    }
    // The player handles the jump timing. Follow the racing line around
    // corners and lean into walls without a second thumb on a joystick.
    if (p.me) {
      const next = path[p.at + 1]
      let aim = next ? roofX(next, run.t + 0.3) : 0
      if (next?.wall && p.z < roofEdge(next.wall) - 1)
        aim = next.wall.x - next.side * (p.ground ? 1.15 : 0.4)
      const lean = clamp((aim - p.x) * 0.52 - p.vx * 0.035, -0.56, 0.56)
      input = { mx: lean, mz: 1, taps: input.taps }
    }
    const size = Math.max(1, Math.hypot(input.mx ?? 0, input.mz ?? 0))
    const mx = (input.mx ?? 0) / size,
      mz = (input.mz ?? 0) / size
    const grip = Math.min(1, (p.ground ? 12 : 5) * dt)
    p.vx += (mx * 6.4 - p.vx) * grip
    p.vz += (mz * 7.6 - p.vz) * grip
    p.air = p.ground ? 0 : p.air + dt
    p.buffer = input.taps ? 0.18 : p.buffer - dt
    if (p.buffer > 0) {
      const spring =
        p.air < 0.19 && !p.sprung ? 8.6 : p.wall ? 7.9 : p.twice ? 0 : 7.6
      if (spring) {
        if (p.wall) p.vx = -p.wall * 5.5
        else if (p.air >= 0.19 || p.sprung) p.twice = true
        if (p.wall) p.twice = false
        if (p.me) tone(p.twice ? 560 : 420, 0.07, 0.03)
        if (p.twice) p.flipAt = run.t
        p.vy = spring
        p.buffer = p.wall = 0
        p.sprung = true
        p.ground = false
        p.kick = 1
      }
    }
    p.vy -= (p.wall ? 5 : 22) * dt
    if (p.wall) p.vy = Math.max(p.vy, -1.6)
    const near = blocks.filter((b) => Math.abs(b.z - p.z) < b.d / 2 + 2)
    const over = (b, skin) =>
      Math.abs(p.x - roofX(b, run.t)) < b.w / 2 + skin &&
      Math.abs(p.z - b.z) < b.d / 2 + skin
    // Up and down first, then sideways, so an edge never swallows you.
    const was = p.y
    p.y += p.vy * dt
    p.ground = false
    let floor = null
    for (const b of near)
      if (
        p.vy <= 0 &&
        was >= b.top - 0.08 &&
        p.y <= b.top &&
        over(b, 0.22) &&
        !(floor?.top > b.top)
      )
        floor = b
    if (floor) {
      if (p.vy < -9 && p.me) tone(120, 0.08, 0.05)
      p.y = floor.top
      p.vy = 0
      p.ground = true
      p.twice = p.sprung = false
      if (floor.amp) p.x += roofX(floor, run.t) - roofX(floor, run.t - dt)
      const i = path.indexOf(floor)
      if (i >= 0) p.at = i
      if (!floor.amp && i >= 0) {
        p.checkpoint = i
        const room = Math.max(0, floor.w / 2 - 0.4)
        p.safe = [
          clamp(p.x, floor.x - room, floor.x + room),
          floor.top,
          clamp(p.z - 0.6, floor.z - floor.d / 2 + 0.5, roofEdge(floor) - 3.8),
        ]
      }
      if (floor.pad && p.z > roofEdge(floor) - 1.5) {
        p.vy = 14
        p.ground = false
        p.sprung = true
        if (p.me) tone(300, 0.2, 0.05)
      }
    }
    p.x += p.vx * dt
    p.z += p.vz * dt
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
        (p.sprung || b.bar) &&
        b.top - p.y < 1.5 &&
        !b.wall
      ) {
        p.climb = 0.24
        p.ledge = b.top
        p.vy = p.vx = 0
        p.ground = true
        return
      }
      if (sideways < along) {
        const side = p.x < bx ? 1 : -1
        p.x -= side * sideways
        p.vx = 0
        if (b.wall && !p.ground && p.vz > 3) {
          p.wall = side
          p.twice = false
          // Sprung, so leaving the wall costs the kick or the double jump.
          p.sprung = true
        }
      } else {
        p.z += (p.z < b.z ? -1 : 1) * along
        p.vz = 0
      }
    }
    if (door && !run.crews[p.team].open)
      p.z = Math.min(p.z, Math.max(door - 0.6, 0))
    p.far = Math.max(p.far, p.ground ? p.z : 0)
    p.did = clamp(Math.round((100 * p.far) / end), 0, 100)
    p.n = p.did
    if (p.ground && p.z >= end) {
      p.state = 2
      p.did = p.n = 100
      if (p.me) fanfare()
    } else if (p.y < p.safe[1] - 6) {
      p.falls++
      p.fell = true
      hurt(p, run, 0.45)
    }
  },
  guest(p, run) {
    const { path } = run.world
    const a = path[p.at],
      b = path[p.at + 1]
    if (!b || p.climb > 0) return { mz: 1 }
    const right = guestNails(p, p.at * 9 + Math.min(p.falls, 8))
    const pace = 0.82 + clamp(p.skill, 0, 1) * 0.18
    const lean = (x) => clamp((x - p.x) * 1.6, -1, 1)
    const bx = roofX(b, run.t + 0.3)
    const edge = roofEdge(a)
    if (p.wall && b.wall)
      return { mx: p.wall, mz: 1, taps: p.z > roofEdge(b.wall) - 0.9 ? 1 : 0 }
    if (p.ground) {
      const toEdge = edge - p.z
      const line = clamp(bx, a.x - a.w / 2 + 0.4, a.x + a.w / 2 - 0.4)
      const aim =
        b.how === 'walk' || a.beam
          ? b.x
          : b.how === 'wall'
            ? b.wall.x - b.side * 1.2
            : line
      const off = Math.abs(aim - p.x)
      if (b.how === 'walk' && toEdge < 1.5 && off > 0.3)
        return { mx: lean(aim) }
      if (b.amp && toEdge < 1.2 && Math.abs(roofX(b, run.t + 0.45) - p.x) > 1.5)
        return {}
      const bar = a.bars?.find((bar) => bar.z > p.z)
      const hop = bar && bar.z - p.z < 1.5 && right
      const jump = toEdge < 0.45 && right && !['walk', 'pad'].includes(b.how)
      // Somebody who blows it runs straight off the side.
      const slip = !right && toEdge < 2.4 ? (p.seat % 2 ? 1 : -1) : 0
      return { mx: slip || lean(aim), mz: pace, taps: hop || jump ? 1 : 0 }
    }
    // Still above your own roof, hopping a hurdle.
    if (right && p.z < edge - 0.3)
      return {
        mx: lean(clamp(bx, a.x - a.w / 2 + 0.6, a.x + a.w / 2 - 0.6)),
        mz: pace,
      }
    if (b.how === 'wall' && p.z < roofEdge(b.wall) - 1 && !p.twice)
      return { mx: b.side, mz: 1 }
    const front = b.z - b.d / 2
    const short = p.z < front + 0.2 && p.vy < -1.5 && !p.twice && right
    return {
      mx: right ? lean(bx) : 0,
      mz: p.z > b.z ? 0 : 1,
      taps: short ? 1 : 0,
    }
  },
  setup: (c) => (c.open = false),
  crew(c, run) {
    const { door, end } = run.world
    const there = c.members.filter((m) => m.at.z > door - 1.4)
    if (!c.open && there.length) {
      c.first ??= run.s
      c.missing = c.members
        .filter((m) => !there.includes(m))
        .map((m) => m.p.seat)
      if (!c.missing.length || run.s > c.first + 2.4) {
        c.open = true
        c.clean = !c.missing.length
        c.note = c.clean ? 'DOOR OPEN' : 'FINALLY!'
        c.noteAt = run.s
      }
    }
    for (const m of c.members) m.far = Math.max(m.far ?? 0, m.at.n)
    c.sum = c.members.reduce((sum, m) => sum + m.share * m.far, 0)
  },
  result: (c) => c.sum,
  view(p, run) {
    p.camY =
      (p.camY ?? p.y) +
      (Math.max(p.y, (p.safe?.[1] ?? -99) - 1) - (p.camY ?? p.y)) *
        Math.min(1, 0.11 * run.beat60)
    return [
      [p.x * 0.88, p.camY + 4.6, p.z - 6.6],
      [p.x * 0.95, p.camY + 0.36, p.z + 4.5],
    ]
  },
  sky: '#f0956b',
  reach: 105,
  scene(run, team, t, eye) {
    const { blocks, door, end } = run.world
    city3(eye[2], -42, 17, ['#5b3f6e', '#6c4670', '#4b3b69', '#7a4c68'])
    ball3([-40, 24, eye[2] + 170], [40, 40, 40], '#ffe2a0', 1)
    for (const b of blocks) {
      if (b.z + b.d / 2 < eye[2] - 4 || b.z - b.d / 2 > eye[2] + 85) continue
      const x = roofX(b, t)
      const color = b.wall
        ? '#3fa7a0'
        : b.bar
          ? '#ffb13d'
          : b.beam || b.amp
            ? '#ffd068'
            : b.color
      const skin = b.wall || b.bar || b.beam || b.amp ? 0 : 2
      box3([x, b.top - b.tall / 2, b.z], [b.w, b.tall, b.d], color, skin)
      if (skin) {
        box3([x, b.top - 0.06, b.z], [b.w + 0.25, 0.16, b.d + 0.25], '#efe3d0')
        box3([x, b.top + 0.03, b.z], [b.w - 0.4, 0.02, b.d - 0.4], '#c9b7a6')
      }
      if (b.takeoff) {
        const z = roofEdge(b) - 0.9
        const y = b.top + 0.07
        box3([x, y, z], [b.w, 0.05, 1.6], '#30263d')
        for (let j = -2; j <= 2; j++)
          box3(
            [x + j * b.w * 0.18, y + 0.04, z],
            [b.w * 0.1, 0.04, 1.43],
            '#ffd33e',
            1,
            [0.32, 0, 0],
          )
        for (const side of [-1, 1])
          box3(
            [x + side * 0.36, y, z - 1.55],
            [0.86, 0.05, 0.24],
            '#ffffff',
            1,
            [side * 0.6, 0, 0],
          )
      }
      if (b.wall)
        for (let i = -1; i < 2; i++)
          box3(
            [x, b.top - 2.4, b.z + i * 3],
            [b.w + 0.06, 0.5, 1.7],
            '#d7fff4',
            0.8,
          )
      if (b.pad) {
        const flash = 0.5 + 0.5 * Math.sin(t * 9)
        tube3(
          [x, b.top + 0.12, roofEdge(b) - 0.8],
          [1.5, 0.24, 1.4],
          '#ff5fa2',
          flash,
        )
        box3(
          [x, b.top + 0.06, roofEdge(b) - 0.75],
          [b.w - 0.5, 0.1, 1.4],
          '#ff9fc8',
          0.4,
        )
      }
    }
    if (door && !run.crews[team].open)
      for (let i = -3; i < 4; i++) {
        const roof = blocks.find((b) => b.door)
        box3([i * 0.9, roof.top + 1.5, door], [0.16, 3, 0.16], '#ff4d6d', 1)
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
    if (moving)
      p.yaw =
        (p.yaw ?? 0) +
        clamp(Math.atan2(dx, Math.max(dz, 0.001)) - (p.yaw ?? 0), -0.2, 0.2)
    let ground = -99
    for (const b of blocks)
      if (
        Math.abs(b.z - z) < b.d / 2 + 0.2 &&
        Math.abs(roofX(b, run.s) - x) < b.w / 2 + 0.2 &&
        b.top < y + 0.4
      )
        ground = Math.max(ground, b.top)
    const flying = y > ground + 0.12
    // The shadow is what tells you where you will land.
    if (ground > -90) {
      const size = clamp(1 - (y - ground) * 0.12, 0.35, 1)
      tube3(
        [x, ground + 0.06, z],
        [0.95 * size, 0.02, 0.95 * size],
        p.me ? '#1d1626' : '#5c5060',
      )
    }
    const flip =
      flying && p.twice && !calmArcade()
        ? clamp((run.clock - p.flipAt) / 0.48, 0, 1) * 2 * Math.PI
        : 0
    hero3(
      run,
      p,
      look,
      [x, y, z],
      p.yaw ?? 0,
      flip ||
        (p.state === 1 && !calmArcade() ? run.clock * 8 : moving ? 0.15 : 0),
      (p.wall ?? 0) * 0.45,
      flying ? 'air' : 'run',
      moving ? 1 : 0,
    )
    return [x, y + 1.75, z]
  },
  hud(pen, run, c, frame, looks, spot, me) {
    // How far everybody has got.
    const { end } = run.world
    const top = frame.y + 58,
      tall = frame.h - 150
    if (tall > 90) {
      pen.fillStyle = '#100f1a88'
      roundBox(pen, 345, top, 6, tall, 3)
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
    if (c.first != null && !c.open && c.missing?.length) {
      const who = c.missing
        .map((j) => (j === run.focus ? 'YOU' : looks[j].name))
        .join(' & ')
      arcadeText(
        pen,
        who.length < 14
          ? 'WAITING FOR ' + who.toUpperCase()
          : 'WAITING FOR CREW',
        172,
        frame.y + 64,
        19,
        '#ffd068',
      )
    }
    if (!me || run.done != null || me.state === 2) return
    const roof = run.world.path[me.at]
    const next = run.world.path[me.at + 1]
    const remaining = roofEdge(roof) - me.z
    let hint = ''
    if (me.fell) hint = 'RETRY'
    else if (me.wall) hint = 'WALL RUN'
    else if (
      !me.ground &&
      me.sprung &&
      !me.twice &&
      next &&
      remaining < 0.4 &&
      ['double', 'wall'].includes(next.how) &&
      me.vy < 2 &&
      me.z < next.z - next.d / 2
    )
      hint = 'JUMP AGAIN'
    else if (me.ground && !me.climb) {
      if (roof.pad && remaining < 4) hint = 'BOUNCE'
      if (
        (roof.takeoff && remaining < 3.5) ||
        roof.bars?.some((bar) => bar.z > me.z && bar.z - me.z < 3.5)
      )
        hint = 'JUMP!'
    }
    if (hint) arcadeText(pen, hint, 180, 340, 28, '#ffd33e')
    else if (!me.sprung && run.t < 0.6)
      arcadeText(pen, 'TAP TO JUMP', 180, 340, 22, '#fff')
  },
})
