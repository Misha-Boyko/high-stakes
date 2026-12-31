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
      body: JSON.stringify({ a, x, code, key: keys[i], name: 'P' + i }),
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
  return play('start', { g: 6, settings })
}
// Skip the countdown.
const unlock = () => patch({ voteDeadline: Date.now() + 5000 })
const expire = () => patch({ voteDeadline: Date.now() - 1 })
const report = (score) => ({ score, n: score, of: 100, beers: 0 })
async function ready() {
  for (const i of seats()) if (load().acts[i] == null) await act(true, i)
}
// The seat tells which crew is good. A silent crew never finishes.
async function warmUp() {
  unlock()
  for (const i of seats()) await act(report(90), i)
}
async function job(crews = [80, 60], silent) {
  await ready()
  assert.equal(load().phase, 'play')
  unlock()
  for (const i of seats())
    if (load().team[i] !== silent) await act(report(crews[load().team[i]]), i)
  if (silent != null) {
    expire()
    await play('poll')
  }
  assert.equal(load().phase, 'reveal')
}

// Crews, moles and what each phone may know.
for (let n = 1; n < 4; n++) {
  await play('create')
  for (let i = 1; i < n; i++) await play('join', null, i)
  assert((await raw('start', { g: 6 })).error)
}
const moleCounts = new Set()
for (let k = 0; k < 24; k++) {
  const n = 4 + (k % 4)
  await open(n)
  const { team, moles, sureMoles } = load()
  const size = team.filter((t) => t === 0).length
  assert(Math.abs(n - 2 * size) <= 1)
  assert.equal(new Set(moles.map((j) => team[j])).size, moles.length)
  assert.equal(sureMoles, n >= 6)
  if (n >= 6) assert.equal(moles.length, 2)
  else moleCounts.add(moles.length)
}
assert(moleCounts.size > 1, 'Small rooms cannot be sure of a mole')

let s = await open(7)
assert.equal(s.phase, 'warmup')
assert(!('mole' in s), 'No role during the warm-up')
for (const name of ['moles', 'order', 'lineup', 'acts', 'bots'])
  assert(!(name in s), name)
assert.match((await raw('chat', { to: [1], body: 'x' })).error, /out loud/)
assert.equal(new Set(load().lineup).size, 6)
await act(report(100), 0)
assert.deepEqual(load().acts, {}, 'Nobody finishes during the countdown')
await warmUp()
assert.equal(load().phase, 'role')
assert(load().warm.every((w) => w.score === 90))
const { moles, team, lineup } = load()
assert.equal(load().finale, lineup[5], 'The warm-up comes back as the finale')
for (const i of seats())
  assert.equal((await play('poll', null, i)).mole, moles.includes(i))
assert(!('mole' in (await play('tv'))))
await ready()

let r = load()
assert.equal(r.phase, 'next')
assert.equal(r.job, 0)
const mates = seats().filter((j) => team[j] === 0)
const rivals = seats().filter((j) => team[j] === 1)
await ready()
r = load()
assert.equal(r.phase, 'play')

// Live movement. Everyone sees the others, never an old game or a bad trail.
const trail = (n) => [[n, 10, 20, 0, 1, 2 ** 30, -5, 60]]
const live = (i, moves, step = load().step) =>
  raw('live', { step, trail: moves }, i)
const saved = load()
const { rev } = db.prepare('SELECT rev FROM rooms WHERE code=?').get(code)
assert.deepEqual((await live(0, trail(70))).live, {})
assert.deepEqual((await live(1, trail(140))).live, { 0: trail(70) })
for (const bad of [
  null,
  [],
  'x',
  [[1, 2, 3, 4, 5, 6, 7]],
  [[1, 2, 3, 4, 5, 6, 7, 0.5]],
  [[1, 2, 3, 4, 5, 6, 7, 2 ** 31]],
  [[1, 2, 3, 4, 5, 6, 7, '<b>']],
  Array(9).fill(trail(1)[0]),
])
  await live(0, bad)
