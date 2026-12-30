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
const seats = [0, 1, 2, 3, 4, 5, 6],
  players = Array.from({ length: 8 }, () => crypto.randomUUID())
let code,
  session,
  round,
  requests = 0,
  errors = 0
async function play(i, a, x, moveIndex) {
  requests++
  let res = await worker.fetch(
    new Request('https://demo/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        a,
        x,
        moveIndex,
        code,
        session,
        round,
        key: players[i],
        name: 'P' + i,
      }),
    }),
    env,
  )
  let info = await res.json()
  if (info.error && !x?.negativeTest) {
    errors++
    console.log(i, a, info.error)
  }
  return info
}
async function all(fn) {
  let done = await Promise.all(seats.map(fn))
  for (let i of seats) if (done[i].error) done[i] = await fn(i)
  return done
}
async function check() {
  const tv = await play(7, 'tv')
  for (let name of [
    'msg',
    'messages',
    'word',
    'secret',
    'hint',
    'cat',
    'spies',
    'rules',
    'spy',
    'curse',
    'target',
    'b',
    'known',
    'private',
    'participants',
    'answers',
    'answered',
    'guesses',
    'cueDeck',
    'votes',
    'voted',
  ])
    assert(!(name in tv))
  let clients = await all((i) => play(i, 'poll'))
  for (let x of clients) {
    for (let m of x.messages) assert(m.to.includes(x.me))
    if (x.g === 1) assert(x.score.every((v, j) => j === x.me || v === null))
    assert.equal(x.round, tv.round)
    assert.equal(x.turn, tv.turn)
    assert.equal(x.end, tv.end)
  }
  return { tv, clients }
}
let s = await play(0, 'create')
code = s.code
for (let i = 1; i < 7; i++) await play(i, 'join')
for (let g of [0, 1, 2, 3, 4]) {
  if (g === 0) {
    assert((await play(1, 'rules', { imposters: 3, negativeTest: true })).error)
    await play(0, 'rules', {
      imposters: 2,
      hint: true,
      categories: ['Sports', 'Nature'],
    })
  }
  s = await play(0, 'start', { g, contracts: true })
  let starters = [],
    turns = seats.map(() => 0),
    scores = new Set(),
    roundSizes = []
  session = s.session
  for (let k = 1; k <= 5; k++) {
    if (k > 1) s = await play(0, 'next')
    let len = 0
    round = s.round
    assert.equal(k, s.round)
    starters.push(s.turn)
    if (g === 0) {
      const { clients, tv } = await check()
      const insiders = clients.filter((c) => c.secret === 'Imposter')
      assert.equal(insiders.length, 2)
      assert(clients.slice(1).every((c) => !c.rules))
      assert(clients.every((c) => !c.spies && !c.cat && !c.clues && !c.word))
      assert.equal(new Set(clients.map((c) => c.secret)).size, 2)
      assert(
        insiders.every((c) =>
          k === 1 ? ['Sports', 'Nature'].includes(c.hint) : !c.hint,
        ),
      )
      assert((await play(1, 'reveal', { negativeTest: true })).error)
      if (k === 1) await play(0, 'rules', { hint: false })
      const after = await play(0, 'reveal')
      assert.deepEqual(
        [...after.result.spies].sort(),
        insiders.map((c) => c.me),
      )
      scores.add(after.result.word)
      assert.equal(scores.size, k)
    } else if (g === 4) {
      scores.add(s.cue)
      assert.equal(scores.size, k)
      assert(
        (await play(1, 'chat', { to: [0], body: 'no', negativeTest: true }))
          .error,
      )
      await play(0, 'answer', 'moon')
      const { clients, tv } = await check()
      assert.equal(tv.total, 1)
      assert.equal(tv.result, null)
      assert(
        clients
          .slice(1)
          .every((c) => !c.answers && c.answered == null && c.result == null),
      )
      const words = ['moon', 'moon', 'sky', 'sky', 'sky', 'cloud', 'star']
      for (const i of seats.slice(1)) await play(i, 'answer', words[i])
      const after = await check()
      assert.deepEqual(after.tv.score, [k, k, 0, 0, 0, 0, 0])
      assert(after.clients.every((c) => c.end && c.answered === words[c.me]))
      await play(1, 'chat', { to: [0], body: 'Close one!', session })
    } else {
      await play(1, 'chat', { to: [0, 4], body: 'group ' + k, session })
      await play(6, 'chat', { to: [5], body: 'hey ' + k, session })
      const { clients } = await check()
      assert.equal(clients[0].messages.length, k)
      assert.equal(clients[2].messages.length, 0)
      assert.equal(clients[3].messages.length, 0)
    }
    if (g === 1) {
      scores.add(s.q.join('|'))
      await all((i) => play(i, 'vote', i < k ? 1 : 0))
    }
    if (g === 2) {
      for (let j = 0; j < 8; j++) {
        turns[s.turn]++
        s = await play(s.turn, 'spin')
        len++
      }
    }
    if (g === 3) {
      let i = s.turn
      turns[i]++
      s = await play(i, 'peek', [i])
      assert.equal(typeof s.private[i], 'boolean')
      len++
      const { clients } = await check()
      assert(
        clients.every((x) => x.me === i || x.private.every((z) => z === null)),
      )
      while (!s.end && len < 40) {
        i = s.turn
        turns[i]++
        let c = s.credit[i]
        let a =
          c >= 4 && k === 1
            ? 'swap'
            : c >= 3 && k === 2
              ? 'double'
              : c >= 2 && k !== 3
                ? 'rotate'
                : 'show'
        const targets =
          a === 'swap' ? [i, (i + 2) % 7] : a === 'show' ? [i] : []
        s = await play(i, a, targets)
        assert.equal(s.log.length, len + 1)
        len++
      }
    }
    let { tv } = await check()
    assert(tv.end)
    if (g === 3) assert.equal(tv.result.hits.length, 2)
    if (g === 1) assert.equal(scores.size, k)
    if (g === 0) assert(tv.result.spies.length === 2)
    roundSizes.push(len)
  }
  if (g === 2) assert(Math.max(...turns) - Math.min(...turns) <= 1)
  console.log({ g, roundSizes, starters, turns, errors })
  await play(0, 'lobby')
  round = session = undefined
}
console.log('done', requests, errors)
assert.equal(errors, 0)

