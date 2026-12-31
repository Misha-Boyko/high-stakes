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
// Skip the countdown.
const unlock = () => patch({ voteDeadline: Date.now() + 5000 })
const expire = () => patch({ voteDeadline: Date.now() - 1 })
function solvePanel(k, target) {
  if (k === 4) return [0, 1, 2, 3].flatMap((j) => [j, 4 + target.indexOf(j)])
  if (k === 5) return [0, 1, 2].flatMap((j) => Array(target[j]).fill(j))
  return Array.from({ length: 9 }, (_, j) => target.indexOf(j + 1))
}
const exact = (j) => {
  const { k, targets } = load()
  return k >= 4 ? { taps: solvePanel(k, targets[j]) } : targets[j]
}
async function ready() {
  for (const i of seats()) await act(true, i)
}

// Old roles, accusations and sabotage have no part in the team race.
for (let k = 0; k < 7; k++) {
  const brief = await open(4, { crewPick: k, crewRounds: 1 })
  assert.equal(brief.phase, 'brief')
  assert.equal(brief.k, k)
  assert(!('mole' in brief || 'drillers' in brief || 'targets' in brief))
  await ready()
  assert.equal(load().phase, 'play')
  await act(exact(0), 0)
  assert.equal(load().acts[0], undefined)
  unlock()
  for (const i of seats()) await act(exact(i), i)
  assert.equal(load().phase, 'end')
  assert.deepEqual(load().wins, [0, 0])
}
for (const count of [4, 5, 6, 7]) {
  const s = await open(count, { crewPick: 19, crewRounds: 5 })
  assert.equal(new Set(load().lineup).size, 5)
  assert.equal(s.team.length, count)
  assert(Math.abs(s.team.filter(Boolean).length - count / 2) <= 0.5)
  await act({ no3d: true }, 1)
  assert(load().lineup.every((k) => k < 19))
  assert.equal((await play('poll')).flatOnly, true)
  for (let j = 0; j < 10; j++) {
    expire()
    await play('poll')
  }
  assert.equal(load().history.length, 5)
}
await open(5, { crewPick: 9, crewRounds: 1 })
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
async function perform(p, begin) {
  const { k, target } = p.w.eval('agentRun')
  if (k === 0) {
    p.at(begin + 650 * (target / 100))
    p.$('.agentTrigger').click()
  } else if (k === 1) {
    p.at(begin + 10)
    const start = p.$('.agentTrigger')
    start.dispatchEvent(
      new p.w.MouseEvent('click', { bubbles: true, detail: 1 }),
    )
    assert.equal(p.$('.agentTrigger').textContent, 'Stop')
    p.at(begin + 750)
    start.click()
    assert.equal(p.$('.agentTrigger').textContent, 'Stop')
    assert(!p.$('.agentClock, .agentCount, .jobNo, [role="timer"]'))
    assert.match(p.$('.agentStage').textContent, /Counting/)
    p.at(begin + 10 + target * 1000)
    const stop = p.$('.agentTrigger')
    stop.dispatchEvent(
      new p.w.PointerEvent('pointerdown', {
        pointerType: 'touch',
        button: 0,
        bubbles: true,
      }),
    )
    assert.equal(p.$('.agentStage h3').textContent, 'Stopped')
    stop.click()
  } else if (k >= 4) {
    p.at(begin + 100)
    assert(p.$('.raceIntro'))
    const taps = solvePanel(k, target)
    const keys = [...p.w.document.querySelectorAll('.raceConsole button')]
    assert.equal(p.$('.agentClock').hidden, false)
    assert.equal(p.$('.agentClock b').textContent, '16s')
    if (k === 6) {
      const hint = p.$('.panelFeedback b').textContent
      keys[taps[1]].click()
      assert.match(p.$('.panelFeedback .slipped').textContent, /Slip/)
      assert.equal(p.$('.panelFeedback b').textContent, hint)
    }
    for (const i of taps) {
      const button = p.w.document.querySelectorAll('.agentStage button')[i]
      assert(button && !button.disabled)
      assert.equal(button, keys[i], 'Racing must not remount touch targets')
      button.click()
    }
    await p.wait()
    await p.wait()
    assert.match(p.$('.panelFeedback').textContent, /Panel locked/)
    assert(!p.$('.raceConsole button:enabled'))
    assert(p.w.eval('r.mine && r.progress.some(x=>x<100)'))
    Date.now = () => begin + 2100
    p.at(begin + 2100)
    await p.sync()
    assert(p.$('.raceResults'))
    assert(!p.$('.reveal .crewRow'))
    assert(!p.w.eval('r.history.at(-1).results'))
  } else {
    p.at(begin + 100)
    if (k === 2)
      assert.equal(
        p.w.document.querySelectorAll('.agentDots circle').length,
        target,
      )
    else assert.equal(p.$('.agentCode').textContent, target)
    p.at(begin + 2300)
    assert(!p.$('.agentDots') && !p.$('.agentCode'))
    assert(!p.$('.jobNo, #queueTag'))
    if (k === 3) {
      assert(!p.$('#app').textContent.includes(target))
      p.w.agentKey(target[0])
      assert(await p.w.send('pause'))
      assert(!p.$('.agentCode, .keypad'))
      Date.now = () => begin + 40050
      p.w.eval(`gameNow = () => ${begin + 42300}`)
      p.$('.resumeGame').click()
      await p.wait()
      assert(!p.$('.agentCode, .jobNo'))
      assert.equal(p.$('.agentEntry').textContent, target[0])
    }
    for (const d of String(target).slice(k === 3 ? 1 : 0)) p.w.agentKey(d)
    p.tap('OK')
  }
  await p.wait()
}

const realNow = Date.now
const p = phone('?play=solo&game=minigames')
try {
  const { w, $, wait, tap, at } = p
  await wait()
  assert($('.rushPicker'))
  assert.equal($('.rushSelect select').options.length, 22)
  assert.equal($('.rushPlay button:last-child').textContent, 'Play all 12')
  w.eval('start3=()=>true')
  for (let k = 0; k < 7; k++) {
    w.crewPicker(w.eval(`crewSlugs[${k}]`))
    tap('Play race')
    await wait()
    assert.equal(w.eval('r.k'), k)
    const begin = w.eval('agentRun.startAt')
    Date.now = () => begin + 50
    await perform(p, begin)
    assert(w.eval('r.end'))
    tap('Pick a race')
    await wait()
    assert($('.rushPicker'))
  }
  tap('Play all 15')
  await wait()
  for (let j = 0; j < 15; j++) {
    assert.equal(w.eval('r.k'), j + 7)
    assert.equal(w.eval('r.phase'), 'brief')
    tap('Start race')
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
    const press = (type) =>
      canvas.dispatchEvent(
        new w.PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          clientX: 155,
          clientY: 190,
          pointerType: j % 2 ? 'mouse' : 'touch',
        }),
      )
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
  assert.equal(w.eval('r.crewRounds'), 15)
  assert.equal(w.eval('r.k'), 7)
  tap('Start race')
  await wait()
  w.leaveCrew()
  await wait()
  w.crewPicker('relay')
  tap('Play race')
  await wait()
  assert.equal(w.eval('r.k'), 11)
  assert.equal(w.eval('r.phase'), 'play')
  console.log(
    'All 22 solo games, 3v3 bot tour, replay, pause, hidden timer and one-off race passed',
  )
} finally {
  p.w.close()
  Date.now = realNow
}
assert.equal(errors.length, 0)
