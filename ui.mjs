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
assert.equal(w.document.querySelectorAll('.tile svg').length, 7)
assert.equal($('.tile-8 strong').textContent, 'Loose Lips')
assert.equal($('.tile-2, .tile-1'), null)
assert.equal($('.tile-6 strong').textContent, 'Follow the Leader')
assert.deepEqual(
  [...w.document.querySelectorAll('.tile strong')].map((el) => el.textContent),
  [
    'Roulette',
    'Imposter',
    'Follow the Leader',
    'Same Brain',
    'Wavelength',
    'Minigames',
    'Loose Lips',
  ],
)
$('.tile-7').click()
assert.equal(
  $('#modal .botPractice').getAttribute('href'),
  '/?play=solo&game=minigames',
)
w.closeM()
assert.equal($('.tile-7 strong').textContent, 'Minigames')
assert.equal($('.tile-5 strong').textContent, 'Wavelength')
assert.equal($('.tile-4 svg').getAttribute('viewBox'), '0 0 280 200')
// Each phone owns a different session and uses the real worker and room.
const host = { w, $, wait }
const alex = makePhone()
const sam = makePhone()
const party = [host, alex, sam]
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
assert(await w.send('start', { g: 3 }))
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
console.log('Two independent phones played head-to-head Roulette')
sam.w.localStorage.nick = 'Sam'
assert(await sam.w.send('join', null, code))
await sync(host)
assert.equal(w.eval('r.names.join()'), 'Jack,Alex,Sam')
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
  ['swap', 'Secret swap'],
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
      assert.equal($('.personal'), null)
      assert.equal($('.seat .cartridge'), null)
      assert.match($('.seat').getAttribute('aria-label'), /Hidden/)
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

assert(await w.send('lobby'))
alex.w.close()
sam.w.close()