// Imposter rooms start with one phone per person. A change in dealing mode
// takes effect only when the leader deals again.
function concealed(info) {
  for (const field of [
    'secret',
    'hint',
    'target',
    'cat',
    'word',
    'spies',
    'rules',
    'p',
    'spy',
  ])
    assert(!(field in info), field + ' visible')
}
s = await play(0, 'create', { imposter: true })
code = s.code
assert.equal(s.imposterLobby, true)
assert(!('solo' in s))
assert.equal(s.humans, 1)
assert.equal(s.rules.passPlay, false)
assert.equal(s.rules.players, 7)
assert((await play(0, 'start', { g: 0, negativeTest: true })).error)
for (const action of ['add', 'bot', 'solo', 'remove'])
  assert((await play(0, action, { negativeTest: true })).error)
for (const i of [1, 2]) await play(i, 'join')
s = await play(0, 'poll')
assert.equal(s.humans, 3)
assert.equal(s.rules.players, 3)
s = await play(0, 'start', { g: 0 })
assert.deepEqual(s.names, ['P0', 'P1', 'P2'])
assert.equal(s.passPlay, false)
assert.equal(s.humans, 3)
assert(!('bots' in s))
session = s.session
round = s.round
const cards = await Promise.all([0, 1, 2].map((i) => play(i, 'poll')))
assert.deepEqual(
  cards.map((t) => t.me),
  [0, 1, 2],
)
assert.equal(cards.filter((t) => t.secret === 'Imposter').length, 1)
assert.equal(cards.filter((t) => t.hint).length, 1)
concealed(await play(7, 'tv'))
assert((await play(1, 'rules', { passPlay: true, negativeTest: true })).error)
s = await play(0, 'rules', { passPlay: true, players: 6, imposters: 2 })
assert.equal(s.passPlay, false)
assert.equal(s.rules.passPlay, true)
assert.equal(s.names.length, 3)
assert.equal((await play(1, 'poll')).secret, cards[1].secret)
s = await play(0, 'reveal')
s = await play(0, 'next')
round = s.round
assert.equal(s.passPlay, true)
assert.equal(s.humans, 3)
assert.equal(s.names.length, 6)
assert.deepEqual(s.names.slice(0, 3), ['P0', 'P1', 'P2'])
assert.equal((await play(0, 'reveal')).end, false)
assert((await play(1, 'passCard', { negativeTest: true })).error)
s = await play(0, 'rules', { passPlay: false, players: 3 })
assert.equal(s.passPlay, true)
const sequence = []
for (let i = 0; i < 6; i++) {
  assert.equal(s.cursor, i)
  sequence.push(s.secret)
  for (const v of [1, 2, 7]) {
    const info = await play(v, v === 7 ? 'tv' : 'poll')
    concealed(info)
    assert.equal(info.names.length, 6)
    assert.equal(info.humans, 3)
  }
  s = await play(0, 'passCard', i)
  assert.equal(s.cursor, i + 1)
  assert.equal((await play(0, 'passCard', i)).cursor, i + 1)
}
assert(!('secret' in s))
assert.equal(sequence.filter((v) => v === 'Imposter').length, 2)
s = await play(0, 'reveal')
assert(s.end)
assert.deepEqual(
  s.result.spies.slice().sort(),
  sequence.flatMap((v, i) => (v === 'Imposter' ? [i] : [])),
)
s = await play(0, 'next')
round = s.round
assert.equal(s.passPlay, false)
assert.deepEqual(s.names, ['P0', 'P1', 'P2'])
assert((await play(2, 'poll')).secret)
s = await play(0, 'lobby')
assert.equal(s.imposterLobby, false)
session = round = undefined