await live(0, trail(999), load().step - 1)
assert.deepEqual((await live(1, trail(140))).live, { 0: trail(70) })
const [stranger] = [crypto.randomUUID()]
const hostKey = keys[0]
keys[0] = stranger
const watched = await live(0, trail(5))
keys[0] = hostKey
assert.deepEqual(watched.live, { 0: trail(70), 1: trail(140) }, 'A TV watches')
assert.deepEqual(load(), saved, 'Movement never touches the room')
assert.equal(
  db.prepare('SELECT rev FROM rooms WHERE code=?').get(code).rev,
  rev,
)
const room = code
for (const a of ['poll', 'tv', 'join', 'live']) {
  code = room + '~0'
  assert((await raw(a)).error, a + ' cannot open a trail')
}
code = 'NOPE1'
assert.deepEqual((await live(0, trail(5), 0)).live, {})
code = room

// Everyone scores for themselves and a crew gets the average. Silly, late or
// stale reports do not count.
unlock()
for (const bad of [
  null,
  {},
  'abc',
  7,
  { ...report(50), score: 101 },
  { ...report(50), n: -1 },
  { ...report(50), score: 5.5 },
  { ...report(50), beers: 3 },
  { ...report(50), beers: -1 },
  { score: 50, n: 5 },
])
  await act(bad, 0)
assert.deepEqual(load().acts, {})
const { step } = load()
const star = mates[0],
  low = rivals.at(-1)
const own = (i) => (i === star ? 95 : i === low ? 10 : team[i] ? 40 : 70)
for (const i of seats())
  await act({ ...report(own(i)), beers: i === low ? 2 : 0 }, i)
await play('agent', { step, v: report(100) }, star)
r = load()
assert.equal(r.phase, 'reveal')
const mean = (list) =>
  Math.round(list.reduce((sum, i) => sum + own(i), 0) / list.length)
assert.deepEqual(r.history[0].gains, [mean(mates), mean(rivals)])
assert.deepEqual(r.points, seats().map(own))
// The losers drink and the worst run drinks again. The top score and the beers
// grabbed on the way turn into sips to give.
let { drinks } = r.history[0]
assert.equal(drinks.loser, 1)
assert.deepEqual([drinks.worst, drinks.stars], [[low], [star]])
for (const i of seats()) {
  assert.equal(drinks.sips[i], i === low ? 2 : team[i], 'Seat ' + i)
  assert.equal(r.stash[i], i === low || i === star ? 2 : 0)
}
await ready()
assert.equal(load().phase, 'drink')
for (const bad of [
  { give: low, left: 1 },
  { give: star, left: 2 },
  { give: 99, left: 2 },
  { give: '1', left: 2 },
  { give: null, left: 2 },
])
  await act(bad, star)
await act({ give: star, left: 0 }, mates[1])
assert.deepEqual(load().stash, r.stash, 'No bad gift goes through')
await act({ give: low, left: 2 }, star)
await act({ give: low, left: 2 }, star)
assert.equal(load().stash[star], 1, 'A repeat never pours twice')
;({ drinks } = load().history[0])
assert.deepEqual(drinks.given, [[star, low]])
assert.equal(drinks.sips[low], 3)
await ready()
assert.equal(load().phase, 'next')
assert.equal(load().stash[star], 1, 'Sips keep until later')
assert.deepEqual(
  (await live(1, trail(3))).live,
  {},
  'No movement outside a game',
)

// Two missed jobs mark a phone as away. It stops costing its crew anything.
const skip = async () => {
  for (let k = 0; k < 3 && ['reveal', 'drink'].includes(load().phase); k++) {
    expire()
    await play('poll')
  }
}
await job([80, 60], 1)
assert.deepEqual(load().history.at(-1).gains, [80, 0])
await skip()
await job([80, 60], 1)
assert.equal((await play('poll')).away.length, rivals.length)
for (const i of mates) await act(true, i)
for (const i of mates) await act(true, i)
assert.equal(load().job, 3, 'Nobody waits for a dead phone')
patch({ idle: seats().map(() => 0) })
await job([50, 50])
;({ drinks } = load().history.at(-1))
assert.equal(drinks.loser, -1)
assert(
  drinks.sips.every((n) => n === 0),
  'A dead heat costs nobody a sip',
)
await skip()
await job()
await skip()
await job([100, 90])
assert.deepEqual(
  load().history.at(-1).gains,
  [200, 180],
  'The finale is double',
)
assert.equal(load().history.at(-1).drinks.sips[rivals[0]], 2)
assert.deepEqual(
  load().history.map((h) => h.k),
  lineup,
)
await ready()
await ready()
assert.equal(load().phase, 'accuse')

