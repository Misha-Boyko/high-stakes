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
import { JSDOM, VirtualConsole } from 'jsdom'
const vc = new VirtualConsole(),
  errors = []
vc.on('jsdomError', (e) => {
  console.log(e.message)
  errors.push(e)
})
vc.on('error', (e) => {
  console.log(e)
  errors.push(e)
})
let url = 'https://demo/'
let html = await (await worker.fetch(new Request(url))).text()
function makePhone(query = '', saved = {}) {
  let dom = new JSDOM(html, {
    url: url + query,
    pretendToBeVisual: true,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(w) {
      for (const [name, value] of Object.entries(saved))
        w.localStorage.setItem(name, value)
      w.fetch = (p, o) => worker.fetch(new Request(url, o), env)
      w.matchMedia = () => ({ matches: false })
      w.visualViewport = Object.assign(new w.EventTarget(), {
        height: w.innerHeight,
        offsetTop: 0,
      })
      w.setInterval = () => {}
      w.AbortSignal = AbortSignal
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true
      }
      w.HTMLDialogElement.prototype.close = function () {
        if (this.open) {
          this.open = false
          this.dispatchEvent(new w.Event('close'))
        }
      }
    },
  })
  let w = dom.window,
    $ = (s) => w.document.querySelector(s),
    wait = async () => {
      await w.eval('queue')
      assert.equal(errors.length, 0)
    }
  assert.equal(w.eval('sound'), false, 'Phones start muted')
  return { w, $, wait }
}
const { w, $, wait } = makePhone()
assert.equal($('h1').textContent.trim(), 'High Steaks')
assert.equal(w.document.title, 'High Steaks')
assert.equal($('.mark #steaksLetters').children.length, 6)
assert.equal($('.mark svg').getAttribute('viewBox'), '-22 -2 928 222')
assert($('.mark .cow .smokeTrail'))
assert($('.mark .cow .cowEyes'))
assert.equal($('.zachScene'), null)
const frame = w.requestAnimationFrame
let nextFrame
let requestsForFrame = 0
w.requestAnimationFrame = (run) => {
  requestsForFrame++
  nextFrame = run
  return 1
}
const begun = w.performance.now()
$('.cowTap').click()
assert($('.zachScene').open)
assert.equal(w.document.querySelectorAll('.zachScene .leg').length, 4)
assert($('.zachScene .zachTag'))
assert($('.zachScene .cow .cowEyes'))
assert.match($('.walkingZach').getAttribute('transform'), /translate\(-/)
assert.equal(requestsForFrame, 1)
nextFrame(begun + 3000)
assert.equal(requestsForFrame, 1, 'Zach rests without an idle animation loop')
assert.equal($('.walkingZach').getAttribute('transform'), 'translate(0 0)')
assert.equal($('#feedTitle').textContent.trim(), 'Feed Zach')
assert.equal(w.document.querySelectorAll('.snack').length, 4)
assert.deepEqual(w.zachPose(3000, 750), w.zachPose(60000, 750))
assert.equal($('.walkingZach').getAttribute('transform'), 'translate(0 0)')
$('.cowBody').dispatchEvent(new w.Event('click', { bubbles: true }))
$('.zachScene').click()
assert(
  !$('.zachScene').dispatchEvent(new w.Event('cancel', { cancelable: true })),
)
w.document.dispatchEvent(new w.Event('visibilitychange'))
assert($('.zachScene').open)
$('.snack[data-food=burger]').click()
assert.equal(requestsForFrame, 2, 'Feeding Zach restarts his walk')
$('.snack[data-food=hotdog]').click()
assert.equal(w.document.querySelectorAll('.flyingSnack').length, 1)
assert($('.snack[data-food=burger]').classList.contains('taken'))
nextFrame(begun + 60500)
assert.equal($('.zachScene'), null)

for (const name of ['burger', 'hotdog', 'fries', 'pizza']) {
  $('.cowTap').click()
  const now = w.performance.now()
  const item = $('.snack[data-food=' + name + ']')
  assert(item.querySelector('svg path'))
  if (name === 'hotdog') {
    const gesture = (type, y) =>
      item.dispatchEvent(
        new w.PointerEvent(type, {
          bubbles: true,
          isPrimary: true,
          pointerId: 3,
          clientX: 100,
          clientY: y,
          pointerType: 'touch',
        }),
      )
    $('.pasture').getBoundingClientRect = () => ({ top: 100, bottom: 510 })
    gesture('pointerdown', 600)
    gesture('pointermove', 450)
    assert($('.flyingSnack'))
    gesture('pointercancel', 450)
    assert.equal($('.flyingSnack'), null)
    assert(!item.classList.contains('taken'))
    gesture('pointerdown', 600)
    gesture('pointermove', 320)
    gesture('pointerup', 320)
  } else item.click()
  assert($('.zachScene.serving'))
  nextFrame(now + 800)
  assert($('.flyingSnack'))
  nextFrame(now + 2400)
  assert($('.zachScene.fed'))
  assert.equal($('.flyingSnack'), null)
  nextFrame(now + 3800)
  assert(
    !$('.walkingZach').getAttribute('transform').includes('translate(0 0)'),
  )
  nextFrame(now + 5200)
  assert.equal($('.zachScene'), null)
}
w.matchMedia = () => ({ matches: true })
$('.cowTap').click()
assert.equal($('.walkingZach').getAttribute('transform'), null)
$('.zachScene').click()
assert($('.zachScene').open)
$('.snack').click()
assert($('.zachScene.fed'))
await new Promise((resolve) => setTimeout(resolve, 650))
assert.equal($('.zachScene'), null)
w.matchMedia = () => ({ matches: false })
w.requestAnimationFrame = frame
console.log(
  'Zach waits for food, eats all four snacks, supports drag and tap, handles cancellation, replay, and reduced motion',
)
for (const use of w.document.querySelectorAll('.mark use')) {
  assert($(use.getAttribute('xlink:href')))
}
assert.equal(w.document.querySelectorAll('.tile svg').length, 8)
assert.equal($('.tile-5 strong').textContent, 'Wavelength')
assert.equal($('.tile-4 svg').getAttribute('viewBox'), '0 0 280 200')
// Each phone owns a different session and uses the real worker and room.
const host = { w, $, wait }
const alex = makePhone()
const sam = makePhone()
const party = [host, alex, sam]
const penalties = {
  'SIP TAX': 'Sip Tax',
  PRAISE: 'Compliment Circle',
  MIRROR: 'Mirror',
  DOUBLE: 'Double Trouble',
}
function wheelDesign(phone) {
  const { wheel, wheelKinds, penalty, spin, names, practice } =
    phone.w.eval('r')
  assert.equal(wheel.length, 8)
  assert.equal(new Set(wheel).size, 8)
  assert.deepEqual(Array.from(wheelKinds).filter(Boolean).sort(), [
    'dare',
    'forfeit',
    'wild',
  ])
  assert.equal(wheelKinds.filter((kind) => kind === null).length, 5)
  const wedges = phone.w.document.querySelectorAll('.spinWheel .wedge')
  assert.equal(wedges.length, 8)
  const slot = wheelKinds.indexOf('forfeit')
  assert(!('penaltyDeck' in phone.w.eval('r')))
  if (names.length === 2 && !practice) assert.equal(penalty, null)
  else {
    assert(Object.hasOwn(penalties, penalty.label))
    assert.equal(penalty.title, penalties[penalty.label])
    assert.equal(penalty.text, wheel[slot])
  }
  return Array.from(wedges, (wedge, i) => {
    assert.equal(Number(wedge.dataset.slice), i)
    let label = wedge.querySelector('.wheelLabel text').textContent
    const color = wedge.firstElementChild.getAttribute('fill')
    assert.match(color, /^#[0-9a-f]{6}$/i)
    if (i === slot) {
      // Keep the just-landed card under the pointer until the handoff.
      const card = wedge.classList.contains('landed') ? spin.penalty : penalty
      assert.equal(label, card?.label ?? 'PENALTY')
      label = 'forfeit'
    }
    return [i, label, color]
  })
}
function checkPenaltyResult(phone, card) {
  const { spin, penalty } = phone.w.eval('r')
  assert.deepEqual(spin.penalty, card)
  assert.equal(spin.s, card.text)
  assert.notEqual(penalty.label, card.label)
  const result = phone.$('.wheelInfo').textContent
  assert(result.includes(card.title))
  assert(result.includes(card.text))
  assert(result.includes('Optional'))
}
function previewSlice(phone, slot) {
  phone
    .$('.wedge[data-slice="' + slot + '"]')
    .dispatchEvent(new phone.w.MouseEvent('click', { bubbles: true }))
}
async function spinWheel(phone, design, pass = false, slot = null) {
  const { w, $, wait } = phone
  const before = w.eval('r')
  assert.equal(before.turn, before.me)
  assert.deepEqual(wheelDesign(phone), design)
  const preview = slot ?? before.wheelKinds.indexOf('forfeit')
  previewSlice(phone, preview)
  const previewCopy = $('.wheelInfo').textContent
  if (before.wheelKinds[preview])
    assert(previewCopy.includes(before.wheel[preview]))
  if (before.wheelKinds[preview] === 'forfeit' && before.penalty) {
    assert(previewCopy.includes(before.penalty.title))
    assert(previewCopy.includes('Optional'))
  }
  const button = $(
    pass ? '.wheelActions button:nth-child(2)' : '.wheelActions .primary',
  )
  assert(button && !button.disabled)
  if (pass) assert.match(button.textContent, /Pass · 1 pt/)
  // Force each slot once in the first shared round so all three
  // replacement paths run even when other spins land on points.
  const random = Math.random
  try {
    if (slot != null) Math.random = () => (slot + 0.5) / 8
    button.click()
    await wait()
  } finally {
    Math.random = random
  }
  const after = w.eval('r')
  const { spin } = after
  if (slot != null) assert.equal(spin.k, slot)
  assert.equal(after.spinsLeft, before.spinsLeft - 1)
  assert.equal(after.end, after.spinsLeft === 0)
  assert.equal(spin.name, before.names[pass ? 1 : before.turn])
  assert.deepEqual(spin.before, before.wheel)
  assert.equal(spin.s, before.wheel[spin.k])
  assert.deepEqual(after.wheelKinds, before.wheelKinds)
  assert.equal(after.wheel.length, 8)
  for (let i = 0; i < 8; i++) {
    if (i === spin.k && before.wheelKinds[i])
      assert.notEqual(after.wheel[i], before.wheel[i])
    else assert.equal(after.wheel[i], before.wheel[i])
  }
  assert.deepEqual(wheelDesign(phone), design)
  if (before.wheelKinds[spin.k] === 'forfeit' && before.penalty)
    checkPenaltyResult(phone, before.penalty)
  if (!after.practice && !after.sharedWheel) {
    assert.equal($('.wheelContinue'), null)
    assert(!$('.wheelActions .primary'))
    return
  }
  const next = $('.wheelContinue')
  assert(next && !next.disabled, 'The wheel should wait for a tap to continue')
  assert.equal($('.finish .primary'), null)
  assert.equal(Number($('.wedge.landed').dataset.slice), spin.k)
  const result = $('.wheelInfo').textContent
  if (before.wheelKinds[spin.k]) assert(result.includes(spin.s))
  previewSlice(phone, (spin.k + 1) % 8)
  assert.equal($('.wheelInfo').textContent, result)
  next.click()
  await wait()
  assert.equal($('.wheelContinue'), null)
  if (after.end) {
    assert($('.finish'))
    assert.equal(!!$('.finish .primary'), !!after.sharedWheel || after.me === 0)
  } else assert.deepEqual(wheelDesign(phone), design)
}
async function repeatWheel(phone, design) {
  const before = phone.w.eval('r')
  assert.equal(before.spinsLeft, 0)
  phone.$('.finish .primary').click()
  await phone.wait()
  const next = phone.w.eval('r')
  assert.equal(next.round, before.round + 1)
  assert.equal(next.spinsLeft, 8)
  assert.deepEqual(next.wheel, before.wheel)
  assert.deepEqual(next.wheelKinds, before.wheelKinds)
  assert.deepEqual(wheelDesign(phone), design)
}
async function sync(phone) {
  assert(await phone.w.send(phone.w.eval('display') ? 'tv' : 'poll'))
  await phone.wait()
}
w.localStorage.nick = 'Jack'
assert(await w.send('create'))
const code = w.eval('r.code')
alex.w.localStorage.nick = 'Alex'
assert(await alex.w.send('join', null, code))
await sync(host)
assert(await w.send('start', { g: 2 }))
const onlineDesign = wheelDesign(host)
assert.equal(w.eval('r.spinsLeft'), 8)
assert(!w.eval('r.practice'))
$('#chat').click()
assert.equal(w.eval('thread'), '0,1')
assert.equal($('.newGroup'), null)
assert.notEqual(w.document.activeElement, $('#body'))
$('#body').value = 'Ready?'
$('#composer button').click()
await wait()
w.chatClose()
await sync(alex)
assert.equal(alex.$('#badge').textContent, '1')
alex.$('#chat').click()
assert.equal(alex.$('.bubble').textContent, 'Ready?')
assert.notEqual(alex.w.document.activeElement, alex.$('#body'))
alex.w.chatClose()
async function watchWheel() {
  const tv = makePhone('?tv=' + code)
  await tv.wait()
  const screens = [host, alex, tv]
  const clocks = [Date, ...screens.map(({ w }) => w.Date)]
  const original = clocks.map((clock) => clock.now)
  const animations = [0, 0, 0]
  const throws = []
  let now = Date.now()
  async function tickAt(time) {
    now = time
    for (const { w } of screens) w.tick()
    await Promise.all(screens.map((screen) => screen.wait()))
  }
  try {
    for (const clock of clocks) clock.now = () => now
    screens.forEach(({ w }, index) => {
      // Stub only the animation transport. Run the app's real frame builder.
      w.Element.prototype.animate = function (frames, options) {
        if (this.id === 'disc') {
          animations[index]++
          throws[index] = { frames, options }
        }
        return { finished: Promise.resolve(), cancel() {} }
      }
    })
    const pass = $('.wheelActions button:nth-child(2)')
    assert.match(pass.textContent, /Pass · 1 pt/)
    assert.equal(w.eval('r.passCost'), 1)
    pass.click()
    await wait()
    await tickAt(now + 1000)
    for (const { w } of screens) {
      const state = w.eval('r')
      assert.equal(state.turn, 1)
      assert.equal(state.passes[0], 0)
      assert.equal(state.score[0], 0)
      assert.equal(state.spinsLeft, 8)
      assert.equal(state.spin, null)
    }
    assert.deepEqual(animations, [0, 0, 0])
    for (let i = 0; i < 8; i++) {
      const actor = i % 2 ? host : alex
      assert(actor.$('.now'))
      await spinWheel(actor, onlineDesign, false, i)
      const { spin, wheelKinds } = actor.w.eval('r')
      // Spectators receive the event partway through its animation.
      await tickAt(spin.at + 1000)
      assert.deepEqual(animations, [i + 1, i + 1, i + 1])
      const sender = screens.indexOf(actor)
      for (const [index, motion] of throws.entries()) {
        assert.deepEqual(
          Array.from(motion.frames, (f) => f.transform),
          Array.from(throws[sender].frames, (f) => f.transform),
        )
        assert.equal(motion.frames.at(-1).transform, 'rotate(0deg)')
        assert.equal(motion.options.duration, throws[sender].options.duration)
        assert.equal(-motion.options.delay, index === sender ? 0 : 1000)
      }
      if (i === 0) {
        assert(await w.send('chat', { to: [1], body: 'Saw that!' }))
        await sync(alex)
      }
      await tickAt(spin.at + 3000)
      for (const screen of screens) {
        const { $, w } = screen
        assert.equal(w.eval('r.spin.id'), spin.id)
        assert.equal(Number($('.wedge.landed').dataset.slice), spin.k)
        const copy = $('.wheelInfo').textContent
        if (screen !== actor) assert(copy.includes(spin.name))
        if (wheelKinds[spin.k]) assert(copy.includes(spin.s))
        assert(!$('.wheelActions button:enabled'))
        assert(!$('.finish .primary'))
      }
      await tickAt(spin.at + 4300)
      assert.deepEqual(animations, [i + 1, i + 1, i + 1])
    }
    for (const { $ } of screens) assert($('.finish'))
    assert($('.finish .primary'))
    assert(!alex.$('.finish .primary') && !tv.$('.finish .primary'))
  } finally {
    clocks.forEach((clock, index) => (clock.now = original[index]))
    for (const { w } of screens) delete w.Element.prototype.animate
    tv.w.close()
  }
}
await watchWheel()
console.log(
  'Two phones and TV watched all eight landings once, including a paid pass and mid-spin chat',
)
await repeatWheel(host, onlineDesign)
assert(await w.send('lobby'))
assert(await w.send('start', { g: 3 }))
for (const phone of [host, alex, host]) {
  await sync(phone)
  assert(phone.$('.current.mineSeat'))
  assert.equal(phone.$('.hub b').textContent, '0/1')
  phone.$('.moveStart + .row .move-rotate').click()
  assert.match(phone.$('.movePrompt').textContent, /Rotate right/)
  assert.match(phone.$('.move-double').textContent, /3 pts/)
  phone.$('.move-double').click()
  await phone.wait()
}
assert.equal($('.hub b').textContent, '1/1')
assert.equal(w.eval('r.result.hits.length'), 1)
checkCartridges(w)
assert(await w.send('lobby'))
console.log(
  'Two independent phones traded spins and played head-to-head Roulette',
)
sam.w.localStorage.nick = 'Sam'
assert(await sam.w.send('join', null, code))
await sync(host)
assert.equal(w.eval('r.names.join()'), 'Jack,Alex,Sam')
async function watchGroupPenalty() {
  assert(await w.send('start', { g: 2 }))
  const tv = makePhone('?tv=' + code)
  try {
    await Promise.all([sync(alex), sync(sam), tv.wait()])
    const before = w.eval('r')
    const design = wheelDesign(host)
    const slot = before.wheelKinds.indexOf('forfeit')
    await spinWheel(host, design, false, slot)
    for (const screen of [alex, sam, tv]) {
      await sync(screen)
      assert.deepEqual(wheelDesign(screen), design)
      checkPenaltyResult(screen, before.penalty)
      assert(screen.$('.wheelInfo').textContent.includes('Jack'))
      screen.w.eval('serverOffset += 4300')
      screen.w.tick()
      await screen.wait()
      assert.equal(screen.$('.wedge.landed'), null)
      assert.deepEqual(wheelDesign(screen), design)
      checkPenaltyResult(screen, before.penalty)
    }
  } finally {
    tv.w.close()
  }
  assert(await w.send('lobby'))
}
await watchGroupPenalty()
console.log(
  'Group phones and TV kept the landed penalty while the next card refreshed',
)
assert(await w.send('start', { g: 3 }))
await Promise.all([alex, sam].map(sync))
assert.equal(w.eval('r.g'), 3)
assert($('.current.mineSeat'))
assert.match($('.now').textContent, /Your turn/)
assert.match($('.now').textContent, /6 pts/)
assert.equal($('.hub b').textContent, '0/3')
assert.equal($('.hub').getAttribute('aria-valuemax'), '3')
assert.equal($('.hub .filled'), null)
assert.equal($('.seat i').textContent, '6')
assert.equal($('.legend'), null)
assert.doesNotMatch($('.mode-3').textContent, /\$|round ends/i)
w.help(3)
assert.match($('#modal').textContent, /3\/3/)
assert($('#modal svg.cartridge'))
assert.match($('#modal').textContent, /Loaded/)
assert.doesNotMatch($('#modal').textContent, /\$/)
w.editRules(3)
assert.equal($('#credits option').textContent, '6')
assert.doesNotMatch($('#modal').textContent, /\$/)
w.closeM()
assert.match($('.movePrompt').textContent, /Choose one move/)
assert.equal(w.document.querySelectorAll('.moves .row button').length, 4)
for (const [move, prompt] of [
  ['show', 'Public reveal'],
  ['peek', 'Private peek'],
  ['rotate', 'Rotate right'],
  ['swap', 'Swap'],
]) {
  $('.move-' + move).click()
  assert($('.movePrompt').textContent.includes(prompt))
  if (move === 'swap') {
    $('.seat').click()
    assert.match($('.moves').textContent, /second chamber/)
  }
  $('.movePrompt button').click()
  assert.equal(w.eval('r.log.length'), 0)
  assert.equal(w.eval('r.credit[r.me]'), 6)
}
assert.doesNotMatch($('style').textContent, /animation[^;{}]*\binfinite\b/)
$('#chat').click()
$('.threadRow').click()
assert.notEqual(w.document.activeElement, $('#body'))
w.visualViewport.height = 345
w.visualViewport.offsetTop = 21
w.visualViewport.dispatchEvent(new w.Event('resize'))
assert.equal($('#messenger').style.getPropertyValue('--visible'), '345px')
assert.equal(
  $('#messenger').style.getPropertyValue('--lift'),
  w.innerHeight - 366 + 'px',
)
assert($('#messenger').classList.contains('raised'))
w.visualViewport.height = w.innerHeight
w.visualViewport.offsetTop = 0
w.visualViewport.dispatchEvent(new w.Event('resize'))
assert(!$('#messenger').classList.contains('raised'))
$('#body').value = 'hey'
$('#composer button').click()
await wait()
assert.equal($('.bubble').textContent, 'hey')
assert.notEqual(w.document.activeElement, $('#body'))
$('.back').click()
$('.newGroup').click()
let checkboxes = w.document.querySelectorAll('#messenger input[type=checkbox]')
checkboxes[0].click()
checkboxes[1].click()
$('#makeGroup').click()
assert.equal(w.eval('thread'), '0,1,2')
assert.notEqual(w.document.activeElement, $('#body'))
// Swipe from the new group into the existing DM, then back to its draft.
function swipe(dx, dy = 0) {
  const list = $('#bubbles')
  for (const down of [true, false]) {
    const evt = new w.Event(down ? 'touchstart' : 'touchend', {
      bubbles: true,
      cancelable: true,
    })
    evt.touches = down ? [{ clientX: 180, clientY: 80 }] : []
    evt.changedTouches = [{ clientX: 180 + dx, clientY: 80 + dy }]
    list.dispatchEvent(evt)
  }
}
$('#body').value = 'Deal?'
$('#body').dispatchEvent(new w.Event('input'))
swipe(-75, 100)
assert.equal(w.eval('thread'), '0,1,2')
swipe(-100)
assert.equal(w.eval('thread'), '0,1')
assert.equal($('#body').value, '')
swipe(100)
assert.equal(w.eval('thread'), '0,1,2')
assert.equal($('#body').value, 'Deal?')
assert.notEqual(w.document.activeElement, $('#body'))
w.chatClose()
await sync(alex)
await sync(sam)
assert.equal(sam.w.eval('r.messages.length'), 0)
alex.$('#chat').click()
assert.equal(alex.$('.bubble').textContent, 'hey')
alex.$('#body').value = 'Deal!'
alex.$('#composer button').click()
await alex.wait()
alex.w.chatClose()
await sync(host)
assert.equal($('#badge').textContent, '1')
assert.equal($('#banner'), null)
assert.equal($('#chat').getAttribute('aria-label'), 'Chat, 1 unread message')
$('#chat').click()
assert.equal(
  w.document.querySelector('#body') === w.document.activeElement,
  false,
)
assert.equal($('#badge').textContent, '')
assert.equal(w.eval('thread'), '0,1')
w.chatClose()
const cylinder = $('.cylinder')
const firstSeat = $('.seat')
$('.seat').click()
assert($('.move-peek') && $('.move-show') && $('.move-swap'))
assert.match($('.move-peek').textContent, /2 pts/)
assert.match($('.move-show').textContent, /1 pt/)
assert.match($('.move-swap').textContent, /4 pts/)
assert.equal($('.seat.sel'), firstSeat)
assert.equal($('.cylinder'), cylinder)
$('.move-swap').click()
assert.match($('.moves').textContent, /second chamber/)
w.document.querySelectorAll('.seat')[1].click()
assert.match($('.move-swap').textContent, /Confirm swap/)
assert.equal(w.document.querySelectorAll('.seat.sel').length, 2)
assert.equal($('.cylinder'), cylinder)
$('.movePrompt button').click()
assert.equal($('.seat.sel'), null)
firstSeat.click()
assert.equal($('.cylinder'), cylinder)
// Simulate a lost response to a successful move. Only poll on reconnect.
const liveFetch = w.fetch
const requests = []
w.fetch = async (path, opts) => {
  requests.push(JSON.parse(opts.body).a)
  const res = await liveFetch(path, opts)
  if (requests.length === 1) throw Error('lost response')
  return res
}
$('.move-peek').click()
await wait()
assert($('.connection'))
w.dispatchEvent(new w.Event('online'))
await wait()
assert.deepEqual(requests, ['peek', 'poll'])
assert.equal($('.connection'), null)
w.fetch = liveFetch
assert.equal(w.eval('r.credit[0]'), 4)
assert.equal(w.eval('r.private.filter(v=>v!=null).length'), 1)
assert($('.personal.mineSeat'))
const loaded = w.eval('r.private[0]')
assert.equal(Boolean($('.personal .cartridge')), loaded)
await sync(alex)
assert.equal(alex.$('.personal'), null)
assert.equal(alex.$('.cartridge'), null)
assert(alex.$('.current.mineSeat'))
alex.$('.seat').click()
assert.doesNotMatch(alex.$('.movePrompt').textContent, /Loaded|Clear/)
alex.$('.move-swap').click()
alex.w.document.querySelectorAll('.seat')[1].click()
alex.$('.move-swap').click()
await alex.wait()
assert.equal(alex.w.eval('r.credit[1]'), 2)
console.log(
  'Private chat, group drafts, reconnect, private peek and swap passed',
)

function checkCartridges(w) {
  const hits = w.eval('r.result.hits')
  const seats = w.document.querySelectorAll('.cylinder .seat')
  seats.forEach((seat, index) => {
    const hit = hits.includes(index)
    assert.equal(Boolean(seat.querySelector('b svg.cartridge')), hit)
    assert.match(seat.getAttribute('aria-label'), hit ? /Loaded/ : /Clear/)
    if (!hit) assert.equal(seat.querySelector('b').textContent, '✓')
  })
}

for (let round = 1; round <= 5; round++) {
  await sync(host)
  for (let i = 0; i < 10 && !w.eval('r.end'); i++) {
    const player = party[w.eval('r.turn')]
    if (player !== host) await sync(player)
    assert(player.$('.now'))
    const out = player.w.eval('r.credit.filter(n => n === 0).length')
    assert.equal(player.$('.hub b').textContent, out + '/3')
    assert.equal(
      player.w.document.querySelectorAll('.ticks .filled').length,
      out,
    )
    const board = player.$('.cylinder')
    if (round === 1 && i === 1) {
      assert.equal(player, host)
      $('.personal').click()
      assert.match($('.movePrompt').textContent, loaded ? /Loaded/ : /Clear/)
      $('.movePrompt button').click()
    }
    player.$('.moveStart + .row .move-rotate').click()
    assert.equal(player.$('.cylinder'), board)
    player.$('.move-rotate').click()
    await player.wait()
    if (player !== host) await sync(host)
  }
  assert.equal(w.eval('r.result.hits.length'), 2)
  checkCartridges(w)
  assert.equal($('.hub b').textContent, '3/3')
  $('.finish .primary').click()
  await wait()
  assert.equal(w.eval('r.round'), round + 1)
}
console.log('Three phones finished five rounds of Roulette')

function checkMyPoints({ w, $ }, location = '.mode-1 .turn') {
  const expected = String(w.eval('r.score[r.me]')).replace('-', '−')
  const counter = $(location + ' .majorityScore')
  assert.equal(counter.querySelector('span').textContent, 'Your points')
  assert.equal(counter.querySelector('strong').textContent, expected)
  assert.equal($('.voteHelp .majorityScore, .outcome .majorityScore'), null)
}

assert(await w.send('lobby'))
assert(await w.send('start', { g: 1, settings: { voteRounds: 5 } }))
{
  const tv = makePhone('?tv=' + code)
  try {
    await tv.wait()
    assert(tv.$('.voteStatus'))
    assert(!tv.$('.majorityScore'))
  } finally {
    tv.w.close()
  }
}
for (let round = 1; round <= 5; round++) {
  await Promise.all([alex, sam].map(sync))
  assert($('header small').textContent.includes('Round ' + round + '/5'))
  checkMyPoints(host)
  assert.equal($('.voteRules .wonVote').textContent, '+2')
  assert.equal($('.voteRules .lostVote').textContent, '−1')
  assert.doesNotMatch($('.voteHelp').textContent, /pts?\b|points/i)
  const cards = $('.duel')
  const text = cards.textContent
  const header = $('header')
  if (round === 1) {
    assert(await alex.w.send('chat', { to: [0], body: 'Pick A?' }))
    await sync(host)
    assert.equal($('#badge').textContent, '1')
    assert.equal($('#banner, .alert, #innerAlert'), null)
    assert.equal(w.getComputedStyle(w.document.body).position, 'fixed')
    assert.equal(
      w.getComputedStyle(w.document.documentElement).overflow,
      'hidden',
    )
    assert.equal(w.getComputedStyle($('#badge')).position, 'absolute')
  }
  for (const other of [alex, sam]) {
    other.$('.duel button:last-child').click()
    await other.wait()
    checkMyPoints(other)
    assert.match(other.$('.voteHelp').textContent, /B locked/)
    await sync(host)
    assert.equal($('header'), header)
    assert.equal($('.duel'), cards)
    assert.equal(cards.textContent, text)
  }
  $('.duel button').click()
  await wait()
  await sync(alex)
  assert.equal(w.eval('r.result.counts.join()'), '1,2')
  assert($('.duel .picked'))
  assert.match($('.outcome').textContent, /You picked A.*\+2 pts/)
  assert.match(alex.$('.outcome').textContent, /You picked B.*−1 pt/)
  assert.equal(alex.w.eval('r.score[r.me]'), -round)
  assert($('.voteSplit'))
  checkMyPoints(host)
  checkMyPoints(alex)
  assert(alex.$('.sendSips').disabled && alex.$('.sendShot').disabled)
  assert.equal($('.sendSips').disabled, false)
  assert.equal($('.sendShot').disabled, w.eval('r.score[r.me]') < 5)
  assert.match($('.sendSips').textContent, /1 pt each/)
  assert.match($('.sendShot').textContent, /5 pts/)
  if (round === 1 || round === 3) {
    assert.equal(w.eval('r.score[0]'), round === 1 ? 2 : 5)
    $(round === 1 ? '.sendSips' : '.sendShot').click()
    checkMyPoints(host, '.pickerSummary')
    const confirm = $('#drinkPicker button')
    assert(confirm.disabled)
    if (round === 3) {
      $('#drinkPicker input[value="2"]').click()
      assert.equal(confirm.textContent, 'Send shot · 5 pts')
    }
    $('#drinkPicker input[value="1"]').click()
    assert.equal(
      w.document.querySelectorAll('#drinkPicker input:checked').length,
      1,
    )
    assert(!confirm.disabled)
    confirm.click()
    await wait()
    const kind = round === 1 ? 'Sip' : 'Shot'
    assert($('.drinkSent').textContent.startsWith(kind))
    assert.equal(w.eval('r.score[0]'), round === 1 ? 1 : 0)
    checkMyPoints(host)
    if (round === 1) {
      assert.match($('.sendSips').textContent, /Send more/)
      assert(!$('.sendShot'))
      $('.sendSips').click()
      assert.equal($('#drinkPicker input[value="1"]'), null)
      assert($('#drinkPicker input[value="2"]'))
      assert(!$('.giveShot'))
      w.closeM()
    } else assert(!$('.sendSips, .sendShot'))
    await sync(alex)
    assert(alex.$('.drinkOffer b').textContent.startsWith(kind))
    assert.equal(
      alex.w.document.querySelectorAll('.drinkOffer button').length,
      1,
    )
    assert.equal(alex.$('.drinkOffer button').textContent, 'Got it')
    if (round === 1) {
      alex.$('.drinkOffer button').click()
      await alex.wait()
      assert(!alex.$('.drinkOffer'))
      assert.equal(alex.w.eval('r.score[r.me]'), -1)
    }
  }
  if (round === 4) {
    $('.sendSips').click()
    const targets = Array.from(
      w.document.querySelectorAll('#drinkPicker input'),
    )
    assert.equal(targets.length, 2)
    for (const target of targets) target.click()
    assert.equal($('.giveSip').textContent, 'Send 2 sips · 2 pts')
    assert(!$('.giveShot'))
    targets[0].click()
    assert.equal($('.giveSip').textContent, 'Send sip · 1 pt')
    targets[0].click()
    $('.giveSip').click()
    await wait()
    assert.equal($('.drinkSent').textContent, '2 sips sent')
    assert.equal(w.eval('r.score[0]'), 0)
    checkMyPoints(host)
    assert(!$('.sendSips, .sendShot'))
    for (const phone of [alex, sam]) {
      await sync(phone)
      assert.match(phone.$('.drinkOffer b').textContent, /^Sip/)
      phone.$('.drinkOffer button').click()
      await phone.wait()
      assert(!phone.$('.drinkOffer'))
    }
  }
  assert.equal(
    $('.finish .primary').textContent,
    round === 5 ? 'Final tally' : 'Next round',
  )
  $('.finish .primary').click()
  await wait()
  if (round === 3) {
    await sync(alex)
    assert.match(alex.$('.drinkOffer b').textContent, /^Shot/)
    alex.$('.drinkOffer button:last-child').click()
    await alex.wait()
    assert(!alex.$('.drinkOffer'))
    assert(!alex.$('.duel button').disabled)
  }
  if (round < 5) assert.equal(w.eval('r.round'), round + 1)
}
assert.equal(w.eval('r.over'), true)
assert.equal($('.drinkTotals').textContent, '0 shots1 sip')
assert.equal($('.sendSips, .sendShot'), null)
for (const phone of [alex, sam]) {
  await sync(phone)
  assert.equal(phone.$('.drinkTotals').textContent, '1 shot0 sips')
  assert.match(
    phone.$('.finalTally small').textContent,
    /Below zero counts double/,
  )
  assert.equal(phone.$('.finish button'), null)
}
assert.equal($('.finish .primary').textContent, 'Play again')
$('.finish .primary').click()
await wait()
assert.equal(w.eval('r.round'), 1)
assert.equal(w.eval('r.score[0]'), 0)
assert(!$('.finalTally'))
for (const other of [alex, sam]) {
  await sync(other)
  await other.w.send('vote', 1)
}
await w.send('vote', 0)
w.roomMenu()
Array.from(w.document.querySelectorAll('#modal button'))
  .find((b) => b.textContent === 'Finish game')
  .click()
$('#modal .primary').click()
await wait()
assert.equal($('.drinkTotals').textContent, '0 shots1 sip')
assert.match($('.finalTally p').textContent, /1 round$/)
console.log(
  'Five Majority rounds, private tallies, fresh replay and early finish passed',
)
async function testVoteTimer() {
  const clocks = new Map(
    [Date, ...party.map((p) => p.w.Date)].map((clock) => [clock, clock.now]),
  )
  let now = Date.now()
  async function setTimer(seconds) {
    $('header [aria-label="Game menu"]').click()
    const rules = Array.from(w.document.querySelectorAll('#modal button')).find(
      (btn) => btn.textContent === 'Party rules',
    )
    rules.click()
    const timer = $('#voteSeconds')
    assert.deepEqual(
      Array.from(timer.options, (op) => Number(op.value)).sort((a, b) => a - b),
      [0, 15, 30, 60],
    )
    assert.equal(Number(timer.value), w.eval('r.voteSeconds'))
    timer.value = String(seconds)
    $('#applyRules').click()
    await wait()
    assert.equal(w.eval('r.rules.voteSeconds'), seconds)
  }
  try {
    for (const clock of clocks.keys()) clock.now = () => now
    assert(await w.send('lobby'))
    assert(await w.send('start', { g: 1 }))
    await Promise.all(party.map(sync))
    const deadline = w.eval('r.voteDeadline')
    const balance = w.eval('r.score[0]')
    assert.equal(w.eval('r.voteSeconds'), 30)
    assert.equal($('.voteTimer').textContent, '0:30 left')
    await setTimer(15)
    assert.equal(
      w.eval('r.voteDeadline'),
      deadline,
      'The current round keeps the original deadline',
    )
    const cards = $('.duel')
    now = deadline - 5000
    w.tick()
    await wait()
    assert.equal($('.voteTimer').textContent, '0:05 left')
    assert.equal($('.duel'), cards)
    alex.$('.duel button').click()
    sam.$('.duel button:last-child').click()
    await Promise.all([alex.wait(), sam.wait()])
    now += 1000
    w.tick()
    await wait()
    assert.equal($('.duel'), cards)
    assert.equal($('.voteTimer').textContent, '0:04 left')
    assert.equal(w.eval('r.total'), 2)
    now = deadline
    w.updateVoteClock()
    assert.match($('.turn').textContent, /Voting closed/)
    checkMyPoints(host)
    assert.equal(w.document.querySelectorAll('.duel button:disabled').length, 2)
    // Simulate an in-flight vote arriving a fraction too late.
    assert(await w.send('vote', 1))
    assert(w.eval('r.end'))
    assert.equal(w.eval('r.voted'), null)
    assert.equal(w.eval('r.result.counts.join()'), '1,1')
    assert.equal(w.eval('r.score[0]'), balance)
    assert.match($('.voteSplit').textContent, /1 missed/)
    assert.match($('.outcome p').textContent, /No vote · No change/)
    $('.finish .primary').click()
    await wait()
    assert.equal(w.eval('r.voteDeadline'), now + 15000)
    assert.equal($('.voteTimer').textContent, '0:15 left')
    await setTimer(0)
    now += 15000
    w.tick()
    await wait()
    assert(w.eval('r.end'))
    assert.match($('.voteSplit').textContent, /No votes/)
    $('.finish .primary').click()
    await wait()
    assert.equal(w.eval('r.voteDeadline'), null)
    assert.equal($('.voteTimer').textContent, 'No time limit')
    now += 120000
    await sync(host)
    assert(!w.eval('r.end'))
    assert(!$('.duel button').disabled)
  } finally {
    for (const [clock, original] of clocks) clock.now = original
  }
}
await testVoteTimer()
console.log(
  'Majority countdown stayed in place across polls, ignored late votes, and followed host timer changes',
)
alex.w.close()
sam.w.close()

async function testPairLink(game) {
  const wheel = game === 2
  const link = wheel
    ? '?pair=' + 'b'.repeat(32) + '&game=wheel'
    : '?pair=' + 'a'.repeat(32)
  const board = wheel ? '.spinWheel' : '.cylinder'
  const active = wheel ? '.wheelActions .primary' : '.current.mineSeat'
  const guests = [makePhone(link), makePhone(link), makePhone(link)]
  const [first, second, late] = guests
  async function join(phone, name) {
    phone.$('#nick').value = name
    phone.$('#pairForm .primary').click()
    await phone.wait()
  }
  async function sendAndRead(sender, recipient, message) {
    sender.$('#chat').click()
    assert.notEqual(sender.w.document.activeElement, sender.$('#body'))
    sender.$('#body').value = message
    sender.$('#composer button').click()
    await sender.wait()
    sender.$('#returnToGame').click()
    await sync(recipient)
    assert.equal(recipient.$('#badge').textContent, '1')
    recipient.$('#chat').click()
    assert.equal(recipient.$('.bubble:last-child').textContent, message)
    assert.equal(recipient.$('#badge').textContent, '')
    assert.notEqual(recipient.w.document.activeElement, recipient.$('#body'))
    recipient.$('#returnToGame').click()
  }
  try {
    await join(first, 'Jack')
    assert.equal(first.w.eval('r.g'), -1)
    if (wheel) {
      assert.match(first.$('.lobby').textContent, /The Wheel/)
      const copy = first.$('.lobby .primary')
      await first.w.copyPair(copy)
      assert.equal(first.$('.lobby input').value, url + link)
    }
    await join(second, 'Alex')
    await sync(first)
    for (const phone of [first, second]) {
      assert(phone.w.eval('r.quickPair'))
      assert.equal(phone.w.eval('r.g'), game)
      assert.equal(phone.w.eval('r.names.join()'), 'Jack,Alex')
      assert(phone.$(board))
    }
    assert(first.$(active))
    assert(!second.$(active))
    await sendAndRead(first, second, 'Your seat looks safe.')
    await sendAndRead(second, first, 'I see what you did there.')
    await join(late, 'Sam')
    assert.match(late.$('#pairError').textContent, /both seats are taken/i)
    assert(!late.$(board))
  } finally {
    for (const phone of guests) phone.w.close()
  }
}
await testPairLink(3)
await testPairLink(2)
console.log(
  'Two-player invites opened Roulette and The Wheel with two-way private chat, unread badges, no keyboard focus, and no third seat',
)
// On one phone both seats can change the next round. The direct link is clean.
const setup = makePhone()
setup.$('.tile-2').click()
setup.$('#modal .primary').click()
assert.equal(setup.$('#spice').value, '0')
setup.$('#spice').value = '2'
setup.$('#applyRules').click()
await setup.wait()
assert(setup.w.eval('r.sharedWheel && r.rules.spice === 2'))
setup.$('.wheelPass').click()
await setup.wait()
assert.equal(setup.w.eval('r.me'), 1)
setup.$('[aria-label="Game menu"]').click()
Array.from(setup.w.document.querySelectorAll('#modal button'))
  .find((b) => b.textContent === 'Party rules')
  .click()
assert.equal(setup.$('#spice').value, '2')
setup.$('#spice').value = '0'
setup.$('#applyRules').click()
await setup.wait()
assert.equal(setup.w.eval('r.rules.spice'), 0)
setup.w.close()
const shared = makePhone('?play=duo')
await shared.wait()
assert.equal(shared.w.eval('r.rules.spice'), 0)
assert(shared.w.eval('r.sharedWheel'))
assert(!shared.w.eval('r.practice'))
assert.equal(shared.w.eval('r.names.length'), 2)
assert.equal(shared.$('#chat'), null)
const sharedDesign = wheelDesign(shared)
for (let round = 1; round <= 5; round++) {
  const start = shared.w.eval('r')
  assert.equal(start.spinsLeft, 8)
  const pass = shared.$('.wheelActions button:nth-child(2)')
  if (start.score[start.turn] >= start.passCost) {
    assert.match(pass.textContent, /Pass · 1 pt/)
    pass.click()
    await shared.wait()
    assert.equal(shared.w.eval('r.turn'), 1 - start.turn)
    assert.equal(
      shared.w.eval('r.score')[start.turn],
      start.score[start.turn] - 1,
    )
  } else assert(!pass || pass.disabled)
  assert.equal(shared.w.eval('r.spinsLeft'), 8)
  assert.deepEqual(shared.w.eval('r.wheel'), start.wheel)
  assert.deepEqual(wheelDesign(shared), sharedDesign)
  for (let i = 0; i < 8; i++) {
    assert(
      shared
        .$('.takingSpin')
        .textContent.includes(shared.w.eval('r.names[r.turn]')),
    )
    await spinWheel(shared, sharedDesign, false, round === 1 ? i : null)
  }
  await repeatWheel(shared, sharedDesign)
}
shared.w.close()
console.log('Shared Wheel passed and spun on one phone for five rounds')

w.eval('r=undefined;home()')
$('.tile-0').click()
assert($('#hostImposter'))
assert(!$('#passPlay'))
$('#nick').value = 'Jack'
$('#hostImposter .primary').click()
await wait()
assert($('.imposterLobby'))
assert.equal(w.eval('r.rules.passPlay'), false)
assert.equal(w.eval('r.humans'), 1)
const room = w.eval('r.code')
$('.imposterLobby .row button').click()
assert.equal($('#passPlay').checked, false)
assert($('#players').disabled)
$('#passPlay').click()
assert.equal($('#players').disabled, false)
assert.equal($('#imposters').value, '1')
assert.equal($('#hint').checked, true)
$('#imposters').value = '2'
w.filterPool('one')
assert.equal(w.categoryPool().length, 1)
$('#applyRules').click()
await wait()
assert.equal(w.eval('r.rules.passPlay'), true)
assert.equal(w.eval('r.g'), -1)
assert.equal($('.imposterLobby .primary').textContent, 'Deal cards')
$('.imposterLobby .primary').click()
await wait()
assert.equal(w.eval('r.count'), 2)
assert.equal(w.eval('r.code'), room)
assert.equal(w.eval('r.passPlay'), true)

for (let round = 1; round <= 5; round++) {
  for (let i = 0; i < 10 && !w.eval('r.end'); i++) {
    const s = w.eval('r')
    assert.equal($('#clue, .game input, #chat'), null)
    if (s.cursor < s.names.length) {
      assert(!$('.faceUp'))
      if (s.cursor === 0) {
        const card = $('.roleCard')
        const gesture = (type, x) =>
          card.dispatchEvent(
            new w.PointerEvent(type, {
              bubbles: true,
              isPrimary: true,
              pointerId: 4,
              clientX: x,
              clientY: 70,
            }),
          )
        gesture('pointerdown', 120)
        gesture('pointermove', 180)
        assert(card.classList.contains('rubbing'))
        assert(!$('.faceUp'))
        gesture('pointerup', 180)
      } else $('.roleCard').click()
      assert($('.faceUp'))
      assert($('.faceUp').textContent.includes(s.secret))
      $('.mode-0 .primary').click()
      w.flipCard()
      assert.equal($('.faceUp'), null)
      assert.equal($('.roleCard'), null)
    } else {
      $('.reveal').click()
      $('#modal .primary').click()
    }

    await wait()
  }
  assert.equal(w.eval('r.result.spies.length'), 2)
  $('.finish .primary').click()
  await wait()
  assert.equal(w.eval('r.round'), round + 1)
}
console.log('Pass and play privately dealt five rounds')
w.close()

// Seven independent documents, localStorage identities and UI event loops
// share only the Worker and room database. Poll via the normal app timer.
async function testImposterPhones() {
  const host = makePhone('?play=imposter')
  const phones = [host]
  async function poll({ w, wait }) {
    w.eval('lastPoll = 0')
    w.tick()
    await wait()
  }
  try {
    host.$('#hostImposter #nick').value = 'Leader'
    host.$('#hostImposter .primary').click()
    await host.wait()
    const code = host.w.eval('r.code')
    assert.match(code, /^[A-Z2-9]{5}$/)
    assert.equal(host.w.eval('r.rules.passPlay'), false)
    for (let i = 1; i < 7; i++) {
      const guest = makePhone('?join=' + code)
      phones.push(guest)
      assert(!guest.$('#code'))
      assert.equal(guest.$('#roomEntry').dataset.room, code)
      guest.$('#nick').value = 'Guest ' + i
      guest.$('#modal form .primary').click()
      await guest.wait()
      assert.equal(guest.w.eval('r.me'), i)
      assert.equal(guest.$('.imposterLobby .primary'), null)
    }
    await poll(host)
    assert.equal(host.$('.joinedPlayers').children.length, 7)
    assert.equal(host.$('.imposterLobby .primary').textContent, 'Deal cards')
    for (let round = 1; round <= 5; round++) {
      host
        .$(round === 1 ? '.imposterLobby .primary' : '.finish .primary')
        .click()
      await host.wait()
      await Promise.all(phones.slice(1).map(poll))
      const cards = phones.map(({ w, $ }, i) => {
        const state = w.eval('r')
        assert.equal(state.g, 0)
        assert.equal(state.code, code)
        assert.equal(state.me, i)
        assert.equal(state.humans, 7)
        assert.equal(state.round, round)
        assert.equal(state.passPlay, false)
        assert.equal(state.result, null)
        assert.equal(state.spies, undefined)
        assert.equal(state.word, undefined)
        assert.equal($('.roleCard strong').textContent, 'Your card')
        assert.equal($('.faceUp'), null)
        assert.equal(!!$('.reveal'), i === 0)
        $('.roleCard').click()
        const value = $('.faceUp strong').textContent
        assert.equal(value, state.secret)
        assert.equal(!!state.hint, value === 'Imposter')
        assert.equal($('.mode-0 [onclick*="passCard"]'), null)
        $('.roleCard').click()
        assert.equal($('.faceUp'), null)
        return value
      })
      assert.equal(cards.filter((v) => v === 'Imposter').length, 1)
      assert.equal(new Set(cards).size, 2)
      host.$('.reveal').click()
      host.$('#modal .primary').click()
      await host.wait()
      await Promise.all(phones.slice(1).map(poll))
      for (const { w, $ } of phones) {
        const result = w.eval('r.result')
        assert.equal(result.spies.length, 1)
        assert.equal(result.spies[0], cards.indexOf('Imposter'))
        assert.equal(
          result.word,
          cards.find((v) => v !== 'Imposter'),
        )
        assert.equal($('.roleCard'), null)
      }
    }
    console.log(
      'Seven phone windows hosted, joined, privately checked and revealed five Imposter deals with one Imposter each.',
    )
  } finally {
    for (const phone of phones) phone.w.close()
  }
}
await testImposterPhones()

// Exercise the private test link just like a player, including returning to
// the picker between games. No room or artificial timer events are needed.
async function testPracticeLauncher() {
  const { w, $, wait } = makePhone('?play=solo')
  // A phone may already have a saved friend room in the same tab.
  w.sessionStorage.room = 'FRND7'
  const tap = async (selector) => {
    const button = $(selector)
    assert(button && !button.disabled, 'Expected a usable ' + selector)
    button.click()
    await wait()
  }
  try {
    for (const game of [0, 1, 2, 3, 4, 5, 6]) {
      assert.equal(w.document.querySelectorAll('.home .tile').length, 8)
      await tap('.tile-' + game)
      assert(w.eval('r.practice'))
      assert.equal(w.eval('r.g'), game)
      for (let round = 1; round <= 2; round++) {
        assert.equal(w.eval('r.round'), round)
        assert(!w.eval('r.end'))
        if (game === 0) {
          assert(!$('.faceUp'))
          await tap('.roleCard')
          assert.equal($('.faceUp strong').textContent, w.eval('r.secret'))
          await tap('.roleCard')
          await tap('.reveal')
          await tap('#modal .primary')
          assert.equal(w.eval('r.result.spies.length'), 1)
        } else if (game === 1) {
          await tap('.duel button:nth-child(' + round + ')')
          assert.equal(w.eval('r.voted'), round - 1)
          assert($('.voteSplit') && $('.outcome'))
        } else if (game === 2) {
          const phone = { w, $, wait }
          const design = wheelDesign(phone)
          assert.equal(w.eval('r.spinsLeft'), 8)
          const canPass = w.eval('r.score[0] >= r.passCost')
          const labels = new Set()
          for (let i = 0; i < 8; i++) {
            const forcePenalty = round === 1 && i < 4
            const slot = forcePenalty
              ? w.eval("r.wheelKinds.indexOf('forfeit')")
              : null
            if (forcePenalty) labels.add(w.eval('r.penalty.label'))
            await spinWheel(phone, design, i === 0 && canPass, slot)
          }
          if (round === 1)
            assert.deepEqual(labels, new Set(Object.keys(penalties)))
          await repeatWheel(phone, design)
          continue
        } else if (game === 4) {
          const word = $('#brainWord')
          assert.notEqual(w.document.activeElement, word)
          word.focus()
          w.visualViewport.height = 265
          w.visualViewport.offsetTop = 21
          w.visualViewport.dispatchEvent(new w.Event('resize'))
          assert($('.compactWord'))
          assert.equal(
            $('.mode-4').style.getPropertyValue('--writing-height'),
            '265px',
          )
          assert.equal(
            $('.mode-4').style.getPropertyValue('--writing-offset'),
            '21px',
          )
          w.visualViewport.height = 400
          w.visualViewport.dispatchEvent(new w.Event('resize'))
          assert(!$('.compactWord'))
          word.value = 'ball'
          word.dispatchEvent(new w.Event('input'))
          await tap('.brainForm button')
          assert.equal(w.eval('r.answered'), 'ball')
          assert($('.brainRows') && $('.outcome'))
        } else if (game === 5) {
          assert.equal($('.waveIntro q').textContent, w.eval('r.clue'))
          const slider = $('#spot')
          assert.equal(slider.value, '50')
          slider.value = String(round * 37)
          slider.dispatchEvent(new w.Event('input'))
          assert.equal($('.lockSpot').textContent, 'Lock in ' + slider.value)
          assert.equal($('.tuner output').textContent, slider.value)
          await tap('.lockSpot')
          assert.equal(w.eval('r.result.guesses[0]'), round * 37)
          assert.equal(
            $('.tuner output').textContent,
            String(w.eval('r.result.target')),
          )
          assert.equal(w.document.querySelectorAll('.spotResults li').length, 7)
          assert.equal($('.lockSpot'), null)
        } else if (game === 6) {
          assert(w.eval('r.guide > 0 && r.voteSeconds === 30'))
          assert($('.followBar svg') && $('.voteTimer b'))
          await tap('.duel button:nth-child(' + round + ')')
          assert.equal(w.eval('r.voted'), round - 1)
          assert($('.duel .crowned'))
          assert(w.eval('r.end && r.score[r.guide] >= r.score[0]'))
        } else {
          for (let i = 0; i < 4 && !w.eval('r.end'); i++) {
            assert($('.current.mineSeat'))
            await tap('.moveStart + .row .move-rotate')
            await tap('.move-rotate')
            while (w.eval('!r.end && r.me !== r.turn')) {
              assert.equal($('.moves'), null)
              assert.equal($('button.seat'), null)
              const seat = w.eval('r.turn')
              assert.equal($('.seat.current').dataset.index, String(seat))
              assert($('.turn').textContent.includes(w.eval('r.names[r.turn]')))
              const length = w.eval('r.log.length')
              assert(length < 42)
              w.tick()
              assert.equal(w.eval('pending'), 0)
              w.eval('lastPoll -= 1000')
              w.tick()
              w.tick()
              await wait()
              assert.equal(w.eval('r.log.length'), length + 1)
            }
          }
          assert(w.eval('r.result.hits.length') > 0)
          checkCartridges(w)
        }
        assert(w.eval('r.end'))
        await tap('.finish .primary')
        assert.equal(w.eval('r.round'), round + 1)
      }
      await tap('.homeShortcut')
      assert($('.home'))
      assert.equal(w.sessionStorage.room, 'FRND7')
    }
  } finally {
    w.close()
  }
  const regular = makePhone()
  try {
    regular.$('.tile-1').click()
    await regular.wait()
    assert(!regular.w.eval('r?.practice'))
    assert(regular.$('#modal').open)
    assert.equal(regular.$('.game'), null)
  } finally {
    regular.w.close()
  }
  console.log(
    'Two UI rounds of each practice game, home shortcuts and isolated normal entry passed',
  )
}
await testPracticeLauncher()

// Independent phone views follow the room while typing, waiting and leaving.
async function testPartyControls() {
  const leader = makePhone('?play=friends')
  const phones = [leader]
  const click = async (phone, selector) => {
    const element = phone.$(selector)
    assert(element, selector)
    element.click()
    await phone.wait()
  }
  try {
    leader.$('#nick').value = 'Misha'
    await click(leader, '#modal .primary')
    const room = leader.w.eval('r.code')
    const join = async (name) => {
      const guest = makePhone('?join=' + room)
      phones.push(guest)
      guest.$('#nick').value = name
      await click(guest, '#modal .primary')
      return guest
    }
    await click(leader, '.inviteParty')
    const guest = await join('Taylor')
    await sync(leader)
    assert.equal(leader.$('#inviteRoster .partyCount b').textContent, '2/7')
    assert(leader.$('#inviteRoster .leaderCrown'))
    for (const [phone, name] of [
      [leader, 'Misha'],
      [guest, 'Taylor'],
    ]) {
      const chip = phone.$('.playerChip.mine .chipName')
      assert.equal(chip.textContent, name)
      assert.equal(phone.w.getComputedStyle(chip).color, 'rgb(255, 189, 80)')
    }
    assert(leader.$('#qr svg'))
    await click(guest, '.managePlayers')
    assert(!guest.$('.kick'))
    assert.equal(guest.$('.memberRow.mine b').textContent, 'Taylor')
    assert.match(guest.$('#playerRows').textContent, /Party leader/)
    guest.w.closeM()
    await click(leader, '#inviteRoster .managePlayers')
    const spare = await join('Max <test>')
    await sync(leader)
    assert.equal(leader.$('#partyCount').textContent, '3/7')
    assert(!leader.$('#playerRows test'))
    await click(leader, '#playerRows .memberRow:last-child .kick')
    await click(leader, '.kickActions button')
    assert.equal(leader.$('#partyCount').textContent, '3/7')
    await click(leader, '#playerRows .memberRow:last-child .kick')
    await click(leader, '.confirmKick')
    assert.equal(leader.$('.partyCount b').textContent, '2/7')
    assert.equal(await spare.w.send('poll'), false)
    assert(spare.$('.home'))
    assert.match(spare.$('#modal').textContent, /removed you/)
    assert(!spare.w.sessionStorage.room)
    const row = JSON.parse(
      db.prepare('SELECT data FROM rooms WHERE code=?').get(room).data,
    )
    row.p[1].seen = Date.now() - 55000
    db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
      JSON.stringify(row),
      room,
    )
    await sync(leader)
    assert.match(leader.$('.playerChip.away').textContent, /Away/)
    await sync(guest)
    await sync(leader)
    assert(!leader.$('.playerChip.away'))
    assert(await leader.w.send('start', { g: 4 }))
    await sync(guest)
    const input = leader.$('#brainWord')
    input.value = 'Hello'
    input.dispatchEvent(new leader.w.Event('input', { bubbles: true }))
    const late = await join('Jordan')
    await sync(leader)
    assert.equal(leader.$('#brainWord'), input)
    assert.equal(input.value, 'Hello')
    assert.equal(leader.$('#queueTag').textContent, '+1 next')
    assert(late.$('.waitingRoom'))
    assert(!late.$('#brainWord') && !late.$('#chat'))
    assert.equal(late.w.eval('myAction(r)'), '')
    await click(leader, '#queueTag')
    assert.match(leader.$('#playerRows').textContent, /Next round/)
    leader.w.closeM()
    assert(await leader.w.send('answer', 'Hello'))
    assert(await guest.w.send('answer', 'Hello'))
    await sync(leader)
    await click(leader, '.finish .primary')
    await sync(late)
    assert(late.$('#brainWord'))
    assert.equal(late.w.eval('r.me'), 2)
    assert(await leader.w.send('lobby'))
    assert(await leader.w.send('start', { g: 3 }))
    await sync(guest)
    await sync(late)
    const queued = await join('Alex')
    await click(queued, '.leaveQueue')
    assert(queued.$('.home'))
    assert(!queued.w.sessionStorage.room)
    const last = await join('Quinn')
    await sync(leader)
    await click(leader, '#queueTag')
    await click(leader, '#playerRows .memberRow:last-child .kick')
    assert(!leader.$('.gameWarning'))
    await click(leader, '.confirmKick')
    assert(leader.$('.mode-3'))
    assert.equal(await last.w.send('poll'), false)
    await click(guest, '.turnLogButton')
    assert.match(guest.$('#turnFeed').textContent, /Moves will appear/)
    assert(await leader.w.send('peek', [2]))
    await sync(guest)
    assert.match(guest.$('#turnFeed').textContent, /MishaPrivate peek/)
    assert.doesNotMatch(guest.$('#turnFeed').textContent, /Jordan|Clear|Loaded/)
    guest.w.closeM()
    assert(await guest.w.send('show', [1]))
    await sync(leader)
    await click(leader, '.turnLogButton')
    assert.match(leader.$('#turnFeed').textContent, /TaylorRevealed Taylor/)
    leader.w.closeM()
    await click(leader, '#queueTag')
    await click(leader, '#playerRows .memberRow:nth-child(2) .kick')
    assert(leader.$('.gameWarning'))
    await click(leader, '.confirmKick')
    assert(leader.$('.lobby'))
    await sync(late)
    assert.equal(late.w.eval('r.me'), 1)
    assert.equal(await guest.w.send('poll'), false)
    assert(guest.$('.home'))
    assert(!guest.$('#disc'))
    assert(!guest.w.sessionStorage.room)
  } finally {
    phones.forEach((phone) => phone.w.close())
  }
  console.log(
    'Roster, presence, confirmation, waitlist, entry, private log and active kicks passed',
  )
}
await testPartyControls()
async function testPartyLinks() {
  const leader = makePhone('?play=friends')
  const phones = [leader]
  const fromLink = async (link, saved) => {
    const phone = makePhone(link, saved)
    phones.push(phone)
    await phone.wait()
    return phone
  }
  try {
    leader.$('#nick').value = 'Taylor'
    leader.$('#roomEntry .primary').click()
    await leader.wait()
    const link = leader.w.location.search
    assert.equal(link, '?join=' + leader.w.eval('r.code'))
    const fresh = await fromLink(link)
    assert(fresh.$('#nick') && !fresh.$('#code'))
    fresh.$('#nick').value = 'Jordan'
    fresh.$('#roomEntry .primary').click()
    await fresh.wait()
    assert(fresh.$('.lobby'))
    assert.equal(fresh.w.location.search, link)
    const auto = await fromLink(link.toLowerCase(), { nick: 'Casey' })
    assert(auto.$('.lobby') && !auto.$('#modal').open)
    const conflict = await fromLink(link, { nick: 'Casey' })
    assert.match(conflict.$('#entryError').textContent, /nickname/)
    assert(!conflict.$('#code'))
    assert(await leader.w.send('start', { g: 0 }))
    const late = await fromLink(link, { nick: 'Sam' })
    assert(late.$('.waitingRoom'))
    const reconnect = await fromLink(link, {
      nick: 'Casey',
      player: auto.w.localStorage.player,
    })
    assert(!reconnect.$('.waitingRoom') && reconnect.$('.roleCard'))
    assert.equal(reconnect.w.eval('r.names.length'), 3)
    const host = await fromLink(link, {
      nick: 'Taylor',
      player: leader.w.localStorage.player,
    })
    assert.equal(host.w.eval('r.me'), 0)
    assert(await host.w.send('lobby'))
    await sync(late)
    assert.equal(late.w.eval('r.names.length'), 4)
    const invalid = await fromLink('?join=00000', { nick: 'Sam' })
    assert(invalid.$('#code'))
    assert.match(invalid.$('#entryError').textContent, /expired/)
  } finally {
    phones.forEach((phone) => phone.w.close())
  }
  console.log(
    'Room addresses, name-only invitations, automatic joins, reconnects and duplicate nicknames passed',
  )
}
await testPartyLinks()

async function testMajorityBoard() {
  const host = makePhone()
  const phones = [host, makePhone(), makePhone(), makePhone()]
  const names = ['Jack', 'Alex', 'Sam', 'Zoe']
  try {
    for (const [i, phone] of phones.entries()) {
      phone.w.localStorage.nick = names[i]
      assert(
        i === 0
          ? await phone.w.send('create')
          : await phone.w.send('join', null, host.w.eval('r.code')),
      )
    }
    assert(await host.w.send('start', { g: 1 }))
    const tv = makePhone('?tv=' + host.w.eval('r.code'))
    await tv.wait()
    const everyone = [...phones, tv]
    const pollAll = () => Promise.all(everyone.map(sync))
    await pollAll()
    for (const phone of everyone) {
      assert.equal(
        phone.w.document.querySelectorAll('.majorityBoard .rankRow').length,
        4,
      )
      assert.equal(
        phone.w.eval(
          'r.leaderboard.every(row=>row.rank===1 && row.points===0)',
        ),
        true,
      )
      assert(!phone.$('.drinkPop'))
    }
    const bystander = phones[3]
    bystander.$('.openRanks').click()
    assert(bystander.$('#rankSheet'))
    for (let i = 0; i < 4; i++) {
      assert(await phones[i].w.send('vote', i === 0 ? 0 : 1))
      if (i === 1) {
        await sync(tv)
        assert(tv.w.eval('r.leaderboard.every(row=>row.points===0)'))
        assert(!tv.w.eval('r.votes'))
      }
    }
    await pollAll()
    for (const phone of everyone) {
      assert.equal(
        phone.w.eval('r.leaderboard.map(row=>row.rank).join()'),
        '1,2,2,2',
      )
      assert.equal(phone.$('.majorityBoard .rankPoints').textContent, '2')
      assert.equal(phone.$('.negativeRank').textContent, '−1')
    }
    assert.equal(bystander.$('#rankSheet .rankPoints').textContent, '2')
    assert(await host.w.send('giveDrink', { to: [1, 2], cost: 1 }))
    await pollAll()
    for (const phone of everyone) {
      assert.equal(phone.$('.drinkPop b').textContent, 'Alex')
      assert.match(phone.$('.drinkPop').textContent, /1 sip/)
      assert.equal(phone.$('.majorityBoard .rankPoints').textContent, '0')
      assert.equal(
        phone.w.document.querySelectorAll('.majorityBoard .rankDrink').length,
        2,
      )
      assert(!phone.$('.mode-1 .drinkFlash'))
      assert.equal(phone.w.eval('drinkQueue.length'), 1)
      assert(
        !phone.w.eval(
          'r.activity.find(entry=>entry.drink).drink.from !== undefined',
        ),
      )
    }
    assert.equal(bystander.$('#modal .drinkPop b').textContent, 'Alex')
    assert(!tv.w.eval('r.incomingDrink || r.sentDrinks || r.drinks'))
    assert(!bystander.w.eval('r.incomingDrink'))
    assert(await phones[1].w.send('clearDrink', 1))
    await sync(tv)
    assert.equal(tv.w.eval('drinkQueue.length'), 1)
    assert.equal(tv.w.document.querySelectorAll('.rankDrink').length, 2)
    const lateTV = makePhone('?tv=' + host.w.eval('r.code'))
    await lateTV.wait()
    assert(!lateTV.$('.drinkPop'))
    lateTV.w.close()
    bystander.w.closeM()
    assert(await host.w.send('next'))
    await pollAll()
    assert(!host.$('.rankDrink'))
    const cards = host.$('.duel')
    await new Promise((resolve) => setTimeout(resolve, 1550))
    assert.equal(host.$('.drinkPop b')?.textContent, 'Sam')
    assert.equal(host.$('.duel'), cards)
    await new Promise((resolve) => setTimeout(resolve, 2400))
    await sync(host)
    assert(!host.$('.drinkPop'))
    assert.equal(host.$('.duel'), cards)
    assert(await host.w.send('lobby'))
    assert(!host.$('.majorityBoard'))
    tv.w.close()
  } finally {
    phones.forEach((phone) => phone.w.close())
  }
  console.log(
    'Majority ranks, ties, live modal, multi-recipient notices, TV and no popup replays passed',
  )
}
await testMajorityBoard()

async function testFollowPhones() {
  const host = makePhone()
  const guide = makePhone()
  const friend = makePhone()
  const phones = [host, guide, friend]
  const get = (phone, expr) => phone.w.eval(expr)
  try {
    for (const [j, phone] of phones.entries()) {
      phone.w.localStorage.nick = ['Jack', 'Alex', 'Zoe'][j]
      assert(
        j
          ? await phone.w.send('join', null, get(host, 'r.code'))
          : await phone.w.send('create'),
      )
    }
    const code = get(host, 'r.code')
    await sync(host)
    assert.equal(host.$('.tile-6 strong').textContent, 'Follow the Leader')
    host.$('.tile-6').click()
    assert.equal(host.$('#guideSeat').options.length, 4)
    host.$('#guideSeat').value = '1'
    assert.equal(host.$('#followSeconds').value, '30')
    host.$('#applyRules').click()
    await host.wait()
    const tv = makePhone('?tv=' + code)
    phones.push(tv)
    await tv.wait()
    const syncAll = () => Promise.all(phones.map(sync))
    await syncAll()
    assert.match(host.$('.followPrompt h3').textContent, /Alex/)
    assert.match(guide.$('.followBar').textContent, /You’re the leader/)
    assert.equal(get(guide, 'r.leader'), 0)
    assert.equal(get(host, 'r.guide'), 1)
    assert(tv.$('.duel button').disabled)
    for (const phone of phones) {
      assert(!phone.$('.voteTimer'))
      assert.equal(get(phone, 'r.voteDeadline'), null)
      assert.equal(phone.$('.duel button').disabled, phone !== guide)
    }
    await host.w.send('vote', 1)
    assert.equal(get(host, 'r.voted'), null)
    guide.$('.duel button').click()
    await guide.wait()
    assert(guide.$('.duel button').disabled)
    await guide.w.send('vote', 1)
    assert.equal(get(guide, 'r.voted'), 0)
    await syncAll()
    const card = host.$('.duel button')
    assert(!card.disabled)
    for (const phone of phones) {
      assert.match(phone.$('.voteTimer').textContent, /0:(30|29) left/)
      assert.equal(get(phone, 'r.voteDeadline'), get(guide, 'r.voteDeadline'))
    }
    for (const viewer of [host, friend, tv])
      assert(
        get(
          viewer,
          '!r.votes && r.voted == null && !r.result && !r.activity.length',
        ),
      )
    await friend.w.send('vote', 1)
    await sync(host)
    assert.equal(card, host.$('.duel button'))
    card.click()
    await host.wait()
    await syncAll()
    for (const viewer of phones) {
      assert.equal(get(viewer, 'r.score.join()'), '1,1,0')
      assert.equal(get(viewer, 'r.result.pick'), 0)
      assert(viewer.$('.duel button:first-child.crowned'))
      assert.equal(!!viewer.$('.finish .primary'), viewer === host)
    }
    assert.match(host.$('.followPrompt h3').textContent, /win together/)
    assert.match(friend.$('.followPrompt h3').textContent, /Alex picked A/)
    const questions = new Set([get(host, 'r.q.join()')])
    const sessionId = get(host, 'r.session')
    for (let round = 2; round <= 5; round++) {
      host.$('.finish .primary').click()
      await host.wait()
      await syncAll()
      assert.equal(get(host, 'r.guide'), 1)
      assert.equal(get(host, 'r.round'), round)
      questions.add(get(host, 'r.q.join()'))
      assert.equal(get(guide, 'r.voteDeadline'), null)
      await guide.w.send('vote', round === 2 ? 0 : 1)
      if (round === 3) {
        const state = JSON.parse(
          db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,
        )
        state.voteDeadline = Date.now() - 5
        db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
          JSON.stringify(state),
          code,
        )
        await sync(tv)
        assert.equal(get(tv, 'r.result.pick'), 1)
        await friend.w.send('vote', 1)
        assert.equal(get(friend, 'r.voted'), null)
      } else {
        await host.w.send('vote', 1)
        await friend.w.send('vote', 1)
      }
      await syncAll()
      assert(get(host, 'r.end'))
      if (round <= 3) assert.equal(get(host, 'r.score.join()'), '1,1,0')
    }
    assert.equal(questions.size, 5)
    assert.equal(get(host, 'r.score.join()'), '3,3,2')
    assert.equal(host.$('.finish .primary').textContent, 'Final tally')
    host.$('.finish .primary').click()
    await host.wait()
    await syncAll()
    assert.equal(host.$('.drinkTotals').textContent, '0 shots1 sip')
    assert.equal(
      friend.$('.earlierDrinks').textContent,
      'Earlier prompts · 2 sips',
    )
    assert(!tv.$('.drinkTotals'))
    assert(!get(tv, 'r.priorPrompts || r.tally || r.playDrinks'))
    assert.equal(host.$('.finish .primary').textContent, 'Play again')
    host.$('.finish .primary').click()
    await host.wait()
    assert.notEqual(get(host, 'r.session'), sessionId)
    assert.equal(get(host, 'r.score.join()'), '0,0,0')
    assert.equal(get(host, 'r.round'), 1)
    const solo = makePhone('?play=solo&game=follow')
    phones.push(solo)
    await solo.wait()
    assert(get(solo, 'r.g === 6 && r.guide > 0 && r.practice'))
    console.log(
      'Follow the Leader passed five rounds on three phones and TV, including hidden picks, late votes and replay',
    )
  } finally {
    for (const phone of phones) phone.w.close()
  }
}
await testFollowPhones()