for (const phones of [1, 2]) {
  s = await play(0, 'create', { imposter: true })
  code = s.code
  if (phones === 2) await play(1, 'join')
  s = await play(0, 'start', {
    g: 0,
    settings: { passPlay: true, players: 4, imposters: 2 },
  })
  assert.equal(s.passPlay, true)
  assert.equal(s.humans, phones)
  assert.equal(s.names.length, 4)
  session = s.session
  round = s.round
  for (let j = 0; j < 4; j++) s = await play(0, 'passCard', j)
  await play(0, 'reveal')
  s = await play(0, 'next', { settings: { passPlay: false } })
  assert.equal(s.g, -1)
  assert.equal(s.code, code)
  assert.equal(s.imposterLobby, true)
  assert.equal(s.rules.passPlay, false)
  assert.equal(s.names.length, phones)
  assert.equal(s.humans, phones)
  assert(!s.result && !s.secret && !s.hint)
  session = round = undefined
  for (let k = phones; k < 4; k++) await play(k, 'join')
  s = await play(0, 'start', { g: 0, settings: { passPlay: true, players: 3 } })
  assert.equal(s.names.length, 4)
  assert.equal(s.rules.players, 4)
  s = await play(0, 'lobby', { imposter: true })
  assert.equal(s.imposterLobby, true)
  assert.equal(s.humans, 4)
}
assert.equal(errors, 0)
console.log(
  'Imposter private deals, leader-only pass mode, offline seats, deferred settings and lobby transitions passed',
  requests,
  'requests',
)

