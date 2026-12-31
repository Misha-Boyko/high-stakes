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
const seats = [0, 1, 2, 3, 4, 5, 6, 7],
  players = Array.from({ length: 9 }, () => crypto.randomUUID())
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
  delete info.serverTime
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
  const tv = await play(8, 'tv')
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
    assert(!x.score && !x.tally && !x.leaderboard)
    assert.equal(x.round, tv.round)
    assert.equal(x.turn, tv.turn)
    assert.equal(x.end, tv.end)
  }
  return { tv, clients }
}
let s = await play(0, 'create')
code = s.code
for (const i of seats.slice(1)) await play(i, 'join')
assert.match((await play(8, 'join', { negativeTest: true })).error, /full/)
assert.equal((await play(7, 'join')).me, 7)
for (let g of [0, 6, 3, 4]) {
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
      const words = [
        'moon',
        'moon',
        'sky',
        'sky',
        'sky',
        'cloud',
        'star',
        'star',
      ]
      for (const i of seats.slice(1)) await play(i, 'answer', words[i])
      const after = await check()
      assert.deepEqual(
        after.clients.map((c) => c.roundDrinks?.sips ?? 0),
        [0, 0, 1, 1, 1, 1, 0, 0],
      )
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
    if (g === 6) {
      scores.add(s.q.join('|'))
      await play(s.guide, 'vote', 0)
      await all((i) => play(i, 'vote', i < k ? 1 : 0))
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
      while (!s.end && len < s.limit * s.credit.length) {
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
          a === 'swap' ? [i, (i + 2) % seats.length] : a === 'show' ? [i] : []
        s = await play(i, a, targets)
        assert.equal(s.log.length, len + 1)
        len++
      }
    }
    let { tv } = await check()
    assert(tv.end)
    if (g === 3) assert.equal(tv.result.hits.length, 2)
    if (g === 6) assert.equal(scores.size, k)
    if (g === 0) assert(tv.result.spies.length === 2)
    roundSizes.push(len)
  }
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
assert.equal(s.rules.players, 8)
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
concealed(await play(8, 'tv'))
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