// Payouts.
async function verdict(depth, votes) {
  patch({
    depth,
    points: seats().map(() => 0),
    phase: 'accuse',
    end: false,
    acts: {},
    score: seats().map(() => 0),
  })
  patch({ voteDeadline: Date.now() + 5000, idle: seats().map(() => 0) })
  for (const i of seats()) await act(votes(i), i)
  const out = load()
  assert(out.end)
  assert.deepEqual(out.score, out.result.pay)
  return out.result
}
const moleOf = (i) => moles.find((j) => team[j] === team[i])
const loyalMate = (i) =>
  seats().find((j) => team[j] === team[i] && j !== i && j !== moleOf(i))
let result = await verdict([400, 300], (i) =>
  i === moleOf(i) ? loyalMate(i) : moleOf(i),
)
assert.equal(result.winner, 0)
assert.deepEqual([...result.caught].sort(), [...moles].sort())
for (const i of seats())
  assert.equal(
    result.pay[i],
    moles.includes(i) ? 0 : team[i] ? 200 : 400,
    'Seat ' + i,
  )
result = await verdict([400, 300], loyalMate)
assert.deepEqual(result.caught, [])
assert.equal(result.pay[moles.find((j) => team[j] === 1)], 600)
assert.equal(result.pay[moles.find((j) => team[j] === 0)], 0)
const total = (t) =>
  result.pay.reduce((sum, v, j) => sum + (team[j] === t ? v : 0), 0)
assert.equal(total(0), 200 * (mates.length - 1), 'A wrong name moves $100')
result = await verdict([300, 300], (i) =>
  i === moleOf(i) ? loyalMate(i) : moleOf(i),
)
assert.equal(result.winner, -1)
// No self votes, no rivals, and no "nobody" when a mole is certain.
patch({ phase: 'accuse', end: false, acts: {} })
for (const bad of [-1, 0, team.findIndex((t) => t !== team[0]), 99, '1', null])
  await act(bad, 0)
assert.deepEqual(load().acts, {})
patch({ sureMoles: false, moles: [] })
result = await verdict([0, 1], () => -1)
assert(result.pay.every((v, j) => v === (team[j] ? 400 : 200)))
// The top three get paid, whoever they are. Equal points share a place.
patch({
  phase: 'accuse',
  end: false,
  acts: {},
  voteDeadline: Date.now() + 5000,
})
patch({ points: [50, 90, 90, 70, 10, 0, 0], score: seats().map(() => 0) })
for (const i of seats()) await act(-1, i)
{
  const plain = (i) => (team[i] ? 400 : 200)
  const extra = load().result.pay.map((v, i) => v - plain(i))
  assert.deepEqual(extra, [0, 300, 300, 100, 0, 0, 0])
}
// Getting caught costs three sips and getting fooled two.
patch({ sureMoles: true, moles })
result = await verdict([400, 300], (i) =>
  i === moleOf(i) || team[i] ? loyalMate(i) : moleOf(i),
)
for (const i of seats())
  assert.equal(
    result.sips[i],
    moles.includes(i) ? (team[i] ? 0 : 3) : team[i] ? 2 : 0,
  )
const after = await play('next')
const second = load().lineup
assert(lineup.includes(8), 'A first match has Split the Steak')
for (const list of [lineup, second]) {
  assert(list.includes(6), 'Every match has Hot Potato')
  assert.equal(list.filter((k) => k > 15).length, 2, 'Two duels')
  assert.equal(list.filter((k) => k === 8 || k === 12).length, 1, 'One cut')
}
const shown = new Set([...lineup, ...second])
assert.equal(shown.size, 10, 'A rematch repeats Hot Potato and the finale')
assert.equal(after.phase, 'warmup')
assert.equal(after.history.length, 0)
assert.deepEqual(after.score, result.pay, 'Money carries over')

