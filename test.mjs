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
    assert.equal(s.score[0], null)
    assert.equal((await send('poll')).score[0], 2)
    assert.equal(s.score[6], -1)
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
// Spend real round winnings. Exercise the same session and round checks as
// the phones, including a drink that arrives just before the host advances.
{
  let state = await send('start', { g: 1, settings: { voteRounds: 15 } })
  const balance = async (i) => (await send('poll', null, i)).score[i]
  const action = (i, a, x, extra = {}) =>
    post({
      code,
      key: keys[i],
      session: state.session,
      round: state.round,
      a,
      x,
      ...extra,
    })
  const give = (i, to, cost, extra) =>
    action(i, 'giveDrink', { to, cost }, extra)
  const vote = async (count) => {
    for (let i = 0; i < 7; i++) state = await send('vote', +(i < count), i)
    assert(state.end)
  }
  const expireVote = async () => {
    const row = db.prepare('SELECT data FROM rooms WHERE code=?').get(code)
    const timed = { ...JSON.parse(row.data), voteDeadline: Date.now() - 1 }
    db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
      JSON.stringify(timed),
      code,
    )
    state = await send('poll')
    assert(state.end)
  }
  assert.equal(await balance(0), 0)
  await vote(1)
  assert.equal(await balance(0), 2)
  assert.equal(await balance(1), -1)
  assert((await give(1, 0, 1)).error)
  await give(0, 1, 5)
  await give(0, [1, 2, 3, 4], 1)
  assert.equal(await balance(0), 2)
  state = await send('next')
  await give(0, 1, 1)
  assert.equal(await balance(0), 2, 'No spending while voting')
  await vote(2)
  assert.equal(await balance(0), 4)
  assert.equal(await balance(1), 1)
  state = await send('next')
  await vote(2)
  assert.equal(await balance(0), 6)
  assert.equal(await balance(1), 3)
  for (const target of [-1, 0, 7, 1.5, '2', null]) await give(0, target, 1)
  for (const target of [[], [1, 1], [1, 0], [1, 7], [1, '2'], [1, [2]]])
    assert((await give(0, target, 1)).error)
  await give(0, [1, 2], 1, { round: 1 })
  for (const price of [-1, 0, 2, '1', null]) await give(0, 2, price)
  await give(0, 2, 1, { round: 1 })
  await give(0, 2, 1, { session: 'old' })
  await give(0, 2, 1, { round: undefined })
  await give(0, 2, 1, { session: undefined })
  assert.equal(await balance(0), 6)
  const shot = await give(0, 2, 5)
  assert.deepEqual(shot.sentDrink, { to: 2, cost: 5 })
  assert.deepEqual(shot.sentDrinks, [shot.sentDrink])
  assert.equal(await balance(0), 1)
  const offer = { from: 0, cost: 5, round: 3 }
  assert.deepEqual((await send('poll', null, 2)).incomingDrink, offer)
  for (const other of [await send('poll', null, 4), await send('tv')]) {
    assert(!other.drinks && !other.incomingDrink && !other.sentDrink)
    assert.equal(other.score[0], null)
  }
  state = await send('next')
  await vote(3)
  assert.equal(await balance(0), 3)
  assert.equal(await balance(1), 5)
  assert.equal(await balance(2), -1)
  await give(1, 2, 1)
  await action(2, 'clearDrink', 1)
  assert.deepEqual((await send('poll', null, 2)).incomingDrink, offer)
  assert.equal(await balance(1), 5, 'A pending drink cannot be replaced')
  await action(2, 'clearDrink', 3)
  assert(!(await send('poll', null, 2)).incomingDrink)
  assert.equal(
    await balance(2),
    -1,
    'Acknowledging keeps the recipient’s points',
  )
  const sip = await give(1, 3, 1)
  assert.deepEqual(sip.sentDrink, { to: 3, cost: 1 })
  assert.deepEqual(sip.drinkTargets, [0, 2, 4, 5, 6])
  assert.equal(await balance(1), 4)
  await action(3, 'clearDrink', 4)
  assert((await give(1, [4, 3], 1)).error)
  await give(0, 3, 1)
  assert.equal(await balance(1), 4, 'A blocked seat cancels the whole batch')
  assert(!(await send('poll', null, 4)).incomingDrink)
  assert.equal(
    await balance(0),
    3,
    'Acknowledging does not reopen a recipient this round',
  )
  const batch = await give(1, [4, 5], 1)
  assert.deepEqual(
    batch.sentDrinks,
    [3, 4, 5].map((to) => ({ to, cost: 1 })),
  )
  assert.equal(batch.score[1], 2)
  assert.deepEqual(batch.drinkTargets, [0, 2, 6])
  const spent = await give(1, [0, 6], 1)
  assert.equal(spent.score[1], 0)
  assert(!spent.drinkTargets)
  for (const seat of [4, 5]) {
    const friend = await send('poll', null, seat)
    assert.deepEqual(friend.incomingDrink, { from: 1, cost: 1, round: 4 })
    assert.deepEqual(friend.sentDrinks, [])
    assert.equal(friend.score[1], null)
  }
  assert(!(await send('tv')).sentDrinks)
  await action(4, 'clearDrink', 4)
  assert((await send('poll', null, 5)).incomingDrink)
  state = await send('next')
  assert((await send('poll', null, 5)).incomingDrink)
  await action(5, 'clearDrink', 4)
  await vote(7)
  assert.equal(await balance(0), 3, 'Unanimous votes do not pay')
  assert.equal(await balance(6), -4, 'Unanimous votes cost nothing')
  await send('next')
  for (let i = 0; i < 6; i++) await send('vote', i % 2, i)
  await expireVote()
  assert.equal(await balance(0), 3, 'A tie does not pay')
  assert.equal(await balance(1), 0)
  assert.equal(await balance(6), -4)
  // Enough saved points to try two shots, a mixed spend and a duplicate tap.
  for (let i = 0; i < 4; i++) {
    state = await send('next')
    await vote(1)
  }
  assert.equal(await balance(0), 11)
  assert((await give(0, [1, 2], 5)).error)
  const attempts = await Promise.all([give(0, [1, 2], 1), give(0, [1, 2], 1)])
  assert.equal(attempts.filter((s) => !s.error).length, 1)
  assert((await give(0, 3, 5)).error)
  assert.equal(await balance(0), 9)
  state = await send('next')
  await vote(1)
  const single = await give(0, 3, 5)
  assert(!single.drinkTargets)
  assert((await give(0, 4, 5)).error)
  assert((await give(0, [4, 5], 1)).error)
  assert.equal(await balance(0), 6)
  assert.equal(state.round, 11)
  assert.equal(state.voteRounds, 15)
  assert(!state.over && !state.tally)
  assert((await action(1, 'finishMajority')).error)
  assert(
    (await action(0, 'finishMajority', null, { session: undefined })).error,
  )
  assert((await action(0, 'finishMajority', null, { round: undefined })).error)
  assert(!(await action(0, 'finishMajority', null, { round: 10 })).over)
  assert.equal((await action(0, 'replayMajority')).round, 11)
  const early = await action(0, 'finishMajority')
  assert.equal(early.completedRounds, 11)
  assert.deepEqual(early.tally, { shots: 0, sips: 3 })
  assert((await action(1, 'replayMajority')).error)
  assert(
    (await action(0, 'replayMajority', null, { session: undefined })).error,
  )
  assert((await action(0, 'replayMajority', null, { round: undefined })).error)
  const oldSession = state.session
  state = await action(0, 'replayMajority')
  assert.notEqual(state.session, oldSession)
  assert.equal(state.round, 1)
  assert.equal(state.voteRounds, 15)
  assert(!state.end && !state.over && !state.tally && !state.completedRounds)
  assert.equal(state.score[0], 0)
  assert(!(await send('poll', null, 3)).incomingDrink)
  assert(!(await action(0, 'finishMajority')).over)
  for (let i = 0; i < 6; i++) await send('vote', +(i < 2), i)
  await expireVote()
  assert.equal(state.result.missed, 1)
  assert.equal(await balance(0), 2)
  assert.equal(await balance(5), -1)
  assert.equal(await balance(6), 0, 'A missed vote neither wins nor loses')
  state = await send('next')
  await send('vote', 1)
  assert(
    (await action(0, 'finishMajority', null, { session: oldSession })).error,
  )
  const between = await action(0, 'finishMajority')
  assert.equal(between.completedRounds, 1)
  assert.equal(between.voteDeadline, null)
  assert.deepEqual(between.tally, { shots: 0, sips: 1 })
  assert.deepEqual((await send('poll', null, 5)).tally, { shots: 0, sips: 1 })
  assert.deepEqual((await send('poll', null, 6)).tally, { shots: 0, sips: 0 })
  await send('lobby')
  console.log(
    'Majority points, multi-sip privacy, shots, acknowledgements and duplicate protection passed',
  )

  for (const voteRounds of [5, 10, 15, 20, 7]) {
    state = await send('start', { g: 1, settings: { voteRounds } })
    const length = voteRounds === 7 ? 10 : voteRounds
    assert.equal(state.rules.voteRounds, length)
    assert.equal((await send('poll', null, 1)).voteRounds, length)
    for (let round = 1; round <= length; round++) {
      assert.equal(state.round, round)
      await vote(3)
      assert(!state.over && !state.tally)
      if (round === 3) assert((await give(0, 3, 5)).sentDrink)
      if (round === 4) assert((await give(0, 4, 1)).sentDrink)
      if (round === length) assert((await give(1, 5, 1)).sentDrink)
      state = await action(0, 'next')
    }
    assert(state.end && state.over && !state.drinkTargets)
    assert.equal(state.completedRounds, length)
    if (voteRounds === 10) {
      assert.equal(state.score[0], 14)
      assert.deepEqual(state.tally, { shots: 1, sips: 2 })
      const friend = await send('poll', null, 1)
      assert.equal(friend.score[0], null)
      assert.equal(friend.score[1], 19)
      assert.deepEqual(friend.tally, { shots: 1, sips: 4 })
      assert.deepEqual((await send('poll', null, 2)).tally, {
        shots: 2,
        sips: 0,
      })
      const losing = await send('poll', null, 6)
      assert.equal(losing.score[6], -10)
      assert.deepEqual(losing.tally, { shots: 2, sips: 0 })
      const tv = await send('tv')
      assert(tv.over && !tv.tally && tv.score.every((v) => v === null))
      assert((await give(0, 6, 1)).error)
      assert.equal(await balance(0), 14)
      const duplicate = await action(0, 'next')
      assert(duplicate.over)
      assert.equal(duplicate.session, state.session)
      assert.deepEqual(duplicate.tally, state.tally)
      assert(
        (await action(0, 'replayMajority', null, { session: oldSession }))
          .error,
      )
      const replay = await action(0, 'replayMajority')
      assert.equal(replay.round, 1)
      assert.equal(replay.score[0], 0)
      assert((await action(0, 'replayMajority')).error)
    }
    await send('lobby')
  }
  console.log(
    'Majority round limits, private final tallies and host replay passed',
  )
  for (const [rounds, shots, sips] of [
    [1, 0, 1],
    [4, 0, 4],
    [5, 1, 0],
    [6, 1, 1],
    [9, 1, 4],
  ]) {
    state = await send('start', { g: 1, settings: { voteRounds: 10 } })
    for (let j = 0; j < rounds; j++) {
      if (j) state = await send('next')
      await vote(1)
    }
    const winner = await action(0, 'finishMajority')
    const other = await send('poll', null, 1)
    assert.equal(winner.score[0], 2 * rounds)
    assert.equal(other.score[1], -rounds)
    assert.deepEqual(winner.tally, { shots, sips })
    assert.deepEqual(other.tally, winner.tally)
    await send('lobby')
  }
  console.log(
    'Below-zero scores count double without charging for the same points twice',
  )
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
  '+$200',
  '−$100',
  'Extra pass',
  'Jackpot +$400',
  'Swap scores with the next player',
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
    s.spin.cashedIn,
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
  await spinAt(s.wheel.indexOf('+$200'))
  const who = s.turn,
    score = s.score[who]
  await spinAt(s.wheel.indexOf('Extra pass'))
  assert.equal(s.score[who], score + 100)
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
saved.wheel = [s.wheel[kinds.indexOf('dare')], '+$200']
db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
  JSON.stringify(saved),
  code,
)
s = await send('poll')
assert.equal(s.passCost, 50)
assert.equal(s.spinsLeft, 2)
assert.equal(s.wheel.length, 8)
assert.deepEqual((await send('poll', null, 1)).wheel, s.wheel)
s = await send('spin', null, s.turn)
assert.equal(s.spinsLeft, 1)
s = await send('spin', null, s.turn)
assert(s.end)
assert.equal((await send('next')).spinsLeft, 8)
// One player cannot cover the fee. The next can spend exactly their balance.
await send('lobby')
s = await send('start', { g: 2 })
const poor = JSON.parse(
  db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
)
poor.score = [49, 50, 500]
poor.passes = [1, 1, 0]
db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
  JSON.stringify(poor),
  code,
)
s = await send('pass', { cost: 0 })
assert.equal(s.turn, 0)
assert.equal(s.score[0], 49)
assert.equal(s.passes[0], 1)
assert.equal(s.lastPass, null)
assert.equal(s.log.length, 0)
const choose = Math.random
try {
  Math.random = () => (s.wheel.indexOf('+$200') + 0.5) / 8
  s = await send('spin')
} finally {
  Math.random = choose
}
const previousSpin = s.spin
s = await send('pass', { cost: 0 }, 1)
assert.equal(s.turn, 2)
assert.deepEqual(s.score, [249, 0, 500])
assert.deepEqual(s.passes, [1, 0, 0])
assert.deepEqual(s.lastPass, { name: 'test1', cost: 50 })
assert.deepEqual(s.spin, previousSpin)
assert.equal(s.spinsLeft, 7)
assert.equal(s.log[0], 'test1 passed · −$50')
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
console.log('Paid passes enforce the fee, remaining passes, and turn ownership')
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
            a: 'replayMajority',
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
while (!s.end) await spinAt(s.wheel.indexOf('+$200'))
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