{
  round = session = undefined
  s = await play(0, 'create')
  code = s.code
  await play(1, 'join')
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
assert.equal(errors, 0)
console.log('Two-person Roulette passed', requests, 'requests')

// Old practice rooms cannot resume or deliver pending bot replies. A live
// room that used to have bot seats falls back to its human-only lobby.
round = session = undefined
s = await play(0, 'create')
code = s.code
await play(1, 'join')
await play(0, 'start', { g: 3 })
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
s = await play(0, 'start', { g: 3 })
assert.deepEqual(s.names, ['P0', 'P1'])
assert.deepEqual(s.messages, [])
assert.equal(errors, 0)
console.log('Legacy practice retirement passed')

for (const g of [0, 6, 3, 4]) {
  session = round = undefined
  s = await play(0, 'practice', { g, settings: { contracts: true } })
  code = s.code
  session = s.session
  assert(s.practice && s.me === 0)
  assert.equal(s.names.length, g === 2 ? 2 : 8)
  for (const a of ['tv', 'join', 'poll', 'vote', 'spin', 'rotate'])
    assert((await play(1, a, { negativeTest: true })).error)
  for (const a of ['tv', 'join', 'lobby', 'chat'])
    assert((await play(0, a, { negativeTest: true })).error)
  for (let k = 1; k <= 5; k++) {
    round = s.round
    assert.equal(round, k)
    assert.equal(s.turn, g === 6 ? s.guide : 0)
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
    if (g === 6) {
      assert.equal(s.total, +(s.guide !== 0))
      s = await play(0, 'vote', k % 2)
      assert.equal(s.total, 8)
      assert(Array.isArray(s.result.losers))
      assert.equal(s.result.losers.includes(0), !!s.roundDrinks)
      assert(!('pick' in s.result) && !('matches' in s.result))
      assert(!s.votes && !s.score)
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
        assert(index < s.limit * s.credit.length)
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
      assert.equal(s.result.contracts.length, 8)
    }
    if (g === 4) {
      assert(s.cue && !s.guesses)
      s = await play(0, 'answer', 'moon')
      assert.equal(s.total, 8)
      assert.deepEqual(s.result.missed, [])
    }
    assert(s.end)
    s = await play(0, 'next')
  }
}
assert.equal(errors, 0)
console.log('Four private test games passed', requests)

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
    if (g === 2 || g === 1) continue
    let live = await makeLiveRoom(4, g)
    if (g === 5) live = await play(0, 'lockClue')
    if (g === 6) live = await play(live.guide, 'vote', 1)
    const actor = g === 5 ? 1 : g === 6 ? (live.guide + 1) % 4 : 0
    const snapshot = await play(actor, 'poll')
    if ([1, 4, 5, 6].includes(g))
      assert.equal(live.voteDeadline - roomTime, 30000)
    assert((await play(1, 'pause', { negativeTest: true })).error)
    roomTime += 2400
    const paused = await play(0, 'pause')
    assert.equal(paused.pausedAt, roomTime)
    roomTime += 92000
    assert.equal((await play(8, 'tv')).pausedAt, paused.pausedAt)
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
  'Leader-only pause, frozen actions and clock recovery passed across six games',
)
for (const game of [0, 6, 3, 4, 5]) {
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
  if (game === 6) {
    await play(live.guide, 'vote', 0)
    live = await play(1 - live.guide, 'vote', 0)
    assert.deepEqual(live.result, { losers: [] })
    assert.deepEqual(live.activity, [{ round: 1, name: null, text: 'No sips' }])
  }
  if (game === 3) {
    live = await play(0, 'peek', [1])
    const pub = await play(8, 'tv')
    assert.deepEqual(pub.activity, [
      { round: 1, name: 'P0', text: 'Private peek · −2 pts' },
    ])
    live = await play(1, 'show', [0])
    assert.match(live.activity[0].text, /Revealed P0 · −1 pt/)
    live = await play(0, 'swap', [0, 1])
    assert.match(live.activity[0].text, /swap/i)
    assert.doesNotMatch(live.activity[0].text, /P0|P1/)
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
  assert(!newcomer.score && !newcomer.roundDrinks)
  if (game === 0) assert(newcomer.secret)
  if (game === 3) assert.equal(newcomer.private.length, 3)
  if (game === 4) {
    assert(!newcomer.coop)
    assert.deepEqual(newcomer.locked, [])
  }
  if (game === 5) assert.equal(newcomer.turn, 1)
  if (game === 6)
    assert.equal(newcomer.guide, (initial.guide + 1) % newcomer.names.length)
  const lobby = await play(0, 'lobby')
  assert(!lobby.activity)
}
{
  const room = await makeLiveRoom(7, 3)
  const [a, b] = await Promise.all(
    [7, 8].map((j) => play(j, 'join', { negativeTest: true })),
  )
  assert.equal([a, b].filter((s) => s.waiting).length, 1)
  assert.match(a.error ?? b.error, /full/)
  const waiting = a.waiting ? 7 : 8
  const roster = await play(0, 'poll')
  const denied = { negativeTest: true, id: roster.memberIds[1] }
  assert((await play(1, 'kick', denied)).error)
  assert((await play(0, 'kick', { ...denied, id: room.memberIds[0] })).error)
  let state = await play(0, 'kick', { id: roster.memberIds[7] })
  assert.equal(state.g, 3)
  assert.deepEqual(state.names, room.names)
  assert.deepEqual(state.waitingNames, [])
  for (const action of ['join', 'poll', 'tv'])
    assert((await play(waiting, action, { negativeTest: true })).removed)
  assert((await play(waiting === 7 ? 8 : 7, 'join')).waiting)
  state = await play(0, 'kick', { id: roster.memberIds[1] })
  assert.equal(state.g, -1)
  assert.equal(state.names.length, 7)
  assert(!state.names.includes('P1'))
  assert(!state.removed)
  assert.equal(state.messages.length, 0)
  session = round = undefined
  assert((await play(0, 'kick', denied)).error)
  assert.equal((await play(2, 'poll')).me, 1)
  assert((await play(1, 'join', { negativeTest: true })).removed)
  for (const key of players) assert(!JSON.stringify(state).includes(key))
}
// The last seat is reserved during the vote and active on the next question.
{
  const first = await makeLiveRoom(7, 6)
  assert((await play(7, 'join')).waiting)
  assert.match((await play(8, 'join', { negativeTest: true })).error, /full/)
  await play(first.guide, 'vote', 0)
  for (const i of seats.slice(0, 7))
    if (i !== first.guide) await play(i, 'vote', 0)
  const next = await play(0, 'next')
  round = next.round
  assert.equal(next.names.length, 8)
  assert.equal((await play(7, 'poll')).me, 7)
  await play(next.guide, 'vote', 0)
  for (const i of seats) if (i !== next.guide) await play(i, 'vote', 1)
  assert((await play(7, 'poll')).end)
}
// A guest at the last vote participates in the replay.
{
  const start = await makeLiveRoom(3, 6)
  for (let j = 1; j <= start.voteRounds; j++) {
    const current = j === 1 ? start : await play(0, 'next')
    round = current.round
    await play(current.guide, 'vote', 1)
    await play((current.guide + 1) % 3, 'vote', 0)
    const result = await play((current.guide + 2) % 3, 'vote', 0)
    assert.equal(result.over, j === start.voteRounds)
  }
  await play(3, 'join')
  assert((await play(3, 'poll')).waiting)
  const replay = await play(0, 'replayGame')
  assert.equal(replay.names.length, 4)
  assert.equal(replay.round, 1)
  assert.deepEqual(replay.activity, [])
}
assert.equal(errors, 0)
console.log(
  'Late seating, public logs, private data, full rooms and leader-only kicks passed',
)

async function checkRound() {
  const last = await play(0, 'poll')
  assert(last.end && !last.tally && !last.score && !last.playDrinks)
  const screen = await play(8, 'tv')
  assert(!screen.roundDrinks && !screen.score && !screen.priorPrompts)
  return last
}
await makeLiveRoom(3, 0)
const reveal = await play(0, 'reveal')
const spy = reveal.result.spies[0]
assert((await play(1, 'scoreImposter', { negativeTest: true })).error)
const marked = await play(0, 'scoreImposter', 'crew')
assert.equal(marked.result.side, 'crew')
assert.equal((await play(0, 'scoreImposter', 'spies')).result.side, 'crew')
assert.equal((await play(spy, 'poll')).roundDrinks.sips, 1)
await checkRound()

await makeLiveRoom(3, 4)
await play(0, 'answer', 'Bb.')
await play(1, 'answer', 'bb')
const alone = await play(2, 'answer', 'cc')
assert(!alone.score)
assert.equal(alone.roundDrinks.sips, 1)
const merged = await play(0, 'merge', [0, 2])
assert.equal(merged.roundDrinks.sips, 1)
const undo = await play(0, 'unmerge')
assert(!undo.roundDrinks)
await checkRound()

await makeLiveRoom(2, 3)
for (let k = 0; k < 3; k++) {
  let outcome = await play(0, 'poll')
  for (let move = 0; move < 3; move++)
    outcome = await play(outcome.turn, 'double')
  assert(outcome.end)
  const hit = outcome.result.hits[0]
  assert.equal((await play(hit, 'poll')).roundDrinks.sips, 1)
  assert(!(await play(1 - hit, 'poll')).roundDrinks)
  if (k < 2) round = (await play(0, 'next')).round
}
await checkRound()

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
assert.deepEqual(wave.result.matches, [1, 2])
assert(!wave.roundDrinks)
assert.equal((await play(3, 'poll')).roundDrinks.sips, 1)
await checkRound()

// A lobby from the last release gets the new defaults. Hosts can still
// deliberately choose a shorter timer and keep it across rounds.
await makeLiveRoom(3, 4)
patch({
  rules: { writeSeconds: 10 },
  voteSeconds: 10,
  voteDeadline: Date.now() - 1,
})
const upgraded = await play(0, 'poll')
assert.equal(upgraded.rules.writeSeconds, 30)
await play(0, 'rules', { writeSeconds: 10 })
assert.equal((await play(0, 'poll')).rules.writeSeconds, 10)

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
assert(picked.voteDeadline > Date.now() + 29000)
assert.equal(
  (await play(followRoom.guide, 'vote', 1)).voteDeadline,
  picked.voteDeadline,
)
for (let i = 0; i < 3; i++) if (i !== followRoom.guide) await play(i, 'vote', 1)
const noMatch = await checkRound()
assert.equal(noMatch.roundDrinks.sips, 1)
assert(!noMatch.score)
assert.deepEqual([...noMatch.result.losers].sort(), [0, 1, 2])
// A round settled before the release should also show only the sip recipients.
patch({
  result: { pick: 0, matches: [] },
  activity: [
    { round: 1, name: 'P' + followRoom.guide, text: 'Picked A · No matches' },
  ],
})
const revised = await checkRound()
assert.deepEqual(revised.result, noMatch.result)
assert.deepEqual(revised.activity, noMatch.activity)
assert.equal((await play(8, 'tv')).activity.length, 1)
console.log('Host verdicts, hidden choices and scoreless round prompts passed')

// Before the new questions shipped, this room had two cards left in each pack.
await makeLiveRoom(3)
patch({ followDeck: [1, 106, 107, 186] })
const cleanCount = readFileSync('questions', 'utf8')
  .trim()
  .split(/\r?\n/).length
const unseen = packs
  .map((_, i) => i)
  .filter(
    (i) => i === 1 || (i >= 106 && i <= cleanCount) || i >= cleanCount + 79,
  )
for (const spice of [0, 2]) {
  const deal = await play(0, 'start', { g: 6, settings: { spice } })
  assert(!deal.error, deal.error)
  session = deal.session
  round = deal.round
  const dealt = packs.indexOf(deal.q.join('|'))
  assert(dealt >= 0 && unseen.includes(dealt))
  assert.equal(dealt >= cleanCount, spice === 2)
  unseen.splice(unseen.indexOf(dealt), 1)
  assert.deepEqual(read().followDeck, unseen)
  assert(!deal.followDeck && !deal.followSize)
  const lobby = await play(0, 'lobby')
  session = lobby.session
  round = lobby.round
}
console.log(
  'Existing Follow the Leader rooms kept unseen cards and picked up both expanded packs',
)