// Two friends can play on a single phone or on separate devices.
for (const shared of [true, false]) {
  round = session = undefined
  s = await play(0, shared ? 'duo' : 'create')
  code = s.code
  if (shared) {
    assert.deepEqual(s.names, ['Player 1', 'Player 2'])
    assert.equal(s.sharedWheel, true)
    for (const action of ['join', 'poll', 'tv', 'spin'])
      assert((await play(1, action, { negativeTest: true })).error)
    assert(
      (await play(0, 'chat', { to: [1], body: 'test', negativeTest: true }))
        .error,
    )
  } else {
    await play(1, 'join')
    for (const g of [0, 1])
      assert((await play(0, 'start', { g, negativeTest: true })).error)
    s = await play(0, 'start', { g: 2 })
    assert.equal((await play(1, 'spin')).wheel.length, 8)
  }
  assert.equal(s.g, 2)
  assert(!('bots' in s || 'solo' in s || 'replyDue' in s))
  session = s.session
  const wheelKinds = s.wheelKinds
  for (let lap = 1; lap <= 8; lap++) {
    round = s.round
    assert.equal(round, lap)
    assert.deepEqual(s.wheelKinds, wheelKinds)
    assert.equal(s.passCost, 1)
    assert.equal(s.lastPass, null)
    if (lap === 1) {
      s = await play(0, 'pass')
      assert.equal(s.turn, 1)
      assert.deepEqual(s.score, [0, 1])
      assert.deepEqual(s.passes, [0, 1])
      assert.deepEqual(s.lastPass, { name: s.names[0], cost: 1 })
      if (!shared) {
        const watching = await play(7, 'tv')
        assert.deepEqual(watching.lastPass, s.lastPass)
        assert.deepEqual(watching.score, s.score)
      }
    }
    assert.equal(s.spinsLeft, 8)
    for (let j = 0; j < 8; j++) {
      const prev = s.turn
      s = await play(shared ? 0 : prev, 'spin')
      assert.equal(s.spin.name, s.names[prev])
      assert.equal(s.spin.player, prev)
      assert.equal(s.lastPass, null)
      if (!shared && lap === 1) {
        for (const viewer of [
          await play(7, 'tv'),
          await play(s.turn, 'poll'),
        ]) {
          assert.deepEqual(viewer.spin, s.spin)
          assert.equal(viewer.passCost, 1)
          assert(viewer.serverTime >= viewer.spin.at)
        }
      }
      assert.equal(s.turn, 1 - prev)
      if (shared) assert.equal(s.me, s.turn)
      assert.equal(s.wheel.length, 8)
      assert.equal(s.spinsLeft, 7 - j)
      assert.equal(s.end, j === 7)
      assert.equal(new Set(s.wheel).size, 8)
    }
    assert(s.end)
    const lastWheel = s.wheel
    s = await play(0, 'next')
    assert.deepEqual(s.wheel, lastWheel)
  }
  if (!shared) {
    round = s.round
    await play(0, 'lobby')
    round = session = undefined
    s = await play(0, 'start', { g: 3 })
    session = s.session
    for (let lap = 1; lap <= 8; lap++) {
      round = s.round
      assert.equal(round, lap)
      const leader = s.turn
      for (let j = 0; j < 5; j++) s = await play(s.turn, 'rotate', [])
      assert(s.end)
      assert.equal(s.result.hits.length, 1)
      assert.equal(s.credit[leader], 0)
      assert.equal(s.credit[1 - leader], 2)
      assert.equal((await play(1, 'poll')).end, true)
      s = await play(0, 'next')
    }
  }
}
assert.equal(errors, 0)
console.log(
  'Shared and online Wheel duos and two-person Roulette passed',
  requests,
  'requests',
)

// Old practice rooms cannot resume or deliver pending bot replies. A live
// room that used to have bot seats falls back to its human-only lobby.
round = session = undefined
s = await play(0, 'create')
code = s.code
await play(1, 'join')
await play(0, 'start', { g: 2 })
const legacyRoom = JSON.parse(
  db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
)
legacyRoom.p.push({ name: 'Practice', bot: true, key: players[2] })
legacyRoom.pending = [{ to: [0], i: 2, body: 'scripted' }]
const replaceLegacy = db.prepare('UPDATE rooms SET data=? WHERE code=?')
replaceLegacy.run(JSON.stringify({ ...legacyRoom, solo: true }), code)
assert.match((await play(0, 'poll', { negativeTest: true })).error, /expired/)
replaceLegacy.run(JSON.stringify(legacyRoom), code)
s = await play(0, 'poll')
assert.equal(s.g, -1)
assert.deepEqual(s.names, ['P0', 'P1'])
assert.deepEqual(s.messages, [])
assert(!('pending' in s || 'replyDue' in s))
assert((await play(2, 'poll', { negativeTest: true })).error)
s = await play(0, 'start', { g: 2 })
assert.deepEqual(s.names, ['P0', 'P1'])
assert.deepEqual(s.messages, [])
assert.equal(errors, 0)
console.log('Legacy practice retirement passed')

