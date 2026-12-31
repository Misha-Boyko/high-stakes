import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { JSDOM, VirtualConsole } from 'jsdom'
import worker from './dist/server/index.js'
import assert from 'node:assert/strict'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_rooms.sql', 'utf8'))
const env = {
  DB: {
    prepare: (q) => ({
      bind: (...v) => ({
        first: () => db.prepare(q).get(...v),
        run: () => ({ meta: db.prepare(q).run(...v) }),
      }),
    }),
    batch: (b) => b.map((a) => a.run()),
  },
}
const keys = Array.from({ length: 7 }, () => crypto.randomUUID())
let code
async function raw(a, x, i = 0) {
  const res = await worker.fetch(
    new Request('https://demo/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        a,
        x,
        code,
        key: keys[i],
        name: 'P' + i,
        ...(code && !['create', 'practice'].includes(a)
          ? { session: load().session, round: load().round }
          : {}),
      }),
    }),
    env,
  )
  return res.json()
}
async function play(...args) {
  const s = await raw(...args)
  assert(!s.error, s.error)
  code = s.code
  return s
}
const load = () =>
  JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data)
const patch = (changes) =>
  db
    .prepare('UPDATE rooms SET data=? WHERE code=?')
    .run(JSON.stringify({ ...load(), ...changes }), code)
const act = (v, i, extra) =>
  play('agent', { step: load().step, v, ...extra }, i)
const seats = () => load().p.map((_, j) => j)
async function open(count, settings) {
  await play('create')
  for (let i = 1; i < count; i++) await play('join', null, i)
  return play('start', { g: 7, settings })
}
const expire = () => patch({ voteDeadline: Date.now() - 1 })
async function ready() {
  for (const i of seats()) await act(true, i)
}

// Retired picks and stale practice URLs cannot bring back a retired race.
const favorites = [22, 16, 12, 15]
const choices = [...favorites, 23, 24]
const additions = [29, 26, 28, 25, 27]
const three = [...additions, 19, 21, 20]
const liveChoices = [...choices, ...three]
const active = [...liveChoices, 8, 17, 7, 10, 13, 11, 9, 18, 14]
const flat = active.filter((k) => !three.includes(k))
await play('create')
await play('join', null, 1)
assert.match((await raw('start', { g: 7 })).error, /four players/)
await open(4)
assert.deepEqual(load().rules.crewList, favorites)
assert.deepEqual(new Set(load().lineup), new Set(favorites))
assert.equal(load().crewRounds, 4)
for (const k of favorites) {
  await open(4, { crewPick: k, crewRounds: 5 })
  assert.equal(load().k, k)
  assert.equal(load().lineup.length, 4)
  assert.deepEqual(new Set(load().lineup), new Set(favorites))
}
await play('practice', { g: 7, tour: true, settings: { crewMix: 3 } })
assert.deepEqual(load().lineup, favorites)