// With nobody touching a phone, the clock alone reaches the end.
await open(4)
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await play(k % 2 ? 'poll' : 'tv')
}
assert(load().end)
// Drinks can be turned off, and then nothing mentions them.
await open(4, { agentDrinks: 0 })
await warmUp()
await ready()
await job()
assert.equal(load().history[0].drinks, null)
await ready()
assert.equal(load().phase, 'next')
assert(load().stash.every((n) => n === 0))
// With moles off it is only the games: no warm-up, roles or accusing.
s = await open(6, { mole: 0 })
assert.equal(s.phase, 'next')
assert(!('mole' in s) && !s.moleOn)
assert.deepEqual(load().moles, [])
const phases = new Set()
for (let k = 0; k < 40 && !load().end; k++) {
  phases.add(load().phase)
  if (load().phase === 'play') {
    unlock()
    for (const i of seats()) await act(report(load().team[i] ? 40 : 90), i)
    assert.equal(load().history.at(-1).drinks.loser, 1)
  } else await ready()
}
assert.deepEqual([...phases], ['next', 'play', 'reveal', 'drink'])
assert.deepEqual(
  load().result.pay,
  load().team.map((t) => (t ? 0 : 500)),
)
assert(load().result.sips.every((n) => n === 0))
console.log('Double Agent crews, secrets, scoring, payouts and timeouts passed')

// Real phones, driven by hand.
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
const solo = phone('?play=solo')
solo.$('.tile-6').click()
solo.tap('Full match')
await solo.wait()
const real = Date.now
const settings = () => solo.w.eval('r')
// Play the running game to the end on this phone, at any speed we like.
async function perform(p, tapping = false) {
  const { startAt, secs, id } = p.w.eval('agentRun')
  const canvas = p.$('.arena')
  assert(canvas && p.$('.arenaHint').textContent)
  p.at(startAt - 1500)
  Date.now = () => startAt + (secs + 2.7) * 1000
  for (let t = 0; t < secs + 2.6; t += 0.1) {
    p.w.eval(`gameNow = () => ${startAt + t * 1000}`)
    if (tapping)
      canvas.dispatchEvent(
        new p.w.MouseEvent('pointerdown', { bubbles: true, clientX: 9 }),
      )
    p.w.agentFrame()
  }
  await p.wait()
  Date.now = real
  assert.notEqual(
    p.w.eval("r.session + '.' + r.step"),
    id,
    'The result arrived',
  )
}
// On a keyboard, letting go of jump must not stop the run.
{
  const { w } = solo
  w.eval('realNow = gameNow; gameNow = () => agentRun.startAt + 1000')
  const press = (type, key) =>
    w.document.dispatchEvent(new w.KeyboardEvent(type, { key, bubbles: true }))
  press('keydown', 'w')
  press('keydown', ' ')
  press('keyup', ' ')
  assert.equal(w.eval('agentRun.input.stick?.y'), 1, 'Still running')
  assert.equal(w.eval('agentRun.input.taps'), 1)
  press('keyup', 'w')
  assert.equal(w.eval('agentRun.input.stick'), null)
  w.eval('agentRun.input.taps = 0; gameNow = realNow')
}
await perform(solo, true)
assert.equal(settings().phase, 'role')
assert(!/Mole|Loyal/.test(solo.$('#app').textContent), 'The role starts hidden')
solo.$('.agentCard').click()
assert(solo.$('.agentRole'))
solo.tap('I know my role')
await solo.wait()
const seen = new Set()
for (let guard = 0; guard < 60 && !solo.w.eval('r.end'); guard++) {
  const { phase } = settings()
  seen.add(phase)
  if (phase === 'play') {
    await perform(solo, guard % 2 === 0)
    const { results } = settings().history.at(-1)
    assert(results.every((x) => x.n != null && x.beers != null))
    continue
  }
  if (phase === 'next') {
    assert(solo.$('.arena.demo'))
    solo.tap('Ready')
  } else if (phase === 'accuse') solo.$('.agentList button').click()
  else {
    if (phase === 'reveal')
      assert.equal(solo.w.document.querySelectorAll('.ladder .rung').length, 7)
    else {
      const mine = settings().stash[0]
      if (mine) {
        solo.$('.giveOut button').click()
        await solo.wait()
        assert.equal(settings().stash[0], mine - 1)
      }
      const { sips } = settings().history.at(-1).drinks
      assert.equal(
        solo.w.document.querySelectorAll('.glass').length,
        sips.filter((n) => n).length,
        'Every screen names everybody who drinks',
      )
    }
    assert(!solo.$('.game .primary'), 'Nobody has to press a button')
    solo.$('.skip').click()
  }
  await solo.wait()
}
assert(solo.w.eval('r.end'))
assert(seen.has('drink'))
assert.equal(solo.w.document.querySelectorAll('.unmasked').length, 2)
assert(solo.$('.finish .primary'))
solo.w.help(6)
assert.equal(solo.w.document.querySelectorAll('#modal .step').length, 3)