for (let g = 0; g < 5; g++) {
  session = round = undefined
  s = await play(0, 'practice', { g, settings: { contracts: true } })
  code = s.code
  session = s.session
  assert(s.practice && s.me === 0)
  assert.equal(s.names.length, g === 2 ? 2 : 7)
  for (const a of ['tv', 'join', 'poll', 'vote', 'spin', 'rotate'])
    assert((await play(1, a, { negativeTest: true })).error)
  for (const a of ['tv', 'join', 'lobby', 'chat'])
    assert((await play(0, a, { negativeTest: true })).error)
  for (let k = 1; k <= 5; k++) {
    round = s.round
    assert.equal(round, k)
    assert.equal(s.turn, 0)
    assert.deepEqual(s.messages, [])
    assert(!s.result && !s.end && !s.ownMove)
    if (g === 0) {
      assert(s.secret)
      assert.equal(s.passPlay, k === 2)
      if (k === 2) {
        assert.equal(s.names.length, 4)
        assert.equal((await play(0, 'passCard', 0)).cursor, 1)
      }
      await play(0, 'rules', { passPlay: k === 1, players: 4 })
      s = await play(0, 'reveal')
      assert(s.result.word && s.result.spies.length)
    }
    if (g === 1) {
      assert.equal(s.total, 0)
      s = await play(0, 'vote', k % 2)
      assert.equal(
        s.result.counts.reduce((a, b) => a + b),
        7,
      )
      assert(!s.votes && s.score.slice(1).every((v) => v == null))
    }
    if (g === 2) {
      assert.equal(s.wheel.length, 8)
      const affordable = s.score[0] >= s.passCost
      const balance = s.score[0]
      s = await play(0, affordable ? 'pass' : 'spin')
      assert.equal(s.spin.name, s.names[affordable ? 1 : 0])
      if (affordable) {
        const swap = s.spin.s === 'Swap scores with the next player'
        assert.equal(s.score[swap ? 1 : 0], balance - 1)
        assert.equal(s.passes[0], 0)
      }
      assert.equal(s.wheel.length, 8)
      assert.equal(s.spinsLeft, 7)
      for (let j = 0; j < 7; j++) {
        s = await play(0, 'spin')
        assert.equal(s.spin.name, s.names[0])
        assert.equal(s.wheel.length, 8)
        assert.equal(s.spinsLeft, 6 - j)
        assert.equal(s.turn, 0)
      }
    }
    if (g === 3) {
      assert.deepEqual(await play(0, 'guestMove', null, 0), s)
      s = await play(0, 'peek', [0])
      assert.equal(typeof s.ownMove.value, 'boolean')
      assert.deepEqual(s.log, [s.ownMove.line])
      assert.equal(s.turn, 1)
      assert.deepEqual(await play(0, 'rotate', []), s)
      assert.deepEqual(await play(0, 'poll'), s)
      assert(!s.b && !s.known)
      while (!s.end) {
        const actor = s.turn,
          before = s.credit,
          index = s.log.length
        assert(index < 42)
        s =
          actor === 0
            ? await play(0, 'show', [0], index)
            : await play(0, 'guestMove', null, index)
        assert.equal(s.log.length, index + 1)
        assert(s.credit[actor] < before[actor])
        for (const seat of seats)
          if (seat !== actor) assert.equal(s.credit[seat], before[seat])
        if (actor !== 0) {
          assert(!s.ownMove && !s.known && !s.b)
          assert.deepEqual(await play(0, 'guestMove', null, index), s)
        }
        if (!s.end) {
          let next = (actor + 1) % seats.length
          while (!s.credit[next]) next = (next + 1) % seats.length
          assert.equal(s.turn, next)
        }
      }
      assert.equal(s.result.hits.length, 2)
      assert.equal(s.result.contracts.length, 7)
    }
    if (g === 4) {
      assert(s.cue && !s.guesses)
      s = await play(0, 'answer', 'moon')
      assert.equal(s.total, 7)
      assert.deepEqual(s.result.missed, [])
    }
    assert(s.end)
    s = await play(0, 'next')
  }
}
assert.equal(errors, 0)
console.log('All five private test games passed', requests)

