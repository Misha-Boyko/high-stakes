import { JSDOM, VirtualConsole } from 'jsdom'
import worker from './dist/server/index.js'
import assert from 'node:assert/strict'
const html = await (await worker.fetch(new Request('https://demo/'))).text()
const errors = []
const vc = new VirtualConsole()
for (const type of ['jsdomError', 'error', 'warn'])
  vc.on(type, (...e) => errors.push(e))
let reduced = false
const { window: w } = new JSDOM(html, {
  url: 'https://demo/',
  pretendToBeVisual: true,
  runScripts: 'dangerously',
  virtualConsole: vc,
  beforeParse(w) {
    w.matchMedia = () => ({ matches: reduced })
    w.setInterval = () => {}
    // Leave each piece on screen so the test can read it.
    w.Element.prototype.animate = () => ({
      finished: new Promise(() => {}),
      cancel() {},
    })
    w.HTMLCanvasElement.prototype.getContext = () =>
      new Proxy({}, { get: () => () => {}, set: () => true })
  },
})
const base = {
  session: 's',
  round: 1,
  me: 0,
  names: ['<b>Al</b>', 'Bo', 'Cy'],
  log: [],
  score: [0, 0, 0],
}
function moment(before, after) {
  w.document.querySelector('#fx')?.remove()
  w.momentImpact(
    { ...base, end: false, ...before },
    { ...base, end: true, ...after },
  )
  return w.document.querySelector('.fxSlam')?.textContent ?? ''
}
const vote = (counts, winner, voted) => ({
  g: 1,
  voted,
  result: {
    counts,
    w: winner,
    award: winner < 0 ? 0 : 2,
    loss: winner < 0 ? 0 : 1,
  },
})
assert.equal(moment({}, vote([1, 2], 0, 0)), '+2 ptsSolo win')
assert.equal(moment({}, vote([2, 3], 0, 0)), '+2 pts')
assert.equal(moment({}, vote([1, 2], 0, 1)), '−1 pt')
const spot = (me, awards) => ({
  g: 5,
  me,
  turn: 1,
  result: { awards, guesses: [40, null, 80] },
})
assert.equal(moment({}, spot(0, [3, 2, 0])), 'Spot on!+3 pts')
assert.equal(moment({}, spot(2, [3, 2, 0])), 'Way off!')
assert.equal(moment({}, spot(1, [2, 2, 0])), 'Close!+2 pts')
// Finishing early shows a tally, not a vote.
assert.equal(moment({}, { g: 1, over: true, result: null }), '')
assert.equal(moment({}, vote([1, 1], -1, 0)), 'Dead even!')
assert.equal(moment({}, vote([1, 2], 0, null)), 'A wins!')
const hit = (hits) => ({ g: 3, result: { hits } })
assert.equal(moment({}, hit([0, 2])), 'Bang!You got hit')
assert.equal(moment({}, hit([1, 2])), 'Bang!You survived')
const none = [null, null, null]
const live = (line, open) => ({ g: 3, end: false, log: [line], public: open })
assert.equal(
  moment({ public: none }, live('Bo · Revealed Cy', [null, null, true])),
  'Loaded!',
)
assert.equal(
  moment({ public: none }, live('Bo · Revealed Cy', [null, null, false])),
  '',
)
assert.equal(
  moment(
    { public: [true, null, null] },
    live('Bo · Rotated +1', [null, true, null]),
  ),
  '',
)
assert.equal(moment({ public: none }, live('Bo · Private peek', none)), '')
assert.equal(moment({}, { g: 0, result: { spies: [0] } }), 'Imposter!<b>Al</b>')
assert(!w.document.querySelector('.fxSlam b'), 'Names stay text')
const brain = (seats, pay, more) => ({
  g: 4,
  result: { groups: [{ seats, pay }] },
  ...more,
})
assert.equal(moment({}, brain([0, 1], 300)), '+$300Same brain')
assert.equal(moment({}, brain([0, 1, 2], 100)), '+$100Too obvious')
assert.equal(moment({}, brain([0], 0)), 'Nobody!')
assert.equal(moment({}, brain([1], 0)), 'Too slow!')
assert.equal(
  moment(
    {},
    brain([0, 1], 300, { over: true, winner: 0, score: [1500, 0, 0] }),
  ),
  'You win!$1,500',
)
assert.equal(
  moment({}, brain([0, 1], 0, { coop: { streak: 3 } })),
  'Match!3 in a row',
)
const spin = (s, kind = null) => {
  w.document.querySelector('#fx')?.remove()
  w.wheelImpact({ wheelKinds: [kind] }, { k: 0, s })
  return w.document.querySelector('.fxSlam').textContent
}
assert.equal(spin('Jackpot +$400'), 'Jackpot!+$400')
assert.equal(spin('−$100'), '−$100')
assert.equal(spin('Swap scores with the next player'), 'Swapped!')
assert.equal(spin('Do a thing', 'dare'), 'Dare!')
// Reopening a finished round, merging answers and a new deal stay quiet.
assert.equal(moment({ end: true }, brain([0, 1], 300)), '')
assert.equal(moment({ round: 2 }, brain([0, 1], 300)), '')
w.document.querySelector('#fx')?.remove()
w.momentImpact(undefined, { ...base, end: true, ...hit([0]) })
assert(!w.document.querySelector('.fxSlam'))
reduced = true
assert.equal(moment({}, hit([0, 2])), '')
assert.deepEqual(errors, [])
w.close()
console.log('Impact effects fire once per moment and respect reduced motion')
