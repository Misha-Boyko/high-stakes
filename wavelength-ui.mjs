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
  assert(host.$('.mode-5 .secretSpot'))
  for (const viewer of [host, tv]) assert(!viewer.$('#spot, .lockSpot'))

  // Both endpoints are valid. The first lock must not displace another draft.
  sam.move(100)
  alex.move(0)
  alex.$('.lockSpot').click()
  await alex.wait()
  assert.equal(alex.state().guess, 0)
  assert(!alex.$('.lockSpot:enabled'))
  await Promise.all([host.sync(), sam.sync(), tv.sync()])
  assert.equal(sam.$('#spot').value, '100')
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