for (let k = 0; k < 7; k++) {
  const brief = await open(4, { crewPick: k, crewRounds: 5 })
  assert.equal(brief.rules.crewPick, -1)
  assert(load().lineup.every((id) => active.includes(id)))
  const solo = await play('practice', {
    g: 7,
    race: k,
    quick: true,
    settings: { crewPick: k },
  })
  assert.equal(solo.phase, 'brief')
  assert(active.includes(solo.k))
}
for (const k of liveChoices) {
  const brief = await open(4, { crewPick: k, crewList: [k] })
  assert.equal(brief.k, k)
  assert.equal(brief.phase, 'brief')
  await ready()
  assert.equal(load().phase, 'play')
}
await open(4, { crewPick: 11, crewRounds: 5 })
patch({ lineup: [11, 19, 5, 13, 8] })
assert.equal((await play('poll')).g, -1)
for (const k of active.filter((k) => !liveChoices.includes(k))) {
  await open(4, { crewMix: 0, crewPick: k, crewList: [k] })
  assert.deepEqual(new Set(load().lineup), new Set(favorites))
}
await open(4, { crewList: [23, 24, 23, 10], crewPick: 24 })
assert.deepEqual(load().lineup, [24, 23])
await play('practice', { g: 7, tour: true, settings: { crewMix: 4 } })
assert.deepEqual(load().lineup, choices)
await play('practice', { g: 7, tour: true, flat: true })
assert.deepEqual(load().lineup, flat)
await play('practice', { g: 7, tour: true })
assert.deepEqual(load().lineup, active)
for (let j = 0; j < choices.length; j++) {
  await act(true)
  expire()
  await play('poll')
}
assert.equal(load().k, 29)
assert(!(await act({ no3d: true })).end)
assert.deepEqual(load().lineup, flat)
assert.equal(load().job, choices.length)
await play('practice', { g: 7, tour: true, settings: { crewMix: 5 } })
assert.deepEqual(load().lineup, additions)
await act({ no3d: true })
assert.deepEqual(load().lineup, choices.slice(0, 5))
assert.equal(load().tour, choices.length)
await play('practice', { g: 7, tour: true, settings: { crewMix: 6 } })
assert.deepEqual(load().lineup, three)
await open(6, { crewPick: 29, crewList: liveChoices })
await act({ no3d: true }, 3)
assert.deepEqual(new Set(load().lineup), new Set(choices))
assert.equal(load().crewRounds, 6)
await open(5, { crewPick: 26, crewList: three })
await act({ no3d: true }, 2)
assert.deepEqual(new Set(load().lineup), new Set(choices))
assert.equal(load().crewRounds, 6)
assert.equal(load().flatOnly, true)
for (const count of [4, 5, 6, 7]) {
  const s = await open(count, { crewPick: 22, crewList: choices })
  assert.equal(new Set(load().lineup).size, 6)
  assert.equal(s.team.length, count)
  assert(Math.abs(s.team.filter(Boolean).length - count / 2) <= 0.5)
  await ready()
  await act({ crew: 1 }, 0)
  assert.equal(load().acts[0], undefined)
  patch({ voteDeadline: Date.now() + 31000 })
  for (const i of seats()) await act({ crew: s.team[i] ? 0 : 1 }, i)
  assert.equal(load().job, 1)
  assert.equal(load().history[0].winner, 0)
  assert.equal(load().knockoutClose, undefined)
  for (let j = 0; j < 10; j++) {
    expire()
    await play('poll')
  }
  assert.equal(load().history.length, 6)
}
// Early victory waits briefly for phones that are still finishing the animation.
await open(4, { crewList: [22] })
await ready()
patch({ voteDeadline: Date.now() + 30000 })
for (const i of [0, 1, 2]) await act({ crew: load().team[i] ? 0 : 1 }, i)
assert(load().knockoutClose && !load().end)
patch({ knockoutClose: Date.now() - 100 })
assert((await play('poll')).end)
assert.equal(load().history[0].winner, 0)
await open(5, { crewPick: 16, crewList: [16] })
const wait = await play('join', null, 5)
assert(wait.waiting && !wait.team && !wait.idleSeats)
await ready()
const live = load()
const trail = [
  [30, 4, 2, 0, 0, 0, 0],
  [120, 9, 2, 0, 0, 0, 0],
]
await raw('live', { trail, step: live.step }, 0)
assert.deepEqual((await raw('live', { step: live.step }, 1)).live[0], trail)
await act({ crew: 99 }, 1)
assert.equal(load().acts[1], undefined)
patch({ voteDeadline: Date.now() + 2700 })
for (const i of seats()) await act({ crew: live.team[i] ? 45 : 80 }, i)
assert.deepEqual(load().wins, [1, 0])
for (const i of seats())
  assert.equal((await play('poll', null, i)).jobSips, live.team[i])
assert.equal((await play('next')).names.length, 6)
console.log(
  'Teams of 4–7, timeouts, 2D fallback, movement, late players and results passed',
)
// Simulated phones with independent browser storage and clocks.
const errors = []
const vc = new VirtualConsole()
for (const type of ['jsdomError', 'error'])
  vc.on(type, (e) => {
    console.log(e)
    errors.push(e)
  })
