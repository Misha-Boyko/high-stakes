// The 3D games for Double Agent, and the little WebGL engine that draws them.
// They plug into arcade.js like every other game. Here x is right, y is up and
// z is forward, in metres. Everything is a box, a ball or a tube, which keeps
// it quick on a phone.
const spin3 = ([x, y, z], yaw, pitch, roll) => {
  let c = Math.cos(roll),
    s = Math.sin(roll)
  ;[x, y] = [x * c - y * s, x * s + y * c]
  c = Math.cos(pitch)
  s = Math.sin(pitch)
  ;[y, z] = [y * c - z * s, y * s + z * c]
  c = Math.cos(yaw)
  s = Math.sin(yaw)
  return [x * c + z * s, y, z * c - x * s]
}
const minus3 = (a, b) => a.map((n, i) => n - b[i])
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit3 = (a) => {
  const size = Math.hypot(...a) || 1
  return a.map((n) => n / size)
}
const inks3 = {}
const ink3 = (hex) =>
  (inks3[hex] ??= [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))

const vertex3 = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 at; layout(location=3) in vec3 size;
layout(location=4) in vec3 turn; layout(location=5) in vec4 paint;
uniform mat4 view; out vec3 normal, local, tint; out float far, shine;
vec3 spin(vec3 v){
  float c=cos(turn.z),s=sin(turn.z); v=vec3(v.x*c-v.y*s,v.x*s+v.y*c,v.z);
  c=cos(turn.y);s=sin(turn.y); v=vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);
  c=cos(turn.x);s=sin(turn.x); return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s);
}
void main(){
  normal=spin(n/max(size,vec3(.001))); local=p*size; tint=paint.rgb; shine=paint.a;
  gl_Position=view*vec4(spin(p*size)+at,1.); far=gl_Position.w;
}`
const pixel3 = `#version 300 es
precision highp float;
in vec3 normal, local, tint; in float far, shine; out vec4 color;
uniform vec3 haze; uniform float reach;
void main(){
  vec3 n=normalize(normal), c=tint;
  float light=.52+.2*n.y+.42*max(0.,dot(n,normalize(vec3(-.45,.8,-.5))));
  if(shine>1.5){
    // Buildings get rows of windows, some of them lit.
    vec2 w=vec2(abs(n.x)>.5?local.z:local.x,local.y)/vec2(1.5,1.9), cell=floor(w), f=fract(w);
    float lit=fract(sin(dot(cell,vec2(12.9,78.2))+tint.r*40.)*43758.5);
    if(abs(n.y)<.5&&f.x>.25&&f.x<.75&&f.y>.25&&f.y<.75){ c=lit>.62?vec3(1.,.83,.45):c*.6; if(lit>.62)light=1.; }
    c*=light;
  } else c*=mix(light,1.15,shine);
  color=vec4(mix(c,haze,smoothstep(reach*.35,reach,far)),1.);
}`
// Unit meshes, as flat lists of position and normal.
function meshes3() {
  const box = [],
    ball = [],
    tube = []
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-0.5, 0.5])
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = [0, 0, 0],
          n = [0, 0, 0]
        p[axis] = side
        n[axis] = side * 2
        p[(axis + 1) % 3] = a / 2
        p[(axis + 2) % 3] = b / 2
        box.push(...p, ...n)
      }
  const wide = 14,
    high = 8
  const dome = (i, j) => {
    const a = (i / wide) * Math.PI * 2,
      b = (j / high) * Math.PI
    return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]
  }
  const quad = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ]
  for (let i = 0; i < wide; i++) {
    for (let j = 0; j < high; j++)
      for (const [a, b] of quad) {
        const n = dome(i + a, j + b)
        ball.push(...n.map((v) => v / 2), ...n)
      }
    const rim = (k) => {
      const a = (k / wide) * Math.PI * 2
      return [Math.cos(a), Math.sin(a)]
    }
    for (const [a, b] of quad) {
      const [x, z] = rim(i + a)
      tube.push(x / 2, b - 0.5, z / 2, x, 0, z)
    }
    for (const side of [-1, 1])
      for (const [x, z] of [[0, 0], rim(i), rim(i + 1)])
        tube.push(x / 2, side / 2, z / 2, 0, side, 0)
  }
  return { box, ball, tube }
}
let engine3
function start3() {
  if (engine3 !== undefined) return engine3
  engine3 = null
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex3],
    [gl.FRAGMENT_SHADER, pixel3],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  const shapes = {}
  for (const [name, mesh] of Object.entries(meshes3())) {
    const layout = gl.createVertexArray()
    gl.bindVertexArray(layout)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW)
    for (const [slot, from] of [
      [0, 0],
      [1, 12],
    ]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 24, from)
    }
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (const [slot, count, from] of [
      [2, 3, 0],
      [3, 3, 12],
      [4, 3, 24],
      [5, 4, 36],
    ]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, count, gl.FLOAT, false, 52, from)
      gl.vertexAttribDivisor(slot, 1)
    }
    shapes[name] = { layout, buffer, size: mesh.length / 6, list: [] }
  }
  const spot = (name) => gl.getUniformLocation(program, name)
  engine3 = { canvas, gl, program, shapes }
  Object.assign(engine3, { view: spot('view'), haze: spot('haze') })
  engine3.reach = spot('reach')
  // A phone can take the graphics context away. Start again when it does.
  canvas.addEventListener('webglcontextlost', () => (engine3 = undefined))
  return engine3
}
// A camera also turns places in the world into places on the canvas, for names
// and callouts. Those are worked out even when there is no WebGL.
function camera3(eye, look, zoom, frame) {
  const ahead = unit3(minus3(look, eye)),
    right = unit3(cross3([0, 1, 0], ahead)),
    up = cross3(ahead, right)
  const tall = 1 / Math.tan(zoom / 2),
    wide = (tall * frame.h) / frame.w
  const near = 0.1,
    end = 400
  const a = (end + near) / (end - near),
    b = (-2 * end * near) / (end - near)
  const matrix = []
  for (let i = 0; i < 3; i++)
    matrix.push(right[i] * wide, up[i] * tall, ahead[i] * a, ahead[i])
  const [x, y, z] = [right, up, ahead].map((v) => -dot3(v, eye))
  matrix.push(x * wide, y * tall, z * a + b, z)
  return {
    eye,
    matrix,
    spot(p) {
      const v = minus3(p, eye),
        far = dot3(v, ahead)
      if (far < 0.3) return null
      return [
        frame.x + (frame.w * (1 + (dot3(v, right) * wide) / far)) / 2,
        frame.y + (frame.h * (1 - (dot3(v, up) * tall) / far)) / 2,
        far,
      ]
    },
  }
}
const no3 = [0, 0, 0]
function put3(shape, at, size, color, shine = 0, turn = no3) {
  engine3?.shapes[shape].list.push(
    ...at,
    ...size,
    ...turn,
    ...ink3(color),
    shine,
  )
}
const box3 = (...args) => put3('box', ...args)
const ball3 = (...args) => put3('ball', ...args)
const tube3 = (...args) => put3('tube', ...args)
// Everything put down since the last call becomes one picture.
function show3(pen, camera, frame, sky, reach) {
  if (!engine3) {
    pen.fillStyle = sky
    pen.fillRect(frame.x, frame.y, frame.w, frame.h)
    arcadeText(pen, 'NO 3D ON THIS PHONE', 180, frame.y + 40, 24, '#fff')
    return
  }
  const { canvas, gl, program, shapes } = engine3
  const scale = Math.min(2.2, pen.getTransform().a)
  const w = Math.round(frame.w * scale),
    h = Math.round(frame.h * scale)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  gl.viewport(0, 0, w, h)
  gl.clearColor(...ink3(sky), 1)
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  gl.enable(gl.DEPTH_TEST)
  gl.useProgram(program)
  gl.uniformMatrix4fv(engine3.view, false, camera.matrix)
  gl.uniform3fv(engine3.haze, ink3(sky))
  gl.uniform1f(engine3.reach, reach)
  for (const shape of Object.values(shapes)) {
    if (shape.list.length) {
      gl.bindVertexArray(shape.layout)
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(shape.list),
        gl.STREAM_DRAW,
      )
      gl.drawArraysInstanced(
        gl.TRIANGLES,
        0,
        shape.size,
        shape.list.length / 13,
      )
    }
    shape.list = []
  }
  pen.drawImage(canvas, frame.x, frame.y, frame.w, frame.h)
}
// The same burglar as in the flat games, with a body.
function hero3(
  run,
  p,
  look,
  at,
  yaw,
  pitch = 0,
  roll = 0,
  pose = 'run',
  pace = 1,
) {
  const put = (shape, offset, size, color, tilt = 0) => {
    const [x, y, z] = spin3(offset, yaw, pitch, roll)
    put3(shape, [at[0] + x, at[1] + y, at[2] + z], size, color, 0, [
      yaw,
      pitch + tilt,
      roll,
    ])
  }
  const swing = pose === 'run' ? Math.sin(run.clock * 17 + p.seat) * pace : 0
  const { color } = look
  put('tube', [0, 0.72, 0], [0.66, 0.6, 0.6], color)
  put('ball', [0, 1.02, 0], [0.66, 0.66, 0.6], color)
  put('ball', [0, 0.42, 0], [0.66, 0.4, 0.6], color)
  put('tube', [0, 1.1, 0], [0.68, 0.2, 0.62], '#191822')
  put('tube', [0, 0.56, 0], [0.69, 0.13, 0.63], crewColors[look.team])
  for (const side of [-1, 1]) {
    put('ball', [side * 0.14, 1.1, 0.29], [0.15, 0.15, 0.1], '#ffffff')
    const step = swing * side
    const leg = pose === 'air' ? side * 0.25 : step * 0.3
    put(
      'ball',
      [side * 0.17, 0.12 + Math.max(0, step) * 0.16, leg],
      [0.24, 0.22, 0.38],
      '#191822',
    )
    if (pose === 'fly')
      put(
        'box',
        [side * 0.62, 0.75, 0],
        [0.75, 0.7, 0.07],
        crewColors[look.team],
      )
    else {
      const lift = pose === 'air' ? 1.15 : pose === 'aim' ? 0.85 : 0.68
      const reach = pose === 'aim' ? 0.4 : -step * 0.25
      put(
        'ball',
        [side * 0.42, lift, reach],
        [0.2, 0.42, 0.2],
        color,
        pose === 'aim' ? 1.4 : 0,
      )
    }
  }
}
// A pint, bobbing so that it catches the eye.
function mug3(run, [x, y, z], size = 1) {
  const lift = 0.5 * size + 0.12 * Math.sin(run.clock * 5 + z)
  const turn = [run.clock * 2, 0, 0]
  const [hx, , hz] = spin3([0.42 * size, 0, 0], ...turn)
  tube3(
    [x, y + lift, z],
    [0.62 * size, 0.8 * size, 0.62 * size],
    '#ffb52e',
    0.8,
  )
  ball3(
    [x, y + lift + 0.44 * size, z],
    [0.74 * size, 0.36 * size, 0.74 * size],
    '#ffffff',
    0.9,
  )
  box3(
    [x + hx, y + lift, z + hz],
    [0.24 * size, 0.46 * size, 0.14 * size],
    '#ffe9b8',
    0.7,
    turn,
  )
}
// The beers standing about, except those you have already had.
function spots3(run) {
  const me = run.players[run.focus]
  run.spots.forEach((spot, i) => {
    if ((me?.took >> i) & 1 || run.t < spot.from || run.t > spot.to) return
    mug3(run, [spot.x, spot.y ?? 0, spot.z], 1.25)
  })
}
function burst3(run, at, colors, count, force = 5) {
  if (calmArcade()) return
  run.chips ??= []
  for (let i = 0; i < count && run.chips.length < 160; i++) {
    const turn = Math.random() * 6.3
    run.chips.push({
      at: at.slice(),
      v: [
        Math.cos(turn) * force * Math.random(),
        force * (0.3 + Math.random()),
        Math.sin(turn) * force * Math.random(),
      ],
      life: 0.5 + Math.random() * 0.5,
      size: 0.08 + Math.random() * 0.14,
      color: colors[i % colors.length],
    })
  }
}
function chips3(run, dt) {
  run.chips = (run.chips ?? []).filter((chip) => (chip.life -= dt) > 0)
  for (const chip of run.chips) {
    chip.v[1] -= 13 * dt
    chip.at = chip.at.map((n, i) => n + chip.v[i] * dt)
    const size = chip.size * Math.min(1, chip.life * 3)
    box3(chip.at, [size, size, size], chip.color, 0.7, [
      chip.life * 9,
      chip.life * 7,
      0,
    ])
  }
}
// Rows of buildings that slide past, the same for everyone.
function city3(z, floor, near, colors) {
  const step = 13,
    first = Math.floor((z - 20) / step)
  for (let i = first; i < first + 13; i++)
    for (const side of [-1, 1])
      for (const row of [0, 1]) {
        const n =
          Math.abs(Math.sin(i * 12.9 + side * 4.1 + row * 7.7) * 43758) % 1
        const tall = 18 + n * 26 + row * 16
        const x = side * (near + row * 15 + n * 5)
        box3(
          [x, floor + tall / 2, i * step],
          [11, tall, 10.5],
          colors[(i + row + 60) % colors.length],
          2,
        )
      }
}
function stickFor(run) {
  const { stick } = run.input
  return stick ? { mx: stick.x, mz: stick.y } : { mx: 0, mz: 0 }
}

// Draw a 3D game. Phones follow their own player. A TV gets one view per crew.
function arcadeDraw3(pen, run, clock, looks) {
  const { game } = run
  start3()
  const me = run.players[run.focus]
  const live = run.players.some((p) => p.ghost)
  const w = arcadeW + 2 * run.pad
  const frames = me
    ? [{ team: me.team, x: -run.pad, y: 0, w, h: arcadeH }]
    : // Crews that share one arena fill the TV together.
      game.duel
      ? [{ team: 0, x: -run.pad, y: 0, w, h: arcadeH }]
      : [0, 1].map((team) => ({ team, x: -run.pad, y: team * 211, w, h: 209 }))
  for (const p of run.players) {
    // A shot shows as a new hit, or as the count of shots on this phone.
    const fired = (p.shots ?? 0) + (p.ghost ? p.mask : 0)
    if (p.lastShots != null && fired !== p.lastShots) p.flash = 1
    else p.flash = Math.max(0, (p.flash ?? 0) - 0.13 * run.beat60)
    p.lastShots = fired
  }
  for (const frame of frames) {
    const t = clamp(me || !live ? clock : run.s, 0, run.secs)
    const c = run.crews[frame.team]
    const crew = run.players.filter((p) => p.team === frame.team)
    // A TV follows whoever is in front.
    const lead = me ?? crew.reduce((a, b) => (b.z > a.z ? b : a), crew[0])
    const [eye, look] = (!me && game.far?.()) || game.view(lead, run, t)
    if (run.shake > 0 && me && !calmArcade()) {
      eye[0] += Math.sin(clock * 80) * 0.14 * run.shake
      eye[1] += Math.cos(clock * 67) * 0.1 * run.shake
      run.shake = Math.max(0, run.shake - 0.05 * run.beat60)
    }
    const camera = camera3(
      eye,
      look,
      me ? (game.aim ? 0.92 : 1.15) : 0.95,
      frame,
    )
    game.scene(run, frame.team, t, eye)
    const names = []
    for (const p of crew) {
      const at = game.body(run, p, looks[p.seat], p.x, p.y, p.z, t)
      if (!at) continue
      names.push([p, camera.spot(at)])
      const color = crewColors[p.team]
      if (p.n > (p.shownN ?? 0) && game.stick === 'all')
        burst3(run, at, [color, '#ffffff'], 6)
      if (p.state === 1 && p.shownState !== 1)
        burst3(run, at, ['#ff7a6b', '#ffd068'], 10, 6)
      if (p.state === 2 && p.shownState !== 2) burst3(run, at, confetti, 40, 8)
      p.shownN = p.n
      p.shownState = p.state
    }
    chips3(run, run.beat60 / 60 / frames.length)
    show3(pen, camera, frame, game.sky, game.reach)
    pen.save()
    pen.beginPath()
    pen.rect(frame.x, frame.y, frame.w, frame.h)
    pen.clip()
    // Nearest first. In a crowd only the front name stays readable.
    const taken = []
    names.sort((a, b) => (a[1]?.[2] ?? 99) - (b[1]?.[2] ?? 99))
    for (const [p, spot] of names) {
      if (!spot || p.me) continue
      if (
        taken.some(
          (s) => Math.abs(s[0] - spot[0]) < 46 && Math.abs(s[1] - spot[1]) < 15,
        )
      )
        continue
      taken.push(spot)
      const look = looks[p.seat]
      arcadeText(
        pen,
        look.name,
        spot[0],
        spot[1],
        clamp(170 / spot[2], 11, 19),
        crewColors[p.team],
      )
    }
    game.hud?.(pen, run, c, frame, looks, camera.spot, me)
    if (me && me.popAt < 0.6) {
      const hot = me.streak > 2
      arcadeText(
        pen,
        me.pop,
        180,
        150 - me.popAt * 40,
        hot ? 30 : 24,
        me.state === 1 ? '#ff7a6b' : hot ? '#ffd068' : '#8df07f',
      )
    }
    if (me) me.popAt += run.beat60 / 60
    const age = run.s - c.noteAt
    if (c.note && age < 0.9 && run.done == null)
      arcadeText(
        pen,
        c.note,
        180,
        frame.y + 104 - age * 14,
        32 + Math.max(0, 0.14 - age) * 160,
        c.clean ? '#8df07f' : '#ff7a6b',
      )
    if (c.noteAt !== c.shownAt && c.note) {
      c.shownAt = c.noteAt
      if (run.sounds) tone(c.clean ? 1175 : 98, c.clean ? 0.16 : 0.3, 0.035)
    }
    const label = (side) => crews3[side] + ' ' + arcadeCrew(run, side) + '%'
    if (game.duel && !me) {
      arcadeText(pen, label(0), 100, 26, 20, crewColors[0])
      arcadeText(pen, label(1), 260, 26, 20, crewColors[1])
    } else if (me) {
      arcadeText(pen, label(me.team), 52, 26, 20, crewColors[me.team])
      arcadeText(pen, label(1 - me.team), 180, 24, 14, crewColors[1 - me.team])
    } else
      arcadeText(
        pen,
        label(frame.team),
        52,
        frame.y + 24,
        19,
        crewColors[frame.team],
      )
    if (game.stand) roster3(pen, run, frame)
    mugHaul(pen, run, 262, 20)
    if (me && run.done == null) arcadeStick(pen, run, clock)
    pen.restore()
  }
}
// Who is still in, down the left side.
function roster3(pen, run, frame) {
  const list = run.players.slice().sort((a, b) => a.team - b.team)
  list.forEach((p, i) => {
    const y = frame.y + 48 + i * 17
    pen.globalAlpha = run.out(p) ? 0.35 : 1
    pen.fillStyle = crewColors[p.team]
    circleAt(pen, frame.x + 16, y, p.me ? 7 : 5)
    lifeRow(pen, run, p, frame.x + 42, y - 1, 4.5)
    pen.globalAlpha = 1
  })
}
const crews3 = ['NUTS', 'BOLTS']
function arcadeStick(pen, run, clock) {
  if (run.desktop && run.input.stick?.id == null) return
  const { game, input } = run
  const { stick } = input
  if (stick) {
    pen.fillStyle = '#ffffff26'
    circleAt(pen, stick.fromX, stick.fromY, 40)
    pen.fillStyle = '#ffffff90'
    circleAt(pen, stick.fromX + stick.x * 30, stick.fromY - stick.y * 30, 18)
  } else if (game.stick && clock < 6) {
    const x = game.stick === 'left' ? 74 : 180
    pen.fillStyle = '#ffffff22'
    circleAt(pen, x, 345, 40)
    arcadeText(pen, game.thumb ?? 'RUN', x, 353, 22, '#fff')
  }
  if (!game.right) return
  pen.fillStyle = input.taps ? '#ffffff70' : '#ffffff22'
  circleAt(pen, 290, 345, 40)
  arcadeText(pen, game.right, 290, 353, 22, '#fff')
}
