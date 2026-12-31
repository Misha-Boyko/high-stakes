import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker from './dist/server/index.js'
import assert from 'node:assert/strict'
let db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_rooms.sql', 'utf8'))
let env = {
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
let code,
  keys = Array.from({ length: 7 }, () => crypto.randomUUID())
async function send(a, x, i = 0, moveIndex) {
  let s = await (
    await worker.fetch(
      new Request('https://demo/', {
        method: 'POST',
        body: JSON.stringify({
          code,
          key: keys[i],
          name: 'test' + i,
          a,
          x,
          moveIndex,
        }),
        headers: { 'content-type': 'application/json' },
      }),
      env,
    )
  ).json()
  assert(!s.error, s.error)
  code = s.code
  return s
}
await send('create')
for (let j = 1; j < 7; j++) await send('join', null, j)
await send('start', { g: 3 })
// A tap checks one chamber. A swap still needs a pair of distinct seats.
const hidden = Array(7).fill(null)
const initial = await send('poll')
for (const action of ['peek', 'show', 'swap']) {
  for (const bad of [
    null,
    [],
    0,
    ['1'],
    [null],
    [-1],
    [7],
    [0.5],
    [1, 1],
    [1, 9],
    [0, 1, 2],
  ]) {
    assert.deepEqual(await send(action, bad), initial)
  }
}
assert.deepEqual(await send('swap', [3]), initial)
assert.deepEqual(await send('show', [1, 2]), initial)
assert.deepEqual(await send('peek', [1, 2]), initial)
assert.deepEqual(await send('pass'), initial)
assert.deepEqual(await send('next'), initial)
assert.deepEqual(await send('rotate', [0]), initial)
assert.deepEqual(await send('double', [0, 2]), initial)
const peeked = await send('peek', [0])
assert.deepEqual(await send('rotate'), peeked)
assert.equal(peeked.credit[0], 4)
assert.equal(peeked.turn, 1)
assert.equal(typeof peeked.private[0], 'boolean')
assert.deepEqual(peeked.private.slice(1), hidden.slice(1))
assert.deepEqual(peeked.public, hidden)
assert.deepEqual((await send('poll', null, 1)).private, hidden)
const publicView = await send('tv')
assert.deepEqual(publicView.public, hidden)
assert(!publicView.known && !publicView.private && !publicView.b)
assert.equal(publicView.log[0], 'test0 · Private peek')
const shown = await send('show', [6], 1)
assert.equal(shown.credit[1], 5)
assert.equal(shown.turn, 2)
assert.equal(typeof shown.public[6], 'boolean')
assert.equal(shown.log[0], 'test1 · Revealed test6')
assert.deepEqual(shown.public.slice(0, 6), hidden.slice(0, 6))
assert.deepEqual((await send('tv')).public, shown.public)
const swapped = await send('swap', [0, 6], 2)
assert.equal(swapped.credit[2], 2)
assert.equal(swapped.turn, 3)
assert.equal(swapped.public[0], shown.public[6])
assert.equal(swapped.public[6], null)
assert.deepEqual(swapped.private, hidden)
const owner = await send('poll')
assert.equal(owner.private[6], peeked.private[0])
assert.equal(owner.private[0], null)
const oneRight = await send('rotate', [], 3, 3)
assert.equal(oneRight.credit[3], 4)
assert.equal(oneRight.turn, 4)
assert.equal(oneRight.public[1], shown.public[6])
assert.equal((await send('poll')).private[0], peeked.private[0])
const twoRight = await send('double', [], 4, 4)
assert.equal(twoRight.credit[4], 3)
assert.equal(twoRight.turn, 5)
assert.equal(twoRight.public[3], shown.public[6])
assert.equal((await send('poll')).private[2], peeked.private[0])
await send('rotate', [], 5)
await send('rotate', [], 6)
const backToHost = await send('poll')
assert.equal(backToHost.turn, 0)
assert.equal(backToHost.log.length, 7)
assert.deepEqual(await send('peek', [0], 0, 0), backToHost)
console.log(
  'Mandatory single moves, private peeks, public reveals, swaps, clockwise rotations and stale taps passed',
)
await send('chat', { to: [2, 4], body: 'abc' })
assert.equal((await send('poll', null, 1)).messages.length, 0)
assert.equal((await send('poll', null, 4)).messages.length, 1)
await send('lobby')
for (let g of [0, 1, 2, 3]) {
  let s = await send('start', { g, contracts: true }),
    tv = await send('tv')
  assert(!tv.secret && !tv.private && !tv.target && !tv.messages)
  if (g === 0) s = await send('reveal')
  if (g === 1) for (let j = 0; j < 7; j++) s = await send('vote', +(j === 0), j)
  if (g === 1) {
    assert(!s.score && !s.leaderboard)
    assert(!(await send('poll')).roundDrinks)
    assert.equal(s.roundDrinks.sips, 1)
    assert.equal(s.voteRounds, 10)
  }
  if (g == 2) for (let j = 0; j < 8; j++) s = await send('spin', null, s.turn)
  if (g == 3) {
    s = await send('peek', [1])
    assert.equal((await send('poll', null, 1)).private[1], null)
    while (!s.end) s = await send('rotate', [], s.turn)
  }
  assert(s.end)
  await send('lobby')
}
// No personal balances are kept. Ties and unanimous answers are neutral.
{
  let current = await send('start', { g: 1, settings: { voteRounds: 5 } })
  for (let round = 1; round <= 5; round++) {
    assert(!current.roundDrinks && !current.score)
    for (let j = 0; j < 7; j++)
      current = await send('vote', round === 1 ? 0 : Number(j < 2), j)
    assert.equal(current.over, round === 5)
    for (let j = 0; j < 7; j++) {
      const result = await send('poll', null, j)
      assert.equal(result.roundDrinks?.sips ?? 0, Number(round > 1 && j >= 2))
      assert(
        !result.tally && !result.leaderboard && !result.score && !result.votes,
      )
    }
    const data = JSON.parse(
      db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
    )
    assert(!data.score && !data.priorPrompts && !data.drinks)
    assert(!(await send('tv')).roundDrinks)
    if (!current.over) current = await send('next')
  }
}
await send('create')
await send('join', null, 1)
await send('join', null, 2)
const challenges = new Set(
  readFileSync('challenges', 'utf8').trim().split(/\r?\n/),
)
let s = await send('start', { g: 2, settings: { spice: 0 } })
const kinds = s.wheelKinds
assert.deepEqual(kinds.filter(Boolean).sort(), ['dare', 'forfeit', 'wild'])
for (const effect of [
  'Safe',
  'Take a sip',
  'Extra pass',
  'Everyone else sips',
  'Next player sips',
])
  assert.equal(kinds[s.wheel.indexOf(effect)], null)
const seen = new Set(s.wheel.filter((t) => challenges.has(t)))
assert.equal(seen.size, 2)
async function spinAt(k) {
  const before = s.wheel
  const kinds = s.wheelKinds
  const player = s.turn
  const random = Math.random
  try {
    Math.random = () => (k + 0.5) / 8
    s = await send('spin', null, s.sharedWheel ? 0 : player)
  } finally {
    Math.random = random
  }
  assert.equal(s.spin.k, k)
  assert.equal(s.spin.player, player)
  assert(s.spin.at > 0 && s.spin.at <= s.serverTime)
  assert.equal(
    !!s.spin.safe,
    s.spin.s === 'Extra pass' && s.spinsLeft < s.names.length,
  )
  assert.deepEqual(s.spin.before, before)
  assert.equal(s.spin.s, before[k])
  assert.deepEqual(s.wheelKinds, kinds)
  assert.equal(new Set(s.wheel).size, 8)
  for (let i = 0; i < 8; i++)
    assert.equal(s.wheel[i] !== before[i], i === k && !!kinds[i])
}
for (let lap = 0; lap < 20; lap++) {
  assert.equal(s.spinsLeft, 8)
  for (const kind of ['dare', 'wild', 'dare', 'wild']) {
    const k = kinds.indexOf(kind)
    await spinAt(k)
    assert(challenges.has(s.wheel[k]))
    if (seen.size < 40) assert(!seen.has(s.wheel[k]))
    seen.add(s.wheel[k])
  }
  await spinAt(kinds.indexOf('forfeit'))
  await spinAt(kinds.indexOf('forfeit'))
  await spinAt(s.wheel.indexOf('Safe'))
  await spinAt(s.wheel.indexOf('Extra pass'))
  assert(s.spin.safe && !s.roundDrinks)
  assert.equal(s.spinsLeft, 0)
  assert(s.end)
  const lastWheel = s.wheel
  s = await send('next')
  assert.deepEqual(s.wheel, lastWheel)
  assert.deepEqual(s.wheelKinds, kinds)
}
assert.equal(seen.size, 40)
// Restore a partially used wheel from the old shrinking layout.
const saved = JSON.parse(
  db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
)
delete saved.wheelKinds
delete saved.spinsLeft
delete saved.lastPass
saved.wheel = [s.wheel[kinds.indexOf('dare')], 'Safe']
db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
  JSON.stringify(saved),
  code,
)
s = await send('poll')
assert(!s.passCost)
assert.equal(s.spinsLeft, 2)
assert.equal(s.wheel.length, 8)
assert.deepEqual((await send('poll', null, 1)).wheel, s.wheel)
s = await send('spin', null, s.turn)
assert.equal(s.spinsLeft, 1)
s = await send('spin', null, s.turn)
assert(s.end)
assert.equal((await send('next')).spinsLeft, 8)
// Migrate an old wheel without carrying a point balance into any new turns.
await send('lobby')
s = await send('start', { g: 2 })
const poor = JSON.parse(
  db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
)
poor.score = [0, 1, 5]
poor.passes = [0, 1, 0]
db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
  JSON.stringify(poor),
  code,
)
s = await send('pass', { cost: 0 })
assert.equal(s.turn, 0)
assert(!s.score)
assert.equal(s.passes[0], 0)
assert.equal(s.lastPass, null)
assert.equal(s.log.length, 0)
const choose = Math.random
try {
  Math.random = () => (s.wheel.indexOf('Safe') + 0.5) / 8
  s = await send('spin')
} finally {
  Math.random = choose
}
const previousSpin = s.spin
s = await send('pass', { cost: 0 }, 1)
assert.equal(s.turn, 2)
assert(!s.score)
assert.deepEqual(s.passes, [0, 0, 0])
assert.deepEqual(s.lastPass, { name: 'test1' })
assert.deepEqual(s.spin, previousSpin)
assert.equal(s.spinsLeft, 7)
assert.equal(s.log[0], 'test1 passed')
// A duplicate from the previous player and a pass without a token are both ignored.
for (const player of [1, 2]) {
  const blocked = await send('pass', null, player)
  for (const field of [
    'turn',
    'score',
    'passes',
    'lastPass',
    'log',
    'spin',
    'spinsLeft',
  ])
    assert.deepEqual(blocked[field], s[field])
}
assert.equal((await send('spin', null, 2)).lastPass, null)
console.log('Limited passes enforce remaining uses and turn ownership')
let dilemmas = readFileSync('questions', 'utf8').trim().split(/\r?\n/)
assert.equal(new Set(dilemmas).size, dilemmas.length)
const dirty = readFileSync('questions-spicy', 'utf8').trim().split(/\r?\n/)
assert.equal(new Set([...dilemmas, ...dirty]).size, 187)
assert(
  [...dilemmas, ...dirty].every(
    (q) =>
      q.split('|').length === 2 && q.split('|').every((x) => x.trim().length),
  ),
)
console.log('40 unique challenges over twenty wheels and 187 dilemmas passed')
// The Humor setting applies to Majority Loses and The Wheel from the next round.
{
  const load = () =>
    JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data)
  const spicyDares = new Set(
    readFileSync('challenges-spicy', 'utf8').trim().split(/\r?\n/),
  )
  await send('lobby')
  for (const [spice, pack] of [
    [0, dilemmas],
    [2, dirty],
  ]) {
    s = await send('start', { g: 1, settings: { spice } })
    const drawn = new Set()
    for (let k = 0; k < pack.length; k++) {
      if (k) {
        s = await send('next')
        if (s.over) {
          s = await post({
            code,
            key: keys[0],
            a: 'replayGame',
            session: s.session,
            round: s.round,
          })
          assert(!s.error, s.error)
        }
      }
      assert(pack.includes(s.q.join('|')))
      drawn.add(s.q.join('|'))
      for (let j = 0; j < 3; j++) await send('vote', 0, j)
    }
    assert.equal(drawn.size, pack.length, 'No repeats before a pack runs out')
    await send('lobby')
  }
  const dares = () =>
    s.wheel.filter((_, k) => ['dare', 'wild'].includes(s.wheelKinds[k]))
  const lap = async () => {
    while (!s.end) s = await send('spin', null, s.turn)
  }
  // Each four-card cycle stays intact even when the host changes humor.
  const penalties = new Map([
    ['SIP TAX', 'Sip Tax'],
    ['PRAISE', 'Compliment Circle'],
    ['MIRROR', 'Mirror'],
    ['DOUBLE', 'Double Trouble'],
  ])
  s = await send('start', { g: 2, settings: { spice: 0 } })
  const slot = s.wheelKinds.indexOf('forfeit')
  for (const [current, next] of [
    [0, 2],
    [2, 0],
    [0, 1],
    [1, 0],
  ]) {
    assert.equal(s.rules.spice, current)
    const drawn = new Set()
    for (let j = 0; j < penalties.size; j++) {
      const card = s.penalty
      drawn.add(card.label)
      assert.equal(card.title, penalties.get(card.label))
      assert.equal(card.text, s.wheel[slot])
      await spinAt(slot)
      const rival = await send('poll', null, s.turn)
      for (const view of [s, rival, await send('tv')]) {
        assert.deepEqual(view.spin.penalty, card)
        assert.equal(view.spin.s, card.text)
        assert.deepEqual(view.penalty, s.penalty)
        assert.notEqual(view.penalty.label, card.label)
        assert(!('penaltyDeck' in view))
      }
    }
    assert.deepEqual(drawn, new Set(penalties.keys()))
    const unplayed = s.penalty
    // The host setting changes now, but replacement prompts still come
    // from the pack selected at the beginning of this round.
    s = await send('rules', { spice: next })
    for (const kind of ['dare', 'wild', 'dare', 'wild']) {
      await spinAt(s.wheelKinds.indexOf(kind))
      if (current === 0) assert(dares().every((t) => challenges.has(t)))
      if (current === 2) assert(dares().every((t) => spicyDares.has(t)))
    }
    assert(s.end)
    s = await send('next')
    assert.deepEqual(s.penalty, unplayed)
    if (next === 0) assert(dares().every((t) => challenges.has(t)))
    if (next === 2) assert(dares().every((t) => spicyDares.has(t)))
  }
  await send('lobby')
  console.log('Four rotating penalties and next-round humor changes passed')
  s = await send('start', { g: 2, settings: { spice: 2 } })
  assert(dares().every((t) => spicyDares.has(t)))
  await lap()
  await send('rules', { spice: 0 })
  s = await send('next')
  assert(
    dares().every((t) => challenges.has(t)),
    'Dirty dares leave a clean board',
  )
  assert.equal(new Set(s.wheel).size, 8)
  for (let k = 0; k < 30; k++) {
    await lap()
    if (k === 0) await send('rules', { spice: 1 })
    s = await send('next')
    assert.equal(new Set(s.wheel).size, 8)
    assert(dares().every((t) => challenges.has(t) || spicyDares.has(t)))
  }
  assert(JSON.stringify(load().deck).length < 1000)
  // A room saved before the packs changed holds text in its deck.
  await send('lobby')
  const old = { ...load(), deck: ['Old|Card'] }
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
    JSON.stringify(old),
    code,
  )
  s = await send('start', { g: 1 })
  assert.equal(s.q.length, 2)
}
console.log('Clean, mixed and dirty humor passed')
// Requests the app never sends get an error status and leave rooms alone.
async function post(body) {
  const res = await worker.fetch(
    new Request('https://demo/', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    }),
    env,
  )
  return { status: res.status, ...(await res.json()) }
}
for (const bad of ['', '{', 'null', '[]', '7', '"poll"'])
  assert.equal((await post(bad)).status, 400, bad)