// Late arrivals cannot read or affect a running game. Each deal promotes
// them before allocating player-specific state, even when pairs change modes.
async function makeLiveRoom(count, game) {
  session = round = undefined
  code = (await play(0, 'create')).code
  for (let j = 1; j < count; j++) await play(j, 'join')
  if (game == null) return play(0, 'poll')
  const state = await play(0, 'start', { g: game })
  session = state.session
  round = state.round
  return state
}
// Pausing is authoritative for every game, including a phone that did not
// receive the pause before tapping. Pin time so we can cross every deadline.
const originalNow = Date.now
let roomTime = Date.now()
try {
  Date.now = () => roomTime
  for (const [g, [a, x]] of [
    ['reveal'],
    ['vote', 1],
    ['spin'],
    ['rotate'],
    ['answer', 'Frozen'],
    ['guess', 44],
    ['vote', 0],
    ['agent', { step: 1, v: true }],
  ].entries()) {
    let live = await makeLiveRoom(4, g)
    if (g === 5) live = await play(0, 'lockClue')
    if (g === 6) {
      assert.equal(live.voteDeadline, null)
      roomTime += 120000
      assert.equal((await play(0, 'poll')).end, false)
      live = await play(live.guide, 'vote', 1)
    }
    const actor = g === 5 ? 1 : g === 6 ? (live.guide + 1) % 4 : 0
    const snapshot = await play(actor, 'poll')
    if ([1, 4, 5, 6].includes(g))
      assert.equal(live.voteDeadline - roomTime, 30000)
    assert((await play(1, 'pause', { negativeTest: true })).error)
    roomTime += 2400
    const paused = await play(0, 'pause')
    assert.equal(paused.pausedAt, roomTime)
    roomTime += 92000
    assert.equal((await play(7, 'tv')).pausedAt, paused.pausedAt)
    assert((await play(1, 'resume', { negativeTest: true })).error)
    assert.equal(
      (await play(0, 'resume', paused.pausedAt - 1)).pausedAt,
      paused.pausedAt,
    )
    const blocked = await play(actor, a, x)
    assert.equal(blocked.pausedAt, paused.pausedAt)
    for (const field of [
      'end',
      'votes',
      'total',
      'step',
      'voted',
      'guess',
      'score',
      'answered',
      'spin',
      'log',
      'turn',
      'phase',
      'voteDeadline',
    ])
      assert.deepEqual(blocked[field], snapshot[field], g + ' ' + field)
    const resumed = await play(0, 'resume', paused.pausedAt)
    assert.equal(resumed.pausedAt, undefined)
    if (live.voteDeadline != null)
      assert.equal(resumed.voteDeadline, live.voteDeadline + 92000)
    assert(!resumed.end)
  }
} finally {
  Date.now = originalNow
}
console.log(
  'Leader-only pause, frozen actions and clock recovery passed across eight games',
)
for (const game of [0, 1, 2, 3, 4, 5, 6]) {
  const count = game < 2 ? 3 : 2
  const initial = await makeLiveRoom(count, game)
  const arrival = await play(count, 'join')
  assert(arrival.waiting)
  assert.deepEqual(arrival.waitingNames, ['P' + count])
  for (const field of [
    'score',
    'secret',
    'target',
    'rules',
    'messages',
    'activity',
    'log',
    'private',
    'memberIds',
    'waitlist',
    'p',
    'answers',
    'cue',
    'q',
  ])
    assert(!(field in arrival), field)
  for (const action of [
    'kick',
    'vote',
    'peek',
    'answer',
    'lockClue',
    'guess',
    'chat',
    'spin',
    'next',
  ])
    assert((await play(count, action, { negativeTest: true })).error)
  assert((await play(count, 'join')).waiting)
  let live = await play(0, 'poll')
  assert.deepEqual(live.names, initial.names)
  assert.equal(live.memberIds.length, count + 1)
  assert.equal(live.turn, initial.turn)
  assert.deepEqual(live.activity, [])
  if (game === 0) live = await play(0, 'reveal')
  if (game === 1) {
    await play(0, 'vote', 1)
    await play(1, 'vote', 0)
    live = await play(2, 'vote', 0)
    assert.equal(live.activity[0].name, null)
    assert(!JSON.stringify(live.activity).includes('P0'))
  }
  if (game === 2) {
    live = await play(0, 'pass')
    assert.match(live.activity[0].text, /P1.*1 pt/)
    for (let i = 0; i < 8; i++) live = await play(live.turn, 'spin')
  }
  if (game === 3) {
    live = await play(0, 'peek', [1])
    const pub = await play(7, 'tv')
    assert.deepEqual(pub.activity, [
      { round: 1, name: 'P0', text: 'Private peek · −2 pts' },
    ])
    live = await play(1, 'show', [0])
    assert.match(live.activity[0].text, /Revealed P0 · (Loaded|Clear)/)
    live = await play(0, 'swap', [0, 1])
    assert.match(live.activity[0].text, /Swapped P0 & P1/)
  }
  if (game === 4) {
    live = await play(0, 'answer', 'secret')
    assert.deepEqual(live.activity, [])
    live = await play(1, 'answer', 'secret')
    assert(live.activity.some((item) => item.text.includes('secret')))
  }
  if (game === 5) {
    await play(0, 'lockClue')
    live = await play(1, 'guess', 50)
  }
  if (game === 6) {
    await play(live.guide, 'vote', 0)
    live = await play(1 - live.guide, 'vote', 0)
    assert.deepEqual(live.score, [1, 1])
  }
  assert(live.end)
  assert(live.activity.length > 0)
  assert((await play(count, 'poll')).waiting)
  const next = await play(0, 'next')
  round = next.round
  assert.equal(round, 2)
  assert.equal(next.names.length, count + 1)
  assert.deepEqual(next.waitingNames, [])
  assert.deepEqual(next.activity, live.activity)
  const newcomer = await play(count, 'poll')
  assert(!newcomer.waiting)
  assert.equal(newcomer.me, count)
  assert.equal(newcomer.score[count], game === 2 ? 1 : 0)
  if (game === 0) assert(newcomer.secret)
  if (game === 6) assert.equal(newcomer.guide, initial.guide)
  if (game === 1) assert.equal(next.score[0], 2)
  if (game === 2) {
    assert(newcomer.penalty)
    assert.equal(newcomer.passes.length, 3)
  }
  if (game === 3) assert.equal(newcomer.private.length, 3)
  if (game === 4) {
    assert(!newcomer.coop)
    assert.deepEqual(newcomer.score, [0, 0, 0])
  }
  if (game === 5) assert.equal(newcomer.turn, 1)
  const lobby = await play(0, 'lobby')
  assert(!lobby.activity)
}
{
  const room = await makeLiveRoom(6, 3)
  const [a, b] = await Promise.all(
    [6, 7].map((j) => play(j, 'join', { negativeTest: true })),
  )
  assert.equal([a, b].filter((s) => s.waiting).length, 1)
  assert.match(a.error ?? b.error, /full/)
  const waiting = a.waiting ? 6 : 7
  const roster = await play(0, 'poll')
  const denied = { negativeTest: true, id: roster.memberIds[1] }
  assert((await play(1, 'kick', denied)).error)
  assert((await play(0, 'kick', { ...denied, id: room.memberIds[0] })).error)
  let state = await play(0, 'kick', { id: roster.memberIds[6] })
  assert.equal(state.g, 3)
  assert.deepEqual(state.names, room.names)
  assert.deepEqual(state.waitingNames, [])
  for (const action of ['join', 'poll', 'tv'])
    assert((await play(waiting, action, { negativeTest: true })).removed)
  assert((await play(waiting === 6 ? 7 : 6, 'join')).waiting)
  state = await play(0, 'kick', { id: roster.memberIds[1] })
  assert.equal(state.g, -1)
  assert.equal(state.names.length, 6)
  assert(!state.names.includes('P1'))
  assert(!state.removed)
  assert.equal(state.messages.length, 0)
  session = round = undefined
  assert((await play(0, 'kick', denied)).error)
  assert.equal((await play(2, 'poll')).me, 1)
  assert((await play(1, 'join', { negativeTest: true })).removed)
  for (const key of players) assert(!JSON.stringify(state).includes(key))
}
// A guest at the last Majority vote participates in the replay, not its tally.
{
  await makeLiveRoom(3, 1)
  await play(0, 'vote', 1)
  await play(1, 'vote', 0)
  await play(2, 'vote', 0)
  await play(3, 'join')
  assert((await play(0, 'finishMajority')).over)
  assert((await play(3, 'poll')).waiting)
  const replay = await play(0, 'replayMajority')
  assert.equal(replay.names.length, 4)
  assert.equal(replay.round, 1)
  assert.deepEqual(replay.activity, [])
}
assert.equal(errors, 0)
console.log(
  'Late seating in all seven games, public logs, private data, full rooms and leader-only kicks passed',
)