const html = await (await worker.fetch(new Request('https://demo/'))).text()
function phone(query = '') {
  const { window: w } = new JSDOM(html, {
    url: 'https://demo/' + query,
    pretendToBeVisual: true,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (p, o) => worker.fetch(new Request('https://demo/', o), env)
      w.matchMedia = () => ({ matches: false })
      w.setInterval = () => {}
      w.requestAnimationFrame = () => 0
      w.AbortSignal = AbortSignal
      w.HTMLCanvasElement.prototype.getContext = () => null
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true
      }
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false
        this.dispatchEvent(new w.Event('close'))
      }
    },
  })
  const $ = (q) => w.document.querySelector(q)
  const wait = async () => {
    await w.eval('queue')
    await w.eval('queue')
    assert.equal(errors.length, 0)
  }
  // Move this phone's clock without waiting for it.
  const at = (ms) => {
    w.eval(`gameNow = () => ${ms}`)
    w.agentTick()
  }
  const tap = (text) => {
    const b = [...w.document.querySelectorAll('button')].find(
      (b) => b.textContent.includes(text) && !b.disabled,
    )
    assert(b, text + ' in ' + $('#app').textContent)
    b.click()
  }
  const sync = async () => {
    w.send(w.eval('display') ? 'tv' : 'poll', null, w.eval('r.code'))
    await wait()
  }
  return { w, $, wait, at, tap, sync }
}
const realNow = Date.now
const p = phone('?play=solo&game=minigames')
try {
  const { w, $, wait, tap, at } = p
  await wait()
  assert($('.rushPicker'))
  const options = () =>
    [...$('.rushSelect select').options].map((el) => +el.value)
  assert.deepEqual(options(), liveChoices)
  w.panel('Rules', w.agentRules({ crewPick: 4 }))
  w.crewOptions()
  assert.equal($('#crewPick').value, '-1')
  assert.deepEqual(
    [...$('#crewPick').options].map((el) => +el.value),
    [-1, ...liveChoices],
  )
  assert.deepEqual(
    [...$('#crewPick').options]
      .filter((el) => !el.hidden)
      .map((el) => +el.value),
    [-1, ...favorites],
  )
  assert.equal($('#pickCount').textContent, '4 rounds')
  $('.miniChoices input[value="24"]').click()
  assert.equal($('#pickCount').textContent, '5 rounds')
  $('#crewPick').value = '24'
  $('.miniChoices input[value="24"]').click()
  assert.equal($('#crewPick').value, '-1')
  assert($('#crewPick option[value="24"]').disabled)
  $('.crewTabs button:last-child').click()
  assert(!$('.miniChoices input[value="29"]').closest('.miniChoices').hidden)
  $('.miniChoices input[value="29"]').click()
  assert.equal($('#pickCount').textContent, '5 rounds')
  assert(!$('#crewPick option[value="29"]').disabled)
  w.closeM()
  assert.equal($('.rushPlay button:last-child').textContent, 'Play all 4')
  w.crewPicker('relay')
  assert.equal($('.rushPlay button:last-child').textContent, 'Play all 15')
  w.crewPicker('truck')
  assert($('.rushPlay button').disabled)
  w.eval('start3=()=>true')
  w.crewPicker('truck')
  assert.equal($('.rushSelect select').value, '29')
  assert.equal($('.rushPlay button:last-child').textContent, 'Play all 5')
  tap('Play all 5')
  await wait()
  assert.equal(w.eval('r.crewRounds'), 5)
  assert.equal(w.eval('r.k'), 29)
  w.leaveCrew()
  await wait()
  w.crewPicker('patch')
  assert.equal($('.rushSelect select').value, '22')
  $('[aria-label="Previous game"]').click()
  assert.equal($('.rushSelect select').value, '20')
  assert.equal($('.rushPlay button:last-child').textContent, 'Play all 8')
  $('[aria-label="Next game"]').click()
  assert.equal($('.rushSelect select').value, '22')
  tap('Play all 4')
  await wait()
  assert.equal(w.eval('r.k'), 22)
  assert.equal(w.eval('r.crewRounds'), 4)
  w.leaveCrew()
  await wait()
  w.crewPicker('relay')
  tap('Play all 23')
  await wait()
  for (let j = 0; j < active.length; j++) {
    assert.equal(w.eval('r.k'), active[j])
    assert.equal(w.eval('r.phase'), 'brief')
    tap('Start round')
    await wait()
    assert.equal(w.eval('r.phase'), 'play')
    const run = w.eval('liveRun')
    assert.equal(run.players.filter((p) => p.me).length, 1)
    assert.equal(run.players.filter((p) => p.ghost).length, 0)
    assert.equal(run.crews[0].members.length, 3)
    assert.equal(run.crews[1].members.length, 3)
    const start = run.startAt
    Date.now = () => start + 100
    at(start + 100)
    const canvas = $('.arena')
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 360,
      height: 420,
    })
    const press = (type, x = 155, y = 190) =>
      canvas.dispatchEvent(
        new w.PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          clientX: x,
          clientY: y,
          pointerType: j % 2 ? 'mouse' : 'touch',
        }),
      )
    if (active[j] === 16) {
      press('pointerdown')
      press('pointermove', 235)
      assert(run.input.pull > 0)
      press('pointerup', 235)
      assert.equal(run.input.taps, 0)
      assert.equal(run.input.pull, 0)
    }
    if (active[j] === 22) {
      press('pointerdown', 70, 200)
      press('pointermove', 195, 200)
      press('pointerup', 195, 200)
      w.arcadeStep(run, 0.17)
      const player = run.players[0]
      assert(player.x > 0.99 && player.ready)
      const { x, y } = player.car
      press('pointerdown', x + 108, y)
      press('pointermove', x + 45, y)
      w.arcadeStep(run, 0.2)
      assert(Math.abs(player.x - 0.25) < 0.001)
      press('pointerup', x + 66, y)
      w.arcadeStep(run, 0.25)
      assert(Math.abs(player.x - 0.5) < 0.001)
    }
    press('pointerdown')
    w.crewFrame(canvas)
    press('pointerup')
    w.crewFrame(canvas)
    for (let t = 0.2; t < run.secs + 3; t += 0.08) w.arcadeStep(run, t)
    Date.now = () => start + (run.secs + 3) * 1000
    at(Date.now())
    w.agentFinishRun()
    await wait()
    assert.equal(w.eval('r.history.length'), j + 1)
    assert.equal(w.eval('r.jobSips'), 0)
  }
  assert(w.eval('r.end'))
  assert($('.crewFinish'))
  tap('Play again')
  await wait()
  assert.equal(w.eval('r.crewRounds'), active.length)
  assert.equal(w.eval('r.k'), 22)
  tap('Start round')
  await wait()
  w.leaveCrew()
  await wait()
  w.crewPicker('relay')
  tap('Play now')
  await wait()
  assert.equal(w.eval('r.k'), 11)
  assert.equal(w.eval('r.phase'), 'play')
  console.log(
    'All 23 solo games, 3v3 bot tour, replay, fallback and one-off race passed',
  )
} finally {
  p.w.close()
  Date.now = realNow
}
assert.equal(errors.length, 0)