// Four phones and a TV, playing the same live game.
const party = Array.from({ length: 4 }, () => phone())
const [host, ana] = party
for (const [i, p] of party.entries()) {
  p.w.localStorage.nick = ['<b>Al</b>', 'Ana', 'Ben', 'Cy'][i]
  await p.w.send(i ? 'join' : 'create', null, host.w.eval('r?.code'))
}
await host.sync()
host.$('.tile-6').click()
for (const id of ['talkSeconds', 'agentDrinks', 'mole'])
  assert(host.$('#' + id))
host.$('#applyRules').click()
await host.wait()
code = host.w.eval('r.code')
const tv = phone('?tv=' + code)
await tv.wait()
const all = [...party, tv]
await Promise.all(party.map((p) => p.sync()))
assert(!host.$('#chat'))
const stage = ana.$('.arena')
{
  // Same seed, same clock. Ana drags or taps, and everybody sees it happen.
  const { startAt, secs } = ana.w.eval('agentRun')
  for (const p of all) assert.equal(p.w.eval('agentRun.startAt'), startAt)
  for (let t = 0; t < secs + 1.4; t += 0.1) {
    Date.now = () => startAt + t * 1000
    for (const p of all) {
      p.w.eval(
        `gameNow = () => ${startAt + t * 1000}; liveAt = 0; r.mine = true`,
      )
      p.w.agentFrame()
    }
    if (Math.round(t * 10) % 5 === 0)
      stage.dispatchEvent(
        new ana.w.MouseEvent('pointerdown', { bubbles: true, clientX: 9 }),
      )
    if (Math.round(t * 10) % 2 === 0)
      for (const p of all) await p.w.agentShare()
  }
  Date.now = real
  const views = all.map((p) =>
    p.w.eval('[0, 1].map((t) => arcadeCrew(agentRun, t)).join()'),
  )
  assert.equal(
    new Set(views).size,
    1,
    'Every screen agrees: ' + views.join(' | '),
  )
  assert(tv.w.eval('agentRun.players.every((p) => p.seen)'))
  assert(host.w.eval('agentRun.players.filter((p) => p.seen).length === 3'))
  for (const p of all) p.w.eval('r.mine = display ? undefined : null')
  const { step } = load()
  assert(all.every((p) => p.w.eval('r.step') === step))
}
await host.sync()
await ana.sync()
assert.equal(ana.$('.arena'), stage, 'A poll never rebuilds a running game')
for (const phase of ['role', 'next', 'play', 'reveal', 'drink']) {
  expire()
  await tv.sync()
  await Promise.all(party.map((p) => p.sync()))
  if (phase === 'next') {
    ana.tap('Check my role')
    assert(ana.$('#modal .agentRole'))
  }
  assert.equal(host.w.eval('r.phase'), phase)
  assert(!ana.$('#app').innerHTML.includes('<b>Al</b>'))
  assert(!tv.$('.game button'))
  if (phase === 'play') {
    assert(!ana.$('#modal').open, 'A game closes the role')
    for (const [p, rows] of [
      [ana, 4],
      [tv, 4],
    ]) {
      p.w.agentTick()
      assert.equal(p.w.document.querySelectorAll('.liveBoard li').length, rows)
    }
  }
}
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await tv.sync()
}
await Promise.all(party.map((p) => p.sync()))
assert(tv.$('.unmasked') && ana.$('.unmasked') && ana.$('#chat'))
for (const p of [...all, solo]) p.w.close()
console.log('Double Agent phones played live, kept roles hidden and finished')
process.exit(0)