// Round prompts are suggestions. The final point conversion is private
// and appears separately from the prompts seen during play.
async function checkTally() {
  const last = await play(0, 'poll')
  assert(last.end)
  assert(!last.finished && !last.tally)
  assert((await play(1, 'finishGame', { negativeTest: true })).error)
  const final = await play(0, 'finishGame')
  assert(final.finished)
  assert.deepEqual(final.playDrinks, last.playDrinks)
  assert.deepEqual((await play(0, 'finishGame')).tally, final.tally)
  const screen = await play(7, 'tv')
  assert(
    !screen.tally &&
      !screen.sharedTallies &&
      !screen.playDrinks &&
      !screen.priorPrompts &&
      !screen.roundDrinks,
  )
  const replay = await play(0, 'replayGame')
  assert(!replay.end && !replay.tally && !replay.finished)
  assert.notEqual(replay.session, final.session)
  assert.equal(replay.round, 1)
  return final
}
await makeLiveRoom(3, 0)
const reveal = await play(0, 'reveal')
const spy = reveal.result.spies[0]
assert((await play(1, 'scoreImposter', { negativeTest: true })).error)
const marked = await play(0, 'scoreImposter', 'crew')
assert.equal(marked.score[spy], 0)
assert.equal(
  marked.score.reduce((a, b) => a + b),
  2,
)
assert.deepEqual((await play(0, 'scoreImposter', 'spies')).score, marked.score)
assert.equal((await play(spy, 'poll')).roundDrinks.sips, 1)
await checkTally()

