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
let session,
  round,
  code,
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
          session: a === 'pause' || a === 'resume' ? session : undefined,
          round: a === 'pause' || a === 'resume' ? round : undefined,
        }),
        headers: { 'content-type': 'application/json' },
      }),
      env,
    )
  ).json()
  assert(!s.error, s.error)
  delete s.serverTime
  session = s.session
  round = s.round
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
const board = () =>
  JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data).b
const expected = board()
const pair = [expected.indexOf(true), expected.indexOf(false)]
expected[pair[0]] = false
expected[pair[1]] = true
const swapped = await send('swap', pair, 2)
assert.deepEqual(board(), expected)
assert.equal(swapped.credit[2], 2)
assert.equal(swapped.turn, 3)
for (const state of [swapped, await send('poll'), await send('tv')]) {
  assert.deepEqual(state.public, hidden)
  assert.deepEqual(state.publicUntil, hidden)
  if (state.private) {
    assert.deepEqual(state.private, hidden)
    assert.deepEqual(state.privateUntil, hidden)
  }
  assert.equal(state.log[0], 'test2 · Secret swap')
  assert.deepEqual(state.activity[0], {
    round: 1,
    name: 'test2',
    text: 'Secret swap · −4 pts',
  })
}
const oneRight = await send('rotate', [], 3, 3)
assert.equal(oneRight.credit[3], 4)
assert.equal(oneRight.turn, 4)
assert.deepEqual(oneRight.public, hidden)
assert.deepEqual((await send('poll')).private, hidden)
const twoRight = await send('double', [], 4, 4)
assert.equal(twoRight.credit[4], 3)
assert.equal(twoRight.turn, 5)
assert.deepEqual(twoRight.public, hidden)
assert.deepEqual((await send('poll')).private, hidden)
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
for (let g of [0, 6, 3]) {
  let s = await send('start', { g, contracts: true }),
    tv = await send('tv')
  assert(!tv.secret && !tv.private && !tv.target && !tv.messages)
  if (g === 0) s = await send('reveal')
  if (g === 6) {
    const guide = s.guide
    s = await send('vote', 0, guide)
    assert.equal(s.total, 1)
    for (let j = 0; j < 7; j++)
      if (j !== guide) s = await send('vote', +(j === (guide + 1) % 7), j)
    assert(!s.score && !s.leaderboard)
    assert(!(await send('poll', null, guide)).roundDrinks)
    assert.equal(
      (await send('poll', null, (guide + 1) % 7)).roundDrinks.sips,
      1,
    )
    assert.equal(s.voteRounds, 5)
  }
  if (g == 3) {
    s = await send('peek', [1])
    assert.equal((await send('poll', null, 1)).private[1], null)
    while (!s.end) s = await send('rotate', [], s.turn)
  }
  assert(s.end)
  await send('lobby')
}
// No personal balances are kept. A matching answer is safe.
{
  let current = await send('start', {
    g: 6,
    settings: { guideSeat: 0, followRounds: 5 },
  })
  for (let round = 1; round <= 5; round++) {
    assert(!current.roundDrinks && !current.score)
    const guide = current.guide
    assert.equal(guide, round - 1)
    await send('vote', 0, guide)
    for (let j = 0; j < 7; j++)
      if (j !== guide)
        current = await send('vote', round === 1 ? 0 : Number(j >= 5), j)
    assert.equal(current.over, round === 5)
    const losers = round === 1 ? [] : [5, 6]
    assert.deepEqual(current.result, { losers })
    assert.deepEqual((await send('tv')).result, { losers })
    assert.deepEqual(current.activity[0], {
      round,
      name: null,
      text: round === 1 ? 'No sips' : 'test5, test6 · 1 sip each',
    })
    for (let j = 0; j < 7; j++) {
      const result = await send('poll', null, j)
      assert.equal(result.roundDrinks?.sips ?? 0, Number(round > 1 && j >= 5))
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
const dilemmas = readFileSync('questions', 'utf8').trim().split(/\r?\n/)
const dirty = readFileSync('questions-spicy', 'utf8').trim().split(/\r?\n/)
const questions = [...dilemmas, ...dirty]
assert(dilemmas.length >= 167 && dirty.length >= 120)
const pairs = new Set()
for (const q of questions) {
  const choices = q.split('|').map((choice) => choice.trim().toLowerCase())
  assert.equal(choices.length, 2, q)
  assert(choices.every(Boolean), q)
  assert.notEqual(choices[0], choices[1], q)
  const pair = choices.sort().join('|')
  assert(!pairs.has(pair), 'Repeated dilemma: ' + q)
  pairs.add(pair)
}
console.log(questions.length + ' dilemmas passed')
{
  let s
  await send('lobby')
  for (const [spice, pack] of [
    [0, dilemmas],
    [2, dirty],
  ]) {
    s = await send('start', { g: 6, settings: { spice } })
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
      await send('vote', 0, s.guide)
      for (let j = 0; j < 3; j++) if (j !== s.guide) await send('vote', 0, j)
    }
    assert.equal(drawn.size, pack.length, 'No repeats before a pack runs out')
    await send('lobby')
  }
}
for (const action of ['start', 'practice', 'pair', 'duo']) {
  for (const g of [1, 2]) {
    const response = await post({ a: action, key: keys[0], code, x: { g } })
    assert.match(response.error, /retired/)
  }
}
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

// A reveal expires even when it moves to another player's chamber.
{
  const originalNow = Date.now
  try {
    await send('create')
    for (let j = 1; j < 7; j++) await send('join', null, j)
    await send('start', { g: 3 })
    // A tap checks one chamber. A swap still needs a pair of distinct seats.
    const hidden = Array(7).fill(null)

    let session, round
    const start = Date.now()
    let offset = 0
    Date.now = () => start + offset
    const peeked = await send('peek', [0])
    assert.equal(peeked.privateUntil[0], start + 3000)
    assert.equal(typeof peeked.private[0], 'boolean')
    assert.deepEqual((await send('poll', null, 1)).privateUntil, hidden)
    assert(!('privateUntil' in (await send('tv'))))
    offset = 200
    const shown = await send('show', [6], 1)
    assert.equal(shown.publicUntil[6], start + 3200)
    assert.equal(typeof shown.public[6], 'boolean')
    assert.deepEqual((await send('tv')).public, shown.public)
    assert(!/Loaded|Clear/.test(JSON.stringify(shown.activity)))
    offset = 400
    const shifted = await send('rotate', [], 2)
    assert.equal(shifted.publicUntil[0], start + 3200)
    assert.equal((await send('poll')).privateUntil[1], start + 3000)
    await send('rotate', [], 3)
    assert.equal((await send('poll')).privateUntil[2], start + 3000)
    assert.equal((await send('tv')).publicUntil[1], start + 3200)
    offset = 1800
    const paused = await send('pause')
    assert.deepEqual(paused.private, hidden)
    assert.deepEqual(paused.public, hidden)
    assert.equal(paused.pausedAt, start + 1800)
    offset = 11800
    const resumed = await send('resume', paused.pausedAt)
    assert.equal(resumed.publicUntil[1], start + 13200)
    assert.equal(resumed.privateUntil[2], start + 13000)
    offset = 12999
    assert.equal((await send('poll')).private[2], peeked.private[0])
    offset = 13000
    assert.deepEqual((await send('poll')).private, hidden)
    assert.equal((await send('tv')).public[1], shown.public[6])
    offset = 13200
    assert.deepEqual((await send('tv')).public, hidden)
    assert.deepEqual((await send('tv')).publicUntil, hidden)
    console.log(
      'Server timers verified after turn, rotation, pause, 2999ms, 3000ms, TV and private screens',
    )
  } finally {
    Date.now = originalNow
  }
}

await send('practice', { g: 3 })
const soloSwap = await send('swap', [1, 2])
assert.deepEqual(soloSwap.ownMove, { line: 'test0 · Secret swap' })
console.log(
  'Secret swap concealed targets from players, TV and practice history',
)