assert.equal((await post({ a: 'poll', x: 'x'.repeat(20000) })).status, 413)
const revision = () =>
  db.prepare('SELECT rev FROM rooms WHERE code=?').get(code).rev
const rev = revision()
for (const a of ['zzz', undefined, null, {}, 'toString'])
  assert.equal((await post({ a, code, key: keys[0] })).status, 400)
assert.equal(revision(), rev)
const missing = await post({ a: 'poll', code: 'NOPE1', key: keys[0] })
assert.equal(missing.status, 200)
assert.match(missing.error, /expired/)
// A taken room code is drawn again and the first room is left untouched.
{
  const random = Math.random
  const draws = [...Array(10).fill(0.1), ...Array(5).fill(0.9)]
  try {
    Math.random = () => draws.shift() ?? 0.1
    const first = await post({ a: 'create', key: keys[0], name: 'first' })
    const second = await post({ a: 'create', key: keys[1], name: 'second' })
    assert.notEqual(first.code, second.code)
    const kept = await post({ a: 'poll', code: first.code, key: keys[0] })
    assert.deepEqual(kept.names, ['first'])
    // Every draw is taken now, so give up politely.
    const full = await post({ a: 'create', key: keys[2], name: 'third' })
    assert.equal(full.status, 200)
    assert.match(full.error, /Try again/)
  } finally {
    Math.random = random
  }
}
console.log(
  'Malformed requests, unknown actions and room code collisions passed',
)
// Two players on one phone can opt into another pack while keeping the
// quiet penalty slice. Both seats take turns through the same player key.
s = await send('duo')
assert.equal(s.rules.spice, 0)
const quietSlot = s.wheelKinds.indexOf('forfeit')
await spinAt(quietSlot)
assert.equal(s.penalty, null)
assert.equal(s.spin.penalty, null)
s = await send('rules', { spice: 2 })
while (!s.end) await spinAt(s.wheel.indexOf('Safe'))
const quietBoard = s.wheel
s = await send('next')
assert.equal(s.rules.spice, 2)
assert.equal(s.wheel[quietSlot], quietBoard[quietSlot])
for (const kind of ['dare', 'wild']) {
  const k = s.wheelKinds.indexOf(kind)
  assert.notEqual(s.wheel[k], quietBoard[k])
}
await spinAt(quietSlot)
assert.equal(s.penalty, null)
assert.equal(s.spin.penalty, null)
console.log('Shared Wheel clean default and quiet penalties passed')
