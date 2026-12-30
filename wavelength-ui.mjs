import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { JSDOM, VirtualConsole } from 'jsdom'
import worker from './dist/server/index.js'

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
    batch: (jobs) => jobs.map((job) => job.run()),
  },
}
const url = 'https://demo/'
const html = await (await worker.fetch(new Request(url))).text()
const vc = new VirtualConsole()
const errors = []
for (const event of ['jsdomError', 'error']) vc.on(event, (e) => errors.push(e))
const screens = []
function screen(nick, query = '') {
  const { window: w } = new JSDOM(html, {
    url: url + query,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (_, opts) => worker.fetch(new Request(url, opts), env)
      w.setInterval = () => {}
      w.matchMedia = () => ({ matches: false })
      w.AbortSignal = AbortSignal
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true
      }
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false
      }
    },
  })
  w.localStorage.nick = nick
  const $ = (selector) => w.document.querySelector(selector)
  const wait = async () => {
    await w.eval('queue')
    if (errors.length) throw errors[0]
  }
  const move = (n) => {
    const slider = $('input#spot')
    slider.value = String(n)
    slider.dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const sync = async () => {
    assert(await w.send(query ? 'tv' : 'poll'))
    await wait()
  }
  const device = { w, $, move, sync, wait, state: () => w.eval('r') }
  screens.push(device)
  return device
}