await makeLiveRoom(3, 4)
await play(0, 'answer', 'Bb.')
await play(1, 'answer', 'bb')
const alone = await play(2, 'answer', 'cc')
assert.deepEqual(alone.score, [1, 1, 0])
assert.equal(alone.roundDrinks.sips, 1)
const merged = await play(0, 'merge', [0, 2])
assert.equal(merged.roundDrinks.sips, 1)
const undo = await play(0, 'unmerge')
assert.equal(undo.playDrinks.sips, 0)
await checkTally()

await makeLiveRoom(2, 3)
for (let k = 0; k < 3; k++) {
  let outcome = await play(0, 'poll')
  for (let move = 0; move < 3; move++)
    outcome = await play(outcome.turn, 'double')
  assert(outcome.end)
  const hit = outcome.result.hits[0]
  assert.equal((await play(hit, 'poll')).roundDrinks.sips, 1)
  assert.equal((await play(1 - hit, 'poll')).roundDrinks.sips, 0)
  if (k < 2) round = (await play(0, 'next')).round
}
await checkTally()

await makeLiveRoom(5, 5)
const read = () =>
  JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data)
const patch = (diff) =>
  db
    .prepare('UPDATE rooms SET data=? WHERE code=?')
    .run(JSON.stringify({ ...read(), ...diff }), code)
patch({ scaleTarget: 50 })
await play(0, 'lockClue')
for (const [j, n] of [47, 53, 46, 54].entries()) await play(j + 1, 'guess', n)
const wave = await play(0, 'poll')
assert.deepEqual(wave.result.awards, [1.5, 3, 3, 0, 0])
assert.equal(wave.roundDrinks.sips, 0)
assert.equal((await play(3, 'poll')).roundDrinks.sips, 1)
assert.deepEqual((await checkTally()).tally, { sips: 0, shots: 0 })

await makeLiveRoom(2, 2)
const wheel = read().wheel
const chooseLoss = Math.random
try {
  Math.random = () => (wheel.indexOf('−1 pt') + 0.25) / 8
  for (let n = 0; n < 8; n++) await play(n % 2, 'spin')
} finally {
  Math.random = chooseLoss
}
const wheelEnd = await checkTally()
assert.equal(wheelEnd.playDrinks.sips, 4)
assert.equal(wheelEnd.score[0], -3)
assert.deepEqual(wheelEnd.tally, { shots: 0, sips: 3 })

// A lobby from the last release gets the new defaults. Hosts can still
// deliberately choose a shorter timer and keep it across rounds.
await makeLiveRoom(3, 6)
patch({
  rules: { writeSeconds: 10, followSeconds: 10 },
  voteSeconds: 10,
  voteDeadline: Date.now() - 1,
})
const upgraded = await play(0, 'poll')
assert.equal(upgraded.voteDeadline, null)
assert.equal(upgraded.voteSeconds, 30)
assert.equal(upgraded.rules.writeSeconds, 30)
await play(0, 'rules', { followSeconds: 10, writeSeconds: 10 })
assert.equal((await play(0, 'poll')).rules.followSeconds, 10)

const followRoom = await makeLiveRoom(3, 6)
assert(!followRoom.followDeck && !followRoom.deck)
assert(read().followDeck && !read().deck)
const packs = ['questions', 'questions-spicy'].flatMap((f) =>
  readFileSync(f, 'utf8').trim().split(/\r?\n/),
)
assert(packs.includes(followRoom.q.join('|')))
assert.equal(followRoom.voteDeadline, null)
assert.equal(followRoom.voteSeconds, 30)
const follower = (followRoom.guide + 1) % 3
assert.equal((await play(follower, 'vote', 0)).total, 0)
const picked = await play(followRoom.guide, 'vote', 0)
assert.equal(picked.total, 1)
assert(picked.voteDeadline > picked.serverTime + 29000)
assert.equal(
  (await play(followRoom.guide, 'vote', 1)).voteDeadline,
  picked.voteDeadline,
)
for (let i = 0; i < 3; i++) if (i !== followRoom.guide) await play(i, 'vote', 1)
const noMatch = await checkTally()
assert.equal(noMatch.roundDrinks.sips, 1)
assert.deepEqual(noMatch.score, [0, 0, 0])
console.log(
  'Host verdicts, independent question shuffles, round drink prompts, private point conversions and replay passed',
)