async function testPairLink() {
  const link = '?pair=' + 'a'.repeat(32)
  const board = '.cylinder'
  const active = '.current.mineSeat'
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
    assert.match(first.$('.lobby').textContent, /Roulette/)
    const copy = first.$('.lobby .primary')
    await first.w.copyPair(copy)
    assert.equal(first.$('.lobby input').value, url + link)
    await join(second, 'Alex')
    await sync(first)
    for (const phone of [first, second]) {
      assert(phone.w.eval('r.quickPair'))
      assert.equal(phone.w.eval('r.g'), 3)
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
await testPairLink()
console.log(
  'Two-player invites opened Roulette with two-way private chat, unread badges, no keyboard focus, and no third seat',
)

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
assert.equal($('#players').value, '8')
assert.equal($('#imposters').options.length, 7)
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
assert.equal(w.eval('r.names.length'), 8)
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

// Eight independent documents, localStorage identities and UI event loops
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
    for (let i = 1; i < 8; i++) {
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
    assert.equal(host.$('.joinedPlayers').children.length, 8)
    assert.equal(host.$('.partyCount b').textContent, '8/8')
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
        assert.equal(state.humans, 8)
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
      'Eight phone windows hosted, joined, privately checked and revealed five Imposter deals with one Imposter each.',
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
    for (const game of [0, 6, 3, 4, 5]) {
      assert.equal(w.document.querySelectorAll('.home .tile').length, 7)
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
        } else if (game === 6) {
          assert($('.followBar svg'))
          assert.equal(!!$('.voteTimer b'), w.eval('r.guide!==0'))
          await tap('.duel button:nth-child(' + round + ')')
          assert.equal(w.eval('r.voted'), round - 1)
          assert($('.followResult'))
          assert(!$('.duel'))
          assert.equal(
            w.document.querySelectorAll('.followResult li').length,
            w.eval('r.result.losers.length'),
          )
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
        } else {
          assert.equal(w.document.querySelectorAll('.cylinder .seat').length, 8)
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
              assert(length < w.eval('r.limit * r.credit.length'))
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
    regular.$('.tile-6').click()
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
    assert.equal(leader.$('#inviteRoster .partyCount b').textContent, '2/8')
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
    async function guestSnack() {
      const game = guest.w.eval('r.g')
      guest.w.matchMedia = () => ({ matches: true })
      await click(guest, '[aria-label="Game menu"]')
      assert(!guest.$('.pauseGame'))
      await click(guest, '#modal .feedZach')
      assert(guest.$('.zachScene[open]'))
      assert(!leader.$('.zachScene'))
      await click(guest, '.snack')
      await new Promise((resolve) => setTimeout(resolve, 600))
      assert(!guest.$('.zachScene'))
      guest.w.matchMedia = () => ({ matches: false })
      await sync(guest)
      assert.equal(guest.w.eval('r.code'), room)
      assert.equal(guest.w.eval('r.g'), game)
      assert.equal(guest.w.eval('r.me'), 1)
    }
    await guestSnack()
    await click(guest, '.managePlayers')
    assert(!guest.$('.kick'))
    assert.equal(guest.$('.memberRow.mine b').textContent, 'Taylor')
    assert.match(guest.$('#playerRows').textContent, /Party leader/)
    guest.w.closeM()
    await click(leader, '#inviteRoster .managePlayers')
    const spare = await join('Max <test>')
    await sync(leader)
    assert.equal(leader.$('#partyCount').textContent, '3/8')
    assert(!leader.$('#playerRows test'))
    await click(leader, '#playerRows .memberRow:last-child .kick')
    await click(leader, '.kickActions button')
    assert.equal(leader.$('#partyCount').textContent, '3/8')
    await click(leader, '#playerRows .memberRow:last-child .kick')
    await click(leader, '.confirmKick')
    assert.equal(leader.$('.partyCount b').textContent, '2/8')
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
    await guestSnack()
    const input = leader.$('#brainWord')
    input.value = 'Hello'
    input.dispatchEvent(new leader.w.Event('input', { bubbles: true }))
    const late = await join('Jordan')
    await sync(leader)
    assert.equal(leader.$('#brainWord'), input)
    assert.equal(input.value, 'Hello')
    assert.equal(leader.$('#queueTag').textContent, '+1 next')
    assert(late.$('.waitingRoom .feedZach'))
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
    assert(late.$('.waitingRoom .feedZach'))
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
    assert.match(host.$('.pickReady h3').textContent, /Alex locked in!/)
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
    function assertSipList(expected) {
      for (const viewer of phones) {
        assert(!viewer.$('.duel, .followBar, .followPrompt'))
        const list = [...viewer.w.document.querySelectorAll('.followResult li')]
        assert.deepEqual(
          list.map((el) => el.textContent),
          expected,
        )
        assert.equal(
          viewer.$('.followResult h3').textContent,
          expected.length === 0
            ? 'No sips'
            : expected.length === 1
              ? '1 sip'
              : '1 sip each',
        )
        const me = get(viewer, 'r.names[r.me]')
        assert.equal(!!viewer.$('.followResult .mine'), expected.includes(me))
        assert.equal(!!get(viewer, 'r.roundDrinks'), expected.includes(me))
        assert.equal(!!viewer.$('.finish .primary'), viewer === host)
        assert.doesNotMatch(
          viewer.$('#sideFeed').textContent,
          /Picked|Matched|No matches/,
        )
      }
    }
    assertSipList(['Zoe'])
    for (const viewer of phones)
      assert.equal(!!viewer.$('#roundPrompt').textContent, viewer === friend)
    assert.match(host.$('#sideFeed').textContent, /Zoe · 1 sip/)
    assert.doesNotMatch(host.$('#sideFeed').textContent, /Jack|Alex/)
    host.w.turnLog()
    assert.equal(
      host.$('#turnFeed').textContent,
      host.$('#sideFeed').textContent,
    )
    host.w.closeM()
    const questions = new Set([get(host, 'r.q.join()')])
    const sessionId = get(host, 'r.session')
    for (let round = 2; round <= 5; round++) {
      host.$('.finish .primary').click()
      await host.wait()
      await syncAll()
      const current = phones[round % 3]
      for (const viewer of phones)
        assert.equal(get(viewer, 'r.guide'), round % 3)
      assert.equal(get(host, 'r.round'), round)
      questions.add(get(host, 'r.q.join()'))
      assert.equal(get(guide, 'r.voteDeadline'), null)
      assert(!current.$('.duel button').disabled)
      await current.w.send('vote', round === 2 ? 0 : 1)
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
        assert.equal(get(tv, 'r.result.losers.join()'), '0')
        await friend.w.send('vote', 1)
        assert.equal(get(friend, 'r.voted'), null)
      } else {
        for (const viewer of phones.slice(0, 3))
          if (viewer !== current) await viewer.w.send('vote', 1)
      }
      await syncAll()
      assert(get(host, 'r.end'))
      assert(!get(host, 'r.score'))
      assertSipList(
        round === 2 ? ['Jack', 'Alex', 'Zoe'] : round === 3 ? ['Jack'] : [],
      )
    }
    assert.equal(questions.size, 5)
    assert(!tv.$('#roundPrompt').textContent)
    assert(!get(tv, 'r.priorPrompts || r.tally || r.playDrinks'))
    assert.equal(host.$('.finish .primary').textContent, 'Play again')
    host.$('.finish .primary').click()
    await host.wait()
    assert.notEqual(get(host, 'r.session'), sessionId)
    assert.equal(get(host, 'r.guide'), 0)
    assert(!get(host, 'r.score'))
    assert.equal(get(host, 'r.round'), 1)
    const oldLink = makePhone('?play=solo&game=majority')
    phones.push(oldLink)
    await oldLink.wait()
    assert(get(oldLink, 'r.g === 6 && r.practice'))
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