try {
  const host = screen('Host')
  const alex = screen('Alex')
  const sam = screen('Sam')
  assert(await host.w.send('create'))
  const { code } = host.state()
  for (const guest of [alex, sam])
    assert(await guest.w.send('join', null, code))
  await host.sync()
  assert(await host.w.launch(5))
  const tv = screen('TV', '?tv=' + code)
  await tv.wait()
  await Promise.all([alex.sync(), sam.sync()])
  const { target } = host.state()
  assert(Number.isInteger(target))
  assert(host.$('.lockClue'))
  assert(!host.$('.voteTimer, #spot'))
  for (const viewer of [alex, sam, tv]) {
    assert(!viewer.$('.lockClue, #spot, .lockSpot, .needle, .voteTimer'))
    assert.equal(viewer.w.myAction(viewer.state()), '')
    assert.equal(viewer.state().target, undefined)
  }
  host.$('.lockClue').click()
  await host.wait()
  await Promise.all([alex.sync(), sam.sync(), tv.sync()])
  for (const viewer of screens) {
    assert(!viewer.$('.lockClue'))
    assert.equal(viewer.state().voteDeadline, host.state().voteDeadline)
    assert.match(viewer.$('.voteTimer').textContent, /0:(30|29) left/)
  }
  assert(!tv.$('.needle'))
  const label = alex.$('.needle output')
  const ticks = Array.from(alex.w.document.querySelectorAll('.scaleTicks span'))
  assert.deepEqual(
    ticks.map((t) => t.textContent),
    ['0', '25', '50', '75', '100'],
  )
  for (const tick of ticks) {
    assert.equal(tick.style.left, tick.textContent + '%')
    const style = alex.w.getComputedStyle(tick)
    assert.equal(style.whiteSpace, 'nowrap')
    assert.equal(style.width, 'max-content')
  }
  assert.equal(alex.w.getComputedStyle(label).whiteSpace, 'nowrap')
  assert.equal(alex.w.getComputedStyle(label).width, '50px')
  for (let value = 0; value <= 100; value++) {
    alex.move(value)
    assert.equal(alex.$('.needle output'), label)
    assert.equal(label.textContent, String(value))
    assert.equal(alex.$('.tuner').style.getPropertyValue('--spot'), value + '%')
  }
  assert(host.$('.mode-5 .secretSpot'))
  for (const viewer of [host, tv]) assert(!viewer.$('#spot, .lockSpot'))

  alex.move(44)
  alex.w.roomMenu()
  assert(!alex.$('.pauseGame'))
  alex.w.closeM()
  host.w.roomMenu()
  host.$('.pauseGame').click()
  await host.wait()
  await Promise.all([alex.sync(), sam.sync(), tv.sync()])
  for (const viewer of screens) {
    assert(viewer.$('.pauseView'))
    assert.equal(!!viewer.$('.resumeGame'), viewer === host)
    assert(!viewer.$('.tuner, #spot, .voteTimer'))
  }
  host.$('.resumeGame').click()
  await host.wait()
  await Promise.all([alex.sync(), sam.sync(), tv.sync()])
  assert.equal(alex.$('#spot').value, '44')
  assert.equal(alex.$('.lockSpot').textContent, 'Lock in 44')
  assert.equal(host.state().target, target)
  // Both endpoints are valid. The first lock must not displace another draft.
  sam.move(100)
  alex.move(0)
  alex.$('.lockSpot').click()
  await alex.wait()
  assert.equal(alex.state().guess, 0)
  assert(!alex.$('.lockSpot:enabled'))
  await Promise.all([host.sync(), sam.sync(), tv.sync()])
  assert.equal(sam.$('#spot').value, '100')
  assert.equal(sam.$('.needle output').textContent, '100')
  assert.equal(sam.$('.lockSpot').textContent, 'Lock in 100')
  for (const viewer of [alex, sam, tv]) {
    assert(viewer.state().target == null)
    assert(!viewer.$('.secretSpot'))
  }
  for (const viewer of screens) {
    assert.equal(viewer.state().total, 1)
    assert(!viewer.state().result && !viewer.state().guesses)
    assert(!viewer.$('.spotResults'))
  }
  sam.$('.lockSpot').click()
  await sam.wait()
  await Promise.all([host.sync(), alex.sync(), tv.sync()])
  for (const viewer of screens) {
    assert(viewer.$('.mode-5 .spotResults'))
    assert.equal(viewer.state().result.target, target)
    const pin = viewer.$('.needle output')
    assert.equal(pin.textContent, String(target))
    assert.equal(viewer.w.getComputedStyle(pin).whiteSpace, 'nowrap')
    const [speaker, a, b] = viewer.state().result.awards
    assert.equal(speaker, (a + b) / 2)
    assert.match(
      viewer.$('.spotResults li:last-child').textContent,
      /Clue · avg/,
    )
    assert.deepEqual(Array.from(viewer.state().result.guesses), [null, 0, 100])
  }

  // Rotate the speaker, then finish the next round with a missing player.
  host.$('.finish .primary').click()
  await host.wait()
  await Promise.all([alex.sync(), sam.sync(), tv.sync()])
  assert.equal(host.state().turn, 1)
  assert(alex.$('.secretSpot'))
  for (const viewer of [host, sam, tv]) {
    assert(viewer.state().target == null)
    assert(!viewer.$('.secretSpot, .spotResults'))
    assert.equal(viewer.state().total, 0)
  }
  assert(!host.$('#spot, .voteTimer, .lockClue'))
  assert(!sam.$('#spot, .voteTimer, .lockClue'))
  assert(alex.$('.lockClue'))
  alex.$('.lockClue').click()
  await alex.wait()
  await Promise.all([host.sync(), sam.sync(), tv.sync()])
  assert(sam.$('.lockSpot') && sam.state().guess == null)
  host.move(37)
  host.$('.lockSpot').click()
  await host.wait()
  assert(!host.state().end)
  assert(await host.w.send('reveal'))
  await Promise.all([alex.sync(), sam.sync(), tv.sync()])
  for (const viewer of screens) {
    assert(viewer.$('.spotResults'))
    assert.deepEqual(Array.from(viewer.state().result.guesses), [
      37,
      null,
      null,
    ])
    assert.equal(viewer.state().result.awards[2], 0)
  }
  console.log(
    'Wavelength phones and TV passed privacy, locking, reveal and recovery',
  )
} finally {
  for (const { w } of screens) w.close()
  db.close()
}
